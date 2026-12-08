import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { toBoolean } from '../item/query-inventory-items.dto';

// ── Llegó mercancía ────────────────────────────────────────────────────────

export class ReceiveLineDto {
  @ApiProperty() @IsUUID() itemId: string;

  @ApiProperty({ example: 12 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1_000_000_000)
  @Type(() => Number)
  quantity: number;

  @ApiPropertyOptional({
    description: 'Dónde se guarda. Sin él, el lugar donde más hay.',
  })
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @ApiPropertyOptional({
    description: 'Costo por unidad. Solo administradores.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000_000)
  @Type(() => Number)
  unitCost?: number;
}

export class ReceiveStockDto {
  @ApiProperty({ type: [ReceiveLineDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Agrega al menos un artículo.' })
  @ArrayMaxSize(200, { message: 'Son muchos artículos: guárdalos en partes.' })
  @ValidateNested({ each: true })
  @Type(() => ReceiveLineDto)
  lines: ReceiveLineDto[];

  @ApiPropertyOptional({ example: 'Compra' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

// ── Conteo ─────────────────────────────────────────────────────────────────

export class QueryCountSheetDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() locationId?: string;

  @ApiPropertyOptional({ description: 'Solo lo que pide contar.' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  review?: boolean;
}

export class CountLineDto {
  @ApiProperty() @IsUUID() itemId: string;

  @ApiPropertyOptional({ description: 'Nulo = sin lugar.', nullable: true })
  @ValidateIf((_, value) => value !== null)
  @IsOptional()
  @IsUUID()
  locationId?: string | null;

  @ApiProperty({ description: 'Lo que decía el sistema al contar.' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1_000_000_000)
  @Type(() => Number)
  expected: number;

  @ApiProperty({ description: 'Lo que se contó.' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1_000_000_000)
  @Type(() => Number)
  counted: number;
}

export class ApplyCountDto {
  @ApiProperty({ type: [CountLineDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'No hay nada contado.' })
  @ArrayMaxSize(2000, {
    message: 'Son muchos renglones: guarda el conteo en partes.',
  })
  @ValidateNested({ each: true })
  @Type(() => CountLineDto)
  lines: CountLineDto[];
}
