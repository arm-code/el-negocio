import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InventoryItem } from '../../entities/inventory-item.entity';
import { InventoryItemSerial } from '../../entities/inventory-item-serial.entity';
import { InventoryItemKind } from '../../enums/inventory-item-kind.enum';
import { InventoryItemStatus } from '../../enums/inventory-item-status.enum';
import { InventoryUnit } from '../../enums/inventory-unit.enum';

export class StockDto {
  @ApiProperty({
    description:
      'Todo lo del negocio: en sus ubicaciones más lo que está fuera.',
  })
  total: number;
  @ApiProperty({ description: 'En sus ubicaciones y sin apartar.' })
  available: number;
  @ApiProperty() reserved: number;
  @ApiProperty({ description: 'Rentado o prestado.' }) out: number;
}

export class StockByLocationDto {
  @ApiPropertyOptional({ description: 'Nulo = sin ubicación.' }) locationId:
    string | null;
  @ApiPropertyOptional() locationName: string | null;
  @ApiProperty() quantity: number;
}

export class InventoryItemSerialResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() serialNumber: string;
  @ApiProperty({ enum: InventoryItemStatus }) status: InventoryItemStatus;
  @ApiPropertyOptional() notes: string | null;
  @ApiProperty() createdAt: Date;

  static fromEntity(e: InventoryItemSerial): InventoryItemSerialResponseDto {
    const dto = new InventoryItemSerialResponseDto();
    dto.id = e.id;
    dto.serialNumber = e.serialNumber;
    dto.status = e.status;
    dto.notes = e.notes;
    dto.createdAt = e.createdAt;
    return dto;
  }
}

const money = (value: string | null): number | null =>
  value != null ? Number(value) : null;

export class InventoryItemResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiPropertyOptional() sku: string | null;
  @ApiPropertyOptional() description: string | null;
  @ApiProperty({ enum: InventoryItemKind }) kind: InventoryItemKind;
  @ApiProperty() hasSerials: boolean;
  @ApiProperty({ enum: InventoryUnit }) unit: InventoryUnit;
  @ApiProperty({ enum: InventoryItemStatus }) status: InventoryItemStatus;
  @ApiPropertyOptional() categoryId: string | null;
  @ApiPropertyOptional() categoryName: string | null;
  /** Solo para administradores; a los demás no se les envía. */
  @ApiPropertyOptional() costPrice?: number | null;
  @ApiPropertyOptional() salePrice: number | null;
  @ApiPropertyOptional() rentPrice: number | null;
  @ApiPropertyOptional() minStock: number | null;
  @ApiProperty({
    description: 'Hay un mínimo y lo que hay en sus ubicaciones no lo supera.',
  })
  lowStock: boolean;
  @ApiProperty({
    description: 'Se vendió más de lo que había: hay que contar y corregir.',
  })
  needsCount: boolean;
  @ApiPropertyOptional() photoUrl: string | null;
  @ApiProperty({ type: StockDto }) stock: StockDto;
  @ApiProperty({ type: [StockByLocationDto] }) locations: StockByLocationDto[];
  @ApiProperty() isActive: boolean;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;

  /** Solo en el detalle de artículos con número de serie. */
  @ApiPropertyOptional({ type: [InventoryItemSerialResponseDto] })
  serials?: InventoryItemSerialResponseDto[];

  static fromEntity(
    e: InventoryItem,
    includeSerials = false,
  ): InventoryItemResponseDto {
    const dto = new InventoryItemResponseDto();
    dto.id = e.id;
    dto.name = e.name;
    dto.sku = e.sku;
    dto.description = e.description;
    dto.kind = e.kind;
    dto.hasSerials = e.hasSerials;
    dto.unit = e.unit;
    dto.status = e.status;
    dto.categoryId = e.categoryId;
    dto.categoryName = e.category?.name ?? null;
    dto.costPrice = money(e.costPrice);
    dto.salePrice = money(e.salePrice);
    dto.rentPrice = money(e.rentPrice);
    dto.minStock = e.minStock;
    dto.photoUrl = e.photoUrl;
    dto.stock = {
      total: e.stockTotal,
      available: e.stockAvailable,
      reserved: e.stockReserved,
      out: e.stockOut,
    };
    const onHand = e.stockTotal - e.stockOut;
    dto.lowStock = e.minStock != null && onHand <= e.minStock;
    dto.needsCount = e.needsCount ?? false;
    dto.locations = (e.stocks ?? [])
      .filter((s) => s.quantity > 0)
      .map((s) => ({
        locationId: s.locationId,
        locationName: s.location?.name ?? null,
        quantity: s.quantity,
      }))
      .sort((a, b) => b.quantity - a.quantity);
    dto.isActive = e.isActive;
    dto.createdAt = e.createdAt;
    dto.updatedAt = e.updatedAt;

    if (includeSerials && e.serials) {
      dto.serials = e.serials.map(InventoryItemSerialResponseDto.fromEntity);
    }

    return dto;
  }
}
