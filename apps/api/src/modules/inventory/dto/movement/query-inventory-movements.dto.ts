import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';
import { InventoryMovementType } from '../../enums/inventory-movement-type.enum';

export class QueryInventoryMovementsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 'uuid-del-item' })
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @ApiPropertyOptional({ enum: InventoryMovementType })
  @IsOptional()
  @IsEnum(InventoryMovementType)
  type?: InventoryMovementType;

  @ApiPropertyOptional({ description: 'Solo lo que registró esta persona.' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ description: 'Solo lo que movió esta nota de venta.' })
  @IsOptional()
  @IsUUID()
  noteId?: string;

  @ApiPropertyOptional({
    example: '2026-01-01',
    description: 'Filtro de fecha inicio (ISO 8601).',
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description:
      'Filtro de fecha fin (ISO 8601). Una fecha sola incluye el día completo; con hora, hasta esa hora.',
  })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}
