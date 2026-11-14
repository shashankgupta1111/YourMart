import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class UpdateStockDto {
  @ApiProperty({ example: 45, description: 'Updated physical shelf stock count' })
  @IsInt()
  @Min(0, { message: 'Stock quantity cannot be negative' })
  quantity!: number;
}
