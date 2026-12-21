import { PaymentMethod, PayoutRecipientType, PayoutStatus } from '@prisma/client';
import { PayoutsService } from '../payouts.service';
import { calculateHaversineKm, estimateDeliveryEtaMinutes } from '../../delivery/delivery.service';
import { DeliveryDispatchService } from '../../delivery/delivery-dispatch.service';
import { DeliveryMode, DeliveryStatus } from '@yourmart/shared-types';

describe('Phase 1 Parity — PayoutsService, Auto-Dispatch & ETA Helpers', () => {
  describe('ETA & Haversine helpers', () => {
    it('computes accurate urban ETA minutes and distance', () => {
      const dist = calculateHaversineKm(12.9716, 77.5946, 12.9816, 77.6046);
      expect(dist).toBeGreaterThan(1.0);
      expect(dist).toBeLessThan(2.0);
      expect(estimateDeliveryEtaMinutes(dist)).toBeGreaterThanOrEqual(5);
      expect(estimateDeliveryEtaMinutes(0)).toBe(1);
    });
  });

  describe('PayoutsService', () => {
    it('records idempotent vendor & rider payouts and increments COD floating cash on delivery', async () => {
      const tx = {
        payoutLedgerEntry: {
          upsert: jest.fn().mockImplementation(async (args: { create: Record<string, unknown> }) => ({
            id: `entry-${String(args.create.recipientType)}`,
            ...args.create,
          })),
        },
        deliveryCodLedger: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => ({
            id: 'cod-1',
            ...args.data,
          })),
        },
        deliveryPartner: {
          findUnique: jest.fn().mockResolvedValue({ floatingCashBalance: 500 }),
          update: jest.fn().mockResolvedValue({}),
        },
      };

      const prisma = {
        order: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'order-1',
            orderNumber: 'YM-2026-1001',
            subtotal: 400,
            packagingFee: 10,
            deliveryFee: 30,
            totalAmount: 460,
            paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
            shop: {
              vendor: { id: 'vendor-1', commissionRatePercent: 10 },
            },
          }),
        },
        $transaction: jest.fn().mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
      };

      const service = new PayoutsService(prisma as never);
      const result = await service.recordDeliverySettlementEntries('order-1', 'partner-1');

      expect(tx.payoutLedgerEntry.upsert).toHaveBeenCalledTimes(2);
      expect(result.vendorEntry.recipientType).toBe(PayoutRecipientType.VENDOR);
      // Gross = 410, 10% commission = 41, 1% TDS = 4.10 => net = 364.90
      expect(result.vendorEntry.netPayout).toBe(364.9);
      // Rider min payout is ₹40 when deliveryFee is ₹30
      expect(result.riderEntry?.netPayout).toBe(40);
      expect(tx.deliveryPartner.update).toHaveBeenCalledWith({
        where: { id: 'partner-1' },
        data: { floatingCashBalance: 960 },
      });
      expect(result.codEntry?.balanceAfter).toBe(960);
    });

    it('rejects COD deposit exceeding partner floating cash balance', async () => {
      const prisma = {
        deliveryPartner: {
          findUnique: jest.fn().mockResolvedValue({ id: 'partner-1', floatingCashBalance: 300 }),
        },
      };
      const service = new PayoutsService(prisma as never);

      await expect(
        service.recordRiderCodDeposit({
          partnerId: 'partner-1',
          amount: 500,
          reference: 'UTR123456',
          adminId: 'admin-1',
        }),
      ).rejects.toThrow(/exceeds partner's floating cash balance/i);
    });

    it('settles pending payouts and records an audit log', async () => {
      const tx = {
        payoutLedgerEntry: {
          updateMany: jest.fn().mockResolvedValue({ count: 2 }),
        },
        auditLog: {
          create: jest.fn().mockResolvedValue({}),
        },
      };
      const prisma = {
        $transaction: jest.fn().mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
      };

      const service = new PayoutsService(prisma as never);
      const res = await service.adminSettlePayouts(
        ['entry-1', 'entry-2'],
        'UTR-BATCH-99',
        'admin-1',
      );

      expect(res.settledCount).toBe(2);
      expect(res.settlementRef).toBe('UTR-BATCH-99');
      expect(tx.payoutLedgerEntry.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: PayoutStatus.PAID,
            settlementRef: 'UTR-BATCH-99',
          }),
        }),
      );
      expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('DeliveryDispatchService', () => {
    it('dispatches to nearest eligible partner skipping partners over COD limit', async () => {
      const tx = {
        delivery: { update: jest.fn().mockResolvedValue({}) },
        deliveryAssignment: {
          create: jest.fn().mockResolvedValue({ id: 'assign-1' }),
        },
      };
      const prisma = {
        delivery: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'del-1',
            orderId: 'order-1',
            mode: DeliveryMode.YOURMART_MANAGED,
            status: DeliveryStatus.UNASSIGNED,
            assignments: [],
            order: {
              orderNumber: 'YM-2026-2001',
              paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
              shop: { name: 'Fresh Mart', street: 'MG Road', latitude: 12.9716, longitude: 77.5946 },
              address: { city: 'Bengaluru', postalCode: '560001' },
              items: [{ quantity: 2 }],
            },
          }),
        },
        deliveryAssignment: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        deliveryPartner: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'partner-over-limit', floatingCashBalance: 3000, floatingCashLimit: 2500 },
            { id: 'partner-eligible', floatingCashBalance: 200, floatingCashLimit: 2500 },
          ]),
        },
        $transaction: jest.fn().mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
      };

      const deliveryService = {
        findNearbyOnlinePartners: jest.fn().mockResolvedValue([
          { id: 'partner-over-limit', userId: 'u-1', vehicleType: 'BIKE', currentLat: 12.97, currentLng: 77.59, distanceKm: 0.8 },
          { id: 'partner-eligible', userId: 'u-2', vehicleType: 'SCOOTER', currentLat: 12.98, currentLng: 77.60, distanceKm: 1.4 },
        ]),
      };
      const queueService = { enqueue: jest.fn().mockResolvedValue({}) };
      const realtimeService = { emitToRooms: jest.fn().mockResolvedValue(undefined) };

      const dispatchService = new DeliveryDispatchService(
        prisma as never,
        deliveryService as never,
        queueService as never,
        realtimeService as never,
      );

      const res = await dispatchService.dispatchNextPartner('del-1', 30_000);

      expect(res.dispatched).toBe(true);
      expect(res.partnerId).toBe('partner-eligible');
      expect(queueService.enqueue).toHaveBeenCalledTimes(1);
      expect(realtimeService.emitToRooms).toHaveBeenCalledWith(
        ['user:u-2'],
        'delivery:offer_received',
        expect.objectContaining({ deliveryId: 'del-1', orderNumber: 'YM-2026-2001' }),
      );
    });
  });
});
