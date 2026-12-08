import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/interceptors/transform.interceptor';
import { CurrentBusiness } from '../../auth/decorators/current-business.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../../auth/guards/tenant.guard';
import { QueryAvailabilityDto } from '../dto/availability/query-availability.dto';
import { InventoryAvailabilityService } from '../services/inventory-availability.service';

@ApiTags('Inventory - Availability')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('inventory/availability')
export class InventoryAvailabilityController {
  constructor(private readonly service: InventoryAvailabilityService) {}

  @Get()
  @ResponseMessage('Disponibilidad obtenida.')
  @ApiOperation({
    summary:
      'Cuántos quedan libres de lo que sale y regresa, por día, y quién ocupa el resto.',
  })
  forItems(
    @CurrentBusiness() businessId: string,
    @Query() query: QueryAvailabilityDto,
  ) {
    return this.service.forItems(
      businessId,
      query.itemIds,
      query.from,
      query.to,
      query.excludeNoteId,
    );
  }

  @Get('note/:noteId')
  @ResponseMessage('Disponibilidad obtenida.')
  @ApiOperation({
    summary:
      '¿Le alcanza a esta nota en sus fechas? Para el aviso de la agenda.',
  })
  forNote(
    @CurrentBusiness() businessId: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
  ) {
    return this.service.forNote(businessId, noteId);
  }
}
