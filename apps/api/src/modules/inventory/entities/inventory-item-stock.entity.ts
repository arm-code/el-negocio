import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { quantityTransformer } from '../utils/quantity';
import { InventoryItem } from './inventory-item.entity';
import { InventoryLocation } from './inventory-location.entity';

/**
 * Cuánto hay de un artículo en cada ubicación. `locationId` nulo = sin ubicación
 * (negocios que no separan bodega y mostrador). Un renglón por artículo y ubicación:
 * lo garantiza un índice único en la migración.
 */
@Entity({ name: 'item_stock_inv', schema: 'elnegocio' })
@Index(['itemId'])
export class InventoryItemStock extends BaseEntity {
  @Index()
  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @ManyToOne(() => InventoryItem, (item) => item.stocks, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'item_id' })
  item: InventoryItem;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId: string;

  @ManyToOne(() => InventoryLocation, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'location_id' })
  location: InventoryLocation | null;

  @Column({ name: 'location_id', type: 'uuid', nullable: true })
  locationId: string | null;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 3,
    default: 0,
    transformer: quantityTransformer,
  })
  quantity: number;
}
