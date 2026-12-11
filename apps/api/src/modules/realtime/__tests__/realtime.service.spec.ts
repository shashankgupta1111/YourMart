import * as http from 'http';
import * as net from 'net';
import * as crypto from 'crypto';
import { UserRole } from '@yourmart/shared-types';
import { PrismaService } from '../../../core/database/prisma.service';
import { RedisService } from '../../../core/redis/redis.service';
import { TokenService } from '../../auth/token.service';
import { AuthenticatedUser } from '../../auth/decorators/current-user.decorator';
import {
  REALTIME_CHANNEL,
  REALTIME_EVENTS,
  RealtimeClient,
  RealtimeService,
} from '../realtime.service';
import {
  RealtimeGateway,
  decodeWebSocketFrame,
  encodeWebSocketFrame,
} from '../realtime.gateway';

function createMockClient(
  id: string,
  user: AuthenticatedUser,
): { client: RealtimeClient; sent: Array<{ event: string; data: unknown }> } {
  const sent: Array<{ event: string; data: unknown }> = [];
  const client: RealtimeClient = {
    id,
    user,
    rooms: new Set<string>(),
    send: jest.fn((event: string, data: unknown) => {
      sent.push({ event, data });
    }),
    close: jest.fn(),
  };
  return { client, sent };
}

describe('RealtimeService & RealtimeGateway', () => {
  let service: RealtimeService;
  let mockPrisma: {
    shop: { findUnique: jest.Mock };
    order: { findUnique: jest.Mock };
    delivery: { findUnique: jest.Mock };
    deliveryPartner: { findUnique: jest.Mock };
  };
  let mockRedisClient: {
    status: string;
    publish: jest.Mock;
  };

  beforeEach(() => {
    mockPrisma = {
      shop: { findUnique: jest.fn() },
      order: { findUnique: jest.fn() },
      delivery: { findUnique: jest.fn() },
      deliveryPartner: { findUnique: jest.fn() },
    };
    mockRedisClient = {
      status: 'ready',
      publish: jest.fn().mockResolvedValue(1),
    };
    const mockRedisService = {
      getClient: jest.fn(() => mockRedisClient),
    } as unknown as RedisService;

    service = new RealtimeService(
      mockPrisma as unknown as PrismaService,
      mockRedisService,
    );
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  describe('room authorization', () => {
    const customer: AuthenticatedUser = {
      sub: 'cust-1',
      phone: '9876543210',
      role: UserRole.CUSTOMER,
      accountType: UserRole.CUSTOMER,
    };

    const vendor: AuthenticatedUser = {
      sub: 'vend-user-1',
      phone: '9876543211',
      role: UserRole.VENDOR,
      accountType: UserRole.VENDOR,
      vendorId: 'vendor-1',
    };

    const driver: AuthenticatedUser = {
      sub: 'driver-user-1',
      phone: '9876543212',
      role: UserRole.DELIVERY_PARTNER,
      accountType: UserRole.DELIVERY_PARTNER,
      partnerId: 'partner-1',
    };

    const admin: AuthenticatedUser = {
      sub: 'admin-1',
      phone: '9999999999',
      role: UserRole.ADMIN,
      accountType: UserRole.ADMIN,
    };

    it('allows own user room and rejects another user room', async () => {
      expect((await service.authorizeRoomJoin(customer, 'user:cust-1')).allowed).toBe(true);
      expect((await service.authorizeRoomJoin(customer, 'user:cust-2')).allowed).toBe(false);
      expect((await service.authorizeRoomJoin(admin, 'user:cust-2')).allowed).toBe(true);
    });

    it('authorizes shop room only for owning vendor or admin', async () => {
      mockPrisma.shop.findUnique.mockResolvedValue({
        id: 'shop-1',
        vendorId: 'vendor-1',
        vendor: { userId: 'vend-user-1' },
      });

      expect((await service.authorizeRoomJoin(vendor, 'shop:shop-1')).allowed).toBe(true);
      expect((await service.authorizeRoomJoin(customer, 'shop:shop-1')).allowed).toBe(false);

      mockPrisma.shop.findUnique.mockResolvedValue({
        id: 'shop-2',
        vendorId: 'vendor-other',
        vendor: { userId: 'vend-user-other' },
      });
      expect((await service.authorizeRoomJoin(vendor, 'shop:shop-2')).allowed).toBe(false);
    });

    it('authorizes order room for customer, shop vendor, and assigned driver only', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        userId: 'cust-1',
        shop: { vendorId: 'vendor-1', vendor: { userId: 'vend-user-1' } },
        delivery: {
          assignments: [
            { partnerId: 'partner-1', partner: { userId: 'driver-user-1' } },
          ],
        },
      });

      expect((await service.authorizeRoomJoin(customer, 'order:order-1')).allowed).toBe(true);
      expect((await service.authorizeRoomJoin(vendor, 'order:order-1')).allowed).toBe(true);
      expect((await service.authorizeRoomJoin(driver, 'order:order-1')).allowed).toBe(true);

      const outsider: AuthenticatedUser = {
        sub: 'cust-other',
        phone: '9000000000',
        role: UserRole.CUSTOMER,
      };
      expect((await service.authorizeRoomJoin(outsider, 'order:order-1')).allowed).toBe(false);
    });

    it('authorizes fleet:city room only for verified delivery partners', async () => {
      mockPrisma.deliveryPartner.findUnique.mockResolvedValue({
        id: 'partner-1',
        isVerified: true,
      });
      expect((await service.authorizeRoomJoin(driver, 'fleet:city:bengaluru')).allowed).toBe(true);

      mockPrisma.deliveryPartner.findUnique.mockResolvedValue({
        id: 'partner-1',
        isVerified: false,
      });
      expect((await service.authorizeRoomJoin(driver, 'fleet:city:bengaluru')).allowed).toBe(false);
      expect((await service.authorizeRoomJoin(customer, 'fleet:city:bengaluru')).allowed).toBe(false);
    });

    it('restricts admin:ops strictly to ADMIN role', async () => {
      expect((await service.authorizeRoomJoin(admin, 'admin:ops')).allowed).toBe(true);
      expect((await service.authorizeRoomJoin(vendor, 'admin:ops')).allowed).toBe(false);
      expect((await service.authorizeRoomJoin(customer, 'admin:ops')).allowed).toBe(false);
    });
  });

  describe('typed emitters & fan-out', () => {
    it('delivers order:created once per client and publishes to Redis Pub/Sub', async () => {
      const vendorUser: AuthenticatedUser = {
        sub: 'vend-user-1',
        phone: '9876543211',
        role: UserRole.VENDOR,
        vendorId: 'vendor-1',
      };
      const adminUser: AuthenticatedUser = {
        sub: 'admin-1',
        phone: '9999999999',
        role: UserRole.ADMIN,
      };

      const { client: vendorClient, sent: vendorSent } = createMockClient('c-vendor', vendorUser);
      const { client: adminClient, sent: adminSent } = createMockClient('c-admin', adminUser);

      service.registerClient(vendorClient);
      service.registerClient(adminClient);

      mockPrisma.shop.findUnique.mockResolvedValue({
        id: 'shop-1',
        vendorId: 'vendor-1',
        vendor: { userId: 'vend-user-1' },
      });
      const joinRes = await service.joinRoom('c-vendor', 'shop:shop-1');
      expect(joinRes.joined).toBe(true);

      await service.emitOrderCreated({
        orderId: 'order-1',
        orderNumber: 'YM-2026-0001',
        shopId: 'shop-1',
        userId: 'cust-1',
        status: 'PENDING',
        totalAmount: 249.5,
      });

      expect(vendorSent).toHaveLength(1);
      expect(vendorSent[0]?.event).toBe(REALTIME_EVENTS.ORDER_CREATED);
      expect(adminSent).toHaveLength(1);
      expect(mockRedisClient.publish).toHaveBeenCalledWith(
        REALTIME_CHANNEL,
        expect.stringContaining(REALTIME_EVENTS.ORDER_CREATED),
      );
    });

    it('emits delivery:location_updated to delivery and order rooms without duplicates', async () => {
      const custUser: AuthenticatedUser = {
        sub: 'cust-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
      };
      const { client: custClient, sent } = createMockClient('c-cust', custUser);
      service.registerClient(custClient);

      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        userId: 'cust-1',
        shop: { vendorId: 'vendor-1', vendor: { userId: 'v1' } },
        delivery: { assignments: [] },
      });
      mockPrisma.delivery.findUnique.mockResolvedValue({
        id: 'del-1',
        order: { userId: 'cust-1', shop: { vendorId: 'vendor-1', vendor: { userId: 'v1' } } },
        assignments: [],
      });

      await service.joinRoom('c-cust', 'order:order-1');
      await service.joinRoom('c-cust', 'delivery:del-1');

      await service.emitDeliveryLocationUpdated({
        deliveryId: 'del-1',
        orderId: 'order-1',
        latitude: 12.9716,
        longitude: 77.5946,
        heading: 90,
      });

      // Deduplicated: client is in both rooms but receives event exactly once
      expect(sent).toHaveLength(1);
      expect(sent[0]?.event).toBe(REALTIME_EVENTS.DELIVERY_LOCATION_UPDATED);
    });
  });

  describe('RealtimeGateway RFC-6455 framing & upgrade handshake', () => {
    it('encodes and decodes RFC-6455 text frames accurately', () => {
      const text = JSON.stringify({ event: 'order:created', data: { id: 'o1' } });
      const encoded = encodeWebSocketFrame(text, 0x1);
      const decoded = decodeWebSocketFrame(encoded);
      expect(decoded).not.toBeNull();
      expect(decoded?.opcode).toBe(0x1);
      expect(decoded?.payload.toString('utf8')).toBe(text);
    });

    it('rejects unauthenticated /realtime upgrade with 401 and accepts valid Bearer JWT with 101', async () => {
      const tokenService = new TokenService(mockPrisma as unknown as PrismaService);
      const gateway = new RealtimeGateway(service, tokenService);
      const server = http.createServer();
      gateway.attachToServer(server);

      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address() as net.AddressInfo;

      try {
        // 1. Unauthenticated upgrade -> 401
        const unauthResponse = await new Promise<string>((resolve, reject) => {
          const sock = net.createConnection({ port: address.port, host: '127.0.0.1' }, () => {
            const key = crypto.randomBytes(16).toString('base64');
            sock.write(
              `GET /realtime HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
            );
          });
          let data = '';
          sock.on('data', (chunk) => {
            data += chunk.toString('utf8');
          });
          sock.on('end', () => resolve(data));
          sock.on('error', reject);
        });
        expect(unauthResponse).toContain('HTTP/1.1 401 Unauthorized');

        // 2. Authenticated upgrade -> 101 Switching Protocols
        const validToken = tokenService.createAccessToken({
          sub: 'cust-ws-1',
          phone: '9876543210',
          role: UserRole.CUSTOMER,
          accountType: UserRole.CUSTOMER,
        });

        const authResponse = await new Promise<string>((resolve, reject) => {
          const sock = net.createConnection({ port: address.port, host: '127.0.0.1' }, () => {
            const key = crypto.randomBytes(16).toString('base64');
            sock.write(
              `GET /realtime HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nAuthorization: Bearer ${validToken}\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
            );
          });
          let data = '';
          sock.on('data', (chunk) => {
            data += chunk.toString('utf8');
            if (data.includes('\r\n\r\n')) {
              sock.end();
              resolve(data);
            }
          });
          sock.on('error', reject);
        });
        expect(authResponse).toContain('HTTP/1.1 101 Switching Protocols');
      } finally {
        gateway.onModuleDestroy();
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });
  });
});
