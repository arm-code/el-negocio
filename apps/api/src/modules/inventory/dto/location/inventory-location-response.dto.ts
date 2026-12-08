import { ApiProperty } from '@nestjs/swagger';
import { InventoryLocation } from '../../entities/inventory-location.entity';

export class InventoryLocationResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() isActive: boolean;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;

  static fromEntity(e: InventoryLocation): InventoryLocationResponseDto {
    const dto = new InventoryLocationResponseDto();
    dto.id = e.id;
    dto.name = e.name;
    dto.isActive = e.isActive;
    dto.createdAt = e.createdAt;
    dto.updatedAt = e.updatedAt;
    return dto;
  }
}
