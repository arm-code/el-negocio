import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { InventoryLocationResponseDto } from '../dto/location/inventory-location-response.dto';
import { CreateInventoryLocationDto } from '../dto/location/create-inventory-location.dto';
import { UpdateInventoryLocationDto } from '../dto/location/update-inventory-location.dto';
import { InventoryItemStock } from '../entities/inventory-item-stock.entity';
import { InventoryLocation } from '../entities/inventory-location.entity';

@Injectable()
export class InventoryLocationsService {
  constructor(
    @InjectRepository(InventoryLocation)
    private readonly locationRepo: Repository<InventoryLocation>,
    @InjectRepository(InventoryItemStock)
    private readonly stockRepo: Repository<InventoryItemStock>,
  ) {}

  async findAll(businessId: string): Promise<InventoryLocationResponseDto[]> {
    const locs = await this.locationRepo.find({
      where: { businessId, isActive: true },
      order: { name: 'ASC' },
    });
    return locs.map(InventoryLocationResponseDto.fromEntity);
  }

  async create(
    businessId: string,
    dto: CreateInventoryLocationDto,
  ): Promise<InventoryLocationResponseDto> {
    const entity = this.locationRepo.create({
      businessId,
      ownerId: businessId,
      name: dto.name.trim(),
      isActive: true,
    });
    const saved = await this.locationRepo.save(entity);
    return InventoryLocationResponseDto.fromEntity(saved);
  }

  async update(
    businessId: string,
    id: string,
    dto: UpdateInventoryLocationDto,
  ): Promise<InventoryLocationResponseDto> {
    const entity = await this.getEntityOrFail(businessId, id);
    if (dto.name !== undefined) entity.name = dto.name.trim();
    const saved = await this.locationRepo.save(entity);
    return InventoryLocationResponseDto.fromEntity(saved);
  }

  async remove(businessId: string, id: string): Promise<void> {
    const entity = await this.getEntityOrFail(businessId, id);

    // Lo que hay aquí se quedaría sin lugar: primero se mueve
    const itemsHere = await this.stockRepo.count({
      where: { businessId, locationId: id, quantity: MoreThan(0) },
    });
    if (itemsHere > 0) {
      throw new ConflictException(
        `En "${entity.name}" todavía hay ${itemsHere} ${itemsHere === 1 ? 'artículo' : 'artículos'}. Muévelos a otra ubicación antes de quitarla.`,
      );
    }

    entity.isActive = false;
    await this.locationRepo.save(entity);
  }

  private async getEntityOrFail(
    businessId: string,
    id: string,
  ): Promise<InventoryLocation> {
    const entity = await this.locationRepo.findOne({
      where: { id, businessId, isActive: true },
    });
    if (!entity) {
      throw new NotFoundException(
        `No se encontró la ubicación con id "${id}".`,
      );
    }
    return entity;
  }
}
