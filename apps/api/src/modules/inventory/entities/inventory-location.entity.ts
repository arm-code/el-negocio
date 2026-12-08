import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/** Dónde se guardan las cosas: bodega, mostrador, salón, camioneta… El nombre basta. */
@Entity({ name: 'locations_inv', schema: 'elnegocio' })
@Index(['businessId'])
@Index(['ownerId'])
export class InventoryLocation extends BaseEntity {
  /** @deprecated Usar businessId para filtros. */
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId: string;

  @Index()
  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
