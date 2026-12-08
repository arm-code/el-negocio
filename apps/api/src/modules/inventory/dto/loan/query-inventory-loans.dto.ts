import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';
import { toBoolean } from '../item/query-inventory-items.dto';

export class QueryInventoryLoansDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['open', 'pending', 'active', 'closed', 'all'],
    default: 'open',
    description:
      'open: fuera. pending: por entregar. active: fuera o por entregar. closed: ya regresó.',
  })
  @IsOptional()
  @IsIn(['open', 'pending', 'active', 'closed', 'all'])
  status: 'open' | 'pending' | 'active' | 'closed' | 'all' = 'open';

  @ApiPropertyOptional({
    description: 'Solo los abiertos con fecha de regreso pasada.',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  overdue?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @ApiPropertyOptional({
    description: 'Solo las rentas de esta nota de venta.',
  })
  @IsOptional()
  @IsUUID()
  noteId?: string;
}
