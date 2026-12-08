export enum InventoryItemStatus {
  AVAILABLE = 'available',
  /** Rentado o prestado: salió y debe regresar. */
  OUT = 'out',
  MAINTENANCE = 'maintenance',
  DAMAGED = 'damaged',
  LOST = 'lost',
  RETIRED = 'retired',
}
