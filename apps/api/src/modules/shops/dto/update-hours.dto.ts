import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class DayScheduleDto {
  @ApiProperty({ example: 1, description: '0 = Sunday, 1 = Monday ... 6 = Saturday' })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @ApiProperty({ example: '08:00', description: '24-hour time HH:MM' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'openTime must be in 24-hour HH:MM format' })
  openTime!: string;

  @ApiProperty({ example: '22:00', description: '24-hour time HH:MM' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'closeTime must be in 24-hour HH:MM format' })
  closeTime!: string;

  @ApiProperty({ example: false, description: 'True if shop is closed all day' })
  @IsBoolean()
  isClosed!: boolean;
}

export class UpdateHoursDto {
  @ApiProperty({ type: [DayScheduleDto], description: '7-day operating schedule' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DayScheduleDto)
  schedules!: DayScheduleDto[];
}
