import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { SalesNote } from '../../sales-notes/entities/sales-note.entity';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../auth/entities/user.entity';
import { quantityTransformer } from '../utils/quantity';
import { InventoryItem } from './inventory-item.entity';
import { InventoryLocation } from './inventory-location.entity';

/**
 * Lo que salió y debe regresar: una renta a un cliente o un préstamo a un maestro.
 * Responde "¿quién tiene lo mío y para cuándo lo regresa?". Sigue abierto mientras
 * falte algo por regresar (`closedAt` nulo).
 */
@Entity({ name: 'loans_inv', schema: 'elnegocio' })
@Index(['businessId'])
@Index(['itemId'])
export class InventoryLoan extends BaseEntity {
  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @ManyToOne(() => InventoryItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: InventoryItem;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId: string;

  /** De dónde salió; al regresar vuelve ahí si no se dice otro lugar. */
  @ManyToOne(() => InventoryLocation, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'location_id' })
  location: InventoryLocation | null;

  @Column({ name: 'location_id', type: 'uuid', nullable: true })
  locationId: string | null;

  /** A quién: texto libre, como el cliente en las notas de venta. */
  @Column({ type: 'varchar', length: 150 })
  party: string;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 3,
    transformer: quantityTransformer,
  })
  quantity: number;

  @Column({
    name: 'returned_quantity',
    type: 'numeric',
    precision: 12,
    scale: 3,
    default: 0,
    transformer: quantityTransformer,
  })
  returnedQuantity: number;

  /** Lo que no regresó: se perdió o regresó dañado. */
  @Column({
    name: 'lost_quantity',
    type: 'numeric',
    precision: 12,
    scale: 3,
    default: 0,
    transformer: quantityTransformer,
  })
  lostQuantity: number;

  /** Para cuándo regresa (fecha local, YYYY-MM-DD). */
  @Column({ name: 'due_date', type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @ManyToOne(() => User, { createForeignKeyConstraints: false, nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdById: string | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  /** La nota de venta que hizo esta renta, si la hizo una nota. */
  @ManyToOne(() => SalesNote, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'note_id' })
  salesNote: SalesNote | null;

  @Column({ name: 'note_id', type: 'uuid', nullable: true })
  noteId: string | null;

  /** Cuándo debe salir (fecha local). Solo para lo que está por entregar. */
  @Column({ name: 'out_date', type: 'date', nullable: true })
  outDate: string | null;

  /** Cuándo salió. Vacío: está apartado, por entregar, y no cuenta como fuera. */
  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;
}
