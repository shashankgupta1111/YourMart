import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

export class UpdateCartItemDto {
  @ApiProperty({ example: 2, description: 'Updated item quantity. If 0, item is removed from cart' })
  @IsInt()
  @Min(0)
  @Max(99)
  quantity!: number;
}
