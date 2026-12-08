import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InventoryMovement } from '../../entities/inventory-movement.entity';
import type { StockSnapshot } from '../../entities/inventory-movement.entity';
import { InventoryMovementType } from '../../enums/inventory-movement-type.enum';

/** Las cantidades vienen como número; un registro anterior pudo guardarse como texto. */
function normalizeSnapshot(s: StockSnapshot): StockSnapshot {
  return {
    total: Number(s?.total ?? 0),
    available: Number(s?.available ?? 0),
    reserved: Number(s?.reserved ?? 0),
    out: Number(s?.out ?? 0),
  };
}

export class InventoryMovementResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() itemId: string;
  @ApiPropertyOptional() itemName: string | null;
  @ApiPropertyOptional({ description: 'Unidad del artículo (pz, kg, m…).' })
  itemUnit: string | null;
  @ApiProperty({ enum: InventoryMovementType }) type: InventoryMovementType;
  @ApiProperty() quantity: number;
  /** Solo para administradores; a los demás no se les envía. */
  @ApiPropertyOptional() unitCost?: number | null;
  @ApiPropertyOptional() originLocationId: string | null;
  @ApiPropertyOptional() originLocationName: string | null;
  @ApiPropertyOptional() destinationLocationId: string | null;
  @ApiPropertyOptional() destinationLocationName: string | null;
  @ApiPropertyOptional() reason: string | null;
  @ApiProperty() snapshotStockBefore: StockSnapshot;
  @ApiProperty() snapshotStockAfter: StockSnapshot;
  @ApiProperty() createdAt: Date;

  static fromEntity(e: InventoryMovement): InventoryMovementResponseDto {
    const dto = new InventoryMovementResponseDto();
    dto.id = e.id;
    dto.itemId = e.itemId;
    dto.itemName = e.item?.name ?? null;
    dto.itemUnit = e.item?.unit ?? null;
    dto.type = e.type;
    dto.quantity = e.quantity;
    dto.unitCost = e.unitCost != null ? Number(e.unitCost) : null;
    dto.originLocationId = e.originLocationId;
    dto.originLocationName = e.originLocation?.name ?? null;
    dto.destinationLocationId = e.destinationLocationId;
    dto.destinationLocationName = e.destinationLocation?.name ?? null;
    dto.reason = e.reason;
    dto.snapshotStockBefore = normalizeSnapshot(e.snapshotStockBefore);
    dto.snapshotStockAfter = normalizeSnapshot(e.snapshotStockAfter);
    dto.createdAt = e.createdAt;
    return dto;
  }
}
