// Por surtir, Llegó mercancía (varios a la vez) y el conteo.

import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import {
  ApplyCountDto,
  QueryCountSheetDto,
  ReceiveStockDto,
} from '../dto/stock-take/stock-take.dto';
import { InventoryItem } from '../entities/inventory-item.entity';
import { InventoryItemStock } from '../entities/inventory-item-stock.entity';
import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryMovementType } from '../enums/inventory-movement-type.enum';
import { InventoryUnit } from '../enums/inventory-unit.enum';
import { fitsUnit } from '../utils/quantity';
import {
  countTarget,
  RESTOCK_SQL,
  restockBase,
  suggestRestock,
} from '../utils/stock-take';
import { InventoryLoansService } from './inventory-loans.service';
import {
  InventoryMovementsService,
  MovementOptions,
} from './inventory-movements.service';

const MAX_RESTOCK = 1000;
const MAX_SHEET_ITEMS = 5000;

export interface RestockRow {
  itemId: string;
  name: string;
  sku: string | null;
  unit: InventoryUnit;
  kind: InventoryItemKind;
  categoryName: string | null;
  minStock: number | null;
  /** Lo que se compara con el aviso: disponible, o todo lo que se tiene si se renta. */
  have: number;
  /** `null`: sin aviso, lo escribe quien compra. */
  suggested: number | null;
  /** Solo administradores. */
  costPrice?: number | null;
  /** El lugar donde más hay, para guardar ahí lo que llegue. */
  locationId: string | null;
}

export interface CountRow {
  itemId: string;
  name: string;
  sku: string | null;
  unit: InventoryUnit;
  kind: InventoryItemKind;
  categoryName: string | null;
  locationId: string | null;
  locationName: string | null;
  /** Lo que dice el sistema en ese lugar. */
  expected: number;
  needsCount: boolean;
}

export interface CountResult {
  counted: number;
  adjusted: number;
  /** Renglones que se movieron mientras se contaba: se corrigió solo la diferencia. */
  changedMeanwhile: string[];
}

@Injectable()
export class InventoryStockTakeService {
  constructor(
    @InjectRepository(InventoryItem)
    private readonly itemRepo: Repository<InventoryItem>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly movements: InventoryMovementsService,
    private readonly loans: InventoryLoansService,
  ) {}

  /** La lista de compras: lo que llegó a su aviso o se acabó. */
  async restock(
    businessId: string,
    options: MovementOptions,
  ): Promise<RestockRow[]> {
    const items = await this.itemRepo
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.category', 'category')
      .leftJoinAndSelect('item.stocks', 'stock')
      .where('item.businessId = :businessId AND item.isActive = true', {
        businessId,
      })
      .andWhere(RESTOCK_SQL)
      .orderBy('category.name', 'ASC', 'NULLS LAST')
      .addOrderBy('item.name', 'ASC')
      .take(MAX_RESTOCK)
      .getMany();

    return items.map((item) => {
      const input = {
        kind: item.kind,
        unit: item.unit,
        minStock: item.minStock,
        available: item.stockAvailable,
        total: item.stockTotal,
      };
      const fullest = [...(item.stocks ?? [])]
        .filter((s) => s.quantity > 0)
        .sort((a, b) => b.quantity - a.quantity)[0];
      const row: RestockRow = {
        itemId: item.id,
        name: item.name,
        sku: item.sku,
        unit: item.unit,
        kind: item.kind,
        categoryName: item.category?.name ?? null,
        minStock: item.minStock,
        have: restockBase(input),
        suggested: suggestRestock(input),
        locationId: fullest?.locationId ?? null,
      };
      if (options.canSeeCost) {
        row.costPrice = item.costPrice != null ? Number(item.costPrice) : null;
      }
      return row;
    });
  }

  /** Mete una compra completa: entran todas o ninguna. */
  async receive(
    businessId: string,
    userId: string,
    dto: ReceiveStockDto,
    options: MovementOptions,
  ): Promise<{ received: number }> {
    const reason = dto.reason?.trim() || 'Llegó mercancía';
    // Siempre en el mismo orden: dos compras a la vez no se bloquean entre sí
    const lines = [...dto.lines].sort((a, b) =>
      a.itemId.localeCompare(b.itemId),
    );
    await this.dataSource.transaction(async (manager) => {
      for (const line of lines) {
        const item = await this.movements.lockItem(
          manager,
          businessId,
          line.itemId,
        );
        const locationId =
          line.locationId ??
          (await this.loans.fullestLocation(manager, item.id));
        await this.movements.record(
          manager,
          businessId,
          userId,
          item,
          {
            itemId: item.id,
            type: InventoryMovementType.IN,
            quantity: line.quantity,
            unitCost: line.unitCost,
            destinationLocationId: locationId ?? undefined,
            reason,
          },
          options,
        );
      }
    });
    return { received: lines.length };
  }

  /** Lo que hay que contar: un renglón por artículo y lugar. */
  async countSheet(
    businessId: string,
    query: QueryCountSheetDto,
  ): Promise<CountRow[]> {
    const qb = this.itemRepo
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.category', 'category')
      .leftJoinAndSelect('item.stocks', 'stock')
      .leftJoinAndSelect('stock.location', 'location')
      .where('item.businessId = :businessId AND item.isActive = true', {
        businessId,
      });
    if (query.categoryId) {
      qb.andWhere('item.categoryId = :categoryId', {
        categoryId: query.categoryId,
      });
    }
    if (query.review) qb.andWhere('item.needsCount = true');
    if (query.locationId) {
      // Solo lo que está en ese lugar; lo que aparezca de más se agrega al contar
      const there = qb
        .subQuery()
        .select('1')
        .from(InventoryItemStock, 's')
        .where(
          's.itemId = item.id AND s.locationId = :locationId AND s.quantity > 0',
        )
        .getQuery();
      qb.andWhere(`EXISTS ${there}`, { locationId: query.locationId });
    }
    const items = await qb
      .orderBy('category.name', 'ASC', 'NULLS LAST')
      .addOrderBy('item.name', 'ASC')
      .take(MAX_SHEET_ITEMS)
      .getMany();

    const rows: CountRow[] = [];
    for (const item of items) {
      const base = {
        itemId: item.id,
        name: item.name,
        sku: item.sku,
        unit: item.unit,
        kind: item.kind,
        categoryName: item.category?.name ?? null,
        needsCount: item.needsCount,
      };
      const places = (item.stocks ?? [])
        .filter((s) => s.quantity > 0)
        .filter((s) => !query.locationId || s.locationId === query.locationId)
        .sort((a, b) =>
          (a.location?.name ?? '').localeCompare(b.location?.name ?? ''),
        );
      if (places.length === 0) {
        rows.push({
          ...base,
          locationId: null,
          locationName: null,
          expected: 0,
        });
        continue;
      }
      for (const place of places) {
        rows.push({
          ...base,
          locationId: place.locationId,
          locationName: place.location?.name ?? null,
          expected: place.quantity,
        });
      }
    }
    return rows;
  }

  /** Guarda el conteo: corrige lo que no cuadró y quita el "Por contar" de lo contado. */
  async applyCount(
    businessId: string,
    userId: string,
    dto: ApplyCountDto,
    options: MovementOptions,
  ): Promise<CountResult> {
    const byItem = new Map<string, ApplyCountDto['lines']>();
    const seen = new Set<string>();
    for (const line of dto.lines) {
      const key = `${line.itemId}:${line.locationId ?? ''}`;
      if (seen.has(key)) {
        throw new BadRequestException(
          'Un artículo aparece dos veces en el mismo lugar.',
        );
      }
      seen.add(key);
      byItem.set(line.itemId, [...(byItem.get(line.itemId) ?? []), line]);
    }

    const result: CountResult = {
      counted: dto.lines.length,
      adjusted: 0,
      changedMeanwhile: [],
    };
    const itemIds = [...byItem.keys()].sort();

    await this.dataSource.transaction(async (manager) => {
      for (const itemId of itemIds) {
        const item = await this.movements.lockItem(manager, businessId, itemId);
        for (const line of byItem.get(itemId)!) {
          if (!fitsUnit(line.counted, item.unit)) {
            throw new BadRequestException(
              `"${item.name}" se cuenta en ${item.unit}: escribe una cantidad entera.`,
            );
          }
          const locationId = line.locationId ?? null;
          const row = await manager.findOne(InventoryItemStock, {
            where: { itemId, locationId: locationId ?? IsNull() },
          });
          const current = row?.quantity ?? 0;
          if (current !== line.expected) {
            result.changedMeanwhile.push(item.name);
          }
          const target = countTarget(current, line.expected, line.counted);
          if (target === current) continue;
          await this.movements.record(
            manager,
            businessId,
            userId,
            item,
            {
              itemId,
              type: InventoryMovementType.ADJUSTMENT,
              quantity: target,
              originLocationId: locationId ?? undefined,
              reason: 'Conteo',
            },
            options,
          );
          result.adjusted += 1;
        }
        // Ya se contó, haya cuadrado o no
        if (item.needsCount) {
          item.needsCount = false;
          await manager.save(InventoryItem, item);
        }
      }
    });
    return result;
  }
}
