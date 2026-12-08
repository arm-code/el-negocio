import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { ResponseMessage } from '../../../common/interceptors/transform.interceptor';
import {
  CurrentBusiness,
  CurrentBusinessRole,
} from '../../auth/decorators/current-business.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { BusinessRole } from '../../businesses/enums/business-role.enum';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../../auth/guards/tenant.guard';
import { CreateInventoryItemDto } from '../dto/item/create-inventory-item.dto';
import { QueryInventoryItemsDto } from '../dto/item/query-inventory-items.dto';
import { UpdateInventoryItemDto } from '../dto/item/update-inventory-item.dto';
import { InventoryItemsService } from '../services/inventory-items.service';
import type { MovementOptions } from '../services/inventory-movements.service';

/** El costo y la ganancia son solo para administradores. */
export const optionsFor = (role: BusinessRole): MovementOptions => ({
  canSeeCost: role === BusinessRole.ADMIN,
});

/** Igual que el logotipo: la imagen se revisa en StorageService. */
const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

@ApiTags('Inventory - Items')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('inventory/items')
export class InventoryItemsController {
  constructor(private readonly service: InventoryItemsService) {}

  @Get()
  @ResponseMessage('Ítems de inventario obtenidos exitosamente.')
  @ApiOperation({
    summary:
      'Listar artículos paginados. Filtros: search, sku (exacto), categoryId, status, kind.',
  })
  findAll(
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Query() query: QueryInventoryItemsDto,
  ) {
    return this.service.findAll(businessId, query, optionsFor(role));
  }

  @Get(':id')
  @ResponseMessage('Ítem de inventario obtenido exitosamente.')
  @ApiOperation({
    summary:
      'Detalle de un artículo con sus existencias por ubicación. Incluye números de serie si los lleva.',
  })
  @ApiResponse({ status: 404, description: 'Ítem no encontrado.' })
  findOne(
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(businessId, id, optionsFor(role));
  }

  @Post()
  @ResponseMessage('Ítem de inventario creado exitosamente.')
  @ApiOperation({ summary: 'Crear un nuevo ítem de inventario.' })
  @ApiResponse({
    status: 409,
    description: 'El SKU ya existe para este negocio.',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Body() dto: CreateInventoryItemDto,
  ) {
    return this.service.create(businessId, user.id, dto, optionsFor(role));
  }

  @Put(':id')
  @ResponseMessage('Ítem de inventario actualizado exitosamente.')
  @ApiOperation({
    summary: 'Actualizar datos generales, precios o atributos de un ítem.',
  })
  @ApiResponse({ status: 404, description: 'Ítem no encontrado.' })
  @ApiResponse({
    status: 409,
    description: 'El SKU ya existe para este negocio.',
  })
  update(
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInventoryItemDto,
  ) {
    return this.service.update(businessId, id, dto, optionsFor(role));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Ítem de inventario desactivado exitosamente (soft delete).')
  @ApiOperation({
    summary:
      'Eliminación lógica del ítem. No borra el registro para preservar historiales.',
  })
  @ApiResponse({ status: 404, description: 'Ítem no encontrado.' })
  remove(
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(businessId, id, optionsFor(role));
  }

  @Post(':id/photo')
  @ResponseMessage('Foto guardada.')
  @ApiOperation({ summary: 'Subir o reemplazar la foto de un artículo.' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Foto (jpg, jpeg, png, webp, gif, avif — máx. 10 MB).',
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: PHOTO_MAX_BYTES, files: 1 },
    }),
  )
  setPhoto(
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.service.setPhoto(businessId, id, file, optionsFor(role));
  }

  @Delete(':id/photo')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Foto quitada.')
  @ApiOperation({ summary: 'Quitar la foto de un artículo.' })
  removePhoto(
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.removePhoto(businessId, id, optionsFor(role));
  }
}
