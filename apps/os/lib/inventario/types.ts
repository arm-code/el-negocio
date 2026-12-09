// Tipos del Módulo de Inventario — mapeados 1:1 con El Negocio API

/** Qué pasa con el artículo: se vende, se usa y se acaba, o sale y regresa. */
export type InventoryItemKind = 'sell' | 'consume' | 'return';
export type InventoryItemStatus = 'available' | 'out' | 'maintenance' | 'damaged' | 'lost' | 'retired';
export type InventoryUnit = 'pz' | 'caja' | 'paq' | 'par' | 'kg' | 'g' | 'l' | 'ml' | 'm' | 'cm';
export type InventoryMovementType = 'in' | 'out' | 'transfer' | 'adjustment' | 'checkout' | 'checkin' | 'lost';

// ─── Ubicaciones ────────────────────────────────────────────────────────────

export interface InventoryLocation {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInventoryLocationDto {
  name: string;
}

export type UpdateInventoryLocationDto = Partial<CreateInventoryLocationDto>;

// ─── Categorías ─────────────────────────────────────────────────────────────

export interface InventoryCategory {
  id: string;
  name: string;
  color: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInventoryCategoryDto {
  name: string;
  color?: string;
}

export type UpdateInventoryCategoryDto = Partial<CreateInventoryCategoryDto>;

// ─── Artículos ───────────────────────────────────────────────────────────────

export interface InventoryStock {
  /** Todo lo del negocio: en sus ubicaciones más lo que está fuera. */
  total: number;
  /** En sus ubicaciones y sin apartar. */
  available: number;
  reserved: number;
  /** Rentado o prestado. */
  out: number;
}

export interface InventoryStockByLocation {
  /** Nulo = sin ubicación. */
  locationId: string | null;
  locationName: string | null;
  quantity: number;
}

export interface InventorySerial {
  id: string;
  serialNumber: string;
  status: InventoryItemStatus;
  notes: string | null;
  createdAt: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  sku: string | null;
  /** Detalles del artículo; el nombre se queda corto. */
  description: string | null;
  kind: InventoryItemKind;
  hasSerials: boolean;
  unit: InventoryUnit;
  status: InventoryItemStatus;
  categoryId: string | null;
  categoryName: string | null;
  /** Solo llega a los administradores. */
  costPrice?: number | null;
  salePrice: number | null;
  rentPrice: number | null;
  minStock: number | null;
  lowStock: boolean;
  /** Se vendió más de lo que había: hay que contar y corregir. */
  needsCount: boolean;
  photoUrl: string | null;
  stock: InventoryStock;
  locations: InventoryStockByLocation[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  serials?: InventorySerial[];
}

export interface CreateInventoryItemDto {
  name: string;
  sku?: string;
  description?: string;
  kind?: InventoryItemKind;
  hasSerials?: boolean;
  unit?: InventoryUnit;
  categoryId?: string | null;
  status?: InventoryItemStatus;
  costPrice?: number | null;
  salePrice?: number | null;
  rentPrice?: number | null;
  minStock?: number | null;
  initialStock?: number;
  initialLocationId?: string;
}

export type UpdateInventoryItemDto = Partial<Omit<CreateInventoryItemDto, 'initialStock' | 'initialLocationId'>>;

export interface InventoryItemsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  /** Código exacto, como lo lee la cámara. */
  sku?: string;
  categoryId?: string;
  status?: InventoryItemStatus;
  kind?: InventoryItemKind;
  isActive?: boolean;
  /** `low`: ya llegó a "avísame cuando queden"; `empty`: no queda nada disponible. */
  stock?: 'low' | 'empty' | 'review';
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

/** Los números de los accesos rápidos de la lista. */
export interface InventorySummary {
  total: number;
  low: number;
  empty: number;
  hasReturnItems: boolean;
  /** Préstamos abiertos. */
  out: number;
  overdue: number;
  /** Rentas de notas que todavía no salen. */
  pending: number;
  /** Se vendió más de lo que había: hay que contar. */
  review: number;
  /** Lo que hay que comprar (Por surtir). */
  restock: number;
  /** Lo que vale el inventario a costo; solo llega a los administradores. */
  value?: number;
}

// ─── Movimientos ─────────────────────────────────────────────────────────────

export interface InventoryMovement {
  id: string;
  itemId: string;
  itemName: string;
  itemKind: InventoryItemKind | null;
  itemUnit: InventoryUnit | null;
  type: InventoryMovementType;
  quantity: number;
  /** Solo llega a los administradores. */
  unitCost?: number | null;
  originLocationId: string | null;
  originLocationName: string | null;
  destinationLocationId: string | null;
  destinationLocationName: string | null;
  reason: string | null;
  /** Quién lo registró. */
  createdByName: string | null;
  loanId: string | null;
  /** A quién se prestó o rentó. */
  party: string | null;
  /** La nota de venta que lo hizo. */
  noteId: string | null;
  noteFolio: string | null;
  snapshotStockBefore: InventoryStock;
  snapshotStockAfter: InventoryStock;
  createdAt: string;
}

export interface CreateInventoryMovementDto {
  itemId: string;
  type: InventoryMovementType;
  quantity: number;
  unitCost?: number;
  originLocationId?: string;
  destinationLocationId?: string;
  reason?: string;
}

export interface InventoryMovementsQueryParams {
  page?: number;
  limit?: number;
  itemId?: string;
  type?: InventoryMovementType;
  /** Solo lo que registró esta persona. */
  userId?: string;
  /** Solo lo que movió esta nota de venta. */
  noteId?: string;
  /** Fecha y hora ISO. */
  startDate?: string;
  endDate?: string;
}

// ─── Préstamos y rentas ──────────────────────────────────────────────────────

export interface InventoryLoan {
  id: string;
  itemId: string;
  itemName: string | null;
  itemUnit: InventoryUnit | null;
  itemPhotoUrl: string | null;
  locationId: string | null;
  locationName: string | null;
  /** A quién. */
  party: string;
  quantity: number;
  returnedQuantity: number;
  lostQuantity: number;
  /** Lo que sigue fuera. */
  pending: number;
  /** Para cuándo regresa (YYYY-MM-DD). */
  dueDate: string | null;
  overdue: boolean;
  note: string | null;
  createdByName: string | null;
  createdAt: string;
  closedAt: string | null;
  /** Ya salió; si no, está por entregar. */
  delivered: boolean;
  /** Cuándo debe salir (lo que está por entregar). */
  outDate: string | null;
  noteId: string | null;
  noteFolio: string | null;
}

export interface CreateInventoryLoanDto {
  itemId: string;
  quantity: number;
  party: string;
  dueDate?: string;
  locationId?: string;
  note?: string;
}

export interface ReturnInventoryLoanDto {
  returned: number;
  lost?: number;
  locationId?: string;
  note?: string;
}

export interface InventoryLoansQueryParams {
  page?: number;
  limit?: number;
  /** open: fuera. pending: por entregar. active: fuera o por entregar. */
  status?: 'open' | 'pending' | 'active' | 'closed' | 'all';
  overdue?: boolean;
  itemId?: string;
  noteId?: string;
  search?: string;
}

// ─── Carga desde Excel ───────────────────────────────────────────────────────

export interface InventoryImportPreview {
  ready: number;
  sample: { row: number; name: string; quantity: number; unit: InventoryUnit; kind: InventoryItemKind }[];
  newCategories: string[];
  newLocations: string[];
  problems: { row: number; name: string; errors: string[] }[];
}

// ─── Paginación ──────────────────────────────────────────────────────────────

export interface PaginatedMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedInventoryResponse<T> {
  items: T[];
  meta: PaginatedMeta;
}

// ─── Libres por fecha ────────────────────────────────────────────────────────

export interface AvailabilityBooking {
  loanId: string;
  party: string;
  noteId: string | null;
  noteFolio: string | null;
  quantity: number;
  /** Primer y último día que ocupa; `to` null = hasta que regrese. */
  from: string;
  to: string | null;
  delivered: boolean;
  /** Ya salió, pasó su fecha y no ha regresado. */
  overdue: boolean;
  dueDate: string | null;
}

export interface ItemAvailability {
  itemId: string;
  itemName: string;
  unit: InventoryUnit;
  total: number;
  /** Libres el día con menos del rango. */
  free: number;
  tightest: string;
  days: { date: string; free: number }[];
  bookings: AvailabilityBooking[];
}

export interface NoteAvailability {
  noteId: string;
  from: string;
  to: string;
  past: boolean;
  lines: (ItemAvailability & { wanted: number; shortage: number })[];
}

// ─── Por surtir, Llegó mercancía y conteo ───────────────────────────────────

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
  /** null: sin aviso, lo escribe quien compra. */
  suggested: number | null;
  /** Solo llega a los administradores. */
  costPrice?: number | null;
  /** El lugar donde más hay. */
  locationId: string | null;
}

export interface ReceiveLine {
  itemId: string;
  quantity: number;
  locationId?: string;
  unitCost?: number;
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

export interface CountLine {
  itemId: string;
  locationId: string | null;
  expected: number;
  counted: number;
}

export interface CountResult {
  counted: number;
  adjusted: number;
  changedMeanwhile: string[];
}
