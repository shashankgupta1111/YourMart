import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
import { PayoutsService } from '../payouts/payouts.service';
import {
  UpdateAvailabilityDto,
  UpdateLocationDto,
  VerifyDeliveryOtpDto,
  RegisterPartnerDto,
} from './dto';
import {
  DeliveryMode,
  DeliveryStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '@yourmart/shared-types';

const DEFAULT_DISPATCH_RADIUS_KM = 15;
const AVERAGE_URBAN_SPEED_KMH = 20;

export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(6371 * c * 100) / 100;
}

export function estimateDeliveryEtaMinutes(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    return 1;
  }
  const travelMinutes = (distanceKm / AVERAGE_URBAN_SPEED_KMH) * 60;
  return Math.max(1, Math.round(travelMinutes + 2));
}

function generateDeliveryOtp(): string {
  return String(randomInt(100000, 1000000));
}

function omitDeliveryOtp<T extends { otp?: string | null }>(
  delivery: T | null,
): Omit<T, 'otp'> | null {
  if (!delivery) return null;
  const { otp: _omitted, ...safe } = delivery;
  return safe;
}

export interface AvailableDeliveryJob {
  deliveryId: string;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  shop: {
    name: string;
    street: string;
    city: string;
  };
  dropArea: string;
  distanceToShopKm: number;
  estimatedPayout: number;
  itemCount: number;
  createdAt: Date;
}

interface AvailableJobSpatialRow {
  deliveryId: string;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  shopName: string;
  shopStreet: string;
  shopCity: string;
  dropCity: string;
  dropPostalCode: string;
  distanceToShopKm: number;
  itemCount: number;
  createdAt: Date;
}

export interface NearbyOnlinePartner {
  id: string;
  userId: string;
  vehicleType: string | null;
  currentLat: number;
  currentLng: number;
  distanceKm: number;
}

@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtimeService?: RealtimeService,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
    @Optional() private readonly payoutsService?: PayoutsService,
  ) {}

  /**
   * Get or create delivery partner profile for a user
   */
  async getOrCreatePartner(userId: string, dto?: RegisterPartnerDto) {
    let partner = await this.prisma.deliveryPartner.findUnique({
      where: { userId },
    });

    if (!partner) {
      await this.featureFlagsService?.assertEnabled(
        FEATURE_FLAG_KEYS.DELIVERY_PARTNER_REGISTRATION_ENABLED,
        'New delivery partner registration is currently paused by administration.',
      );
      partner = await this.prisma.deliveryPartner.create({
        data: {
          userId,
          vehicleType: dto?.vehicleType || 'BIKE',
          isOnline: false,
          isVerified: false,
        },
      });
      this.logger.log(`[PARTNER REGISTERED] Created delivery partner profile for user ${userId}`);
    }

    return partner;
  }

  /**
   * Toggle driver online availability and update GPS coordinates
   */
  async updateAvailability(userId: string, dto: UpdateAvailabilityDto) {
    const partner = await this.getOrCreatePartner(userId);

    if (!partner.isVerified) {
      throw new ForbiddenException('Delivery partner account has not been approved by administration.');
    }

    const updated = await this.prisma.deliveryPartner.update({
      where: { id: partner.id },
      data: {
        isOnline: dto.isOnline,
        ...(dto.latitude !== undefined && { currentLat: dto.latitude }),
        ...(dto.longitude !== undefined && { currentLng: dto.longitude }),
        lastLocationAt: new Date(),
      },
    });

    this.logger.log(`[AVAILABILITY] Partner ${partner.id} set online: ${dto.isOnline}`);
    return updated;
  }

  /**
   * Get available delivery jobs in partner vicinity (sanitizes customer PII until accepted).
   * Uses PostGIS ST_DWithin + ST_Distance when partner coordinates are available.
   */
  async getAvailableJobs(
    userId: string,
    radiusKm = DEFAULT_DISPATCH_RADIUS_KM,
    limit = 20,
  ): Promise<AvailableDeliveryJob[]> {
    const partner = await this.getOrCreatePartner(userId);

    if (!partner.isVerified) {
      throw new ForbiddenException('Delivery partner KYC pending approval.');
    }

    const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
    const partnerLat = partner.currentLat !== null && partner.currentLat !== undefined
      ? Number(partner.currentLat)
      : null;
    const partnerLng = partner.currentLng !== null && partner.currentLng !== undefined
      ? Number(partner.currentLng)
      : null;

    if (
      partnerLat !== null &&
      partnerLng !== null &&
      Number.isFinite(partnerLat) &&
      Number.isFinite(partnerLng)
    ) {
      const radiusMeters = (Number(radiusKm) || DEFAULT_DISPATCH_RADIUS_KM) * 1000;
      const rows = await this.prisma.$queryRaw<AvailableJobSpatialRow[]>(Prisma.sql`
        SELECT
          d.id AS "deliveryId",
          d.order_id AS "orderId",
          o.order_number AS "orderNumber",
          o.status::text AS "orderStatus",
          s.name AS "shopName",
          s.street AS "shopStreet",
          s.city AS "shopCity",
          a.city AS "dropCity",
          a.postal_code AS "dropPostalCode",
          ROUND(
            (
              ST_Distance(
                s.location,
                ST_SetSRID(ST_MakePoint(${partnerLng}::double precision, ${partnerLat}::double precision), 4326)::geography
              ) / 1000.0
            )::numeric,
            1
          )::double precision AS "distanceToShopKm",
          COALESCE(SUM(oi.quantity), 0)::int AS "itemCount",
          d.created_at AS "createdAt"
        FROM deliveries d
        INNER JOIN orders o ON o.id = d.order_id
        INNER JOIN shops s ON s.id = o.shop_id
        INNER JOIN addresses a ON a.id = o.address_id
        LEFT JOIN order_items oi ON oi.order_id = o.id
        WHERE d.status = 'UNASSIGNED'::"DeliveryStatus"
          AND o.status IN ('ACCEPTED'::"OrderStatus", 'PREPARING'::"OrderStatus", 'READY_FOR_PICKUP'::"OrderStatus")
          AND s.location IS NOT NULL
          AND ST_DWithin(
            s.location,
            ST_SetSRID(ST_MakePoint(${partnerLng}::double precision, ${partnerLat}::double precision), 4326)::geography,
            ${radiusMeters}::double precision
          )
        GROUP BY
          d.id,
          d.order_id,
          o.order_number,
          o.status,
          s.name,
          s.street,
          s.city,
          a.city,
          a.postal_code,
          s.location,
          d.created_at
        ORDER BY "distanceToShopKm" ASC, d.created_at DESC
        LIMIT ${safeLimit}
      `);

      return rows.map((row) => {
        const distanceToShopKm = Number(row.distanceToShopKm);
        const estimatedPayout = 35 + Math.round(distanceToShopKm * 10); // ₹35 base + ₹10/km
        return {
          deliveryId: row.deliveryId,
          orderId: row.orderId,
          orderNumber: row.orderNumber,
          orderStatus: row.orderStatus,
          shop: {
            name: row.shopName,
            street: row.shopStreet,
            city: row.shopCity,
          },
          dropArea: `${row.dropCity}, ${row.dropPostalCode}`,
          distanceToShopKm,
          estimatedPayout,
          itemCount: Number(row.itemCount),
          createdAt: row.createdAt,
        };
      });
    }

    const unassignedDeliveries = await this.prisma.delivery.findMany({
      where: {
        status: DeliveryStatus.UNASSIGNED,
        order: {
          status: {
            in: [OrderStatus.ACCEPTED, OrderStatus.PREPARING, OrderStatus.READY_FOR_PICKUP],
          },
        },
      },
      include: {
        order: {
          include: {
            shop: {
              select: {
                id: true,
                name: true,
                street: true,
                city: true,
              },
            },
            address: {
              select: {
                city: true,
                postalCode: true,
                // Note: Phone and street address omitted for privacy until job is accepted!
              },
            },
            items: {
              select: {
                quantity: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    return unassignedDeliveries.map((d) => {
      const totalItemsCount = d.order.items.reduce((sum, item) => sum + item.quantity, 0);
      return {
        deliveryId: d.id,
        orderId: d.orderId,
        orderNumber: d.order.orderNumber,
        orderStatus: d.order.status,
        shop: {
          name: d.order.shop.name,
          street: d.order.shop.street,
          city: d.order.shop.city,
        },
        dropArea: `${d.order.address.city}, ${d.order.address.postalCode}`,
        distanceToShopKm: 0,
        estimatedPayout: 35,
        itemCount: totalItemsCount,
        createdAt: d.createdAt,
      };
    });
  }

  /**
   * Find verified online delivery partners within a radius of a pickup shop using PostGIS ST_DWithin.
   */
  async findNearbyOnlinePartners(
    lat: number,
    lng: number,
    radiusKm = 10,
    limit = 20,
  ): Promise<NearbyOnlinePartner[]> {
    const safeRadiusMeters = (Number(radiusKm) || 10) * 1000;
    const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));

    return await this.prisma.$queryRaw<NearbyOnlinePartner[]>(Prisma.sql`
      SELECT
        dp.id,
        dp.user_id AS "userId",
        dp.vehicle_type AS "vehicleType",
        dp.current_lat::double precision AS "currentLat",
        dp.current_lng::double precision AS "currentLng",
        ROUND(
          (
            ST_Distance(
              dp.location,
              ST_SetSRID(ST_MakePoint(${lng}::double precision, ${lat}::double precision), 4326)::geography
            ) / 1000.0
          )::numeric,
          2
        )::double precision AS "distanceKm"
      FROM delivery_partners dp
      WHERE dp.is_online = true
        AND dp.is_verified = true
        AND dp.location IS NOT NULL
        AND ST_DWithin(
          dp.location,
          ST_SetSRID(ST_MakePoint(${lng}::double precision, ${lat}::double precision), 4326)::geography,
          ${safeRadiusMeters}::double precision
        )
      ORDER BY "distanceKm" ASC, dp.last_location_at DESC NULLS LAST
      LIMIT ${safeLimit}
    `);
  }

  /**
   * Atomic Job Acceptance: Only one delivery partner can claim an unassigned job
   */
  async acceptJob(userId: string, deliveryId: string) {
    const partner = await this.getOrCreatePartner(userId);

    if (!partner.isVerified) {
      throw new ForbiddenException('Delivery partner KYC pending approval.');
    }

    const accepted = await this.prisma.$transaction(async (tx) => {
      // 1. Fetch delivery with atomic concurrency guard
      const delivery = await tx.delivery.findUnique({
        where: { id: deliveryId },
        include: {
          order: true,
          assignments: {
            where: { partnerId: partner.id, status: 'OFFERED' },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });

      if (!delivery) {
        throw new NotFoundException(`Delivery with ID ${deliveryId} not found`);
      }

      const activeOffer = delivery.assignments?.[0] ?? null;
      const isOfferedToThisPartner =
        delivery.status === DeliveryStatus.OFFERED &&
        activeOffer !== null &&
        (!activeOffer.expiresAt || activeOffer.expiresAt > new Date());

      if (delivery.status !== DeliveryStatus.UNASSIGNED && !isOfferedToThisPartner) {
        throw new ConflictException(
          'This delivery job has already been claimed by another delivery partner.',
        );
      }

      // 2. Generate secure 6-digit delivery OTP if not already generated
      const otp = delivery.otp || generateDeliveryOtp();

      // 3. Update Delivery to ASSIGNED
      await tx.delivery.update({
        where: { id: deliveryId },
        data: {
          status: DeliveryStatus.ASSIGNED,
          otp,
        },
      });

      // 4. Promote OFFERED assignment or create new ACCEPTED DeliveryAssignment
      if (isOfferedToThisPartner && activeOffer) {
        await tx.deliveryAssignment.update({
          where: { id: activeOffer.id },
          data: {
            status: 'ACCEPTED',
            respondedAt: new Date(),
          },
        });
      } else {
        await tx.deliveryAssignment.create({
          data: {
            deliveryId,
            partnerId: partner.id,
            status: 'ACCEPTED',
            respondedAt: new Date(),
          },
        });
      }

      // 5. Update Order status to ASSIGNED
      await tx.order.update({
        where: { id: delivery.orderId },
        data: { status: OrderStatus.ASSIGNED },
      });

      // 6. Record status history
      await tx.orderStatusHistory.create({
        data: {
          orderId: delivery.orderId,
          status: OrderStatus.ASSIGNED,
          actor: 'DELIVERY_PARTNER',
          reason: `Driver ${partner.id} accepted delivery job`,
        },
      });

      this.logger.log(`[JOB ACCEPTED] Driver ${partner.id} claimed delivery ${deliveryId} for order ${delivery.order.orderNumber}`);

      // 7. Return complete fulfillment payload now including customer address & contact details
      return await tx.delivery.findUnique({
        where: { id: deliveryId },
        include: {
          order: {
            include: {
              shop: true,
              address: true,
              items: true,
              user: { select: { name: true, phone: true } },
            },
          },
        },
      });
    });

    if (accepted?.order) {
      await this.dispatchDeliveryOrderEvent({
        deliveryId,
        orderId: accepted.orderId,
        orderNumber: accepted.order.orderNumber,
        shopId: accepted.order.shopId,
        userId: accepted.order.userId,
        status: OrderStatus.ASSIGNED,
        title: `Driver assigned for order #${accepted.order.orderNumber}`,
        body: 'A delivery partner has accepted your order and is heading to the shop.',
        type: 'DELIVERY_ASSIGNED',
      });
    }

    return omitDeliveryOtp(accepted);
  }

  /**
   * Driver marks package collected from the shop
   */
  async markPickedUp(userId: string, deliveryId: string) {
    const partner = await this.getOrCreatePartner(userId);

    const delivery = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: {
        order: true,
        assignments: { where: { partnerId: partner.id, status: 'ACCEPTED' } },
      },
    });

    if (!delivery || delivery.assignments.length === 0) {
      throw new ForbiddenException('You are not assigned to this delivery.');
    }

    if (delivery.status !== DeliveryStatus.ASSIGNED) {
      throw new BadRequestException(`Cannot pick up order in status ${delivery.status}`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedDelivery = await tx.delivery.update({
        where: { id: deliveryId },
        data: {
          status: DeliveryStatus.PICKED_UP,
          pickedUpAt: new Date(),
        },
      });

      await tx.order.update({
        where: { id: delivery.orderId },
        data: { status: OrderStatus.OUT_FOR_DELIVERY },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: delivery.orderId,
          status: OrderStatus.OUT_FOR_DELIVERY,
          actor: 'DELIVERY_PARTNER',
          reason: 'Order picked up from shop and out for delivery',
        },
      });

      this.logger.log(`[ORDER PICKED UP] Delivery ${deliveryId} out for delivery`);
      return updatedDelivery;
    });

    if (delivery.order) {
      await this.dispatchDeliveryOrderEvent({
        deliveryId,
        orderId: delivery.orderId,
        orderNumber: delivery.order.orderNumber,
        shopId: delivery.order.shopId,
        userId: delivery.order.userId,
        status: OrderStatus.OUT_FOR_DELIVERY,
        title: `Order #${delivery.order.orderNumber} is out for delivery`,
        body: 'Your order has been picked up and is on its way to you.',
        type: 'ORDER_OUT_FOR_DELIVERY',
      });
    }

    return updated;
  }

  /**
   * Driver completes delivery verified with customer OTP PIN
   */
  async markDelivered(userId: string, deliveryId: string, dto: VerifyDeliveryOtpDto) {
    const partner = await this.getOrCreatePartner(userId);

    const delivery = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: {
        order: true,
        assignments: { where: { partnerId: partner.id, status: 'ACCEPTED' } },
      },
    });

    if (!delivery || delivery.assignments.length === 0) {
      throw new ForbiddenException('You are not assigned to this delivery.');
    }

    if (delivery.otp !== dto.otp) {
      throw new BadRequestException('Invalid delivery OTP. Please verify the 6-digit code with the customer.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const deliveredAt = new Date();

      const updatedDelivery = await tx.delivery.update({
        where: { id: deliveryId },
        data: {
          status: DeliveryStatus.DELIVERED,
          deliveredAt,
        },
      });

      const isCod = delivery.order.paymentMethod === PaymentMethod.CASH_ON_DELIVERY;

      await tx.order.update({
        where: { id: delivery.orderId },
        data: {
          status: OrderStatus.DELIVERED,
          ...(isCod && { paymentStatus: PaymentStatus.COMPLETED }),
        },
      });

      if (isCod) {
        await tx.payment.create({
          data: {
            orderId: delivery.orderId,
            provider: 'COD',
            amount: delivery.order.totalAmount,
            status: PaymentStatus.COMPLETED,
          },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: delivery.orderId,
          status: OrderStatus.DELIVERED,
          actor: 'DELIVERY_PARTNER',
          reason: `Delivery verified and completed with customer OTP PIN (COD Collected: ${isCod})`,
        },
      });

      this.logger.log(`[DELIVERED] Order ${delivery.order.orderNumber} delivered successfully by partner ${partner.id}`);
      return updatedDelivery;
    });

    if (delivery.order) {
      if (this.payoutsService) {
        try {
          await this.payoutsService.recordDeliverySettlementEntries(
            delivery.orderId,
            partner.id,
          );
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `Failed to record payout/COD ledger for order ${delivery.orderId}: ${message}`,
          );
        }
      }

      await this.dispatchDeliveryOrderEvent({
        deliveryId,
        orderId: delivery.orderId,
        orderNumber: delivery.order.orderNumber,
        shopId: delivery.order.shopId,
        userId: delivery.order.userId,
        status: OrderStatus.DELIVERED,
        title: `Order #${delivery.order.orderNumber} delivered`,
        body: 'Your order has been delivered. Thank you for shopping with YourMart!',
        type: 'ORDER_DELIVERED',
      });
    }

    return updated;
  }

  /**
   * Record live GPS telemetry point during transit
   */
  async recordLocation(userId: string, deliveryId: string, dto: UpdateLocationDto) {
    const partner = await this.getOrCreatePartner(userId);

    const assignment = await this.prisma.deliveryAssignment.findFirst({
      where: {
        deliveryId,
        partnerId: partner.id,
        status: 'ACCEPTED',
      },
      select: { id: true },
    });
    if (!assignment) {
      throw new ForbiddenException('You are not assigned to this delivery.');
    }

    const trackingEvent = await this.prisma.deliveryTrackingEvent.create({
      data: {
        deliveryId,
        latitude: dto.latitude,
        longitude: dto.longitude,
        heading: dto.heading,
      },
    });

    await this.prisma.deliveryPartner.update({
      where: { id: partner.id },
      data: {
        currentLat: dto.latitude,
        currentLng: dto.longitude,
        lastLocationAt: new Date(),
      },
    });

    let distanceRemainingKm: number | null = null;
    let etaMinutes: number | null = null;

    const deliveryRef = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      select: {
        orderId: true,
        status: true,
        order: {
          select: {
            shop: { select: { latitude: true, longitude: true } },
            address: { select: { latitude: true, longitude: true } },
          },
        },
      },
    });

    if (deliveryRef?.order) {
      const target =
        deliveryRef.status === DeliveryStatus.PICKED_UP ||
        deliveryRef.status === DeliveryStatus.ARRIVED
          ? deliveryRef.order.address
          : deliveryRef.order.shop;
      const targetLat = target?.latitude !== undefined ? Number(target.latitude) : NaN;
      const targetLng = target?.longitude !== undefined ? Number(target.longitude) : NaN;
      if (Number.isFinite(targetLat) && Number.isFinite(targetLng)) {
        distanceRemainingKm = calculateHaversineKm(
          dto.latitude,
          dto.longitude,
          targetLat,
          targetLng,
        );
        etaMinutes = estimateDeliveryEtaMinutes(distanceRemainingKm);
      }
    }

    if (this.realtimeService) {
      try {
        await this.realtimeService.emitDeliveryLocationUpdated({
          deliveryId,
          orderId: deliveryRef?.orderId,
          partnerId: partner.id,
          latitude: dto.latitude,
          longitude: dto.longitude,
          heading: dto.heading ?? null,
          distanceRemainingKm,
          etaMinutes,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Failed to emit delivery:location_updated for delivery ${deliveryId}: ${message}`,
        );
      }
    }

    return {
      ...trackingEvent,
      distanceRemainingKm,
      etaMinutes,
    };
  }

  /**
   * Get active ongoing delivery for the partner
   */
  async getActiveDelivery(userId: string) {
    const partner = await this.getOrCreatePartner(userId);

    const activeDelivery = await this.prisma.delivery.findFirst({
      where: {
        assignments: {
          some: {
            partnerId: partner.id,
            status: 'ACCEPTED',
          },
        },
        status: {
          in: [DeliveryStatus.ASSIGNED, DeliveryStatus.PICKED_UP],
        },
      },
      include: {
        order: {
          include: {
            shop: true,
            address: true,
            items: true,
            user: { select: { name: true, phone: true } },
          },
        },
      },
    });

    return omitDeliveryOtp(activeDelivery);
  }

  /**
   * Get driver earnings summary (daily, weekly, total)
   */
  async getEarnings(userId: string) {
    const partner = await this.getOrCreatePartner(userId);

    const completedDeliveries = await this.prisma.delivery.findMany({
      where: {
        assignments: {
          some: {
            partnerId: partner.id,
            status: 'ACCEPTED',
          },
        },
        status: DeliveryStatus.DELIVERED,
      },
      orderBy: { deliveredAt: 'desc' },
    });

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const todayTrips = completedDeliveries.filter(
      (d) => d.deliveredAt && d.deliveredAt >= startOfToday,
    );

    const basePayoutPerTrip = 40;
    const totalEarnings = completedDeliveries.length * basePayoutPerTrip;
    const todayEarnings = todayTrips.length * basePayoutPerTrip;
    const floatingCashBalance = Number(partner.floatingCashBalance ?? 0);
    const floatingCashLimit = Number(partner.floatingCashLimit ?? 2500);

    return {
      partnerId: partner.id,
      totalTrips: completedDeliveries.length,
      todayTrips: todayTrips.length,
      totalEarnings,
      todayEarnings,
      floatingCashBalance,
      floatingCashLimit,
      codLimitExceeded: floatingCashLimit > 0 && floatingCashBalance >= floatingCashLimit,
      recentTrips: completedDeliveries.slice(0, 10),
    };
  }

  /**
   * Helper to initialize Delivery record for an order when created
   */
  async createDeliveryForOrder(orderId: string, mode = DeliveryMode.YOURMART_MANAGED) {
    const existing = await this.prisma.delivery.findUnique({
      where: { orderId },
    });

    if (existing) {
      return existing;
    }

    const otp = generateDeliveryOtp();

    return await this.prisma.delivery.create({
      data: {
        orderId,
        mode,
        status: DeliveryStatus.UNASSIGNED,
        otp,
      },
    });
  }

  /**
   * Admin: Approve delivery partner KYC
   */
  async approvePartner(partnerId: string) {
    const partner = await this.prisma.deliveryPartner.findUnique({
      where: { id: partnerId },
    });

    if (!partner) {
      throw new NotFoundException(`Delivery partner ${partnerId} not found`);
    }

    return await this.prisma.deliveryPartner.update({
      where: { id: partnerId },
      data: { isVerified: true },
    });
  }

  /**
   * Admin: List delivery partners
   */
  async listPartners() {
    return await this.prisma.deliveryPartner.findMany({
      include: {
        user: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { id: 'desc' },
    });
  }

  private async dispatchDeliveryOrderEvent(params: {
    deliveryId: string;
    orderId: string;
    orderNumber: string;
    shopId: string;
    userId: string;
    status: OrderStatus;
    title: string;
    body: string;
    type: string;
  }): Promise<void> {
    try {
      await this.realtimeService?.emitOrderStatusChanged({
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        shopId: params.shopId,
        userId: params.userId,
        deliveryId: params.deliveryId,
        status: params.status,
        actor: 'DELIVERY_PARTNER',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Failed to emit realtime delivery status for order ${params.orderId}: ${message}`,
      );
    }

    try {
      await this.notificationsService?.createAndSend({
        userId: params.userId,
        accountType: UserRole.CUSTOMER,
        title: params.title,
        body: params.body,
        type: params.type,
        data: {
          orderId: params.orderId,
          orderNumber: params.orderNumber,
          deliveryId: params.deliveryId,
          status: params.status,
          route: `yourmart://customer/orders/${params.orderId}`,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Failed to send delivery notification for order ${params.orderId}: ${message}`,
      );
    }
  }
}
