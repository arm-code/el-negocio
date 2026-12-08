import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryUnit } from '../enums/inventory-unit.enum';
import { parseImportRows, parseNumberCell } from './import-rows';

// Nombre, Cantidad, Unidad, Qué pasa, Venta, Renta, Costo, Mínimo, Código, Categoría, Ubicación
describe('parseImportRows', () => {
  it('lee un renglón completo', () => {
    const { items, problems } = parseImportRows([
      [
        'Cemento gris',
        40,
        'Piezas',
        'Se vende',
        230,
        '',
        180,
        10,
        '750123',
        'Construcción',
        'Bodega',
      ],
    ]);
    expect(problems).toEqual([]);
    expect(items[0]).toMatchObject({
      row: 2,
      name: 'Cemento gris',
      quantity: 40,
      unit: InventoryUnit.PIECE,
      kind: InventoryItemKind.SELL,
      salePrice: 230,
      costPrice: 180,
      minStock: 10,
      sku: '750123',
      category: 'Construcción',
      location: 'Bodega',
    });
  });

  it('con solo el nombre basta', () => {
    const { items } = parseImportRows([['Lápiz']]);
    expect(items[0]).toMatchObject({
      quantity: 0,
      unit: 'pz',
      kind: 'sell',
      sku: null,
    });
  });

  it('entiende unidades y "qué pasa" escritos de muchas formas', () => {
    const { items } = parseImportRows([
      ['Frijol', '12.5', 'Kilos', 'venta'],
      ['Hojas', 3, 'paquetes', 'Se usa y se acaba'],
      ['Proyector', 2, 'pza', 'Sale y regresa', '', 300],
      ['Silla', 100, '', '', '', 15],
    ]);
    expect(items.map((i) => [i.unit, i.kind])).toEqual([
      ['kg', 'sell'],
      ['paq', 'consume'],
      ['pz', 'return'],
      ['pz', 'return'], // con precio de renta y sin decir qué pasa: sale y regresa
    ]);
    expect(items[2].rentPrice).toBe(300);
  });

  it('señala cada problema con su renglón', () => {
    const { items, problems } = parseImportRows([
      ['', 5],
      ['Martillo', 2.5, 'piezas'],
      ['Clavos', 'muchos', 'kg'],
      ['Pala', 1, 'cubetas'],
      ['Pico', 1, 'pz', 'se regala'],
    ]);
    expect(items).toEqual([]);
    expect(problems.map((p) => p.row)).toEqual([2, 3, 4, 5, 6]);
    expect(problems[0].errors).toContain('Falta el nombre');
    expect(problems[1].errors[0]).toMatch(/solo caben cantidades enteras/);
    expect(problems[2].errors[0]).toMatch(/Cantidad/);
    expect(problems[3].errors[0]).toMatch(/No reconozco la unidad "cubetas"/);
    expect(problems[4].errors[0]).toMatch(
      /Se vende, Se usa y se acaba, o Sale y regresa/,
    );
  });

  it('no deja nombres ni códigos repetidos en el archivo', () => {
    const { problems } = parseImportRows([
      ['Cemento', 1, '', '', '', '', '', '', 'A1'],
      ['cemento', 1],
      ['Arena', 1, '', '', '', '', '', '', 'a1'],
    ]);
    expect(problems.map((p) => p.errors[0])).toEqual([
      'El nombre ya está en el renglón 2',
      'El código ya está en el renglón 2',
    ]);
  });

  it('ignora renglones vacíos', () => {
    expect(parseImportRows([['Lápiz'], [], ['', null, '']]).items).toHaveLength(
      1,
    );
  });
});

describe('parseNumberCell', () => {
  it('acepta números con comas y signo de pesos', () => {
    expect(parseNumberCell('$1,250.50')).toBe(1250.5);
    expect(parseNumberCell(12)).toBe(12);
    expect(parseNumberCell('')).toBeNull();
    expect(parseNumberCell('doce')).toBeNaN();
  });
});
