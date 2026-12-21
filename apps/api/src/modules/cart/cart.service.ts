import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import {
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';

@Injectable()
export class CartService {
  private readonly logger = new Logger(CartService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
  ) {}

  /**
   * Fetch customer's active cart with item details and subtotal
   */
  async getCart(userId: string) {
    const cart = await this.prisma.cart.findFirst({
      where: {
        userId,
        items: { some: {} }, // Has at least 1 item
      },
      include: {
        shop: {
          select: {
            id: true,
            name: true,
            slug: true,
            isOpen: true,
            minOrderAmount: true,
            deliveryRadiusKm: true,
            deliverySettings: true,
          },
        },
        items: {
          include: {
            variant: true,
            shopProduct: {
              include: {
                product: { select: { id: true, name: true, brand: true, baseImage: true } },
                inventory: { select: { quantity: true, reservedQuantity: true } },
              },
            },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (!cart) {
      return {
        cartId: null,
        shop: null,
        items: [],
        itemCount: 0,
        subtotal: 0,
      };
    }

    let subtotal = 0;
    const formattedItems = cart.items.map((item) => {
      const price = item.variant ? Number(item.variant.price) : Number(item.shopProduct.price);
      const totalItemPrice = price * item.quantity;
      subtotal += totalItemPrice;

      const availStock = item.shopProduct.inventory
        ? Math.max(item.shopProduct.inventory.quantity, 0)
        : 0;

      return {
        id: item.id,
        shopProductId: item.shopProductId,
        variantId: item.variantId ?? null,
        variantName: item.variant?.name ?? null,
        productName: item.shopProduct.product.name,
        brand: item.shopProduct.product.brand,
        image: item.shopProduct.product.baseImage,
        unitPrice: price,
        mrp: item.shopProduct.mrp ? Number(item.shopProduct.mrp) : null,
        quantity: item.quantity,
        totalItemPrice,
        inStock: availStock >= item.quantity,
        availableStock: availStock,
      };
    });

    return {
      cartId: cart.id,
      shop: cart.shop,
      items: formattedItems,
      itemCount: formattedItems.reduce((acc, curr) => acc + curr.quantity, 0),
      subtotal: Math.round(subtotal * 100) / 100,
    };
  }

  /**
   * Add item to cart with strict single-shop isolation
   */
  async addItem(userId: string, dto: AddCartItemDto) {
    const qty = dto.quantity || 1;

    // 1. Find shop product
    const shopProduct = await this.prisma.shopProduct.findUnique({
      where: { id: dto.shopProductId },
      include: {
        shop: true,
        inventory: true,
        product: true,
      },
    });

    if (!shopProduct || !shopProduct.isActive) {
      throw new NotFoundException('Product is currently unavailable or unlisted');
    }

    if (!shopProduct.shop.isOpen) {
      throw new BadRequestException(`"${shopProduct.shop.name}" is currently closed and not accepting orders.`);
    }

    // 1b. Validate variant if provided
    let resolvedVariantId: string | null = null;
    if (dto.variantId) {
      await this.featureFlagsService?.assertEnabled(
        FEATURE_FLAG_KEYS.PRODUCT_VARIANTS_ENABLED,
        'Product variant selection is currently disabled by administration.',
      );
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: dto.variantId, shopProductId: dto.shopProductId },
      });
      if (!variant) {
        throw new NotFoundException('Selected product variant was not found for this product.');
      }
      resolvedVariantId = variant.id;
    }

    // 2. Check if user already has an active cart from another shop
    const existingOtherCart = await this.prisma.cart.findFirst({
      where: {
        userId,
        shopId: { not: shopProduct.shopId },
        items: { some: {} },
      },
      include: { shop: true },
    });

    if (existingOtherCart) {
      if (!dto.replaceExisting) {
        throw new ConflictException({
          code: 'CART_DIFFERENT_SHOP_CONFLICT',
          message: `Your cart already contains items from "${existingOtherCart.shop.name}". Would you like to clear it and start a new cart from "${shopProduct.shop.name}"?`,
          existingShopName: existingOtherCart.shop.name,
          newShopName: shopProduct.shop.name,
        });
      }

      // Customer confirmed replace: delete other cart
      await this.prisma.cart.delete({ where: { id: existingOtherCart.id } });
    }

    // 3. Atomically upsert Cart and CartItem
    await this.prisma.$transaction(async (tx) => {
      const cart = await tx.cart.upsert({
        where: {
          userId_shopId: { userId, shopId: shopProduct.shopId },
        },
        update: { updatedAt: new Date() },
        create: {
          userId,
          shopId: shopProduct.shopId,
        },
      });

      const existingItem = await tx.cartItem.findFirst({
        where: {
          cartId: cart.id,
          shopProductId: dto.shopProductId,
          variantId: resolvedVariantId,
        },
      });

      if (existingItem) {
        await tx.cartItem.update({
          where: { id: existingItem.id },
          data: { quantity: existingItem.quantity + qty },
        });
      } else {
        await tx.cartItem.create({
          data: {
            cartId: cart.id,
            shopProductId: dto.shopProductId,
            variantId: resolvedVariantId,
            quantity: qty,
          },
        });
      }
    });

    return await this.getCart(userId);
  }

  /**
   * Update item quantity in cart
   */
  async updateItem(cartItemId: string, userId: string, quantity: number) {
    const item = await this.prisma.cartItem.findUnique({
      where: { id: cartItemId },
      include: { cart: true },
    });

    if (!item || item.cart.userId !== userId) {
      throw new NotFoundException('Cart item not found');
    }

    if (quantity <= 0) {
      await this.prisma.cartItem.delete({ where: { id: cartItemId } });
    } else {
      await this.prisma.cartItem.update({
        where: { id: cartItemId },
        data: { quantity },
      });
    }

    return await this.getCart(userId);
  }

  /**
   * Remove a single item from cart
   */
  async removeItem(cartItemId: string, userId: string) {
    const item = await this.prisma.cartItem.findUnique({
      where: { id: cartItemId },
      include: { cart: true },
    });

    if (!item || item.cart.userId !== userId) {
      throw new NotFoundException('Cart item not found');
    }

    await this.prisma.cartItem.delete({ where: { id: cartItemId } });
    return await this.getCart(userId);
  }

  /**
   * Clear user's entire cart
   */
  async clearCart(userId: string) {
    await this.prisma.cart.deleteMany({
      where: { userId },
    });
    return { success: true, message: 'Cart cleared' };
  }
}
