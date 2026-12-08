import {
  Controller,
  Get,
  Post,
  Res,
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
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { ResponseMessage } from '../../../common/interceptors/transform.interceptor';
import { CurrentBusiness } from '../../auth/decorators/current-business.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../../auth/guards/tenant.guard';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { AdminOnly } from '../../auth/permissions';
import { InventoryImportService } from '../services/inventory-import.service';

const FILE_MAX_BYTES = 5 * 1024 * 1024;
const fileUpload = FileInterceptor('file', {
  storage: memoryStorage(),
  limits: { fileSize: FILE_MAX_BYTES, files: 1 },
});
const fileBody = {
  schema: {
    type: 'object',
    required: ['file'],
    properties: {
      file: {
        type: 'string',
        format: 'binary',
        description: 'Excel (.xlsx), máx. 5 MB.',
      },
    },
  },
};

/** Carga inicial del catálogo desde Excel. Solo administradores. */
@ApiTags('Inventory - Import')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@AdminOnly()
@Controller('inventory/import')
export class InventoryImportController {
  constructor(private readonly service: InventoryImportService) {}

  @Get('template')
  @ApiOperation({
    summary: 'Descargar la plantilla de Excel para la carga inicial.',
  })
  async template(@Res() res: Response) {
    const file = await this.service.template();
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="plantilla-inventario.xlsx"',
      'Content-Length': String(file.length),
    });
    res.send(file);
  }

  @Post('preview')
  @ResponseMessage('Archivo revisado.')
  @ApiOperation({
    summary:
      'Revisar un archivo sin guardar nada: qué se crearía y qué hay que corregir.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody)
  @UseInterceptors(fileUpload)
  preview(
    @CurrentBusiness() businessId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.service.preview(businessId, file?.buffer);
  }

  @Post()
  @ResponseMessage('Inventario cargado.')
  @ApiOperation({
    summary:
      'Cargar el archivo. Todo o nada: si un renglón tiene problemas, no se guarda ninguno.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody)
  @UseInterceptors(fileUpload)
  commit(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentBusiness() businessId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.service.commit(businessId, user.id, file?.buffer);
  }
}
