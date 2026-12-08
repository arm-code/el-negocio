import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsUUID,
} from 'class-validator';

export class QueryAvailabilityDto {
  @ApiProperty({
    description: 'Artículos que salen y regresan, separados por coma.',
    example: 'a1b2…,c3d4…',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  itemIds: string[];

  @ApiProperty({ example: '2026-12-14', description: 'Primer día.' })
  @IsDateString({ strict: true })
  from: string;

  @ApiPropertyOptional({
    example: '2026-12-15',
    description: 'Último día; si falta, solo `from`.',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({
    description: 'No contar lo que ocupa esta nota (la que se está editando).',
  })
  @IsOptional()
  @IsUUID()
  excludeNoteId?: string;
}
