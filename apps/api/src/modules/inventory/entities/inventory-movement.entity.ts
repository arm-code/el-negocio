import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { SalesNote } from '../../sales-notes/entities/sales-note.entity';
import { BaseEntity } from '../../../common/entities/base.entity';
import { InventoryMovementType } from '../enums/inventory-movement-type.enum';
import { quantityTransformer } from '../utils/quantity';
import { InventoryItem } from './inventory-item.entity';
import { InventoryLoan } from './inventory-loan.entity';
import { InventoryLocation } from './inventory-location.entity';
import { User } from '../../auth/entities/user.entity';

/**
 * Snapshot del estado del stock antes/después del movimiento.
 * Permite auditoría completa sin necesidad de reconstruir el histórico.
 */
export interface StockSnapshot {
  total: number;
  available: number;
  reserved: number;
  out: number;
}

@Entity({ name: 'movements_inv', schema: 'elnegocio' })
@Index(['businessId'])
@Index(['ownerId'])
@Index(['itemId'])
@Index(['type'])
@Index(['createdAt'])
export class InventoryMovement extends BaseEntity {
  /** @deprecated Usar businessId para filtros. */
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId: string;

  /** Quién lo registró (es el mismo `owner_id`). */
  @ManyToOne(() => User, { createForeignKeyConstraints: false, nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User | null;

  @Index()
  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @ManyToOne(() => InventoryItem, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'item_id' })
  item: InventoryItem;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId: string;

  @Column({ type: 'enum', enum: InventoryMovementType })
  type: InventoryMovementType;

  /**
   * Cantidad siempre positiva (en `adjustment` puede ser 0: se contó y no hay).
   * La dirección la da `type` (ver InventoryMovementType).
   */
  @Column({
    type: 'numeric',
    precision: 12,
    scale: 3,
    transformer: quantityTransformer,
  })
  quantity: number;

  /** Costo por unidad en una entrada. Solo lo ven los administradores. */
  @Column({
    name: 'unit_cost',
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  unitCost: string | null;

  /** De dónde sale (`out`, `transfer`, `checkout`; en `adjustment`, dónde se contó). Nulo = sin ubicación. */
  @ManyToOne(() => InventoryLocation, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'origin_location_id' })
  originLocation: InventoryLocation | null;

  @Column({ name: 'origin_location_id', type: 'uuid', nullable: true })
  originLocationId: string | null;

  /** A dónde llega (`in`, `transfer`, `checkin`). Nulo = sin ubicación. */
  @ManyToOne(() => InventoryLocation, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'destination_location_id' })
  destinationLocation: InventoryLocation | null;

  @Column({ name: 'destination_location_id', type: 'uuid', nullable: true })
  destinationLocationId: string | null;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  /** Estado del stock justo antes de ejecutar este movimiento. */
  @Column({ name: 'snapshot_stock_before', type: 'jsonb' })
  snapshotStockBefore: StockSnapshot;

  /** Estado del stock justo después de ejecutar este movimiento. */
  @Column({ name: 'snapshot_stock_after', type: 'jsonb' })
  snapshotStockAfter: StockSnapshot;

  /** El préstamo del que sale o al que regresa (`checkout`, `checkin`, `lost`). */
  @ManyToOne(() => InventoryLoan, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'loan_id' })
  loan: InventoryLoan | null;

  @Column({ name: 'loan_id', type: 'uuid', nullable: true })
  loanId: string | null;

  /** La nota de venta que hizo este movimiento. */
  @ManyToOne(() => SalesNote, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'note_id' })
  salesNote: SalesNote | null;

  @Column({ name: 'note_id', type: 'uuid', nullable: true })
  noteId: string | null;
}
