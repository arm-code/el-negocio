import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageService } from '../../common/services/storage.service';
import { InventoryCategoriesController } from './controllers/inventory-categories.controller';
import { InventoryImportController } from './controllers/inventory-import.controller';
import { InventoryItemsController } from './controllers/inventory-items.controller';
import { InventoryLocationsController } from './controllers/inventory-locations.controller';
import { InventoryMovementsController } from './controllers/inventory-movements.controller';
import { InventoryCategory } from './entities/inventory-category.entity';
import { InventoryItem } from './entities/inventory-item.entity';
import { InventoryItemSerial } from './entities/inventory-item-serial.entity';
import { InventoryItemStock } from './entities/inventory-item-stock.entity';
import { InventoryLocation } from './entities/inventory-location.entity';
import { InventoryMovement } from './entities/inventory-movement.entity';
import { InventoryCategoriesService } from './services/inventory-categories.service';
import { InventoryImportService } from './services/inventory-import.service';
import { InventoryItemsService } from './services/inventory-items.service';
import { InventoryLocationsService } from './services/inventory-locations.service';
import { InventoryMovementsService } from './services/inventory-movements.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      InventoryCategory,
      InventoryItem,
      InventoryItemSerial,
      InventoryItemStock,
      InventoryLocation,
      InventoryMovement,
    ]),
  ],
  controllers: [
    InventoryCategoriesController,
    InventoryItemsController,
    InventoryLocationsController,
    InventoryMovementsController,
    InventoryImportController,
  ],
  providers: [
    InventoryCategoriesService,
    InventoryItemsService,
    InventoryLocationsService,
    InventoryMovementsService,
    InventoryImportService,
    StorageService,
  ],
  exports: [InventoryItemsService],
})
export class InventoryModule {}
