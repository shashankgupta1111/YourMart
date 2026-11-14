import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsUUID } from 'class-validator';

export enum BillingCycle {
  MONTHLY = 'MONTHLY',
  ANNUAL = 'ANNUAL',
}

export class CheckoutSubscriptionDto {
  @ApiProperty({ example: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', description: 'ID of target subscription plan' })
  @IsNotEmpty()
  @IsUUID()
  planId!: string;

  @ApiProperty({ enum: BillingCycle, example: BillingCycle.MONTHLY, description: 'Billing frequency' })
  @IsNotEmpty()
  @IsEnum(BillingCycle)
  billingCycle!: BillingCycle;
}
