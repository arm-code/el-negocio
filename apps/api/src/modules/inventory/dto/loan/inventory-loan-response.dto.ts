import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InventoryLoan } from '../../entities/inventory-loan.entity';
import { isOverdue, pendingOf } from '../../utils/loan-rules';

export class InventoryLoanResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() itemId: string;
  @ApiPropertyOptional() itemName: string | null;
  @ApiPropertyOptional() itemUnit: string | null;
  @ApiPropertyOptional() itemPhotoUrl: string | null;
  @ApiPropertyOptional() locationId: string | null;
  @ApiPropertyOptional() locationName: string | null;
  @ApiProperty() party: string;
  @ApiProperty() quantity: number;
  @ApiProperty() returnedQuantity: number;
  @ApiProperty() lostQuantity: number;
  @ApiProperty({ description: 'Lo que sigue fuera.' }) pending: number;
  @ApiPropertyOptional() dueDate: string | null;
  @ApiProperty() overdue: boolean;
  @ApiPropertyOptional() note: string | null;
  @ApiPropertyOptional() createdByName: string | null;
  @ApiProperty() createdAt: Date;
  @ApiPropertyOptional() closedAt: Date | null;

  static fromEntity(e: InventoryLoan, today: string): InventoryLoanResponseDto {
    const dto = new InventoryLoanResponseDto();
    dto.id = e.id;
    dto.itemId = e.itemId;
    dto.itemName = e.item?.name ?? null;
    dto.itemUnit = e.item?.unit ?? null;
    dto.itemPhotoUrl = e.item?.photoUrl ?? null;
    dto.locationId = e.locationId;
    dto.locationName = e.location?.name ?? null;
    dto.party = e.party;
    dto.quantity = e.quantity;
    dto.returnedQuantity = e.returnedQuantity;
    dto.lostQuantity = e.lostQuantity;
    dto.pending = pendingOf(e);
    dto.dueDate = e.dueDate;
    dto.overdue = e.closedAt == null && isOverdue(e.dueDate, today);
    dto.note = e.note;
    dto.createdByName = e.createdBy
      ? e.createdBy.name?.trim() || e.createdBy.email.split('@')[0]
      : null;
    dto.createdAt = e.createdAt;
    dto.closedAt = e.closedAt;
    return dto;
  }
}
