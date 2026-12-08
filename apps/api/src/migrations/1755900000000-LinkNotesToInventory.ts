import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Las notas de venta mueven el inventario.
 *
 * - Un concepto de la nota puede apuntar a un artículo (`inventory_item_id`).
 * - La nota guarda cuándo sale y regresa lo que se renta, y cuánto ya descontó de
 *   cada artículo que se vende (`inventory_applied`), para aplicar solo la diferencia
 *   al editarla.
 * - Movimientos y préstamos apuntan a la nota que los hizo (`note_id`).
 * - Un préstamo puede estar "por entregar" (`delivered_at` vacío): apartado para otro
 *   día, todavía no sale. Los que ya existen se dan por entregados.
 * - `needs_count`: se vendió más de lo que decía el inventario; hay que contar.
 *
 * Las notas que ya existen quedan con conceptos libres: no se toca el inventario.
 */
export class LinkNotesToInventory1755900000000 implements MigrationInterface {
  name = 'LinkNotesToInventory1755900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_note_items
        ADD COLUMN inventory_item_id uuid,
        ADD CONSTRAINT "FK_sales_note_items_inventory_item" FOREIGN KEY (inventory_item_id)
          REFERENCES elnegocio.items_inv (id) ON DELETE SET NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_sales_note_items_inventory_item_id"
        ON elnegocio.sales_note_items (inventory_item_id);
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_notes
        ADD COLUMN rent_out_date date,
        ADD COLUMN rent_return_date date,
        ADD COLUMN inventory_applied jsonb NOT NULL DEFAULT '{}'::jsonb;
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
        ADD COLUMN out_date date,
        ADD COLUMN delivered_at timestamptz,
        ADD CONSTRAINT "FK_loans_inv_note" FOREIGN KEY (note_id)
          REFERENCES elnegocio.sales_notes (id) ON DELETE SET NULL;
    `);
    await queryRunner.query(`
      UPDATE elnegocio.loans_inv SET delivered_at = created_at;
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_loans_inv_note_id" ON elnegocio.loans_inv (note_id);
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        ADD COLUMN needs_count boolean NOT NULL DEFAULT false;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv DROP COLUMN needs_count;
    `);

    // Lo apartado que no salió nunca movió el inventario: se borra
    await queryRunner.query(`
      DELETE FROM elnegocio.loans_inv WHERE delivered_at IS NULL;
    `);
    await queryRunner.query(
      `DROP INDEX IF EXISTS elnegocio."IDX_loans_inv_note_id";`,
    );
    await queryRunner.query(`
      ALTER TABLE elnegocio.loans_inv
        DROP CONSTRAINT "FK_loans_inv_note",
        DROP COLUMN note_id,
        DROP COLUMN out_date,
        DROP COLUMN delivered_at;
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS elnegocio."IDX_movements_inv_note_id";`,
    );
    await queryRunner.query(`
      ALTER TABLE elnegocio.movements_inv
        DROP CONSTRAINT "FK_movements_inv_note",
        DROP COLUMN note_id;
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_notes
        DROP COLUMN rent_out_date,
        DROP COLUMN rent_return_date,
        DROP COLUMN inventory_applied;
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS elnegocio."IDX_sales_note_items_inventory_item_id";`,
    );
    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_note_items
        DROP CONSTRAINT "FK_sales_note_items_inventory_item",
        DROP COLUMN inventory_item_id;
    `);
  }
}
