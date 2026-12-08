import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateInventoryCategoryDto {
  @ApiProperty({ example: 'Audio' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    example: '#7c3aed',
    description: 'Color hex o CSS name.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  color?: string;
}
