import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/interceptors/transform.interceptor';
import {
  CurrentBusiness,
  CurrentBusinessRole,
} from '../../auth/decorators/current-business.decorator';
import { BusinessRole } from '../../businesses/enums/business-role.enum';
import { InventoryMovementResponseDto } from '../dto/movement/inventory-movement-response.dto';
import { optionsFor } from './inventory-items.controller';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../../auth/guards/tenant.guard';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { CreateInventoryMovementDto } from '../dto/movement/create-inventory-movement.dto';
import { QueryInventoryMovementsDto } from '../dto/movement/query-inventory-movements.dto';
import { InventoryMovementsService } from '../services/inventory-movements.service';

@ApiTags('Inventory - Movements')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('inventory/movements')
export class InventoryMovementsController {
  constructor(private readonly service: InventoryMovementsService) {}

  @Get()
  @ResponseMessage('Movimientos de inventario obtenidos exitosamente.')
  @ApiOperation({
    summary:
      'Listar movimientos paginados. Filtros: itemId, type, startDate, endDate.',
  })
  async findAll(
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Query() query: QueryInventoryMovementsDto,
  ) {
    const page = await this.service.findAll(businessId, query);
    page.items.forEach((movement) => hideCost(movement, role));
    return page;
  }

  @Post()
  @ResponseMessage('Movimiento de inventario registrado exitosamente.')
  @ApiOperation({
    summary:
      'Registrar un movimiento: entrada, salida, traspaso, conteo, salió (renta o préstamo) o regresó.',
  })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Body() dto: CreateInventoryMovementDto,
  ) {
    const movement = await this.service.create(
      businessId,
      user.id,
      dto,
      optionsFor(role),
    );
    return hideCost(movement, role);
  }
}

/** El costo de una entrada es solo para administradores. */
function hideCost(movement: InventoryMovementResponseDto, role: BusinessRole) {
  if (role !== BusinessRole.ADMIN) delete movement.unitCost;
  return movement;
}
