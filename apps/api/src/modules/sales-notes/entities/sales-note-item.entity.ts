import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { SalesNote } from './sales-note.entity';

@Entity({ name: 'sales_note_items', schema: 'elnegocio' })
@Index(['noteId'])
export class SalesNoteItem extends BaseEntity {
  @ManyToOne(() => SalesNote, (note) => note.items, {
    onDelete: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({ name: 'note_id' })
  note: SalesNote;

  @Column({ name: 'note_id', type: 'uuid' })
  noteId: string;

  @Column({ type: 'varchar', length: 255 })
  concept: string;

  /** Descripción del artículo al armar la nota (copia, no se actualiza sola). */
  @Column({ type: 'varchar', length: 500, nullable: true })
  detail: string | null;

  @Column({ type: 'numeric', precision: 10, scale: 2, default: 1 })
  quantity: string;

  @Column({
    name: 'unit_price',
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
  })
  unitPrice: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  amount: string;

  /** El artículo del inventario de este concepto; vacío si es un concepto libre. */
  @Column({ name: 'inventory_item_id', type: 'uuid', nullable: true })
  inventoryItemId: string | null;
}
