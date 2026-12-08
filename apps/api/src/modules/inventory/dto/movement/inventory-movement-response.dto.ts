import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InventoryMovement } from '../../entities/inventory-movement.entity';
import type { StockSnapshot } from '../../entities/inventory-movement.entity';
import { InventoryItemKind } from '../../enums/inventory-item-kind.enum';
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
  @ApiPropertyOptional({
    enum: InventoryItemKind,
    description: 'Qué pasa con el artículo, para decir "se vendió" o "se usó".',
  })
  itemKind: InventoryItemKind | null;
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
  @ApiPropertyOptional({ description: 'Quién lo registró.' })
  createdByName: string | null;
  @ApiPropertyOptional({
    description: 'Préstamo del que sale o al que regresa.',
  })
  loanId: string | null;
  @ApiPropertyOptional({ description: 'A quién se prestó o rentó.' })
  party: string | null;

  @ApiPropertyOptional({ example: 'NV-0012', description: 'Nota que lo hizo.' })
  noteId: string | null;

  @ApiPropertyOptional({ example: 'NV-0012' })
  noteFolio: string | null;
  @ApiProperty() snapshotStockBefore: StockSnapshot;
  @ApiProperty() snapshotStockAfter: StockSnapshot;
  @ApiProperty() createdAt: Date;

  static fromEntity(e: InventoryMovement): InventoryMovementResponseDto {
    const dto = new InventoryMovementResponseDto();
    dto.id = e.id;
    dto.itemId = e.itemId;
    dto.itemName = e.item?.name ?? null;
    dto.itemUnit = e.item?.unit ?? null;
    dto.itemKind = e.item?.kind ?? null;
    dto.type = e.type;
    dto.quantity = e.quantity;
    dto.unitCost = e.unitCost != null ? Number(e.unitCost) : null;
    dto.originLocationId = e.originLocationId;
    dto.originLocationName = e.originLocation?.name ?? null;
    dto.destinationLocationId = e.destinationLocationId;
    dto.destinationLocationName = e.destinationLocation?.name ?? null;
    dto.reason = e.reason;
    dto.createdByName = e.owner
      ? e.owner.name?.trim() || e.owner.email.split('@')[0]
      : null;
    dto.loanId = e.loanId ?? null;
    dto.party = e.loan?.party ?? null;
    dto.noteId = e.noteId ?? null;
    dto.noteFolio = e.salesNote?.folio || null;
    dto.snapshotStockBefore = normalizeSnapshot(e.snapshotStockBefore);
    dto.snapshotStockAfter = normalizeSnapshot(e.snapshotStockAfter);
    dto.createdAt = e.createdAt;
    return dto;
  }
}
