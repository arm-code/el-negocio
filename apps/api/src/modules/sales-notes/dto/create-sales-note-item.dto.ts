import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateSalesNoteItemDto {
  @ApiProperty({
    description: 'Nombre o descripción del producto/servicio.',
    example: 'Mesa tablón rectangular 2.40m',
  })
  @IsString()
  @IsNotEmpty({ message: 'concept es requerido.' })
  @MaxLength(255)
  concept: string;

  @ApiPropertyOptional({
    description:
      'Detalle del concepto (p. ej. la descripción del artículo del inventario).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  detail?: string | null;

  @ApiProperty({
    description: 'Cantidad de artículos o días.',
    example: 2,
    minimum: 1,
  })
  @IsNumber({}, { message: 'quantity debe ser un número.' })
  @Min(1, { message: 'quantity debe ser mayor o igual a 1.' })
  quantity: number;

  @ApiProperty({
    description: 'Precio unitario.',
    example: 150.0,
    minimum: 0,
  })
  @IsNumber({}, { message: 'unitPrice debe ser un número.' })
  @Min(0, { message: 'unitPrice debe ser mayor o igual a 0.' })
  unitPrice: number;

  @ApiPropertyOptional({
    description:
      'Artículo del inventario. Si viene, la nota lo descuenta o lo renta; si no, es un concepto libre.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'inventoryItemId debe ser un UUID válido.' })
  inventoryItemId?: string | null;
}
