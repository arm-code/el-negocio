import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateInventoryLocationDto {
  @ApiProperty({ example: 'Mostrador' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}
