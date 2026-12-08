import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryUnit } from '../enums/inventory-unit.enum';
import { fitsUnit, roundQuantity } from './quantity';

/**
 * Lectura de la plantilla de carga inicial. No toca la base de datos ni el archivo:
 * recibe los renglones ya leídos (texto o número por celda) y dice qué se puede
 * crear y qué tiene problemas, renglón por renglón.
 */

/** Columnas de la plantilla, en orden. El nombre es lo único obligatorio. */
export const IMPORT_COLUMNS = [
  { key: 'name', header: 'Nombre', example: 'Cemento gris 50 kg', width: 32 },
  { key: 'quantity', header: 'Cantidad', example: 40, width: 11 },
  { key: 'unit', header: 'Unidad', example: 'Piezas', width: 11 },
  { key: 'kind', header: 'Qué pasa con él', example: 'Se vende', width: 18 },
  { key: 'salePrice', header: 'Precio de venta', example: 230, width: 15 },
  { key: 'rentPrice', header: 'Precio de renta', example: '', width: 15 },
  { key: 'costPrice', header: 'Lo que te cuesta', example: 180, width: 16 },
  { key: 'minStock', header: 'Avisar cuando queden', example: 10, width: 20 },
  { key: 'sku', header: 'Código', example: '7501234567890', width: 18 },
  { key: 'category', header: 'Categoría', example: 'Construcción', width: 16 },
  { key: 'location', header: 'Ubicación', example: 'Bodega', width: 14 },
] as const;

export const IMPORT_MAX_ROWS = 2000;

export type ImportCell = string | number | boolean | Date | null | undefined;

export interface ImportItem {
  row: number;
  name: string;
  quantity: number;
  unit: InventoryUnit;
  kind: InventoryItemKind;
  salePrice: number | null;
  rentPrice: number | null;
  costPrice: number | null;
  minStock: number | null;
  sku: string | null;
  category: string | null;
  location: string | null;
}

export interface ImportRowError {
  row: number;
  name: string;
  errors: string[];
}

export interface ImportParseResult {
  items: ImportItem[];
  problems: ImportRowError[];
}

/** Sin acentos ni mayúsculas, para reconocer "Kilos", "kilo", "KG". */
export function simplify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const UNIT_WORDS: Record<string, InventoryUnit> = {
  pz: InventoryUnit.PIECE,
  pza: InventoryUnit.PIECE,
  pzas: InventoryUnit.PIECE,
  pieza: InventoryUnit.PIECE,
  piezas: InventoryUnit.PIECE,
  unidad: InventoryUnit.PIECE,
  unidades: InventoryUnit.PIECE,
  caja: InventoryUnit.BOX,
  cajas: InventoryUnit.BOX,
  paq: InventoryUnit.PACK,
  paquete: InventoryUnit.PACK,
  paquetes: InventoryUnit.PACK,
  par: InventoryUnit.PAIR,
  pares: InventoryUnit.PAIR,
  kg: InventoryUnit.KILOGRAM,
  kilo: InventoryUnit.KILOGRAM,
  kilos: InventoryUnit.KILOGRAM,
  kilogramo: InventoryUnit.KILOGRAM,
  kilogramos: InventoryUnit.KILOGRAM,
  g: InventoryUnit.GRAM,
  gr: InventoryUnit.GRAM,
  gramo: InventoryUnit.GRAM,
  gramos: InventoryUnit.GRAM,
  l: InventoryUnit.LITER,
  lt: InventoryUnit.LITER,
  litro: InventoryUnit.LITER,
  litros: InventoryUnit.LITER,
  ml: InventoryUnit.MILLILITER,
  mililitro: InventoryUnit.MILLILITER,
  mililitros: InventoryUnit.MILLILITER,
  m: InventoryUnit.METER,
  mt: InventoryUnit.METER,
  metro: InventoryUnit.METER,
  metros: InventoryUnit.METER,
  cm: InventoryUnit.CENTIMETER,
  centimetro: InventoryUnit.CENTIMETER,
  centimetros: InventoryUnit.CENTIMETER,
};

function parseUnit(raw: string): InventoryUnit | null {
  if (!raw) return InventoryUnit.PIECE;
  return UNIT_WORDS[simplify(raw).replace(/\.$/, '')] ?? null;
}

function parseKind(
  raw: string,
  hasRentPrice: boolean,
): InventoryItemKind | null {
  const text = simplify(raw);
  if (!text)
    return hasRentPrice ? InventoryItemKind.RETURN : InventoryItemKind.SELL;
  if (/regresa|renta|presta|prestamo/.test(text))
    return InventoryItemKind.RETURN;
  if (/se usa|se acaba|consum|insumo/.test(text))
    return InventoryItemKind.CONSUME;
  if (/vend|venta/.test(text)) return InventoryItemKind.SELL;
  return null;
}

/** "1,250.50", "$150", 150 → número; vacío → null; otra cosa → NaN. */
export function parseNumberCell(value: ImportCell): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return value;
  const text = String(value).replace(/[$,\s]/g, '');
  if (!text) return null;
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : Number.NaN;
}

export function cellText(value: ImportCell): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

/**
 * Convierte los renglones de datos (sin encabezado) en artículos listos para crear.
 * `firstRow` es el número de renglón en Excel del primer dato, para los mensajes.
 */
export function parseImportRows(
  rows: ImportCell[][],
  firstRow = 2,
): ImportParseResult {
  const items: ImportItem[] = [];
  const problems: ImportRowError[] = [];
  const seenNames = new Map<string, number>();
  const seenCodes = new Map<string, number>();

  rows.forEach((cells, index) => {
    const row = firstRow + index;
    const get = (key: (typeof IMPORT_COLUMNS)[number]['key']) =>
      cells[IMPORT_COLUMNS.findIndex((c) => c.key === key)];

    // Renglones vacíos se ignoran (Excel suele dejar algunos al final)
    if (cells.every((c) => cellText(c) === '')) return;

    const errors: string[] = [];
    const name = cellText(get('name'));
    if (!name) errors.push('Falta el nombre');
    else if (name.length > 200)
      errors.push('El nombre es muy largo (máximo 200 letras)');

    const money = (
      key: 'salePrice' | 'rentPrice' | 'costPrice',
      label: string,
    ) => {
      const value = parseNumberCell(get(key));
      if (
        value !== null &&
        (!Number.isFinite(value) || value < 0 || value > 10_000_000_000)
      ) {
        errors.push(
          `${label}: escribe solo el número, por ejemplo 150 o 150.50`,
        );
        return null;
      }
      return value === null ? null : Math.round(value * 100) / 100;
    };
    const salePrice = money('salePrice', 'Precio de venta');
    const rentPrice = money('rentPrice', 'Precio de renta');
    const costPrice = money('costPrice', 'Lo que te cuesta');

    const unitText = cellText(get('unit'));
    const unit = parseUnit(unitText);
    if (!unit)
      errors.push(
        `No reconozco la unidad "${unitText}" (usa piezas, kilos, litros, metros, cajas…)`,
      );

    const kindText = cellText(get('kind'));
    const kind = parseKind(kindText, rentPrice !== null);
    if (!kind)
      errors.push(
        `"${kindText}": escribe Se vende, Se usa y se acaba, o Sale y regresa`,
      );

    const quantity = (key: 'quantity' | 'minStock', label: string) => {
      const value = parseNumberCell(get(key));
      if (
        value !== null &&
        (!Number.isFinite(value) || value < 0 || value > 1_000_000_000)
      ) {
        errors.push(`${label}: escribe solo el número, por ejemplo 12 o 1.5`);
        return null;
      }
      if (value !== null && unit && !fitsUnit(value, unit)) {
        errors.push(`${label}: en ${unit} solo caben cantidades enteras`);
        return null;
      }
      return value === null ? null : roundQuantity(value);
    };
    const qty = quantity('quantity', 'Cantidad');
    const minStock = quantity('minStock', 'Avisar cuando queden');

    const sku = cellText(get('sku')).toUpperCase() || null;
    if (sku && sku.length > 100)
      errors.push('El código es muy largo (máximo 100)');
    const category = cellText(get('category')) || null;
    if (category && category.length > 100)
      errors.push('La categoría es muy larga (máximo 100)');
    const location = cellText(get('location')) || null;
    if (location && location.length > 100)
      errors.push('La ubicación es muy larga (máximo 100)');

    // Lo repetido dentro del mismo archivo
    if (name) {
      const key = simplify(name);
      const earlier = seenNames.get(key);
      if (earlier) errors.push(`El nombre ya está en el renglón ${earlier}`);
      else seenNames.set(key, row);
    }
    if (sku) {
      const earlier = seenCodes.get(sku);
      if (earlier) errors.push(`El código ya está en el renglón ${earlier}`);
      else seenCodes.set(sku, row);
    }

    if (errors.length > 0 || !unit || !kind) {
      problems.push({ row, name, errors });
      return;
    }

    items.push({
      row,
      name,
      quantity: qty ?? 0,
      unit,
      kind,
      salePrice,
      rentPrice: kind === InventoryItemKind.RETURN ? rentPrice : null,
      costPrice,
      minStock,
      sku,
      category,
      location,
    });
  });

  return { items, problems };
}
