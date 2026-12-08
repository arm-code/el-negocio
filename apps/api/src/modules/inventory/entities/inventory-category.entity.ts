import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity({ name: 'categories_inv', schema: 'elnegocio' })
@Index(['businessId'])
@Index(['ownerId'])
export class InventoryCategory extends BaseEntity {
  /** @deprecated Usar businessId para filtros. */
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId: string;

  @Index()
  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  /** Color hex o nombre CSS para uso en la UI (ej. "#7c3aed"). */
  @Column({ type: 'varchar', length: 30, default: '#6b7280' })
  color: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
