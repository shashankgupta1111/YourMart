import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { DeliveryMode, DeliveryStatus, PaymentMethod, UserRole } from '@yourmart/shared-types';
import { PrismaService } from '../../core/database/prisma.service';
import { QUEUE_NAMES, QueueService } from '../../core/queues/queue.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  REALTIME_EVENTS,
  RealtimeService,
} from '../realtime/realtime.service';
import {
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
import { DeliveryService } from './delivery.service';

export const DISPATCH_OFFER_TIMEOUT_MS = 30_000;
const DISPATCH_SEARCH_RADIUS_KM = 15;

export interface DispatchTimeoutJobPayload {
  assignmentId: string;
  deliveryId: string;
}

export interface PendingDeliveryOfferDto {
  assignmentId: string;
  deliveryId: string;
  orderId: string;
  orderNumber: string;
  shop: {
    name: string;
    street: string;
    city: string;
  };
  dropArea: string;
  estimatedPayout: number;
  itemCount: number;
  expiresAt: Date;
  remainingSeconds: number;
}

@Injectable()
export class DeliveryDispatchService implements OnModuleInit {
  private readonly logger = new Logger(DeliveryDispatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveryService: DeliveryService,
    @Optional() private readonly queueService?: QueueService,
    @Optional() private readonly realtimeService?: RealtimeService,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
  ) {}

  onModuleInit(): void {
    this.queueService?.registerProcessor<DispatchTimeoutJobPayload>(
      QUEUE_NAMES.DELIVERY_DISPATCH,
      async (job) => {
        await this.handleOfferTimeout(job.payload.assignmentId);
      },
    );
  }

  /**
   * Proximity-based auto-dispatch: finds the nearest eligible online partner not yet tried,
   * creates a timed OFFERED assignment, emits realtime + push alert, and schedules timeout cascade.
   */
  async dispatchNextPartner(
    deliveryId: string,
    offerTimeoutMs = DISPATCH_OFFER_TIMEOUT_MS,
  ) {
    const autoDispatchEnabled = await this.featureFlagsService?.isEnabled(
      FEATURE_FLAG_KEYS.AUTO_DISPATCH_ENABLED,
    );
    if (autoDispatchEnabled === false) {
      this.logger.log(
        `[AUTO-DISPATCH SKIPPED] Feature flag auto_dispatch_enabled is disabled; leaving delivery ${deliveryId} UNASSIGNED.`,
      );
      return { dispatched: false, reason: 'AUTO_DISPATCH_DISABLED' };
    }

    const delivery = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: {
        order: {
          include: {
            shop: true,
            address: true,
            items: { select: { quantity: true } },
          },
        },
        assignments: {
          select: { partnerId: true, status: true },
        },
      },
    });

    if (!delivery) {
      throw new NotFoundException(`Delivery ${deliveryId} not found`);
    }

    if (
      delivery.mode !== DeliveryMode.YOURMART_MANAGED ||
      (delivery.status !== DeliveryStatus.UNASSIGNED &&
        delivery.status !== DeliveryStatus.OFFERED)
    ) {
      return { dispatched: false, reason: `Delivery status is ${delivery.status}` };
    }

    const triedPartnerIds = new Set(delivery.assignments.map((a) => a.partnerId));
    const shopLat = Number(delivery.order.shop.latitude);
    const shopLng = Number(delivery.order.shop.longitude);

    const nearbyPartners = await this.deliveryService.findNearbyOnlinePartners(
      shopLat,
      shopLng,
      DISPATCH_SEARCH_RADIUS_KM,
      20,
    );

    const candidateIds = nearbyPartners
      .filter((p) => !triedPartnerIds.has(p.id))
      .map((p) => p.id);

    if (candidateIds.length === 0) {
      if (delivery.status !== DeliveryStatus.UNASSIGNED) {
        await this.prisma.delivery.update({
          where: { id: deliveryId },
          data: { status: DeliveryStatus.UNASSIGNED },
        });
      }
      this.logger.log(
        `[AUTO-DISPATCH] No untried nearby partners for delivery ${deliveryId}; left UNASSIGNED in open pool.`,
      );
      return { dispatched: false, reason: 'NO_ELIGIBLE_PARTNERS' };
    }

    // Filter out partners currently on an active trip or over COD floating cash limit
    const isCod = delivery.order.paymentMethod === PaymentMethod.CASH_ON_DELIVERY;
    const codLimitEnabled =
      (await this.featureFlagsService?.isEnabled(
        FEATURE_FLAG_KEYS.COD_FLOATING_CASH_LIMIT_ENABLED,
      )) !== false;
    const [busyAssignments, partnerRecords] = await Promise.all([
      this.prisma.deliveryAssignment.findMany({
        where: {
          partnerId: { in: candidateIds },
          status: 'ACCEPTED',
          delivery: {
            status: { in: [DeliveryStatus.ASSIGNED, DeliveryStatus.PICKED_UP, DeliveryStatus.ARRIVED] },
          },
        },
        select: { partnerId: true },
      }),
      this.prisma.deliveryPartner.findMany({
        where: { id: { in: candidateIds } },
        select: { id: true, floatingCashBalance: true, floatingCashLimit: true },
      }),
    ]);

    const busySet = new Set(busyAssignments.map((b) => b.partnerId));
    const cashLimitMap = new Map(
      partnerRecords.map((p) => [
        p.id,
        {
          balance: Number(p.floatingCashBalance),
          limit: Number(p.floatingCashLimit),
        },
      ]),
    );

    const selected = nearbyPartners.find((p) => {
      if (triedPartnerIds.has(p.id) || busySet.has(p.id)) {
        return false;
      }
      if (isCod && codLimitEnabled) {
        const cash = cashLimitMap.get(p.id);
        if (cash && cash.limit > 0 && cash.balance >= cash.limit) {
          return false;
        }
      }
      return true;
    });

    if (!selected) {
      if (delivery.status !== DeliveryStatus.UNASSIGNED) {
        await this.prisma.delivery.update({
          where: { id: deliveryId },
          data: { status: DeliveryStatus.UNASSIGNED },
        });
      }
      return { dispatched: false, reason: 'ALL_CANDIDATES_BUSY_OR_OVER_COD_LIMIT' };
    }

    const expiresAt = new Date(Date.now() + offerTimeoutMs);
    const assignment = await this.prisma.$transaction(async (tx) => {
      await tx.delivery.update({
        where: { id: deliveryId },
        data: { status: DeliveryStatus.OFFERED },
      });

      return await tx.deliveryAssignment.create({
        data: {
          deliveryId,
          partnerId: selected.id,
          status: 'OFFERED',
          expiresAt,
        },
      });
    });

    const itemCount = delivery.order.items.reduce((sum, item) => sum + item.quantity, 0);
    const estimatedPayout = 35 + Math.round(selected.distanceKm * 10);
    const dropArea = `${delivery.order.address.city}, ${delivery.order.address.postalCode}`;

    await this.realtimeService?.emitToRooms(
      [`user:${selected.userId}`],
      REALTIME_EVENTS.DELIVERY_OFFER_RECEIVED,
      {
        assignmentId: assignment.id,
        deliveryId,
        orderId: delivery.orderId,
        orderNumber: delivery.order.orderNumber,
        shopName: delivery.order.shop.name,
        shopStreet: delivery.order.shop.street,
        dropArea,
        distanceToShopKm: selected.distanceKm,
        estimatedPayout,
        itemCount,
        expiresAt: expiresAt.toISOString(),
      },
    );

    await this.notificationsService?.createAndSend({
      userId: selected.userId,
      accountType: UserRole.DELIVERY_PARTNER,
      title: `New Delivery Offer · ₹${estimatedPayout}`,
      body: `Pickup from ${delivery.order.shop.name} (${selected.distanceKm.toFixed(1)} km away). Accept within ${Math.round(offerTimeoutMs / 1000)}s.`,
      type: 'DELIVERY_OFFER',
      data: {
        assignmentId: assignment.id,
        deliveryId,
        orderId: delivery.orderId,
        expiresAt: expiresAt.toISOString(),
      },
    });

    await this.queueService?.enqueue<DispatchTimeoutJobPayload>(
      QUEUE_NAMES.DELIVERY_DISPATCH,
      `dispatch-timeout:${assignment.id}`,
      { assignmentId: assignment.id, deliveryId },
      { delayMs: offerTimeoutMs, maxAttempts: 1 },
    );

    this.logger.log(
      `[AUTO-DISPATCH] Offered delivery ${deliveryId} to partner ${selected.id} (${selected.distanceKm} km away), expires at ${expiresAt.toISOString()}`,
    );

    return {
      dispatched: true,
      assignmentId: assignment.id,
      partnerId: selected.id,
      expiresAt,
    };
  }

  /**
   * Called by QueueService when a timed offer expires without response; cascades to next rider.
   */
  async handleOfferTimeout(assignmentId: string) {
    const assignment = await this.prisma.deliveryAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        partner: { select: { userId: true } },
        delivery: { select: { id: true, status: true } },
      },
    });

    if (!assignment || assignment.status !== 'OFFERED') {
      return { cascaded: false, reason: 'ALREADY_HANDLED' };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.deliveryAssignment.update({
        where: { id: assignmentId },
        data: {
          status: 'EXPIRED',
          respondedAt: new Date(),
          rejectionReason: 'Offer timed out',
        },
      });

      if (assignment.delivery.status === DeliveryStatus.OFFERED) {
        await tx.delivery.update({
          where: { id: assignment.deliveryId },
          data: { status: DeliveryStatus.UNASSIGNED },
        });
      }
    });

    await this.realtimeService?.emitToRooms(
      [`user:${assignment.partner.userId}`],
      REALTIME_EVENTS.DELIVERY_OFFER_EXPIRED,
      {
        assignmentId,
        deliveryId: assignment.deliveryId,
      },
    );

    this.logger.log(
      `[AUTO-DISPATCH TIMEOUT] Offer ${assignmentId} expired for delivery ${assignment.deliveryId}; cascading to next partner.`,
    );

    return await this.dispatchNextPartner(assignment.deliveryId);
  }

  /**
   * Rider explicitly declines an offered delivery -> immediately cascades to next nearest rider.
   */
  async rejectOffer(userId: string, deliveryId: string, reason?: string) {
    const partner = await this.deliveryService.getOrCreatePartner(userId);

    const offer = await this.prisma.deliveryAssignment.findFirst({
      where: {
        deliveryId,
        partnerId: partner.id,
        status: 'OFFERED',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!offer) {
      throw new NotFoundException('No active delivery offer found for this job.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.deliveryAssignment.update({
        where: { id: offer.id },
        data: {
          status: 'REJECTED',
          respondedAt: new Date(),
          rejectionReason: reason || 'Declined by delivery partner',
        },
      });

      await tx.delivery.updateMany({
        where: { id: deliveryId, status: DeliveryStatus.OFFERED },
        data: { status: DeliveryStatus.UNASSIGNED },
      });
    });

    this.logger.log(
      `[OFFER REJECTED] Partner ${partner.id} declined delivery ${deliveryId}; cascading dispatch.`,
    );

    const cascade = await this.dispatchNextPartner(deliveryId);
    return { rejected: true, deliveryId, cascade };
  }

  /**
   * List active non-expired timed offers assigned to the current rider.
   */
  async getPendingOffers(userId: string): Promise<PendingDeliveryOfferDto[]> {
    const partner = await this.deliveryService.getOrCreatePartner(userId);
    const now = new Date();

    const offers = await this.prisma.deliveryAssignment.findMany({
      where: {
        partnerId: partner.id,
        status: 'OFFERED',
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        delivery: { status: DeliveryStatus.OFFERED },
      },
      include: {
        delivery: {
          include: {
            order: {
              include: {
                shop: { select: { name: true, street: true, city: true } },
                address: { select: { city: true, postalCode: true } },
                items: { select: { quantity: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return offers.map((offer) => {
      const expiresAt = offer.expiresAt ?? new Date(offer.createdAt.getTime() + DISPATCH_OFFER_TIMEOUT_MS);
      const remainingSeconds = Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000));
      const itemCount = offer.delivery.order.items.reduce((sum, i) => sum + i.quantity, 0);
      return {
        assignmentId: offer.id,
        deliveryId: offer.deliveryId,
        orderId: offer.delivery.orderId,
        orderNumber: offer.delivery.order.orderNumber,
        shop: {
          name: offer.delivery.order.shop.name,
          street: offer.delivery.order.shop.street,
          city: offer.delivery.order.shop.city,
        },
        dropArea: `${offer.delivery.order.address.city}, ${offer.delivery.order.address.postalCode}`,
        estimatedPayout: 40,
        itemCount,
        expiresAt,
        remainingSeconds,
      };
    });
  }
}
