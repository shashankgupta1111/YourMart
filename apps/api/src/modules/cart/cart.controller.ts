import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@yourmart/shared-types';
import { CartService } from './cart.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ResourceOwnershipGuard } from '../auth/guards/resource-ownership.guard';

@ApiTags('Cart Operations')
@Controller('cart')
@UseGuards(JwtAuthGuard, RolesGuard, ResourceOwnershipGuard)
@Roles(UserRole.CUSTOMER)
@ApiBearerAuth()
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  @ApiOperation({ summary: 'Get current customer cart with items, pricing, and shop information' })
  @ApiResponse({ status: 200, description: 'Active cart details' })
  async getCart(@CurrentUser('sub') userId: string) {
    return await this.cartService.getCart(userId);
  }

  @Post('items')
  @ApiOperation({ summary: 'Add product item to cart (Enforces single-shop isolation with conflict prompt)' })
  @ApiResponse({ status: 200, description: 'Item added and updated cart returned' })
  @ApiResponse({ status: 409, description: 'Cart contains items from a different shop' })
  async addItem(
    @CurrentUser('sub') userId: string,
    @Body() dto: AddCartItemDto,
  ) {
    return await this.cartService.addItem(userId, dto);
  }

  @Put('items/:id')
  @ApiOperation({ summary: 'Update item quantity in cart (Quantity 0 removes the item)' })
  @ApiResponse({ status: 200, description: 'Quantity updated' })
  async updateItem(
    @Param('id') cartItemId: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return await this.cartService.updateItem(cartItemId, userId, dto.quantity);
  }

  @Delete('items/:id')
  @ApiOperation({ summary: 'Remove a single item from the cart' })
  @ApiResponse({ status: 200, description: 'Item removed' })
  async removeItem(
    @Param('id') cartItemId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return await this.cartService.removeItem(cartItemId, userId);
  }

  @Delete()
  @ApiOperation({ summary: 'Clear the entire active cart' })
  @ApiResponse({ status: 200, description: 'Cart cleared' })
  async clearCart(@CurrentUser('sub') userId: string) {
    return await this.cartService.clearCart(userId);
  }
}
