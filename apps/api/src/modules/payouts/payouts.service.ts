import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  CodLedgerEntryType,
  PaymentMethod,
  PayoutRecipientType,
  PayoutStatus,
} from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';

const DEFAULT_RIDER_MIN_PAYOUT = 40;
const VENDOR_TDS_RATE = 0.01; // 1% TDS under Section 194-O

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class PayoutsService {
  private readonly logger = new Logger(PayoutsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Idempotently record vendor + delivery partner payout ledger entries and
   * increment rider COD floating cash when an order is delivered.
   */
  async recordDeliverySettlementEntries(orderId: string, partnerId?: string | null) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        shop: {
          include: {
            vendor: { select: { id: true, commissionRatePercent: true } },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order ${orderId} not found`);
    }

    const vendor = order.shop.vendor;
    const commissionPct = Number(vendor.commissionRatePercent ?? 10);
    const vendorGross = roundCurrency(
      Number(order.subtotal) + Number(order.packagingFee ?? 0),
    );
    const commissionAmount = roundCurrency((vendorGross * commissionPct) / 100);
    const taxWithheld = roundCurrency(vendorGross * VENDOR_TDS_RATE);
    const vendorNet = roundCurrency(Math.max(0, vendorGross - commissionAmount - taxWithheld));

    const riderPayout = roundCurrency(
      Math.max(DEFAULT_RIDER_MIN_PAYOUT, Number(order.deliveryFee ?? 0)),
    );

    const isCod = order.paymentMethod === PaymentMethod.CASH_ON_DELIVERY;
    const codAmount = roundCurrency(Number(order.totalAmount));

    return await this.prisma.$transaction(async (tx) => {
      const vendorEntry = await tx.payoutLedgerEntry.upsert({
        where: {
          recipientType_orderId: {
            recipientType: PayoutRecipientType.VENDOR,
            orderId: order.id,
          },
        },
        update: {},
        create: {
          recipientType: PayoutRecipientType.VENDOR,
          vendorId: vendor.id,
          orderId: order.id,
          grossAmount: vendorGross,
          commissionAmount,
          taxWithheld,
          netPayout: vendorNet,
          status: PayoutStatus.PENDING,
        },
      });

      let riderEntry = null;
      let codEntry = null;

      if (partnerId) {
        riderEntry = await tx.payoutLedgerEntry.upsert({
          where: {
            recipientType_orderId: {
              recipientType: PayoutRecipientType.DELIVERY_PARTNER,
              orderId: order.id,
            },
          },
          update: {},
          create: {
            recipientType: PayoutRecipientType.DELIVERY_PARTNER,
            partnerId,
            orderId: order.id,
            grossAmount: riderPayout,
            commissionAmount: 0,
            taxWithheld: 0,
            netPayout: riderPayout,
            status: PayoutStatus.PENDING,
          },
        });

        if (isCod && codAmount > 0) {
          const existingCod = await tx.deliveryCodLedger.findFirst({
            where: {
              partnerId,
              orderId: order.id,
              entryType: CodLedgerEntryType.COLLECTED,
            },
          });

          if (!existingCod) {
            const partner = await tx.deliveryPartner.findUnique({
              where: { id: partnerId },
              select: { floatingCashBalance: true },
            });
            const nextBalance = roundCurrency(
              Number(partner?.floatingCashBalance ?? 0) + codAmount,
            );

            await tx.deliveryPartner.update({
              where: { id: partnerId },
              data: { floatingCashBalance: nextBalance },
            });

            codEntry = await tx.deliveryCodLedger.create({
              data: {
                partnerId,
                orderId: order.id,
                entryType: CodLedgerEntryType.COLLECTED,
                amount: codAmount,
                balanceAfter: nextBalance,
                reference: order.orderNumber,
                notes: `COD collected for order ${order.orderNumber}`,
              },
            });
          }
        }
      }

      this.logger.log(
        `[LEDGER RECORDED] Order ${order.orderNumber}: vendorNet=₹${vendorNet}, riderNet=₹${partnerId ? riderPayout : 0}, codCollected=₹${isCod ? codAmount : 0}`,
      );

      return { vendorEntry, riderEntry, codEntry };
    });
  }

  /**
   * Vendor payout summary + paginated ledger
   */
  async getVendorPayoutSummary(vendorUserId: string, page = 1, limit = 20) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { userId: vendorUserId },
      select: { id: true, businessName: true, commissionRatePercent: true },
    });

    if (!vendor) {
      throw new NotFoundException('Vendor profile not found');
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;

    const [total, entries, groupedTotals] = await Promise.all([
      this.prisma.payoutLedgerEntry.count({ where: { vendorId: vendor.id } }),
      this.prisma.payoutLedgerEntry.findMany({
        where: { vendorId: vendor.id },
        include: {
          order: { select: { orderNumber: true, totalAmount: true, createdAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.payoutLedgerEntry.groupBy({
        by: ['status'],
        where: { vendorId: vendor.id },
        _sum: {
          commissionAmount: true,
          taxWithheld: true,
          netPayout: true,
        },
      }),
    ]);

    let pendingPayout = 0;
    let paidPayout = 0;
    let totalCommission = 0;
    let totalTaxWithheld = 0;

    for (const row of groupedTotals) {
      const net = Number(row._sum.netPayout ?? 0);
      totalCommission += Number(row._sum.commissionAmount ?? 0);
      totalTaxWithheld += Number(row._sum.taxWithheld ?? 0);
      if (row.status === PayoutStatus.PAID) {
        paidPayout += net;
      } else if (row.status === PayoutStatus.PENDING || row.status === PayoutStatus.PROCESSING) {
        pendingPayout += net;
      }
    }

    return {
      vendorId: vendor.id,
      businessName: vendor.businessName,
      commissionRatePercent: Number(vendor.commissionRatePercent),
      summary: {
        pendingPayout: roundCurrency(pendingPayout),
        paidPayout: roundCurrency(paidPayout),
        totalCommission: roundCurrency(totalCommission),
        totalTaxWithheld: roundCurrency(totalTaxWithheld),
      },
      items: entries,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  /**
   * Delivery partner payout summary + COD floating cash balance & ledger
   */
  async getRiderPayoutAndCodSummary(partnerUserId: string, page = 1, limit = 20) {
    const partner = await this.prisma.deliveryPartner.findUnique({
      where: { userId: partnerUserId },
      select: {
        id: true,
        floatingCashBalance: true,
        floatingCashLimit: true,
      },
    });

    if (!partner) {
      throw new NotFoundException('Delivery partner profile not found');
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;

    const [total, entries, groupedTotals, codEntries] = await Promise.all([
      this.prisma.payoutLedgerEntry.count({ where: { partnerId: partner.id } }),
      this.prisma.payoutLedgerEntry.findMany({
        where: { partnerId: partner.id },
        include: {
          order: { select: { orderNumber: true, createdAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.payoutLedgerEntry.groupBy({
        by: ['status'],
        where: { partnerId: partner.id },
        _sum: { netPayout: true },
      }),
      this.prisma.deliveryCodLedger.findMany({
        where: { partnerId: partner.id },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    let pendingPayout = 0;
    let paidPayout = 0;
    for (const row of groupedTotals) {
      const net = Number(row._sum.netPayout ?? 0);
      if (row.status === PayoutStatus.PAID) {
        paidPayout += net;
      } else if (row.status === PayoutStatus.PENDING || row.status === PayoutStatus.PROCESSING) {
        pendingPayout += net;
      }
    }

    const floatingCashBalance = roundCurrency(Number(partner.floatingCashBalance));
    const floatingCashLimit = roundCurrency(Number(partner.floatingCashLimit));

    return {
      partnerId: partner.id,
      summary: {
        pendingPayout: roundCurrency(pendingPayout),
        paidPayout: roundCurrency(paidPayout),
        floatingCashBalance,
        floatingCashLimit,
        codLimitExceeded: floatingCashLimit > 0 && floatingCashBalance >= floatingCashLimit,
      },
      payoutEntries: entries,
      codLedger: codEntries,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  /**
   * Admin: List payout ledger entries with filters
   */
  async adminListPayouts(params: {
    recipientType?: PayoutRecipientType;
    status?: PayoutStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (params.recipientType) where.recipientType = params.recipientType;
    if (params.status) where.status = params.status;

    const [total, items, groupedAggregates] = await Promise.all([
      this.prisma.payoutLedgerEntry.count({ where }),
      this.prisma.payoutLedgerEntry.findMany({
        where,
        include: {
          vendor: { select: { id: true, businessName: true, ownerName: true } },
          partner: {
            select: {
              id: true,
              vehicleType: true,
              user: { select: { name: true, phone: true } },
            },
          },
          order: { select: { id: true, orderNumber: true, totalAmount: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.payoutLedgerEntry.groupBy({
        by: ['status'],
        _sum: { netPayout: true, commissionAmount: true },
      }),
    ]);

    let pendingTotal = 0;
    let paidTotal = 0;
    let commissionTotal = 0;
    for (const row of groupedAggregates) {
      commissionTotal += Number(row._sum.commissionAmount ?? 0);
      if (row.status === PayoutStatus.PAID) {
        paidTotal += Number(row._sum.netPayout ?? 0);
      } else if (row.status === PayoutStatus.PENDING || row.status === PayoutStatus.PROCESSING) {
        pendingTotal += Number(row._sum.netPayout ?? 0);
      }
    }

    return {
      summary: {
        pendingTotal: roundCurrency(pendingTotal),
        paidTotal: roundCurrency(paidTotal),
        commissionTotal: roundCurrency(commissionTotal),
      },
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: Mark payout ledger entries as PAID with a bank/UPI settlement reference
   */
  async adminSettlePayouts(entryIds: string[], settlementRef: string, adminId: string) {
    const firstEntryId = entryIds[0];
    if (!firstEntryId) {
      throw new BadRequestException('Select at least one payout entry to settle.');
    }
    const cleanRef = settlementRef.trim();
    if (!cleanRef) {
      throw new BadRequestException('A settlement reference (UTR / batch ID) is required.');
    }

    const settledAt = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.payoutLedgerEntry.updateMany({
        where: {
          id: { in: entryIds },
          status: { in: [PayoutStatus.PENDING, PayoutStatus.PROCESSING] },
        },
        data: {
          status: PayoutStatus.PAID,
          settlementRef: cleanRef,
          settledAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'PAYOUTS_SETTLED',
          entityType: 'PayoutLedgerEntry',
          entityId: firstEntryId,
          metadata: {
            entryIds,
            settledCount: updated.count,
            settlementRef: cleanRef,
          },
        },
      });

      return updated;
    });

    this.logger.log(
      `[PAYOUTS SETTLED] Admin ${adminId} settled ${result.count} ledger entry(s) with ref ${cleanRef}`,
    );

    return {
      settledCount: result.count,
      settlementRef: cleanRef,
      settledAt,
    };
  }

  /**
   * Admin: List delivery partners' COD floating cash balances
   */
  async adminListCodFloatingCash() {
    const partners = await this.prisma.deliveryPartner.findMany({
      include: {
        user: { select: { id: true, name: true, phone: true } },
        codCashEntries: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
      orderBy: { floatingCashBalance: 'desc' },
    });

    const items = partners.map((p) => {
      const balance = roundCurrency(Number(p.floatingCashBalance));
      const limit = roundCurrency(Number(p.floatingCashLimit));
      return {
        partnerId: p.id,
        name: p.user?.name || 'Delivery Partner',
        phone: p.user?.phone || '',
        vehicleType: p.vehicleType,
        isOnline: p.isOnline,
        floatingCashBalance: balance,
        floatingCashLimit: limit,
        codLimitExceeded: limit > 0 && balance >= limit,
        recentEntries: p.codCashEntries,
      };
    });

    const totalFloatingCash = roundCurrency(
      items.reduce((sum, item) => sum + item.floatingCashBalance, 0),
    );
    const overLimitCount = items.filter((item) => item.codLimitExceeded).length;

    return {
      summary: {
        totalFloatingCash,
        overLimitCount,
        partnerCount: items.length,
      },
      items,
    };
  }

  /**
   * Admin: Record a rider's COD cash deposit (UPI/bank settlement) back to platform
   */
  async recordRiderCodDeposit(params: {
    partnerId: string;
    amount: number;
    reference: string;
    notes?: string;
    adminId: string;
  }) {
    const amount = roundCurrency(Number(params.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Deposit amount must be greater than zero.');
    }
    const cleanRef = params.reference.trim();
    if (!cleanRef) {
      throw new BadRequestException('Payment reference (UTR / receipt number) is required.');
    }

    const partner = await this.prisma.deliveryPartner.findUnique({
      where: { id: params.partnerId },
      select: { id: true, floatingCashBalance: true },
    });

    if (!partner) {
      throw new NotFoundException(`Delivery partner ${params.partnerId} not found`);
    }

    const currentBalance = roundCurrency(Number(partner.floatingCashBalance));
    if (amount > currentBalance) {
      throw new BadRequestException(
        `Deposit amount (₹${amount}) exceeds partner's floating cash balance (₹${currentBalance}).`,
      );
    }

    const nextBalance = roundCurrency(currentBalance - amount);

    return await this.prisma.$transaction(async (tx) => {
      await tx.deliveryPartner.update({
        where: { id: partner.id },
        data: { floatingCashBalance: nextBalance },
      });

      const entry = await tx.deliveryCodLedger.create({
        data: {
          partnerId: partner.id,
          entryType: CodLedgerEntryType.DEPOSITED,
          amount,
          balanceAfter: nextBalance,
          reference: cleanRef,
          notes: params.notes?.trim() || 'COD cash deposited to platform',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: params.adminId,
          action: 'RIDER_COD_DEPOSIT_RECORDED',
          entityType: 'DeliveryPartner',
          entityId: partner.id,
          metadata: {
            amount,
            balanceAfter: nextBalance,
            reference: cleanRef,
          },
        },
      });

      this.logger.log(
        `[COD DEPOSIT] Partner ${partner.id} deposited ₹${amount} (ref: ${cleanRef}). Remaining floating cash: ₹${nextBalance}`,
      );

      return {
        entry,
        floatingCashBalance: nextBalance,
      };
    });
  }
}
