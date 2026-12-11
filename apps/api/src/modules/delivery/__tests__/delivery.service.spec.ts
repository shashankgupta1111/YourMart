import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DeliveryService } from '../delivery.service';
import { DeliveryStatus, OrderStatus, PaymentMethod, PaymentStatus } from '@yourmart/shared-types';

describe('DeliveryService', () => {
  let service: DeliveryService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      deliveryPartner: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
      delivery: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      deliveryAssignment: {
        create: jest.fn(),
      },
      deliveryTrackingEvent: {
        create: jest.fn(),
      },
      order: {
        update: jest.fn(),
      },
      orderStatusHistory: {
        create: jest.fn(),
      },
      payment: {
        create: jest.fn(),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn((callback) => {
        if (typeof callback === 'function') {
          return callback(mockPrisma);
        }
        return Promise.all(callback);
      }),
    };

    service = new DeliveryService(mockPrisma);
  });

  const verifiedPartner = {
    id: 'partner-1',
    userId: 'user-partner-1',
    vehicleType: 'BIKE',
    isOnline: true,
    isVerified: true,
    currentLat: 12.9716,
    currentLng: 77.5946,
  };

  const unverifiedPartner = {
    ...verifiedPartner,
    isVerified: false,
  };

  describe('updateAvailability', () => {
    it('should forbid unverified partner from going online', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue(unverifiedPartner);

      await expect(
        service.updateAvailability('user-partner-1', { isOnline: true }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should update online status and location for verified partner', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue(verifiedPartner);
      mockPrisma.deliveryPartner.update.mockResolvedValue({
        ...verifiedPartner,
        isOnline: true,
      });

      const result = await service.updateAvailability('user-partner-1', {
        isOnline: true,
        latitude: 12.972,
        longitude: 77.595,
      });

      expect(mockPrisma.deliveryPartner.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ isOnline: true }),
        }),
      );
      expect(result.isOnline).toBe(true);
    });
  });

  describe('acceptJob', () => {
    it('should atomically claim unassigned job, generate OTP, and transition to ASSIGNED', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue(verifiedPartner);

      const unassignedDelivery = {
        id: 'del-1',
        orderId: 'order-1',
        status: DeliveryStatus.UNASSIGNED,
        otp: null,
        order: {
          id: 'order-1',
          orderNumber: 'YM-1001',
          status: OrderStatus.READY_FOR_PICKUP,
        },
      };

      mockPrisma.delivery.findUnique
        .mockResolvedValueOnce(unassignedDelivery)
        .mockResolvedValueOnce({
          ...unassignedDelivery,
          status: DeliveryStatus.ASSIGNED,
          otp: '654321',
        });

      mockPrisma.delivery.update.mockResolvedValue({
        ...unassignedDelivery,
        status: DeliveryStatus.ASSIGNED,
        otp: '654321',
      });

      const result = await service.acceptJob('user-partner-1', 'del-1');

      expect(mockPrisma.delivery.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'del-1' },
          data: expect.objectContaining({ status: DeliveryStatus.ASSIGNED }),
        }),
      );
      expect(mockPrisma.deliveryAssignment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          deliveryId: 'del-1',
          partnerId: 'partner-1',
          status: 'ACCEPTED',
        }),
      });
      expect(mockPrisma.order.update).toHaveBeenCalledWith({
        where: { id: 'order-1' },
        data: { status: OrderStatus.ASSIGNED },
      });
    });

    it('should throw ConflictException if job has already been claimed by another driver', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue(verifiedPartner);

      mockPrisma.delivery.findUnique.mockResolvedValue({
        id: 'del-1',
        status: DeliveryStatus.ASSIGNED, // already claimed!
        order: { id: 'order-1', orderNumber: 'YM-1001' },
      });

      await expect(
        service.acceptJob('user-partner-1', 'del-1'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('markPickedUp', () => {
    it('should update status to PICKED_UP and order to OUT_FOR_DELIVERY', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue(verifiedPartner);

      mockPrisma.delivery.findUnique.mockResolvedValue({
        id: 'del-1',
        orderId: 'order-1',
        status: DeliveryStatus.ASSIGNED,
        assignments: [{ partnerId: 'partner-1', status: 'ACCEPTED' }],
      });

      mockPrisma.delivery.update.mockResolvedValue({
        id: 'del-1',
        status: DeliveryStatus.PICKED_UP,
      });

      const result = await service.markPickedUp('user-partner-1', 'del-1');

      expect(mockPrisma.delivery.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: DeliveryStatus.PICKED_UP }),
        }),
      );
      expect(mockPrisma.order.update).toHaveBeenCalledWith({
        where: { id: 'order-1' },
        data: { status: OrderStatus.OUT_FOR_DELIVERY },
      });
      expect(result.status).toBe(DeliveryStatus.PICKED_UP);
    });
  });

  describe('markDelivered', () => {
    it('should verify OTP PIN, complete delivery and collect COD payment', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue(verifiedPartner);

      mockPrisma.delivery.findUnique.mockResolvedValue({
        id: 'del-1',
        orderId: 'order-1',
        otp: '892103',
        assignments: [{ partnerId: 'partner-1', status: 'ACCEPTED' }],
        order: {
          id: 'order-1',
          orderNumber: 'YM-COD-01',
          paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
          totalAmount: 450.0,
        },
      });

      mockPrisma.delivery.update.mockResolvedValue({
        id: 'del-1',
        status: DeliveryStatus.DELIVERED,
      });

      const result = await service.markDelivered('user-partner-1', 'del-1', {
        otp: '892103',
      });

      expect(result.status).toBe(DeliveryStatus.DELIVERED);
      expect(mockPrisma.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'order-1' },
          data: expect.objectContaining({
            status: OrderStatus.DELIVERED,
            paymentStatus: PaymentStatus.COMPLETED,
          }),
        }),
      );
      expect(mockPrisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          provider: 'COD',
          amount: 450.0,
          status: PaymentStatus.COMPLETED,
        }),
      });
    });

    it('should reject delivery completion on incorrect OTP code', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue(verifiedPartner);

      mockPrisma.delivery.findUnique.mockResolvedValue({
        id: 'del-1',
        otp: '892103',
        assignments: [{ partnerId: 'partner-1', status: 'ACCEPTED' }],
        order: { id: 'order-1' },
      });

      await expect(
        service.markDelivered('user-partner-1', 'del-1', { otp: '000000' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getAvailableJobs', () => {
    it('should query PostGIS ST_DWithin via $queryRaw when partner has coordinates', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue(verifiedPartner);
      mockPrisma.$queryRaw.mockResolvedValue([
        {
          deliveryId: 'del-1',
          orderId: 'order-1',
          orderNumber: 'YM-1001',
          orderStatus: OrderStatus.READY_FOR_PICKUP,
          shopName: 'Fresh Greens',
          shopStreet: '12th Main',
          shopCity: 'Bangalore',
          dropCity: 'Bangalore',
          dropPostalCode: '560038',
          distanceToShopKm: 1.5,
          itemCount: 3,
          createdAt: new Date('2026-01-01T00:00:00Z'),
        },
      ]);

      const jobs = await service.getAvailableJobs('user-partner-1');

      expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
      const sqlArg = mockPrisma.$queryRaw.mock.calls[0][0] as Prisma.Sql;
      expect(sqlArg.strings.join(' ')).toContain('ST_DWithin');
      expect(sqlArg.strings.join(' ')).toContain('ST_Distance');
      expect(jobs).toEqual([
        expect.objectContaining({
          deliveryId: 'del-1',
          orderNumber: 'YM-1001',
          dropArea: 'Bangalore, 560038',
          distanceToShopKm: 1.5,
          estimatedPayout: 50,
          itemCount: 3,
        }),
      ]);
      expect(mockPrisma.delivery.findMany).not.toHaveBeenCalled();
    });

    it('should fallback to Prisma findMany when partner has no GPS coordinates', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue({
        ...verifiedPartner,
        currentLat: null,
        currentLng: null,
      });
      mockPrisma.delivery.findMany.mockResolvedValue([
        {
          id: 'del-2',
          orderId: 'order-2',
          createdAt: new Date('2026-01-01T00:00:00Z'),
          order: {
            orderNumber: 'YM-1002',
            status: OrderStatus.ACCEPTED,
            shop: { id: 'shop-1', name: 'Fresh Greens', street: '12th Main', city: 'Bangalore' },
            address: { city: 'Bangalore', postalCode: '560038' },
            items: [{ quantity: 2 }, { quantity: 1 }],
          },
        },
      ]);

      const jobs = await service.getAvailableJobs('user-partner-1');

      expect(mockPrisma.$queryRaw).not.toHaveBeenCalled();
      expect(jobs).toHaveLength(1);
      expect(jobs[0]).toMatchObject({
        distanceToShopKm: 0,
        estimatedPayout: 35,
        itemCount: 3,
      });
    });
  });

  describe('findNearbyOnlinePartners', () => {
    it('should query verified online partners using PostGIS ST_DWithin', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([
        {
          id: 'partner-1',
          userId: 'user-partner-1',
          vehicleType: 'BIKE',
          currentLat: 12.9716,
          currentLng: 77.5946,
          distanceKm: 0.9,
        },
      ]);

      const partners = await service.findNearbyOnlinePartners(12.9716, 77.5946, 5, 10);

      expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
      const sqlArg = mockPrisma.$queryRaw.mock.calls[0][0] as Prisma.Sql;
      expect(sqlArg.strings.join(' ')).toContain('ST_DWithin');
      expect(sqlArg.values).toContain(5000);
      expect(sqlArg.values).toContain(10);
      expect(partners).toHaveLength(1);
      expect(partners[0]?.distanceKm).toBe(0.9);
    });
  });

  describe('getEarnings', () => {
    it('should calculate total trips and earnings', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue(verifiedPartner);

      mockPrisma.delivery.findMany.mockResolvedValue([
        { id: 'del-1', deliveredAt: new Date() },
        { id: 'del-2', deliveredAt: new Date() },
      ]);

      const earnings = await service.getEarnings('user-partner-1');
      expect(earnings.totalTrips).toBe(2);
      expect(earnings.totalEarnings).toBe(80); // 2 * 40
    });
  });
});
