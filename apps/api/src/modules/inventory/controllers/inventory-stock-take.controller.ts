import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/interceptors/transform.interceptor';
import {
  CurrentBusiness,
  CurrentBusinessRole,
} from '../../auth/decorators/current-business.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../../auth/guards/tenant.guard';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { BusinessRole } from '../../businesses/enums/business-role.enum';
import {
  ApplyCountDto,
  QueryCountSheetDto,
  ReceiveStockDto,
} from '../dto/stock-take/stock-take.dto';
import { InventoryStockTakeService } from '../services/inventory-stock-take.service';
import { optionsFor } from './inventory-items.controller';

@ApiTags('Inventory - Stock take')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('inventory')
export class InventoryStockTakeController {
  constructor(private readonly service: InventoryStockTakeService) {}

  @Get('restock')
  @ResponseMessage('Lista por surtir obtenida exitosamente.')
  @ApiOperation({
    summary:
      'Lo que llegó a su aviso o se acabó, con cuánto comprar para tener el doble del aviso.',
  })
  restock(
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
  ) {
    return this.service.restock(businessId, optionsFor(role));
  }

  @Post('restock/receive')
  @ResponseMessage('Mercancía registrada exitosamente.')
  @ApiOperation({
    summary: 'Llegó mercancía: varias entradas en una sola transacción.',
  })
  receive(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Body() dto: ReceiveStockDto,
  ) {
    return this.service.receive(businessId, user.id, dto, optionsFor(role));
  }

  @Get('counts/sheet')
  @ResponseMessage('Hoja de conteo obtenida exitosamente.')
  @ApiOperation({
    summary:
      'Lo que hay que contar, un renglón por artículo y lugar. Filtros: categoryId, locationId, review.',
  })
  sheet(
    @CurrentBusiness() businessId: string,
    @Query() query: QueryCountSheetDto,
  ) {
    return this.service.countSheet(businessId, query);
  }

  @Post('counts')
  @ResponseMessage('Conteo guardado exitosamente.')
  @ApiOperation({
    summary:
      'Guarda un conteo: corrige lo que no cuadró (sin pisar lo que se movió mientras se contaba).',
  })
  applyCount(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Body() dto: ApplyCountDto,
  ) {
    return this.service.applyCount(businessId, user.id, dto, optionsFor(role));
  }
}
