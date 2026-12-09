import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryItemStatus } from '../enums/inventory-item-status.enum';
import { InventoryUnit } from '../enums/inventory-unit.enum';
import { quantityTransformer } from '../utils/quantity';
import { InventoryCategory } from './inventory-category.entity';
import { InventoryItemSerial } from './inventory-item-serial.entity';
import { InventoryItemStock } from './inventory-item-stock.entity';

const quantityColumn = {
  type: 'numeric' as const,
  precision: 12,
  scale: 3,
  default: 0,
  transformer: quantityTransformer,
};

@Entity({ name: 'items_inv', schema: 'elnegocio' })
@Index(['businessId'])
@Index(['ownerId'])
@Index(['categoryId'])
@Index(['status'])
@Index(['kind'])
export class InventoryItem extends BaseEntity {
  /** @deprecated Usar businessId para filtros. */
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId: string;

  @Index()
  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** Código propio o de barras. Opcional; si existe, es único por negocio. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  sku: string | null;

  /** Detalles del artículo (marca, medidas, color…): así el nombre puede quedarse corto. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: InventoryItemKind,
    default: InventoryItemKind.SELL,
  })
  kind: InventoryItemKind;

  /** Cada pieza lleva su número de serie (equipo, herramienta). */
  @Column({ name: 'has_serials', type: 'boolean', default: false })
  hasSerials: boolean;

  @Column({ type: 'varchar', length: 10, default: InventoryUnit.PIECE })
  unit: InventoryUnit;

  @Column({
    type: 'enum',
    enum: InventoryItemStatus,
    default: InventoryItemStatus.AVAILABLE,
  })
  status: InventoryItemStatus;

  @ManyToOne(() => InventoryCategory, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'category_id' })
  category: InventoryCategory | null;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  categoryId: string | null;

  // ── Precios ─────────────────────────────────────────────────────────────────
  /** Lo que le cuesta al negocio. Solo lo ven los administradores. */
  @Column({
    name: 'cost_price',
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  costPrice: string | null;

  @Column({
    name: 'sale_price',
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  salePrice: string | null;

  /** Solo tiene sentido en lo que sale y regresa. */
  @Column({
    name: 'rent_price',
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  rentPrice: string | null;

  // ── Existencias (resumen; el detalle por ubicación está en item_stock_inv) ──
  /** Todo lo que es del negocio: lo que hay en sus ubicaciones más lo que está fuera. */
  @Column({ name: 'stock_total', ...quantityColumn })
  stockTotal: number;

  /** Lo que hay en sus ubicaciones menos lo apartado. */
  @Column({ name: 'stock_available', ...quantityColumn })
  stockAvailable: number;

  /** Apartado para un pedido o evento que aún no sale. */
  @Column({ name: 'stock_reserved', ...quantityColumn })
  stockReserved: number;

  /** Rentado o prestado: salió y debe regresar. */
  @Column({ name: 'stock_out', ...quantityColumn })
  stockOut: number;

  /** Debajo de esta cantidad conviene resurtir. */
  @Column({
    name: 'min_stock',
    type: 'numeric',
    precision: 12,
    scale: 3,
    nullable: true,
    transformer: quantityTransformer,
  })
  minStock: number | null;

  @Column({ name: 'photo_url', type: 'text', nullable: true })
  photoUrl: string | null;

  /** Se vendió más de lo que decía el inventario: hay que contar y corregir. */
  @Column({ name: 'needs_count', type: 'boolean', default: false })
  needsCount: boolean;

  /** Soft-delete: nunca se borra físicamente para preservar historiales. */
  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @OneToMany(() => InventoryItemStock, (stock) => stock.item)
  stocks: InventoryItemStock[];

  @OneToMany(() => InventoryItemSerial, (serial) => serial.item)
  serials: InventoryItemSerial[];
}
