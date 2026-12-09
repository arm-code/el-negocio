import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { InventoryItemKind } from '../../enums/inventory-item-kind.enum';
import { InventoryItemStatus } from '../../enums/inventory-item-status.enum';
import { InventoryUnit } from '../../enums/inventory-unit.enum';

const MAX_QUANTITY = 1_000_000_000;
const MAX_PRICE = 10_000_000_000;

export class CreateInventoryItemDto {
  @ApiProperty({ example: 'Cemento gris 50 kg' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({
    example: '7501234567890',
    description: 'Código propio o de barras. Opcional; único por negocio.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sku?: string;

  @ApiPropertyOptional({
    example: 'Plegable, color blanco, 183 x 76 cm',
    description: 'Detalles del artículo. El nombre se queda corto.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    enum: InventoryItemKind,
    default: InventoryItemKind.SELL,
  })
  @IsOptional()
  @IsEnum(InventoryItemKind)
  kind?: InventoryItemKind;

  @ApiPropertyOptional({
    default: false,
    description: 'Cada pieza lleva número de serie.',
  })
  @IsOptional()
  @IsBoolean()
  hasSerials?: boolean;

  @ApiPropertyOptional({ enum: InventoryUnit, default: InventoryUnit.PIECE })
  @IsOptional()
  @IsEnum(InventoryUnit)
  unit?: InventoryUnit;

  @ApiPropertyOptional({ example: 'uuid-de-la-categoria' })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({
    enum: InventoryItemStatus,
    default: InventoryItemStatus.AVAILABLE,
  })
  @IsOptional()
  @IsEnum(InventoryItemStatus)
  status?: InventoryItemStatus;

  @ApiPropertyOptional({
    example: 180,
    description: 'Lo que le cuesta al negocio. Solo administradores.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PRICE)
  @Type(() => Number)
  costPrice?: number | null;

  @ApiPropertyOptional({ example: 230, description: 'Precio de venta.' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PRICE)
  @Type(() => Number)
  salePrice?: number | null;

  @ApiPropertyOptional({
    example: 35,
    description: 'Precio de renta. Solo en lo que sale y regresa.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PRICE)
  @Type(() => Number)
  rentPrice?: number | null;

  @ApiPropertyOptional({
    example: 10,
    description: 'Debajo de esta cantidad conviene resurtir.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(MAX_QUANTITY)
  @Type(() => Number)
  minStock?: number | null;

  @ApiPropertyOptional({
    example: 25,
    description: 'Lo que hay al darlo de alta.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(MAX_QUANTITY)
  @Type(() => Number)
  initialStock?: number;

  @ApiPropertyOptional({
    description: 'Dónde está lo que hay al darlo de alta.',
  })
  @IsOptional()
  @IsUUID()
  initialLocationId?: string;
}
