import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';
import { InventoryItemKind } from '../../enums/inventory-item-kind.enum';
import { InventoryItemStatus } from '../../enums/inventory-item-status.enum';

/** En la URL todo llega como texto: "false" debe ser falso. */
const toBoolean = ({ value }: { value: unknown }) =>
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

  /** Filtra también ítems inactivos (soft-deleted) cuando `false`. Por defecto solo activos. */
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isActive?: boolean = true;
}
