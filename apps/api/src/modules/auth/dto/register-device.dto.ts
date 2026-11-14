import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';

export class RegisterDeviceDto {
  @ApiProperty({
    description: 'FCM push notification token',
    example: 'dG9rZW4...123',
  })
  @IsNotEmpty({ message: 'Device token is required' })
  @IsString()
  deviceToken!: string;

  @ApiProperty({
    description: 'Operating system / platform',
    example: 'android',
    enum: ['ios', 'android', 'web'],
  })
  @IsNotEmpty()
  @IsIn(['ios', 'android', 'web'], { message: 'Platform must be one of ios, android, or web' })
  platform!: 'ios' | 'android' | 'web';
}
