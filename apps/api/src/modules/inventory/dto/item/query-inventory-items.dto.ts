import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';
import { InventoryItemKind } from '../../enums/inventory-item-kind.enum';
import { InventoryItemStatus } from '../../enums/inventory-item-status.enum';

/** En la URL todo llega como texto: "false" debe ser falso. */
export const toBoolean = ({ value }: { value: unknown }) =>
  value === true || value === 'true'
    ? true
    : value === false || value === 'false'
      ? false
      : value;

export class QueryInventoryItemsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 'uuid-de-la-categoria' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ enum: InventoryItemStatus })
  @IsOptional()
  @IsEnum(InventoryItemStatus)
  status?: InventoryItemStatus;

  @ApiPropertyOptional({ enum: InventoryItemKind })
  @IsOptional()
  @IsEnum(InventoryItemKind)
  kind?: InventoryItemKind;

  @ApiPropertyOptional({ description: 'Código exacto (lo que lee la cámara).' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sku?: string;

  @ApiPropertyOptional({
    enum: ['low', 'empty', 'review'],
    description:
      '`low`: ya llegó a "avísame cuando queden" pero aún hay; `empty`: no queda nada disponible; `review`: se vendió más de lo que había y hay que contar.',
  })
  @IsOptional()
  @IsIn(['low', 'empty', 'review'])
  stock?: 'low' | 'empty' | 'review';

  /** Filtra también ítems inactivos (soft-deleted) cuando `false`. Por defecto solo activos. */
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isActive?: boolean = true;
}
