import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageService } from '../../common/services/storage.service';
import { InventoryAvailabilityController } from './controllers/inventory-availability.controller';
import { InventoryCategoriesController } from './controllers/inventory-categories.controller';
import { InventoryImportController } from './controllers/inventory-import.controller';
import { InventoryItemsController } from './controllers/inventory-items.controller';
import { InventoryLoansController } from './controllers/inventory-loans.controller';
import { InventoryLocationsController } from './controllers/inventory-locations.controller';
import { InventoryMovementsController } from './controllers/inventory-movements.controller';
import { InventoryStockTakeController } from './controllers/inventory-stock-take.controller';
import { InventorySummaryController } from './controllers/inventory-summary.controller';
import { InventoryCategory } from './entities/inventory-category.entity';
import { InventoryItem } from './entities/inventory-item.entity';
import { InventoryItemSerial } from './entities/inventory-item-serial.entity';
import { InventoryItemStock } from './entities/inventory-item-stock.entity';
import { InventoryLoan } from './entities/inventory-loan.entity';
import { InventoryLocation } from './entities/inventory-location.entity';
import { InventoryMovement } from './entities/inventory-movement.entity';
import { InventoryAvailabilityService } from './services/inventory-availability.service';
import { InventoryCategoriesService } from './services/inventory-categories.service';
import { InventoryImportService } from './services/inventory-import.service';
import { InventoryItemsService } from './services/inventory-items.service';
import { InventoryLoansService } from './services/inventory-loans.service';
import { InventoryLocationsService } from './services/inventory-locations.service';
import { InventoryMovementsService } from './services/inventory-movements.service';
import { InventoryStockTakeService } from './services/inventory-stock-take.service';
import { NoteInventoryService } from './services/note-inventory.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      InventoryCategory,
      InventoryItem,
      InventoryItemSerial,
      InventoryItemStock,
      InventoryLoan,
      InventoryLocation,
      InventoryMovement,
    ]),
  ],
  controllers: [
    InventoryCategoriesController,
    InventoryItemsController,
    InventoryLocationsController,
    InventoryMovementsController,
    InventoryLoansController,
    InventorySummaryController,
    InventoryAvailabilityController,
    InventoryImportController,
    InventoryStockTakeController,
  ],
  providers: [
    InventoryCategoriesService,
    InventoryItemsService,
    InventoryLocationsService,
    InventoryMovementsService,
    InventoryLoansService,
    InventoryImportService,
    NoteInventoryService,
    InventoryAvailabilityService,
    InventoryStockTakeService,
    StorageService,
  ],
  exports: [InventoryItemsService, NoteInventoryService],
})
export class InventoryModule {}
