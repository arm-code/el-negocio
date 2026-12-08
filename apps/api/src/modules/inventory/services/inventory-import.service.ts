import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Workbook, type CellValue } from 'exceljs';
import { DataSource, EntityManager } from 'typeorm';
import { InventoryCategory } from '../entities/inventory-category.entity';
import { InventoryItem } from '../entities/inventory-item.entity';
import { InventoryLocation } from '../entities/inventory-location.entity';
import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryItemStatus } from '../enums/inventory-item-status.enum';
import { InventoryMovementType } from '../enums/inventory-movement-type.enum';
import {
  IMPORT_COLUMNS,
  IMPORT_MAX_ROWS,
  ImportCell,
  ImportItem,
  ImportRowError,
  parseImportRows,
  simplify,
} from '../utils/import-rows';
import { InventoryMovementsService } from './inventory-movements.service';

export interface ImportPreview {
  /** Artículos que se van a crear. */
  ready: number;
  /** Primeros artículos, para que la persona vea que se leyó bien. */
  sample: Pick<ImportItem, 'row' | 'name' | 'quantity' | 'unit' | 'kind'>[];
  newCategories: string[];
  newLocations: string[];
  problems: ImportRowError[];
}

export interface ImportResult {
  created: number;
}

/** Hoja de instrucciones de la plantilla. */
const INSTRUCTIONS = [
  'Cómo llenar la plantilla',
  '',
  '• Un artículo por renglón. Solo el Nombre es obligatorio; lo demás puede ir vacío.',
  '• Cantidad: lo que tienes hoy. Acepta decimales en kilos, litros y metros (1.5).',
  '• Unidad: Piezas, Kilos, Gramos, Litros, Mililitros, Metros, Centímetros, Cajas, Paquetes o Pares. Vacío = Piezas.',
  '• Qué pasa con él: Se vende, Se usa y se acaba, o Sale y regresa (lo que rentas o prestas). Vacío = Se vende.',
  '• Precios y costo: solo el número, sin signo de pesos (150 o 150.50).',
  '• Categoría y Ubicación: si no existen, se crean al cargar.',
  '• Escribe tus artículos en la hoja "Artículos". La hoja "Ejemplos" no se carga.',
  '',
  'Antes de guardar, la app te muestra qué va a cargar y qué renglones tienen algo que corregir.',
];

/** Van en su propia hoja: en la de artículos, si nadie los borra, se cargarían como reales. */
const TEMPLATE_EXAMPLES: Record<string, string | number>[] = [
  Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, c.example])),
  {
    name: 'Hojas blancas carta',
    quantity: 12,
    unit: 'Paquetes',
    kind: 'Se usa y se acaba',
    minStock: 3,
    category: 'Papelería',
  },
  {
    name: 'Proyector Epson',
    quantity: 3,
    unit: 'Piezas',
    kind: 'Sale y regresa',
    rentPrice: 300,
    category: 'Equipo',
    location: 'Dirección',
  },
];

@Injectable()
export class InventoryImportService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly movements: InventoryMovementsService,
  ) {}

  /**
   * La plantilla: la hoja "Artículos" (la única que se carga) va solo con encabezados;
   * las instrucciones y los ejemplos van en hojas aparte.
   */
  async template(): Promise<Buffer> {
    const workbook = new Workbook();
    const columns = IMPORT_COLUMNS.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width,
    }));

    const sheet = workbook.addWorksheet('Artículos');
    sheet.columns = columns;
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    const help = workbook.addWorksheet('Instrucciones');
    help.getColumn(1).width = 110;
    INSTRUCTIONS.forEach((line, i) => {
      const row = help.addRow([line]);
      if (i === 0) row.font = { bold: true, size: 14 };
    });

    const examples = workbook.addWorksheet('Ejemplos');
    examples.columns = columns;
    examples.getRow(1).font = { bold: true };
    for (const example of TEMPLATE_EXAMPLES) examples.addRow(example);

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async preview(
    businessId: string,
    file: Buffer | undefined,
  ): Promise<ImportPreview> {
    const { items, problems, categories, locations } = await this.read(
      businessId,
      file,
    );
    return {
      ready: items.length,
      sample: items.slice(0, 20).map(({ row, name, quantity, unit, kind }) => ({
        row,
        name,
        quantity,
        unit,
        kind,
      })),
      newCategories: this.missing(
        items.map((i) => i.category),
        categories,
      ),
      newLocations: this.missing(
        items.map((i) => i.location),
        locations,
      ),
      problems,
    };
  }

  /**
   * Crea todo o nada: si algún renglón tiene problemas no se guarda ninguno, para que
   * corregir y volver a cargar el mismo archivo no duplique lo que ya entró.
   */
  async commit(
    businessId: string,
    userId: string,
    file: Buffer | undefined,
  ): Promise<ImportResult> {
    const { items, problems } = await this.read(businessId, file);
    if (problems.length > 0) {
      throw new BadRequestException(
        `Hay ${problems.length} ${problems.length === 1 ? 'renglón' : 'renglones'} por corregir. Revisa la vista previa.`,
      );
    }
    if (items.length === 0)
      throw new BadRequestException('El archivo no tiene artículos.');

    await this.dataSource.transaction(async (manager) => {
      const categoryIds = await this.ensureByName(
        manager,
        InventoryCategory,
        businessId,
        items.map((i) => i.category),
      );
      const locationIds = await this.ensureByName(
        manager,
        InventoryLocation,
        businessId,
        items.map((i) => i.location),
      );

      for (const row of items) {
        const item = await manager.save(
          InventoryItem,
          manager.create(InventoryItem, {
            businessId,
            ownerId: businessId,
            name: row.name,
            sku: row.sku,
            kind: row.kind,
            unit: row.unit,
            status: InventoryItemStatus.AVAILABLE,
            categoryId: row.category
              ? categoryIds.get(simplify(row.category))
              : null,
            costPrice: row.costPrice != null ? String(row.costPrice) : null,
            salePrice: row.salePrice != null ? String(row.salePrice) : null,
            rentPrice:
              row.kind === InventoryItemKind.RETURN && row.rentPrice != null
                ? String(row.rentPrice)
                : null,
            minStock: row.minStock,
            stockTotal: 0,
            stockAvailable: 0,
            stockReserved: 0,
            stockOut: 0,
            hasSerials: false,
            isActive: true,
          }),
        );
        if (row.quantity > 0) {
          await this.movements.record(
            manager,
            businessId,
            userId,
            item,
            {
              itemId: item.id,
              type: InventoryMovementType.IN,
              quantity: row.quantity,
              destinationLocationId: row.location
                ? locationIds.get(simplify(row.location))
                : undefined,
              unitCost: row.costPrice ?? undefined,
              reason: 'Carga inicial desde Excel',
            },
            { canSeeCost: true },
          );
        }
      }
    });

    return { created: items.length };
  }

  // ── Lectura ───────────────────────────────────────────────────────────────

  private async read(businessId: string, file: Buffer | undefined) {
    if (!file?.length)
      throw new BadRequestException('Elige el archivo de Excel.');

    const rows = await this.readSheet(file);
    const { items, problems } = parseImportRows(rows);

    // Lo que ya existe en el negocio también cuenta como repetido
    const existing = await this.dataSource.getRepository(InventoryItem).find({
      where: { businessId },
      select: { name: true, sku: true, isActive: true },
    });
    const names = new Set(
      existing.filter((e) => e.isActive).map((e) => simplify(e.name)),
    );
    const codes = new Set(
      existing.map((e) => e.sku?.toUpperCase()).filter(Boolean),
    );

    const clean: ImportItem[] = [];
    for (const item of items) {
      const errors: string[] = [];
      if (names.has(simplify(item.name)))
        errors.push('Ya tienes un artículo con este nombre');
      if (item.sku && codes.has(item.sku))
        errors.push(`Ya tienes un artículo con el código ${item.sku}`);
      if (errors.length > 0)
        problems.push({ row: item.row, name: item.name, errors });
      else clean.push(item);
    }
    problems.sort((a, b) => a.row - b.row);

    const [categories, locations] = await Promise.all([
      this.dataSource
        .getRepository(InventoryCategory)
        .find({ where: { businessId, isActive: true } }),
      this.dataSource
        .getRepository(InventoryLocation)
        .find({ where: { businessId, isActive: true } }),
    ]);
    return { items: clean, problems, categories, locations };
  }

  /** Lee la hoja de artículos; las columnas se reconocen por su encabezado. */
  private async readSheet(file: Buffer): Promise<ImportCell[][]> {
    const workbook = new Workbook();
    try {
      await workbook.xlsx.load(file as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException(
        'No se pudo leer el archivo. Usa la plantilla y guárdalo como Excel (.xlsx).',
      );
    }
    // La hoja de la plantilla; si la renombraron, la primera
    const sheet =
      workbook.worksheets.find(
        (ws) => simplify(ws.name) === simplify('Artículos'),
      ) ?? workbook.worksheets[0];
    if (!sheet) throw new BadRequestException('El archivo no tiene hojas.');

    // Qué columna del archivo corresponde a cada columna de la plantilla
    const header = sheet.getRow(1);
    const positions = IMPORT_COLUMNS.map((column) => {
      let found = 0;
      header.eachCell((cell, col) => {
        if (simplify(cellToText(cell.value)) === simplify(column.header))
          found = col;
      });
      return found;
    });
    if (!positions[0]) {
      throw new BadRequestException(
        'No encontré la columna "Nombre". Usa la plantilla de la app.',
      );
    }

    const dataRows = sheet.actualRowCount - 1;
    if (dataRows > IMPORT_MAX_ROWS) {
      throw new BadRequestException(
        `El archivo tiene más de ${IMPORT_MAX_ROWS} renglones. Divídelo en partes.`,
      );
    }

    const rows: ImportCell[][] = [];
    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      rows.push(
        positions.map((col) =>
          col ? cellToValue(row.getCell(col).value) : null,
        ),
      );
    }
    return rows;
  }

  // ── Categorías y ubicaciones por nombre ───────────────────────────────────

  private missing(
    names: (string | null)[],
    existing: { name: string }[],
  ): string[] {
    const have = new Set(existing.map((e) => simplify(e.name)));
    const out = new Map<string, string>();
    for (const name of names) {
      if (name && !have.has(simplify(name))) out.set(simplify(name), name);
    }
    return [...out.values()];
  }

  /** Devuelve el id de cada nombre; crea los que faltan. */
  private async ensureByName(
    manager: EntityManager,
    entity: typeof InventoryCategory | typeof InventoryLocation,
    businessId: string,
    names: (string | null)[],
  ): Promise<Map<string, string>> {
    const repo = manager.getRepository<InventoryCategory | InventoryLocation>(
      entity,
    );
    const ids = new Map<string, string>();
    for (const e of await repo.find({
      where: { businessId, isActive: true },
    })) {
      ids.set(simplify(e.name), e.id);
    }
    for (const name of names) {
      if (!name || ids.has(simplify(name))) continue;
      const created = await repo.save(
        repo.create({ businessId, ownerId: businessId, name, isActive: true }),
      );
      ids.set(simplify(name), created.id);
    }
    return ids;
  }
}

/** Una celda de Excel puede traer fórmulas, texto con formato o ligas: se queda su valor. */
function cellToValue(value: CellValue): ImportCell {
  if (value === null || value === undefined) return null;
  if (
    typeof value === 'number' ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  )
    return value;
  if (value instanceof Date) return value;
  if (typeof value === 'object') {
    if ('result' in value) return cellToValue(value.result);
    if ('richText' in value) return value.richText.map((t) => t.text).join('');
    if ('text' in value) return String(value.text);
  }
  return null;
}

function cellToText(value: CellValue): string {
  const v = cellToValue(value);
  return v === null || v === undefined ? '' : String(v);
}
