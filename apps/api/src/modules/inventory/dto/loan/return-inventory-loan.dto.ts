import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ReturnInventoryLoanDto {
  @ApiPropertyOptional({ example: 8, description: 'Cuántos regresaron bien.' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1_000_000_000)
  @Type(() => Number)
  returned: number = 0;

  @ApiPropertyOptional({
    example: 2,
    description:
      'Cuántos no regresaron o regresaron dañados: dejan de contarse.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1_000_000_000)
  @Type(() => Number)
  lost: number = 0;

  @ApiPropertyOptional({
    description: 'A qué lugar regresa. Si no se dice, al lugar de donde salió.',
  })
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @ApiPropertyOptional({ example: 'Dos sillas rotas' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ReturnAllInventoryLoansDto {
  @ApiProperty({ example: 'Maestra Ana' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  party: string;
}
