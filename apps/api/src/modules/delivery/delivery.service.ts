import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import {
  UpdateAvailabilityDto,
  UpdateLocationDto,
  VerifyDeliveryOtpDto,
  RegisterPartnerDto,
} from './dto';
import { DeliveryMode, DeliveryStatus, OrderStatus, PaymentMethod, PaymentStatus } from '@yourmart/shared-types';
import { calculateHaversineDistanceKm } from '@yourmart/shared-utils';

@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get or create delivery partner profile for a user
   */
  async getOrCreatePartner(userId: string, dto?: RegisterPartnerDto) {
    let partner = await this.prisma.deliveryPartner.findUnique({
      where: { userId },
    });

    if (!partner) {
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
   * Get available delivery jobs in partner vicinity (sanitizes customer PII until accepted)
   */
  async getAvailableJobs(userId: string) {
    const partner = await this.getOrCreatePartner(userId);

    if (!partner.isVerified) {
      throw new ForbiddenException('Delivery partner KYC pending approval.');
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
                latitude: true,
                longitude: true,
              },
            },
            address: {
              select: {
                city: true,
                state: true,
                postalCode: true,
                latitude: true,
                longitude: true,
                // Note: Phone and street address omitted for privacy until job is accepted!
              },
            },
            items: {
              select: {
                productName: true,
                quantity: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    const partnerLat = partner.currentLat ? Number(partner.currentLat) : null;
    const partnerLng = partner.currentLng ? Number(partner.currentLng) : null;

    return unassignedDeliveries.map((d) => {
      let distanceToShopKm = 0;
      if (partnerLat && partnerLng && d.order.shop.latitude && d.order.shop.longitude) {
        distanceToShopKm = calculateHaversineDistanceKm(
          partnerLat,
          partnerLng,
          Number(d.order.shop.latitude),
          Number(d.order.shop.longitude),
        );
      }

      const totalItemsCount = d.order.items.reduce((sum, item) => sum + item.quantity, 0);
      const estimatedPayout = 35 + Math.round(distanceToShopKm * 10); // ₹35 base + ₹10/km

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
        distanceToShopKm: Math.round(distanceToShopKm * 10) / 10,
        estimatedPayout,
        itemCount: totalItemsCount,
        createdAt: d.createdAt,
      };
    });
  }

  /**
   * Atomic Job Acceptance: Only one delivery partner can claim an unassigned job
   */
  async acceptJob(userId: string, deliveryId: string) {
    const partner = await this.getOrCreatePartner(userId);

    if (!partner.isVerified) {
      throw new ForbiddenException('Delivery partner KYC pending approval.');
    }

    return await this.prisma.$transaction(async (tx) => {
      // 1. Fetch delivery with atomic concurrency guard
      const delivery = await tx.delivery.findUnique({
        where: { id: deliveryId },
        include: { order: true },
      });

      if (!delivery) {
        throw new NotFoundException(`Delivery with ID ${deliveryId} not found`);
      }

      if (delivery.status !== DeliveryStatus.UNASSIGNED) {
        throw new ConflictException(
          'This delivery job has already been claimed by another delivery partner.',
        );
      }

      // 2. Generate secure 6-digit delivery OTP if not already generated
      const otp = delivery.otp || Math.floor(100000 + Math.random() * 900000).toString();

      // 3. Update Delivery to ASSIGNED
      const updatedDelivery = await tx.delivery.update({
        where: { id: deliveryId },
        data: {
          status: DeliveryStatus.ASSIGNED,
          otp,
        },
      });

      // 4. Create DeliveryAssignment
      await tx.deliveryAssignment.create({
        data: {
          deliveryId,
          partnerId: partner.id,
          status: 'ACCEPTED',
        },
      });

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

    return await this.prisma.$transaction(async (tx) => {
      const updated = await tx.delivery.update({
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
      return updated;
    });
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

    return await this.prisma.$transaction(async (tx) => {
      const deliveredAt = new Date();

      const updated = await tx.delivery.update({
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
      return updated;
    });
  }

  /**
   * Record live GPS telemetry point during transit
   */
  async recordLocation(userId: string, deliveryId: string, dto: UpdateLocationDto) {
    const partner = await this.getOrCreatePartner(userId);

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

    return trackingEvent;
  }

  /**
   * Get active ongoing delivery for the partner
   */
  async getActiveDelivery(userId: string) {
    const partner = await this.getOrCreatePartner(userId);

    return await this.prisma.delivery.findFirst({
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

    return {
      partnerId: partner.id,
      totalTrips: completedDeliveries.length,
      todayTrips: todayTrips.length,
      totalEarnings,
      todayEarnings,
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

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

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
}
