import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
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
import { CreateInventoryLoanDto } from '../dto/loan/create-inventory-loan.dto';
import { QueryInventoryLoansDto } from '../dto/loan/query-inventory-loans.dto';
import {
  DeliverNoteLoansDto,
  ReturnAllInventoryLoansDto,
  ReturnInventoryLoanDto,
} from '../dto/loan/return-inventory-loan.dto';
import { InventoryLoansService } from '../services/inventory-loans.service';
import { NoteInventoryService } from '../services/note-inventory.service';
import { optionsFor } from './inventory-items.controller';

@ApiTags('Inventory - Loans')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('inventory/loans')
export class InventoryLoansController {
  constructor(
    private readonly service: InventoryLoansService,
    private readonly notes: NoteInventoryService,
  ) {}

  @Get()
  @ResponseMessage('Préstamos obtenidos.')
  @ApiOperation({
    summary:
      'Lo que está fuera y quién lo tiene. Filtros: status (open por omisión), overdue, itemId, search.',
  })
  findAll(
    @CurrentBusiness() businessId: string,
    @Query() query: QueryInventoryLoansDto,
  ) {
    return this.service.findAll(businessId, query);
  }

  @Get('parties')
  @ResponseMessage('Nombres obtenidos.')
  @ApiOperation({ summary: 'Nombres ya usados, para sugerirlos.' })
  parties(
    @CurrentBusiness() businessId: string,
    @Query('search') search?: string,
  ) {
    return this.service.parties(businessId, search);
  }

  @Post()
  @ResponseMessage('Préstamo registrado.')
  @ApiOperation({ summary: 'Prestar o rentar un artículo que sale y regresa.' })
  checkout(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Body() dto: CreateInventoryLoanDto,
  ) {
    return this.service.checkout(businessId, user.id, dto, optionsFor(role));
  }

  @Post('return-all')
  @ResponseMessage('Regreso registrado.')
  @ApiOperation({
    summary: 'Regresó todo lo que tenía una persona, o todo lo de una nota.',
  })
  returnAll(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Body() dto: ReturnAllInventoryLoansDto,
  ) {
    return this.service.returnAll(
      businessId,
      user.id,
      { party: dto.party, noteId: dto.noteId },
      optionsFor(role),
    );
  }

  @Post('deliver')
  @ResponseMessage('Entrega registrada.')
  @ApiOperation({ summary: 'Ya salió lo que una nota tenía por entregar.' })
  deliver(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentBusiness() businessId: string,
    @Body() dto: DeliverNoteLoansDto,
  ) {
    return this.notes.deliverNote(businessId, user.id, dto.noteId);
  }

  @Post(':id/return')
  @ResponseMessage('Regreso registrado.')
  @ApiOperation({
    summary: 'Regresó todo o una parte; lo que faltó deja de contarse.',
  })
  returnLoan(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentBusiness() businessId: string,
    @CurrentBusinessRole() role: BusinessRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReturnInventoryLoanDto,
  ) {
    return this.service.returnLoan(
      businessId,
      user.id,
      id,
      dto,
      optionsFor(role),
    );
  }
}
