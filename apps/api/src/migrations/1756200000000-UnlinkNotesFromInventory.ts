import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Las notas de venta dejan de mover el inventario: eso será del punto de venta.
 *
 * - Lo que una nota apartó y nunca salió (`delivered_at` vacío) no movió existencias:
 *   se borra. Lo que ya salió queda como un préstamo cualquiera, para registrar su regreso.
 * - Movimientos y préstamos pierden la liga a la nota (`note_id`); el historial se queda.
 * - La nota pierde sus fechas de renta, lo que llevaba descontado y, en sus conceptos,
 *   el artículo ligado y su detalle.
 *
 * `out_date`, `delivered_at` y `needs_count` se quedan: son del inventario, no de las notas.
 */
export class UnlinkNotesFromInventory1756200000000 implements MigrationInterface {
  name = 'UnlinkNotesFromInventory1756200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM elnegocio.loans_inv
        WHERE note_id IS NOT NULL AND delivered_at IS NULL;
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS elnegocio."IDX_loans_inv_note_id";`,
    );
    await queryRunner.query(`
      ALTER TABLE elnegocio.loans_inv
        DROP CONSTRAINT IF EXISTS "FK_loans_inv_note",
        DROP COLUMN note_id;
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS elnegocio."IDX_movements_inv_note_id";`,
    );
    await queryRunner.query(`
      ALTER TABLE elnegocio.movements_inv
        DROP CONSTRAINT IF EXISTS "FK_movements_inv_note",
        DROP COLUMN note_id;
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS elnegocio."IDX_sales_note_items_inventory_item_id";`,
    );
    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_note_items
        DROP CONSTRAINT IF EXISTS "FK_sales_note_items_inventory_item",
        DROP COLUMN inventory_item_id,
        DROP COLUMN IF EXISTS detail;
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_notes
        DROP COLUMN rent_out_date,
        DROP COLUMN rent_return_date,
        DROP COLUMN inventory_applied;
    `);
  }

  /** Regresa las columnas vacías: lo que se borró no se recupera. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_notes
        ADD COLUMN rent_out_date date,
        ADD COLUMN rent_return_date date,
        ADD COLUMN inventory_applied jsonb NOT NULL DEFAULT '{}'::jsonb;
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_note_items
        ADD COLUMN detail varchar(500),
        ADD COLUMN inventory_item_id uuid,
        ADD CONSTRAINT "FK_sales_note_items_inventory_item" FOREIGN KEY (inventory_item_id)
          REFERENCES elnegocio.items_inv (id) ON DELETE SET NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_sales_note_items_inventory_item_id"
        ON elnegocio.sales_note_items (inventory_item_id);
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.movements_inv
        ADD COLUMN note_id uuid,
        ADD CONSTRAINT "FK_movements_inv_note" FOREIGN KEY (note_id)
          REFERENCES elnegocio.sales_notes (id) ON DELETE SET NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_movements_inv_note_id" ON elnegocio.movements_inv (note_id);
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.loans_inv
        ADD COLUMN note_id uuid,
        ADD CONSTRAINT "FK_loans_inv_note" FOREIGN KEY (note_id)
          REFERENCES elnegocio.sales_notes (id) ON DELETE SET NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_loans_inv_note_id" ON elnegocio.loans_inv (note_id);
    `);
  }
}
