import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { Prisma } from '@prisma/client';

export interface StockInfo {
  shopProductId: string;
  quantity: number;
  reservedQuantity: number;
  effectiveStock: number;
  isLowStock: boolean;
}

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get real-time stock details for a shop product
   */
  async getStock(shopProductId: string): Promise<StockInfo> {
    const inv = await this.prisma.inventory.findUnique({
      where: { shopProductId },
    });

    if (!inv) {
      throw new NotFoundException(`Inventory for shop product ${shopProductId} not found`);
    }

    const effectiveStock = Math.max(inv.quantity, 0);
    return {
      shopProductId,
      quantity: inv.quantity,
      reservedQuantity: inv.reservedQuantity,
      effectiveStock,
      isLowStock: effectiveStock <= 5,
    };
  }

  /**
   * Merchant updates physical shelf stock count
   */
  async updateStock(shopProductId: string, newQuantity: number, vendorId: string): Promise<StockInfo> {
    // 1. Verify shop ownership
    const shopProduct = await this.prisma.shopProduct.findUnique({
      where: { id: shopProductId },
      include: { shop: true },
    });

    if (!shopProduct) {
      throw new NotFoundException(`Shop product ${shopProductId} not found`);
    }

    if (shopProduct.shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop product');
    }

    // 2. Update inventory
    const updated = await this.prisma.inventory.upsert({
      where: { shopProductId },
      update: { quantity: newQuantity },
      create: { shopProductId, quantity: newQuantity, reservedQuantity: 0 },
    });

    const effectiveStock = Math.max(updated.quantity, 0);
    return {
      shopProductId,
      quantity: updated.quantity,
      reservedQuantity: updated.reservedQuantity,
      effectiveStock,
      isLowStock: effectiveStock <= 5,
    };
  }

  /**
   * Atomically reserve stock batch during checkout
   * Ensures zero overselling under simultaneous race conditions
   */
  async reserveStockBatch(
    items: { shopProductId: string; quantity: number }[],
    externalTx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const sortedItems = [...items].sort((a, b) =>
      a.shopProductId.localeCompare(b.shopProductId),
    );
    const execute = async (tx: Prisma.TransactionClient) => {
      for (const item of sortedItems) {
        // Atomic single-query conditional decrement
        const rowsAffected: number = await tx.$executeRaw`
          UPDATE inventory
          SET 
            quantity = quantity - ${item.quantity},
            reserved_quantity = reserved_quantity + ${item.quantity},
            updated_at = NOW()
          WHERE 
            shop_product_id = ${item.shopProductId}::uuid
            AND quantity >= ${item.quantity};
        `;

        if (rowsAffected === 0) {
          // Check product details for descriptive error message
          const sp = await tx.shopProduct.findUnique({
            where: { id: item.shopProductId },
            include: { product: true, inventory: true },
          });

          const currentAvail = sp?.inventory ? Math.max(sp.inventory.quantity, 0) : 0;
          const name = sp?.product.name || item.shopProductId;

          throw new ConflictException(
            `Insufficient stock for "${name}". Requested: ${item.quantity}, Available: ${currentAvail}.`,
          );
        }
      }
      return true;
    };

    if (externalTx) {
      return await execute(externalTx);
    } else {
      return await this.prisma.$transaction(execute);
    }
  }

  /**
   * Atomically release reserved stock back to shelf (e.g. timeout, payment cancellation)
   */
  async releaseStockBatch(
    items: { shopProductId: string; quantity: number }[],
    externalTx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const sortedItems = [...items].sort((a, b) =>
      a.shopProductId.localeCompare(b.shopProductId),
    );
    const execute = async (tx: Prisma.TransactionClient) => {
      for (const item of sortedItems) {
        await tx.$executeRaw`
          UPDATE inventory
          SET 
            quantity = quantity + ${item.quantity},
            reserved_quantity = GREATEST(0, reserved_quantity - ${item.quantity}),
            updated_at = NOW()
          WHERE 
            shop_product_id = ${item.shopProductId}::uuid;
        `;
      }
      return true;
    };

    if (externalTx) {
      return await execute(externalTx);
    } else {
      return await this.prisma.$transaction(execute);
    }
  }

  /**
   * Atomically commit reserved stock upon payment success
   */
  async commitStockBatch(
    items: { shopProductId: string; quantity: number }[],
    externalTx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const sortedItems = [...items].sort((a, b) =>
      a.shopProductId.localeCompare(b.shopProductId),
    );
    const execute = async (tx: Prisma.TransactionClient) => {
      for (const item of sortedItems) {
        await tx.$executeRaw`
          UPDATE inventory
          SET 
            reserved_quantity = GREATEST(0, reserved_quantity - ${item.quantity}),
            updated_at = NOW()
          WHERE 
            shop_product_id = ${item.shopProductId}::uuid;
        `;
      }
      return true;
    };

    if (externalTx) {
      return await execute(externalTx);
    } else {
      return await this.prisma.$transaction(execute);
    }
  }

  /**
   * Atomically restock already-committed inventory back to shelf (e.g. post-payment cancellation/rejection)
   * Increments quantity ONLY without touching reserved_quantity
   */
  async restockCommittedBatch(
    items: { shopProductId: string; quantity: number }[],
    externalTx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const sortedItems = [...items].sort((a, b) =>
      a.shopProductId.localeCompare(b.shopProductId),
    );
    const execute = async (tx: Prisma.TransactionClient) => {
      for (const item of sortedItems) {
        await tx.$executeRaw`
          UPDATE inventory
          SET 
            quantity = quantity + ${item.quantity},
            updated_at = NOW()
          WHERE 
            shop_product_id = ${item.shopProductId}::uuid;
        `;
      }
      return true;
    };

    if (externalTx) {
      return await execute(externalTx);
    } else {
      return await this.prisma.$transaction(execute);
    }
  }

  /**
   * Get all items in a shop where effective stock is at or below threshold (default 5)
   */
  async getLowStockItems(shopId: string, vendorId: string, threshold = 5) {
    // 1. Verify shop ownership
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId } });
    if (!shop || shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop');
    }

    // 2. Fetch inventory items at or below threshold
    const items = await this.prisma.inventory.findMany({
      where: {
        shopProduct: { shopId },
        quantity: { lte: threshold },
      },
      include: {
        shopProduct: {
          include: {
            product: { select: { id: true, name: true, brand: true, baseImage: true } },
          },
        },
      },
      orderBy: { quantity: 'asc' },
    });

    return items.map((inv) => ({
      shopProductId: inv.shopProductId,
      productName: inv.shopProduct.product.name,
      brand: inv.shopProduct.product.brand,
      image: inv.shopProduct.product.baseImage,
      price: inv.shopProduct.price,
      quantity: inv.quantity,
      reservedQuantity: inv.reservedQuantity,
      effectiveStock: Math.max(inv.quantity, 0),
      isLowStock: true,
    }));
  }

  /**
   * List entire inventory for a shop
   */
  async getShopInventory(shopId: string, vendorId: string) {
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId } });
    if (!shop || shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop');
    }

    const items = await this.prisma.inventory.findMany({
      where: {
        shopProduct: { shopId },
      },
      include: {
        shopProduct: {
          include: {
            product: { select: { id: true, name: true, brand: true, baseImage: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return items.map((inv) => ({
      shopProductId: inv.shopProductId,
      productName: inv.shopProduct.product.name,
      brand: inv.shopProduct.product.brand,
      image: inv.shopProduct.product.baseImage,
      price: inv.shopProduct.price,
      quantity: inv.quantity,
      reservedQuantity: inv.reservedQuantity,
      effectiveStock: Math.max(inv.quantity, 0),
      isLowStock: Math.max(inv.quantity, 0) <= 5,
    }));
  }
}
