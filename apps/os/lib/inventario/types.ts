// Tipos del Módulo de Inventario — mapeados 1:1 con El Negocio API

/** Qué pasa con el artículo: se vende, se usa y se acaba, o sale y regresa. */
export type InventoryItemKind = 'sell' | 'consume' | 'return';
export type InventoryItemStatus = 'available' | 'out' | 'maintenance' | 'damaged' | 'lost' | 'retired';
export type InventoryUnit = 'pz' | 'caja' | 'paq' | 'par' | 'kg' | 'g' | 'l' | 'ml' | 'm' | 'cm';
export type InventoryMovementType = 'in' | 'out' | 'transfer' | 'adjustment' | 'checkout' | 'checkin';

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
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

// ─── Movimientos ─────────────────────────────────────────────────────────────

export interface InventoryMovement {
  id: string;
  itemId: string;
  itemName: string;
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
  startDate?: string;
  endDate?: string;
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
