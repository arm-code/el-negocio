import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  Max,
  Min,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { InventoryMovementType } from '../../enums/inventory-movement-type.enum';

export class CreateInventoryMovementDto {
  @ApiProperty({ example: 'uuid-del-item' })
  @IsUUID()
  itemId: string;

  @ApiProperty({
    enum: InventoryMovementType,
    description:
      'Tipo de movimiento. Quantity es siempre positivo; la dirección la determina el type.',
  })
  @IsEnum(InventoryMovementType)
  type: InventoryMovementType;

  @ApiProperty({
    example: 5,
    description:
      'Cantidad a mover, positiva. En un conteo (`adjustment`) es lo que se contó y puede ser 0.',
  })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1_000_000_000)
  @Type(() => Number)
  quantity: number;

  @ApiPropertyOptional({
    example: 180,
    description: 'Costo por unidad en una entrada. Solo administradores.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000_000)
  @Type(() => Number)
  unitCost?: number;

  @ApiPropertyOptional({ example: 'uuid-ubicacion-origen' })
  @IsOptional()
  @IsUUID()
  originLocationId?: string;

  @ApiPropertyOptional({ example: 'uuid-ubicacion-destino' })
  @IsOptional()
  @IsUUID()
  destinationLocationId?: string;

  @ApiPropertyOptional({ example: 'Compra de equipo nuevo' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
