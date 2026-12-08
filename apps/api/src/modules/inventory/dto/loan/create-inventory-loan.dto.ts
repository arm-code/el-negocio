import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

export class CreateInventoryLoanDto {
  @ApiProperty({ example: 'uuid-del-articulo' })
  @IsUUID()
  itemId: string;

  @ApiProperty({ example: 10 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive({ message: 'La cantidad debe ser mayor a 0.' })
  @Max(1_000_000_000)
  @Type(() => Number)
  quantity: number;

  @ApiProperty({
    example: 'Maestra Ana',
    description: 'A quién se presta o renta.',
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Escribe a quién se lo das.' })
  @MaxLength(150)
  party: string;

  @ApiPropertyOptional({
    example: '2026-12-14',
    description: 'Para cuándo regresa.',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  @MaxLength(10)
  dueDate?: string;

  @ApiPropertyOptional({
    description: 'De qué lugar sale. Si no se dice, del que más tiene.',
  })
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @ApiPropertyOptional({ example: 'Para la kermés' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}
