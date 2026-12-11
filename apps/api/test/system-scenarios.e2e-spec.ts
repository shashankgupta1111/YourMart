import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFileSync } from 'child_process';
import request from 'supertest';
import {
  DeliveryMode,
  DeliveryStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '@yourmart/shared-types';
import { AppModule } from '../src/app.module';
import { TransformInterceptor } from '../src/core/interceptors/transform.interceptor';
import { AllExceptionsFilter } from '../src/core/filters/all-exceptions.filter';
import { PrismaService } from '../src/core/database/prisma.service';
import { RedisService } from '../src/core/redis/redis.service';
import { StockReservationProcessor } from '../src/core/queues/stock-reservation.processor';
import { QUEUE_NAMES, QueueService } from '../src/core/queues/queue.service';
import { ADMIN_ACCESS_COOKIE_NAME } from '../src/modules/auth/guards/jwt-auth.guard';

// ---------------------------------------------------------------------------
// Deterministic UUID fixtures
// ---------------------------------------------------------------------------
const IDS = {
  vendorProfileA: '11111111-1111-4111-8111-111111111101',
  vendorUserB: '11111111-1111-4111-8111-111111111102',
  vendorProfileB: '11111111-1111-4111-8111-111111111103',
  shopA: '22222222-2222-4222-8222-222222222201',
  shopB: '22222222-2222-4222-8222-222222222202',
  product1: '33333333-3333-4333-8333-333333333301',
  shopProduct1: '44444444-4444-4444-8444-444444444401',
  address1: '55555555-5555-4555-8555-555555555501',
  driverUser2: '66666666-6666-4666-8666-666666666602',
  driverPartner1: '66666666-6666-4666-8666-666666666611',
  driverPartner2: '66666666-6666-4666-8666-666666666612',
  delivery1: '77777777-7777-4777-8777-777777777701',
  adminUser: '88888888-8888-4888-8888-888888888801',
  orderDeliveryTarget: '99999999-9999-4999-8999-999999999901',
};

const SHARED_PHONE = '9876543210';
const DRIVER_2_PHONE = '9876543211';
const VENDOR_B_PHONE = '9876543212';
const ADMIN_EMAIL = 'superadmin@yourmart.in';
const ADMIN_PASSWORD = 'AdminPassword@123!';
const WEBHOOK_SECRET = 'rzp_webhook_secret_e2e_test';

// ---------------------------------------------------------------------------
// Stateful In-Memory Redis Mock
// ---------------------------------------------------------------------------
class InMemoryRedisMock {
  private readonly store = new Map<string, string>();

  onModuleInit(): void {
    // No external Redis connection in E2E unit harness
  }

  async onModuleDestroy(): Promise<void> {
    this.store.clear();
  }

  getClient(): null {
    return null;
  }

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async set(key: string, value: string, _ttlSeconds?: number): Promise<void> {
    this.store.set(key, value);
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  getRaw(key: string): string | undefined {
    return this.store.get(key);
  }
}

// ---------------------------------------------------------------------------
// Stateful In-Memory Prisma Store & Mock
// ---------------------------------------------------------------------------
interface UserRecord {
  id: string;
  phone: string;
  email: string | null;
  passwordHash: string | null;
  name: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface RefreshTokenRecord {
  id: string;
  userId: string;
  accountType: UserRole;
  tokenHash: string;
  expiresAt: Date;
  isRevoked: boolean;
  createdAt: Date;
}

interface VendorRecord {
  id: string;
  userId: string;
  businessName: string;
  verificationStatus: string;
}

interface ShopRecord {
  id: string;
  vendorId: string;
  name: string;
  street: string;
  city: string;
  latitude: number;
  longitude: number;
  deliveryRadiusKm: number;
  minOrderAmount: number;
  isOpen: boolean;
  deliverySettings: {
    mode: DeliveryMode;
    baseDeliveryFee: number;
    perKmRate: number;
    freeDeliveryThreshold: number;
  };
}

interface InventoryRecord {
  shopProductId: string;
  quantity: number;
  reservedQuantity: number;
  updatedAt: Date;
}

interface CartItemRecord {
  id: string;
  cartId: string;
  shopProductId: string;
  quantity: number;
}

interface CartRecord {
  id: string;
  userId: string;
  shopId: string;
}

interface AddressRecord {
  id: string;
  userId: string;
  street: string;
  city: string;
  postalCode: string;
  latitude: number;
  longitude: number;
}

interface OrderItemRecord {
  id: string;
  orderId: string;
  shopProductId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
}

interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  shopId: string;
  addressId: string;
  status: OrderStatus;
  deliveryMode: DeliveryMode;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number;
  deliveryFee: number;
  packagingFee: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  customerNotes?: string;
  reservationExpiresAt: Date | null;
  inventoryCommittedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface PaymentRecord {
  id: string;
  orderId: string;
  provider: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  amount: number;
  status: PaymentStatus;
  createdAt: Date;
}

interface DeliveryPartnerRecord {
  id: string;
  userId: string;
  vehicleType: string;
  isVerified: boolean;
  isOnline: boolean;
  currentLat: number | null;
  currentLng: number | null;
}

interface DeliveryRecord {
  id: string;
  orderId: string;
  status: DeliveryStatus;
  otp: string | null;
  pickedUpAt: Date | null;
  deliveredAt: Date | null;
  createdAt: Date;
}

interface DeliveryAssignmentRecord {
  id: string;
  deliveryId: string;
  partnerId: string;
  status: string;
  createdAt: Date;
}

class InMemoryDatabase {
  users = new Map<string, UserRecord>();
  refreshTokens = new Map<string, RefreshTokenRecord>();
  vendors = new Map<string, VendorRecord>();
  shops = new Map<string, ShopRecord>();
  products = new Map<string, { id: string; name: string; brand: string; baseImage: string }>();
  shopProducts = new Map<string, { id: string; shopId: string; productId: string; price: number }>();
  inventory = new Map<string, InventoryRecord>();
  addresses = new Map<string, AddressRecord>();
  carts = new Map<string, CartRecord>();
  cartItems = new Map<string, CartItemRecord>();
  orders = new Map<string, OrderRecord>();
  orderItems = new Map<string, OrderItemRecord[]>();
  orderStatusHistory: Array<Record<string, unknown>> = [];
  payments = new Map<string, PaymentRecord>();
  webhookEvents = new Map<string, { id: string; eventId: string; provider: string; payload: unknown }>();
  deliveryPartners = new Map<string, DeliveryPartnerRecord>();
  deliveries = new Map<string, DeliveryRecord>();
  deliveryAssignments: DeliveryAssignmentRecord[] = [];
  auditLogs: Array<Record<string, unknown>> = [];
  notifications: Array<Record<string, unknown>> = [];
  deviceTokens = new Map<string, Record<string, unknown>>();

  seedBaseData(adminPasswordHash: string): void {
    const now = new Date();

    // Seed Admin user
    this.users.set(IDS.adminUser, {
      id: IDS.adminUser,
      phone: '9000000000',
      email: ADMIN_EMAIL,
      passwordHash: adminPasswordHash,
      name: 'YourMart Super Admin',
      role: UserRole.ADMIN,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    // Seed Vendor B (for cross-vendor isolation checks)
    this.users.set(IDS.vendorUserB, {
      id: IDS.vendorUserB,
      phone: VENDOR_B_PHONE,
      email: null,
      passwordHash: null,
      name: 'Vendor B Owner',
      role: UserRole.VENDOR,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.vendors.set(IDS.vendorProfileB, {
      id: IDS.vendorProfileB,
      userId: IDS.vendorUserB,
      businessName: 'Vendor B Organics',
      verificationStatus: 'APPROVED',
    });
    this.shops.set(IDS.shopB, {
      id: IDS.shopB,
      vendorId: IDS.vendorProfileB,
      name: 'Vendor B Store',
      street: '100 Feet Rd',
      city: 'Bengaluru',
      latitude: 12.9716,
      longitude: 77.5946,
      deliveryRadiusKm: 10,
      minOrderAmount: 100,
      isOpen: true,
      deliverySettings: {
        mode: DeliveryMode.YOURMART_MANAGED,
        baseDeliveryFee: 25,
        perKmRate: 10,
        freeDeliveryThreshold: 500,
      },
    });

    // Seed Driver 2 (for single-winner atomic job claim test)
    this.users.set(IDS.driverUser2, {
      id: IDS.driverUser2,
      phone: DRIVER_2_PHONE,
      email: null,
      passwordHash: null,
      name: 'Driver Two',
      role: UserRole.DELIVERY_PARTNER,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.deliveryPartners.set(IDS.driverPartner2, {
      id: IDS.driverPartner2,
      userId: IDS.driverUser2,
      vehicleType: 'BIKE',
      isVerified: true,
      isOnline: true,
      currentLat: null,
      currentLng: null,
    });

    // Seed Product + ShopProduct + Inventory for Shop A
    this.products.set(IDS.product1, {
      id: IDS.product1,
      name: 'Organic Basmati Rice 5kg',
      brand: 'YourMart Farms',
      baseImage: 'https://cdn.yourmart.in/rice.png',
    });
    this.shopProducts.set(IDS.shopProduct1, {
      id: IDS.shopProduct1,
      shopId: IDS.shopA,
      productId: IDS.product1,
      price: 200,
    });
    this.inventory.set(IDS.shopProduct1, {
      shopProductId: IDS.shopProduct1,
      quantity: 10,
      reservedQuantity: 0,
      updatedAt: now,
    });
  }

  attachVendorAForUser(userId: string): void {
    this.vendors.set(IDS.vendorProfileA, {
      id: IDS.vendorProfileA,
      userId,
      businessName: 'Indiranagar Fresh Mart',
      verificationStatus: 'APPROVED',
    });
    this.shops.set(IDS.shopA, {
      id: IDS.shopA,
      vendorId: IDS.vendorProfileA,
      name: 'Indiranagar Fresh Mart',
      street: '12th Main Indiranagar',
      city: 'Bengaluru',
      latitude: 12.9716,
      longitude: 77.5946,
      deliveryRadiusKm: 10,
      minOrderAmount: 100,
      isOpen: true,
      deliverySettings: {
        mode: DeliveryMode.YOURMART_MANAGED,
        baseDeliveryFee: 25,
        perKmRate: 10,
        freeDeliveryThreshold: 500,
      },
    });
  }

  attachDriver1ForUser(userId: string): void {
    this.deliveryPartners.set(IDS.driverPartner1, {
      id: IDS.driverPartner1,
      userId,
      vehicleType: 'SCOOTER',
      isVerified: true,
      isOnline: true,
      currentLat: null,
      currentLng: null,
    });
  }

  attachAddressAndCartForCustomer(userId: string, qty: number): void {
    this.addresses.set(IDS.address1, {
      id: IDS.address1,
      userId,
      street: '42 HAL 2nd Stage',
      city: 'Bengaluru',
      postalCode: '560038',
      latitude: 12.9716,
      longitude: 77.5946,
    });

    const cartId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    this.carts.set(cartId, {
      id: cartId,
      userId,
      shopId: IDS.shopA,
    });
    this.cartItems.clear();
    this.cartItems.set('ci-1', {
      id: 'ci-1',
      cartId,
      shopProductId: IDS.shopProduct1,
      quantity: qty,
    });
  }

  private enrichUser(u: UserRecord) {
    const vendorProfile =
      Array.from(this.vendors.values()).find((v) => v.userId === u.id) ?? null;
    const deliveryProfile =
      Array.from(this.deliveryPartners.values()).find((d) => d.userId === u.id) ?? null;
    return {
      ...u,
      vendorProfile: vendorProfile
        ? { id: vendorProfile.id, verificationStatus: vendorProfile.verificationStatus }
        : null,
      deliveryProfile: deliveryProfile
        ? { id: deliveryProfile.id, isVerified: deliveryProfile.isVerified }
        : null,
      userRoles:
        u.role === UserRole.ADMIN
          ? [
              {
                role: {
                  name: 'SUPER_ADMIN',
                  permissions: [{ permission: { key: 'admin:all' } }],
                },
              },
            ]
          : [],
    };
  }

  private enrichOrder(o: OrderRecord) {
    const shop = this.shops.get(o.shopId);
    const vendor = shop ? this.vendors.get(shop.vendorId) : undefined;
    const items = this.orderItems.get(o.id) ?? [];
    const payments = Array.from(this.payments.values()).filter((p) => p.orderId === o.id);
    const address = this.addresses.get(o.addressId) ?? null;
    const user = this.users.get(o.userId) ?? null;
    return {
      ...o,
      items,
      payments,
      address,
      user: user ? { id: user.id, name: user.name ?? 'Customer', phone: user.phone } : null,
      shop: shop
        ? {
            ...shop,
            vendor: vendor ? { userId: vendor.userId } : null,
          }
        : null,
      statusHistory: this.orderStatusHistory.filter((h) => h.orderId === o.id),
    };
  }

  createPrismaClientMock(): Record<string, unknown> {
    const db = this;

    const prismaClient: Record<string, unknown> = {
      onModuleInit: async () => undefined,
      onModuleDestroy: async () => undefined,
      $connect: async () => undefined,
      $disconnect: async () => undefined,
      $transaction: async <T>(
        fnOrOps: ((tx: Record<string, unknown>) => Promise<T>) | Array<Promise<unknown>>,
      ): Promise<T> => {
        if (Array.isArray(fnOrOps)) {
          return (await Promise.all(fnOrOps)) as unknown as T;
        }
        return await fnOrOps(prismaClient);
      },
      $executeRaw: async (strings: TemplateStringsArray, ...values: unknown[]): Promise<number> => {
        const sql = strings.join(' ').replace(/\s+/g, ' ').trim();

        // 1. Atomic inventory_committed_at guard on orders
        if (sql.includes('UPDATE orders') && sql.includes('inventory_committed_at = NOW()')) {
          const orderId = String(values[0]);
          const order = db.orders.get(orderId);
          if (!order || order.inventoryCommittedAt !== null) {
            return 0;
          }
          order.inventoryCommittedAt = new Date();
          return 1;
        }

        // 2. Inventory reserveStockBatch: quantity = quantity - $qty, reserved_quantity = reserved_quantity + $qty WHERE shop_product_id = $id AND quantity >= $qty
        if (sql.includes('UPDATE inventory') && sql.includes('quantity = quantity -')) {
          const qty = Number(values[0]);
          const shopProductId = String(values[2]);
          const inv = db.inventory.get(shopProductId);
          if (!inv || inv.quantity < qty) {
            return 0;
          }
          inv.quantity -= qty;
          inv.reservedQuantity += qty;
          inv.updatedAt = new Date();
          return 1;
        }

        // 3. Inventory releaseStockBatch: quantity = quantity + $qty, reserved_quantity = GREATEST(0, reserved_quantity - $qty)
        if (
          sql.includes('UPDATE inventory') &&
          sql.includes('quantity = quantity +') &&
          sql.includes('reserved_quantity = GREATEST')
        ) {
          const qty = Number(values[0]);
          const shopProductId = String(values[2]);
          const inv = db.inventory.get(shopProductId);
          if (!inv) return 0;
          inv.quantity += qty;
          inv.reservedQuantity = Math.max(0, inv.reservedQuantity - qty);
          inv.updatedAt = new Date();
          return 1;
        }

        // 4. Inventory restockCommittedBatch: quantity = quantity + $qty (no reserved_quantity change)
        if (
          sql.includes('UPDATE inventory') &&
          sql.includes('quantity = quantity +') &&
          !sql.includes('reserved_quantity')
        ) {
          const qty = Number(values[0]);
          const shopProductId = String(values[1]);
          const inv = db.inventory.get(shopProductId);
          if (!inv) return 0;
          inv.quantity += qty;
          inv.updatedAt = new Date();
          return 1;
        }

        // 5. Inventory commitStockBatch: reserved_quantity = GREATEST(0, reserved_quantity - $qty)
        if (
          sql.includes('UPDATE inventory') &&
          sql.includes('reserved_quantity = GREATEST') &&
          !sql.includes('quantity = quantity')
        ) {
          const qty = Number(values[0]);
          const shopProductId = String(values[1]);
          const inv = db.inventory.get(shopProductId);
          if (!inv) return 0;
          inv.reservedQuantity = Math.max(0, inv.reservedQuantity - qty);
          inv.updatedAt = new Date();
          return 1;
        }

        return 0;
      },
      $queryRaw: async () => [],

      user: {
        findFirst: async (args: { where: { phone?: string; email?: string; role?: UserRole } }) => {
          const found = Array.from(db.users.values()).find((u) => {
            if (args.where.phone !== undefined && u.phone !== args.where.phone) return false;
            if (args.where.email !== undefined && u.email !== args.where.email) return false;
            if (args.where.role !== undefined && u.role !== args.where.role) return false;
            return true;
          });
          return found ? db.enrichUser(found) : null;
        },
        findUnique: async (args: { where: { id?: string } }) => {
          if (!args.where.id) return null;
          const found = db.users.get(args.where.id);
          return found ? db.enrichUser(found) : null;
        },
        create: async (args: { data: { phone: string; role: UserRole; isActive?: boolean; email?: string } }) => {
          const now = new Date();
          const record: UserRecord = {
            id: crypto.randomUUID(),
            phone: args.data.phone,
            email: args.data.email ?? null,
            passwordHash: null,
            name: null,
            role: args.data.role,
            isActive: args.data.isActive ?? true,
            createdAt: now,
            updatedAt: now,
          };
          db.users.set(record.id, record);
          return db.enrichUser(record);
        },
        count: async () => db.users.size,
      },

      refreshToken: {
        create: async (args: {
          data: {
            userId: string;
            accountType?: UserRole;
            tokenHash: string;
            expiresAt: Date;
            isRevoked?: boolean;
          };
        }) => {
          const record: RefreshTokenRecord = {
            id: crypto.randomUUID(),
            userId: args.data.userId,
            accountType: args.data.accountType ?? UserRole.CUSTOMER,
            tokenHash: args.data.tokenHash,
            expiresAt: args.data.expiresAt,
            isRevoked: args.data.isRevoked ?? false,
            createdAt: new Date(),
          };
          db.refreshTokens.set(record.id, record);
          return record;
        },
        findFirst: async (args: { where: { tokenHash?: string; userId?: string } }) => {
          const found = Array.from(db.refreshTokens.values()).find((rt) => {
            if (args.where.tokenHash && rt.tokenHash !== args.where.tokenHash) return false;
            if (args.where.userId && rt.userId !== args.where.userId) return false;
            return true;
          });
          if (!found) return null;
          const user = db.users.get(found.userId);
          return {
            ...found,
            user: user ? db.enrichUser(user) : null,
          };
        },
        update: async (args: { where: { id: string }; data: Partial<RefreshTokenRecord> }) => {
          const existing = db.refreshTokens.get(args.where.id);
          if (!existing) throw new Error('RefreshToken not found');
          Object.assign(existing, args.data);
          return existing;
        },
        updateMany: async (args: {
          where: { userId?: string; tokenHash?: string; isRevoked?: boolean };
          data: Partial<RefreshTokenRecord>;
        }) => {
          let count = 0;
          for (const rt of db.refreshTokens.values()) {
            if (args.where.userId && rt.userId !== args.where.userId) continue;
            if (args.where.tokenHash && rt.tokenHash !== args.where.tokenHash) continue;
            if (args.where.isRevoked !== undefined && rt.isRevoked !== args.where.isRevoked) continue;
            Object.assign(rt, args.data);
            count++;
          }
          return { count };
        },
      },

      deviceToken: {
        upsert: async (args: { create: Record<string, unknown>; update: Record<string, unknown> }) => {
          const key = `${String(args.create.userId)}:${String(args.create.deviceToken)}`;
          const record = { id: crypto.randomUUID(), ...args.create, ...args.update };
          db.deviceTokens.set(key, record);
          return record;
        },
        findMany: async () => [],
      },

      vendor: {
        findUnique: async (args: { where: { id?: string; userId?: string } }) => {
          if (args.where.id) return db.vendors.get(args.where.id) ?? null;
          if (args.where.userId) {
            return Array.from(db.vendors.values()).find((v) => v.userId === args.where.userId) ?? null;
          }
          return null;
        },
        count: async () => db.vendors.size,
      },

      shop: {
        findUnique: async (args: { where: { id: string } }) => {
          return db.shops.get(args.where.id) ?? null;
        },
        findMany: async (args?: { where?: { vendorId?: string } }) => {
          const list = Array.from(db.shops.values());
          if (args?.where?.vendorId) {
            return list.filter((s) => s.vendorId === args.where?.vendorId);
          }
          return list;
        },
        count: async () => db.shops.size,
      },

      shopProduct: {
        findUnique: async (args: { where: { id: string } }) => {
          const sp = db.shopProducts.get(args.where.id);
          if (!sp) return null;
          return {
            ...sp,
            product: db.products.get(sp.productId) ?? null,
            inventory: db.inventory.get(sp.id) ?? null,
            shop: db.shops.get(sp.shopId) ?? null,
          };
        },
      },

      address: {
        findUnique: async (args: { where: { id: string } }) => {
          return db.addresses.get(args.where.id) ?? null;
        },
      },

      cart: {
        findFirst: async (args: { where: { userId?: string } }) => {
          const cart = Array.from(db.carts.values()).find((c) => c.userId === args.where.userId);
          if (!cart) return null;
          const items = Array.from(db.cartItems.values())
            .filter((ci) => ci.cartId === cart.id)
            .map((ci) => {
              const sp = db.shopProducts.get(ci.shopProductId);
              return {
                ...ci,
                shopProduct: sp
                  ? {
                      ...sp,
                      product: db.products.get(sp.productId) ?? null,
                      inventory: db.inventory.get(sp.id) ?? null,
                    }
                  : null,
              };
            });
          if (items.length === 0) return null;
          return {
            ...cart,
            shop: db.shops.get(cart.shopId) ?? null,
            items,
          };
        },
        deleteMany: async (args: { where: { userId?: string; shopId?: string } }) => {
          let count = 0;
          for (const [id, c] of db.carts.entries()) {
            if (args.where.userId && c.userId !== args.where.userId) continue;
            if (args.where.shopId && c.shopId !== args.where.shopId) continue;
            db.carts.delete(id);
            for (const [ciId, ci] of db.cartItems.entries()) {
              if (ci.cartId === id) db.cartItems.delete(ciId);
            }
            count++;
          }
          return { count };
        },
      },

      coupon: {
        findUnique: async () => null,
        create: async (args: { data: Record<string, unknown> }) => ({
          id: crypto.randomUUID(),
          ...args.data,
        }),
      },

      order: {
        create: async (args: { data: Partial<OrderRecord> & { orderNumber: string; userId: string; shopId: string; addressId: string } }) => {
          const now = new Date();
          const record: OrderRecord = {
            id: crypto.randomUUID(),
            orderNumber: args.data.orderNumber,
            userId: args.data.userId,
            shopId: args.data.shopId,
            addressId: args.data.addressId,
            status: args.data.status ?? OrderStatus.PENDING,
            deliveryMode: args.data.deliveryMode ?? DeliveryMode.YOURMART_MANAGED,
            paymentMethod: args.data.paymentMethod ?? PaymentMethod.ONLINE_RAZORPAY,
            paymentStatus: args.data.paymentStatus ?? PaymentStatus.PENDING,
            subtotal: Number(args.data.subtotal ?? 0),
            deliveryFee: Number(args.data.deliveryFee ?? 0),
            packagingFee: Number(args.data.packagingFee ?? 0),
            taxAmount: Number(args.data.taxAmount ?? 0),
            discountAmount: Number(args.data.discountAmount ?? 0),
            totalAmount: Number(args.data.totalAmount ?? 0),
            customerNotes: args.data.customerNotes,
            reservationExpiresAt: args.data.reservationExpiresAt ?? null,
            inventoryCommittedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          db.orders.set(record.id, record);
          return record;
        },
        findUnique: async (args: { where: { id: string } }) => {
          const order = db.orders.get(args.where.id);
          return order ? db.enrichOrder(order) : null;
        },
        findMany: async (args?: { where?: { shop?: { vendorId?: string }; shopId?: string } }) => {
          let list = Array.from(db.orders.values());
          if (args?.where?.shop?.vendorId) {
            const vendorShopIds = new Set(
              Array.from(db.shops.values())
                .filter((s) => s.vendorId === args.where?.shop?.vendorId)
                .map((s) => s.id),
            );
            list = list.filter((o) => vendorShopIds.has(o.shopId));
          }
          if (args?.where?.shopId) {
            list = list.filter((o) => o.shopId === args.where?.shopId);
          }
          return list.map((o) => db.enrichOrder(o));
        },
        count: async () => db.orders.size,
        aggregate: async () => ({ _sum: { totalAmount: 0 } }),
        update: async (args: { where: { id: string }; data: Partial<OrderRecord> }) => {
          const order = db.orders.get(args.where.id);
          if (!order) throw new Error(`Order ${args.where.id} not found`);
          Object.assign(order, args.data, { updatedAt: new Date() });
          return db.enrichOrder(order);
        },
        updateMany: async (args: {
          where: {
            id?: string;
            status?: OrderStatus;
            paymentStatus?: { not?: PaymentStatus };
            inventoryCommittedAt?: null;
          };
          data: Partial<OrderRecord>;
        }) => {
          let count = 0;
          for (const order of db.orders.values()) {
            if (args.where.id && order.id !== args.where.id) continue;
            if (args.where.status && order.status !== args.where.status) continue;
            if (
              args.where.paymentStatus?.not &&
              order.paymentStatus === args.where.paymentStatus.not
            ) {
              continue;
            }
            if (
              args.where.inventoryCommittedAt === null &&
              order.inventoryCommittedAt !== null
            ) {
              continue;
            }
            Object.assign(order, args.data, { updatedAt: new Date() });
            count++;
          }
          return { count };
        },
      },

      orderItem: {
        createMany: async (args: { data: Array<Omit<OrderItemRecord, 'id'>> }) => {
          for (const item of args.data) {
            const list = db.orderItems.get(item.orderId) ?? [];
            list.push({ id: crypto.randomUUID(), ...item });
            db.orderItems.set(item.orderId, list);
          }
          return { count: args.data.length };
        },
      },

      orderStatusHistory: {
        create: async (args: { data: Record<string, unknown> }) => {
          const rec = { id: crypto.randomUUID(), createdAt: new Date(), ...args.data };
          db.orderStatusHistory.push(rec);
          return rec;
        },
      },

      payment: {
        create: async (args: {
          data: {
            orderId: string;
            provider: string;
            razorpayOrderId?: string;
            razorpayPaymentId?: string;
            amount: number;
            status: PaymentStatus;
          };
        }) => {
          const rec: PaymentRecord = {
            id: crypto.randomUUID(),
            orderId: args.data.orderId,
            provider: args.data.provider,
            razorpayOrderId: args.data.razorpayOrderId ?? null,
            razorpayPaymentId: args.data.razorpayPaymentId ?? null,
            amount: Number(args.data.amount),
            status: args.data.status,
            createdAt: new Date(),
          };
          db.payments.set(rec.id, rec);
          return rec;
        },
        findFirst: async (args: { where: { razorpayOrderId?: string; orderId?: string } }) => {
          const found = Array.from(db.payments.values()).find((p) => {
            if (args.where.razorpayOrderId && p.razorpayOrderId !== args.where.razorpayOrderId) {
              return false;
            }
            if (args.where.orderId && p.orderId !== args.where.orderId) return false;
            return true;
          });
          if (!found) return null;
          const order = db.orders.get(found.orderId);
          return {
            ...found,
            order: order ? db.enrichOrder(order) : null,
          };
        },
        update: async (args: { where: { id: string }; data: Partial<PaymentRecord> }) => {
          const existing = db.payments.get(args.where.id);
          if (!existing) throw new Error('Payment not found');
          Object.assign(existing, args.data);
          return existing;
        },
        updateMany: async () => ({ count: 0 }),
      },

      paymentWebhookEvent: {
        findUnique: async (args: { where: { eventId: string } }) => {
          return db.webhookEvents.get(args.where.eventId) ?? null;
        },
        create: async (args: { data: { eventId: string; provider: string; payload: unknown } }) => {
          if (db.webhookEvents.has(args.data.eventId)) {
            const err = new Error('Unique constraint failed') as Error & { code: string };
            err.code = 'P2002';
            throw err;
          }
          const rec = {
            id: crypto.randomUUID(),
            eventId: args.data.eventId,
            provider: args.data.provider,
            payload: args.data.payload,
          };
          db.webhookEvents.set(args.data.eventId, rec);
          return rec;
        },
      },

      deliveryPartner: {
        findUnique: async (args: { where: { userId?: string; id?: string } }) => {
          if (args.where.id) return db.deliveryPartners.get(args.where.id) ?? null;
          if (args.where.userId) {
            return (
              Array.from(db.deliveryPartners.values()).find((dp) => dp.userId === args.where.userId) ??
              null
            );
          }
          return null;
        },
        create: async (args: { data: { userId: string; vehicleType?: string } }) => {
          const rec: DeliveryPartnerRecord = {
            id: crypto.randomUUID(),
            userId: args.data.userId,
            vehicleType: args.data.vehicleType ?? 'BIKE',
            isVerified: false,
            isOnline: false,
            currentLat: null,
            currentLng: null,
          };
          db.deliveryPartners.set(rec.id, rec);
          return rec;
        },
      },

      delivery: {
        findMany: async (args?: { where?: { status?: DeliveryStatus } }) => {
          let list = Array.from(db.deliveries.values());
          if (args?.where?.status) {
            list = list.filter((d) => d.status === args.where?.status);
          }
          return list.map((d) => {
            const order = db.orders.get(d.orderId);
            return {
              ...d,
              order: order ? db.enrichOrder(order) : null,
            };
          });
        },
        findUnique: async (args: {
          where: { id: string };
          include?: { assignments?: { where?: { partnerId?: string; status?: string } } };
        }) => {
          const d = db.deliveries.get(args.where.id);
          if (!d) return null;
          const order = db.orders.get(d.orderId);
          let assignments = db.deliveryAssignments.filter((a) => a.deliveryId === d.id);
          const filter = args.include?.assignments?.where;
          if (filter?.partnerId) {
            assignments = assignments.filter((a) => a.partnerId === filter.partnerId);
          }
          if (filter?.status) {
            assignments = assignments.filter((a) => a.status === filter.status);
          }
          return {
            ...d,
            order: order ? db.enrichOrder(order) : null,
            assignments,
          };
        },
        update: async (args: { where: { id: string }; data: Partial<DeliveryRecord> }) => {
          const d = db.deliveries.get(args.where.id);
          if (!d) throw new Error('Delivery not found');
          Object.assign(d, args.data);
          return d;
        },
      },

      deliveryAssignment: {
        create: async (args: { data: { deliveryId: string; partnerId: string; status: string } }) => {
          const rec: DeliveryAssignmentRecord = {
            id: crypto.randomUUID(),
            deliveryId: args.data.deliveryId,
            partnerId: args.data.partnerId,
            status: args.data.status,
            createdAt: new Date(),
          };
          db.deliveryAssignments.push(rec);
          return rec;
        },
      },

      notification: {
        create: async (args: { data: Record<string, unknown> }) => {
          const rec = { id: crypto.randomUUID(), createdAt: new Date(), ...args.data };
          db.notifications.push(rec);
          return rec;
        },
      },

      auditLog: {
        create: async (args: { data: Record<string, unknown> }) => {
          const rec = { id: crypto.randomUUID(), createdAt: new Date(), ...args.data };
          db.auditLogs.push(rec);
          return rec;
        },
        findMany: async () => db.auditLogs,
        count: async () => db.auditLogs.length,
      },
    };

    return prismaClient;
  }
}

// ---------------------------------------------------------------------------
// E2E Test Suite covering ALL 13 Phase 7 Verification Scenarios
// ---------------------------------------------------------------------------
describe('Phase 7 System Verification — 13 End-to-End Scenarios (AppModule + Supertest)', () => {
  let app: INestApplication;
  let db: InMemoryDatabase;
  let redisMock: InMemoryRedisMock;
  let queueService: QueueService;
  let stockReservationProcessor: StockReservationProcessor;

  // Cross-scenario tokens & IDs captured from live HTTP auth flows
  let customerToken = '';
  let customerRefreshToken = '';
  let customerUserId = '';

  let vendorToken = '';
  let vendorRefreshToken = '';
  let vendorUserId = '';

  let deliveryToken = '';
  let deliveryUserId = '';

  let driver2Token = '';
  let vendorBToken = '';

  let createdOrderId = '';
  let createdRazorpayOrderId = 'order_e2e_rzp_001';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
    process.env.RAZORPAY_TEST_STUB = 'true';
    process.env.CORS_ORIGINS = 'http://localhost:3000';

    db = new InMemoryDatabase();
    redisMock = new InMemoryRedisMock();
    const adminHash = await bcrypt.hash(ADMIN_PASSWORD, 4);
    db.seedBaseData(adminHash);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(db.createPrismaClientMock())
      .overrideProvider(RedisService)
      .useValue(redisMock)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalInterceptors(new TransformInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1');

    await app.init();

    queueService = moduleFixture.get(QueueService);
    stockReservationProcessor = moduleFixture.get(StockReservationProcessor);
  });

  afterAll(async () => {
    await app.close();
  });

  async function loginViaOtp(phone: string, accountType: UserRole) {
    const sendRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phone, accountType })
      .expect(200);

    expect(sendRes.body.success).toBe(true);
    const otp =
      sendRes.body.data?.devOtp ?? redisMock.getRaw(`auth:otp:${accountType}:${phone}`);
    expect(otp).toMatch(/^\d{6}$/);

    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ phone, otp, accountType })
      .expect(200);

    expect(verifyRes.body.success).toBe(true);
    return verifyRes.body.data as {
      accessToken: string;
      refreshToken: string;
      accountType: UserRole;
      sessionId: string;
      user: { id: string; phone: string; role: UserRole; accountType: UserRole };
    };
  }

  // -------------------------------------------------------------------------
  // Scenario 1: Customer OTP login -> Customer-only access
  // -------------------------------------------------------------------------
  it('1. Customer OTP login grants Customer-only access and blocks Vendor/Delivery/Admin routes', async () => {
    const auth = await loginViaOtp(SHARED_PHONE, UserRole.CUSTOMER);
    customerToken = auth.accessToken;
    customerRefreshToken = auth.refreshToken;
    customerUserId = auth.user.id;

    expect(auth.accountType).toBe(UserRole.CUSTOMER);
    expect(auth.user.role).toBe(UserRole.CUSTOMER);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(meRes.body.data.id).toBe(customerUserId);
    expect(meRes.body.data.role).toBe(UserRole.CUSTOMER);

    // Blocked from Vendor, Delivery, and Admin endpoints
    await request(app.getHttpServer())
      .get('/api/v1/vendor/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/delivery/jobs')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  // -------------------------------------------------------------------------
  // Scenario 2: Vendor OTP login -> Vendor-only access
  // -------------------------------------------------------------------------
  it('2. Vendor OTP login on same phone creates isolated Vendor identity with Vendor-only access', async () => {
    const auth = await loginViaOtp(SHARED_PHONE, UserRole.VENDOR);
    vendorToken = auth.accessToken;
    vendorRefreshToken = auth.refreshToken;
    vendorUserId = auth.user.id;

    expect(auth.accountType).toBe(UserRole.VENDOR);
    expect(vendorUserId).not.toBe(customerUserId);

    // Attach approved vendor profile & shop to this vendor user
    db.attachVendorAForUser(vendorUserId);

    const vendorOrdersRes = await request(app.getHttpServer())
      .get('/api/v1/vendor/orders')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);
    expect(vendorOrdersRes.body.success).toBe(true);

    // Blocked from Delivery and Admin endpoints
    await request(app.getHttpServer())
      .get('/api/v1/delivery/jobs')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(403);
  });

  // -------------------------------------------------------------------------
  // Scenario 3: Delivery OTP login -> Delivery-only access
  // -------------------------------------------------------------------------
  it('3. Delivery OTP login on same phone creates isolated Delivery identity with Delivery-only access', async () => {
    const auth = await loginViaOtp(SHARED_PHONE, UserRole.DELIVERY_PARTNER);
    deliveryToken = auth.accessToken;
    deliveryUserId = auth.user.id;

    expect(auth.accountType).toBe(UserRole.DELIVERY_PARTNER);
    expect(deliveryUserId).not.toBe(customerUserId);
    expect(deliveryUserId).not.toBe(vendorUserId);

    // Attach verified delivery partner profile
    db.attachDriver1ForUser(deliveryUserId);

    const jobsRes = await request(app.getHttpServer())
      .get('/api/v1/delivery/jobs')
      .set('Authorization', `Bearer ${deliveryToken}`)
      .expect(200);
    expect(jobsRes.body.success).toBe(true);
    expect(Array.isArray(jobsRes.body.data)).toBe(true);

    // Blocked from Vendor and Admin endpoints
    await request(app.getHttpServer())
      .get('/api/v1/vendor/orders')
      .set('Authorization', `Bearer ${deliveryToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${deliveryToken}`)
      .expect(403);
  });

  // -------------------------------------------------------------------------
  // Scenario 4: Account switching / cross-role token isolation
  // -------------------------------------------------------------------------
  it('4. Account switching and session logout maintain strict cross-role token isolation', async () => {
    // Switching between Customer, Vendor, Delivery tokens returns strictly scoped identities
    const [custMe, vendMe, delivMe] = await Promise.all([
      request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${vendorToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${deliveryToken}`)
        .expect(200),
    ]);

    expect(custMe.body.data.id).toBe(customerUserId);
    expect(custMe.body.data.role).toBe(UserRole.CUSTOMER);
    expect(vendMe.body.data.id).toBe(vendorUserId);
    expect(vendMe.body.data.role).toBe(UserRole.VENDOR);
    expect(delivMe.body.data.id).toBe(deliveryUserId);
    expect(delivMe.body.data.role).toBe(UserRole.DELIVERY_PARTNER);

    // Revoking Vendor refresh session MUST NOT revoke Customer refresh session on same phone
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ refreshToken: vendorRefreshToken })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: vendorRefreshToken })
      .expect(401);

    const custRefreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: customerRefreshToken })
      .expect(200);

    expect(custRefreshRes.body.data.accountType).toBe(UserRole.CUSTOMER);
    expect(typeof custRefreshRes.body.data.accessToken).toBe('string');
    customerToken = custRefreshRes.body.data.accessToken;
    customerRefreshToken = custRefreshRes.body.data.refreshToken;
  });

  // -------------------------------------------------------------------------
  // Scenario 5: Customer checkout preview & create-order -> deterministic fees
  // -------------------------------------------------------------------------
  it('5. Customer checkout preview & create-order compute deterministic fees/paise and reserve stock', async () => {
    // Cart has 2 x ₹200 = ₹400 subtotal (< ₹500 free threshold -> ₹25 base delivery + ₹10 packaging + ₹20 GST (5%) = ₹455 / 45500 paise)
    db.attachAddressAndCartForCustomer(customerUserId, 2);

    const previewRes = await request(app.getHttpServer())
      .post('/api/v1/checkout/preview')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ addressId: IDS.address1 })
      .expect(201);

    const preview = previewRes.body.data;
    expect(preview.subtotal).toBe(400);
    expect(preview.deliveryFee).toBe(25);
    expect(preview.packagingFee).toBe(10);
    expect(preview.taxAmount).toBe(20);
    expect(preview.discountAmount).toBe(0);
    expect(preview.totalAmount).toBe(455);
    expect(preview.totalPaise).toBe(45500);

    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/checkout/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        addressId: IDS.address1,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
      })
      .expect(201);

    const order = orderRes.body.data;
    createdOrderId = order.id;
    expect(order.status).toBe(OrderStatus.PENDING);
    expect(order.totalAmount).toBe(455);

    // Inventory atomically reserved: 10 -> quantity 8, reserved 2
    const inv = db.inventory.get(IDS.shopProduct1);
    expect(inv?.quantity).toBe(8);
    expect(inv?.reservedQuantity).toBe(2);

    // Cart cleared after order placement
    expect(db.carts.size).toBe(0);

    // Stock reservation expiry job enqueued
    const pendingJobs = await queueService.getPendingCount(QUEUE_NAMES.STOCK_RESERVATIONS);
    expect(pendingJobs).toBeGreaterThanOrEqual(1);
  });

  // -------------------------------------------------------------------------
  // Scenario 6: Duplicate Razorpay webhook -> no duplicate settlement
  // -------------------------------------------------------------------------
  it('6. Duplicate Razorpay webhooks settle payment and commit stock strictly once', async () => {
    // Link payment record with deterministic Razorpay order ID
    const payment = Array.from(db.payments.values()).find((p) => p.orderId === createdOrderId);
    expect(payment).toBeDefined();
    if (payment) {
      payment.razorpayOrderId = createdRazorpayOrderId;
    }

    const webhookPayload = {
      event: 'order.paid',
      payload: {
        order: { entity: { id: createdRazorpayOrderId, amount: 45500, status: 'paid' } },
        payment: {
          entity: {
            id: 'pay_e2e_001',
            order_id: createdRazorpayOrderId,
            amount: 45500,
            status: 'captured',
          },
        },
      },
    };
    const rawBody = JSON.stringify(webhookPayload);
    const validSignature = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    // First delivery settles payment and commits reserved stock (reserved: 2 -> 0, quantity stays 8)
    const firstRes = await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/webhook')
      .set('x-razorpay-signature', validSignature)
      .set('x-razorpay-event-id', 'evt_e2e_duplicate_001')
      .send(webhookPayload)
      .expect(201);

    expect(firstRes.body.data.status).toBe('ok');
    expect(db.orders.get(createdOrderId)?.paymentStatus).toBe(PaymentStatus.COMPLETED);
    expect(db.orders.get(createdOrderId)?.inventoryCommittedAt).not.toBeNull();
    expect(db.inventory.get(IDS.shopProduct1)?.quantity).toBe(8);
    expect(db.inventory.get(IDS.shopProduct1)?.reservedQuantity).toBe(0);

    // Exact replay with same event ID -> idempotent short-circuit
    const duplicateRes = await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/webhook')
      .set('x-razorpay-signature', validSignature)
      .set('x-razorpay-event-id', 'evt_e2e_duplicate_001')
      .send(webhookPayload)
      .expect(201);

    expect(duplicateRes.body.data.status).toBe('already_processed');

    // Second distinct event (payment.captured) for already-committed order -> inventory_committed_at guard skips double commit
    // Add synthetic reserved stock from another order to prove commitStockBatch is NOT called again
    const invBeforeSecondEvent = db.inventory.get(IDS.shopProduct1);
    if (invBeforeSecondEvent) {
      invBeforeSecondEvent.reservedQuantity = 3;
    }

    const secondEventPayload = {
      ...webhookPayload,
      event: 'payment.captured',
    };
    const secondSig = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(JSON.stringify(secondEventPayload))
      .digest('hex');

    await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/webhook')
      .set('x-razorpay-signature', secondSig)
      .set('x-razorpay-event-id', 'evt_e2e_captured_002')
      .send(secondEventPayload)
      .expect(201);

    // Other order's reservedQuantity (3) MUST remain untouched
    expect(db.inventory.get(IDS.shopProduct1)?.reservedQuantity).toBe(3);
    if (invBeforeSecondEvent) {
      invBeforeSecondEvent.reservedQuantity = 0;
    }
  });

  // -------------------------------------------------------------------------
  // Scenario 7: Insufficient stock -> reservation rejected safely (409)
  // -------------------------------------------------------------------------
  it('7. Insufficient stock rejects checkout preview and create-order with 409 Conflict without mutating stock', async () => {
    const inv = db.inventory.get(IDS.shopProduct1)!;
    inv.quantity = 2;
    inv.reservedQuantity = 0;

    db.attachAddressAndCartForCustomer(customerUserId, 50);

    await request(app.getHttpServer())
      .post('/api/v1/checkout/preview')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ addressId: IDS.address1 })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/checkout/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        addressId: IDS.address1,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
      })
      .expect(409);

    expect(inv.quantity).toBe(2);
    expect(inv.reservedQuantity).toBe(0);
  });

  // -------------------------------------------------------------------------
  // Scenario 8: Vendor rejects order -> inventory released / restocked
  // -------------------------------------------------------------------------
  it('8. Vendor rejecting an order releases reserved stock (uncommitted) or restocks shelf stock (committed) and blocks cross-vendor tampering', async () => {
    // 8a. Uncommitted PENDING order -> releaseStockBatch restores quantity & decrements reservedQuantity
    const inv = db.inventory.get(IDS.shopProduct1)!;
    inv.quantity = 10;
    inv.reservedQuantity = 0;
    db.attachAddressAndCartForCustomer(customerUserId, 3);

    const unpaidOrderRes = await request(app.getHttpServer())
      .post('/api/v1/checkout/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        addressId: IDS.address1,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
      })
      .expect(201);

    const unpaidOrderId = unpaidOrderRes.body.data.id as string;
    expect(inv.quantity).toBe(7);
    expect(inv.reservedQuantity).toBe(3);

    // Cross-vendor guard: Vendor B MUST get 403 Forbidden trying to reject Vendor A's order
    const vendorBAuth = await loginViaOtp(VENDOR_B_PHONE, UserRole.VENDOR);
    vendorBToken = vendorBAuth.accessToken;

    await request(app.getHttpServer())
      .post(`/api/v1/vendor/orders/${unpaidOrderId}/reject`)
      .set('Authorization', `Bearer ${vendorBToken}`)
      .send({ reason: 'Unauthorized attempt' })
      .expect(403);

    // Legitimate Vendor A rejects unpaid order -> releaseStockBatch (7 -> 10, reserved 3 -> 0)
    await request(app.getHttpServer())
      .post(`/api/v1/vendor/orders/${unpaidOrderId}/reject`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ reason: 'Item unavailable' })
      .expect(201);

    expect(db.orders.get(unpaidOrderId)?.status).toBe(OrderStatus.REJECTED);
    expect(inv.quantity).toBe(10);
    expect(inv.reservedQuantity).toBe(0);

    // 8b. Committed order (inventoryCommittedAt != null) -> restockCommittedBatch restores shelf quantity without touching reservedQuantity
    inv.quantity = 8;
    inv.reservedQuantity = 1; // belongs to another concurrent order
    await request(app.getHttpServer())
      .post(`/api/v1/vendor/orders/${createdOrderId}/reject`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ reason: 'Shop closing early' })
      .expect(201);

    expect(db.orders.get(createdOrderId)?.status).toBe(OrderStatus.REJECTED);
    expect(inv.quantity).toBe(10); // +2 restocked
    expect(inv.reservedQuantity).toBe(1); // concurrent order's reservation untouched!
  });

  // -------------------------------------------------------------------------
  // Scenario 9: Driver accepts job -> atomic single-winner assignment (409)
  // -------------------------------------------------------------------------
  it('9. Driver job acceptance is atomic single-winner; second driver receives 409 Conflict', async () => {
    // Seed an order READY_FOR_PICKUP and an UNASSIGNED delivery job
    const now = new Date();
    db.orders.set(IDS.orderDeliveryTarget, {
      id: IDS.orderDeliveryTarget,
      orderNumber: 'YM-E2E-DLV-001',
      userId: customerUserId,
      shopId: IDS.shopA,
      addressId: IDS.address1,
      status: OrderStatus.READY_FOR_PICKUP,
      deliveryMode: DeliveryMode.YOURMART_MANAGED,
      paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
      paymentStatus: PaymentStatus.COMPLETED,
      subtotal: 400,
      deliveryFee: 25,
      packagingFee: 10,
      taxAmount: 20,
      discountAmount: 0,
      totalAmount: 455,
      reservationExpiresAt: null,
      inventoryCommittedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    db.orderItems.set(IDS.orderDeliveryTarget, [
      {
        id: 'oi-dlv-1',
        orderId: IDS.orderDeliveryTarget,
        shopProductId: IDS.shopProduct1,
        productName: 'Organic Basmati Rice 5kg',
        unitPrice: 200,
        quantity: 2,
        totalPrice: 400,
      },
    ]);
    db.deliveries.set(IDS.delivery1, {
      id: IDS.delivery1,
      orderId: IDS.orderDeliveryTarget,
      status: DeliveryStatus.UNASSIGNED,
      otp: null,
      pickedUpAt: null,
      deliveredAt: null,
      createdAt: now,
    });

    // Authenticate Driver 2
    const driver2Auth = await loginViaOtp(DRIVER_2_PHONE, UserRole.DELIVERY_PARTNER);
    driver2Token = driver2Auth.accessToken;

    // Driver 1 claims job -> succeeds
    const acceptRes = await request(app.getHttpServer())
      .post(`/api/v1/delivery/jobs/${IDS.delivery1}/accept`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .expect(201);

    expect(acceptRes.body.data.status).toBe(DeliveryStatus.ASSIGNED);
    expect(acceptRes.body.data.otp).toMatch(/^\d{6}$/);

    // Driver 2 attempts to claim same job -> 409 Conflict
    await request(app.getHttpServer())
      .post(`/api/v1/delivery/jobs/${IDS.delivery1}/accept`)
      .set('Authorization', `Bearer ${driver2Token}`)
      .expect(409);
  });

  // -------------------------------------------------------------------------
  // Scenario 10: Invalid delivery OTP -> delivery not completed (400)
  // -------------------------------------------------------------------------
  it('10. Invalid delivery handover OTP is rejected with 400 BadRequest; valid OTP completes delivery', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/delivery/jobs/${IDS.delivery1}/picked-up`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .expect(201);

    const delivery = db.deliveries.get(IDS.delivery1)!;
    const validOtp = delivery.otp!;
    const wrongOtp = validOtp === '000000' ? '111111' : '000000';

    // Wrong OTP -> 400 Bad Request, delivery NOT completed
    await request(app.getHttpServer())
      .post(`/api/v1/delivery/jobs/${IDS.delivery1}/delivered`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({ otp: wrongOtp })
      .expect(400);

    expect(db.deliveries.get(IDS.delivery1)?.status).toBe(DeliveryStatus.PICKED_UP);
    expect(db.orders.get(IDS.orderDeliveryTarget)?.status).toBe(OrderStatus.OUT_FOR_DELIVERY);

    // Valid OTP -> completes delivery
    const deliveredRes = await request(app.getHttpServer())
      .post(`/api/v1/delivery/jobs/${IDS.delivery1}/delivered`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({ otp: validOtp })
      .expect(201);

    expect(deliveredRes.body.data.status).toBe(DeliveryStatus.DELIVERED);
    expect(db.orders.get(IDS.orderDeliveryTarget)?.status).toBe(OrderStatus.DELIVERED);
  });

  // -------------------------------------------------------------------------
  // Scenario 11: Unauthorized admin request -> rejected (401/403 + CSRF)
  // -------------------------------------------------------------------------
  it('11. Unauthorized admin requests (missing auth, non-admin JWT, CSRF origin mismatch) are rejected', async () => {
    // 11a. No token / cookie -> 401 Unauthorized
    await request(app.getHttpServer()).get('/api/v1/admin/dashboard').expect(401);

    // 11b. Non-admin JWT -> 403 Forbidden
    await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    // 11c. Admin cookie login succeeds and enforces CSRF Origin on state-changing routes
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
      .expect(200);

    const setCookies = loginRes.headers['set-cookie'] as unknown as string[] | undefined;
    expect(Array.isArray(setCookies)).toBe(true);
    const accessCookie = (setCookies ?? []).find((c) =>
      c.startsWith(`${ADMIN_ACCESS_COOKIE_NAME}=`),
    );
    expect(accessCookie).toBeDefined();
    expect(accessCookie).toContain('HttpOnly');

    const cookiePair = (accessCookie ?? '').split(';')[0] ?? '';

    // Valid cookie on GET /admin/auth/me -> 200 OK
    await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Cookie', cookiePair)
      .expect(200);

    // Cookie auth on POST with cross-origin evil Origin header -> 403 Forbidden (CSRF)
    await request(app.getHttpServer())
      .post('/api/v1/admin/coupons')
      .set('Cookie', cookiePair)
      .set('Origin', 'https://evil-attacker.example.com')
      .send({
        code: 'EVIL99',
        discountType: 'FLAT',
        discountValue: 99,
        minOrderValue: 100,
        validUntil: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .expect(403);
  });

  // -------------------------------------------------------------------------
  // Scenario 12: Queue reservation 15m expiry -> cancels unpaid, skips paid
  // -------------------------------------------------------------------------
  it('12. 15-minute stock reservation expiry cancels unpaid PENDING order & releases stock while leaving paid orders untouched', async () => {
    const inv = db.inventory.get(IDS.shopProduct1)!;
    inv.quantity = 10;
    inv.reservedQuantity = 0;

    // Place unpaid order (reserves 2 units: qty 10 -> 8, reserved 0 -> 2)
    db.attachAddressAndCartForCustomer(customerUserId, 2);
    const unpaidRes = await request(app.getHttpServer())
      .post('/api/v1/checkout/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        addressId: IDS.address1,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
      })
      .expect(201);
    const unpaidOrderId = unpaidRes.body.data.id as string;

    // Place second order and mark it PAID + committed (reserves 2 units: qty 8 -> 6, then committed: reserved 2 -> 0)
    db.attachAddressAndCartForCustomer(customerUserId, 2);
    const paidRes = await request(app.getHttpServer())
      .post('/api/v1/checkout/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        addressId: IDS.address1,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
      })
      .expect(201);
    const paidOrderId = paidRes.body.data.id as string;
    const paidOrder = db.orders.get(paidOrderId)!;
    paidOrder.paymentStatus = PaymentStatus.COMPLETED;
    paidOrder.inventoryCommittedAt = new Date();
    inv.reservedQuantity -= 2; // simulate commitStockBatch

    expect(inv.quantity).toBe(6);
    expect(inv.reservedQuantity).toBe(2);

    // Fire 15m expiry processor on UNPAID order -> cancelled & stock released (6 -> 8, reserved 2 -> 0)
    const unpaidOutcome = await stockReservationProcessor.handleExpiryJob({
      id: `expire-order-${unpaidOrderId}`,
      queue: QUEUE_NAMES.STOCK_RESERVATIONS,
      payload: { orderId: unpaidOrderId },
      runAt: Date.now(),
      createdAt: Date.now() - 15 * 60_000,
      attempts: 1,
      maxAttempts: 3,
      backoffMs: 1000,
    });

    expect(unpaidOutcome.released).toBe(true);
    expect(unpaidOutcome.reason).toBe('EXPIRED_AND_RELEASED');
    expect(db.orders.get(unpaidOrderId)?.status).toBe(OrderStatus.CANCELLED);
    expect(inv.quantity).toBe(8);
    expect(inv.reservedQuantity).toBe(0);

    // Fire 15m expiry processor on PAID order -> skipped, untouched
    const paidOutcome = await stockReservationProcessor.handleExpiryJob({
      id: `expire-order-${paidOrderId}`,
      queue: QUEUE_NAMES.STOCK_RESERVATIONS,
      payload: { orderId: paidOrderId },
      runAt: Date.now(),
      createdAt: Date.now() - 15 * 60_000,
      attempts: 1,
      maxAttempts: 3,
      backoffMs: 1000,
    });

    expect(paidOutcome.released).toBe(false);
    expect(paidOutcome.reason).toBe('ORDER_ALREADY_PAID');
    expect(db.orders.get(paidOrderId)?.status).toBe(OrderStatus.PENDING);
    expect(inv.quantity).toBe(8);
    expect(inv.reservedQuantity).toBe(0);
  });

  // -------------------------------------------------------------------------
  // Scenario 13: Backup/restore script static & dry-run verification
  // -------------------------------------------------------------------------
  it('13. Backup/restore script passes bash syntax check, list dry-run, and rejects corrupt restore archives safely', () => {
    const repoRoot = path.resolve(__dirname, '../../..');
    const scriptPath = path.join(repoRoot, 'infrastructure/scripts/backup-restore.sh');
    expect(fs.existsSync(scriptPath)).toBe(true);

    // Static syntax verification (`bash -n`)
    execFileSync('bash', ['-n', scriptPath], { encoding: 'utf8' });

    // Verify no `docker exec -t` pseudo-TTY bug exists in script
    const scriptSource = fs.readFileSync(scriptPath, 'utf8');
    expect(scriptSource).not.toMatch(/docker\s+exec\s+-[a-zA-Z]*t/);
    expect(scriptSource).toContain('ON_ERROR_STOP=1');

    // Dry-run `list` subcommand against an isolated temp backup directory
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yourmart-backup-e2e-'));
    try {
      const listOut = execFileSync('bash', [scriptPath, 'list'], {
        env: { ...process.env, BACKUP_DIR: tmpDir },
        encoding: 'utf8',
      });
      expect(listOut).toContain('No backups found.');

      // Dry-run `restore` rejects corrupt/non-gzip archive before invoking docker
      const corruptFile = path.join(tmpDir, 'corrupt.sql.gz');
      fs.writeFileSync(corruptFile, 'not-a-valid-gzip-stream');
      expect(() =>
        execFileSync('bash', [scriptPath, 'restore', '--yes', corruptFile], {
          env: { ...process.env, BACKUP_DIR: tmpDir },
          encoding: 'utf8',
          stdio: 'pipe',
        }),
      ).toThrow();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
