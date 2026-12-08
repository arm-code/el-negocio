import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/interceptors/transform.interceptor';
import {
  CurrentBusiness,
  CurrentBusinessRole,
} from '../../auth/decorators/current-business.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../../auth/guards/tenant.guard';
import { BusinessRole } from '../../businesses/enums/business-role.enum';
import { InventoryItemsService } from '../services/inventory-items.service';
import { optionsFor } from './inventory-items.controller';

@ApiTags('Inventory - Summary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('inventory/summary')
export class InventorySummaryController {
  constructor(private readonly service: InventoryItemsService) {}

  @Get()
  @ResponseMessage('Resumen del inventario.')
  @ApiOperation({
    summary:
      'Números de los accesos rápidos: por acabarse, agotados, fuera, vencidos. El valor, solo admin.',
  })
  summary(
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
  ) {
    return this.service.summary(businessId, optionsFor(role));
  }
}
