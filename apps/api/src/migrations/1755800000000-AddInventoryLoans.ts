import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Préstamos y rentas del inventario: lo que sale y regresa ahora guarda a quién se
 * le dio y para cuándo regresa (`loans_inv`).
 *
 * - Cada movimiento de salida, regreso o faltante apunta a su préstamo (`loan_id`).
 * - Movimiento nuevo `lost`: salió y no regresó (se perdió o regresó dañado).
 * - Lo que ya estaba fuera queda como un préstamo abierto "Sin anotar", para que la
 *   cuenta cuadre desde el primer día.
 */
export class AddInventoryLoans1755800000000 implements MigrationInterface {
  name = 'AddInventoryLoans1755800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE elnegocio.inventory_movement_type_enum ADD VALUE IF NOT EXISTS 'lost';
    `);

    await queryRunner.query(`
      CREATE TABLE elnegocio.loans_inv (
        id                uuid           NOT NULL DEFAULT gen_random_uuid(),
        business_id       uuid           NOT NULL,
        item_id           uuid           NOT NULL,
        location_id       uuid,
        party             varchar(150)   NOT NULL,
        quantity          numeric(12, 3) NOT NULL,
        returned_quantity numeric(12, 3) NOT NULL DEFAULT 0,
        lost_quantity     numeric(12, 3) NOT NULL DEFAULT 0,
        due_date          date,
        note              text,
        created_by        uuid,
        closed_at         timestamptz,
        created_at        timestamptz    NOT NULL DEFAULT now(),
        updated_at        timestamptz    NOT NULL DEFAULT now(),
        CONSTRAINT "PK_loans_inv" PRIMARY KEY (id),
        CONSTRAINT "FK_loans_inv_business" FOREIGN KEY (business_id)
          REFERENCES elnegocio.businesses (id) ON DELETE CASCADE,
        CONSTRAINT "FK_loans_inv_item" FOREIGN KEY (item_id)
          REFERENCES elnegocio.items_inv (id) ON DELETE CASCADE,
        CONSTRAINT "FK_loans_inv_location" FOREIGN KEY (location_id)
          REFERENCES elnegocio.locations_inv (id) ON DELETE SET NULL,
        CONSTRAINT "CHK_loans_inv_quantities" CHECK (
          quantity > 0
          AND returned_quantity >= 0
          AND lost_quantity >= 0
          AND returned_quantity + lost_quantity <= quantity
        )
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_loans_inv_business_id" ON elnegocio.loans_inv (business_id);
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_loans_inv_item_id" ON elnegocio.loans_inv (item_id);
    `);
    // La vista "Fuera" solo busca los abiertos
    await queryRunner.query(`
      CREATE INDEX "IDX_loans_inv_open" ON elnegocio.loans_inv (business_id, due_date)
        WHERE closed_at IS NULL;
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.loans_inv ENABLE ROW LEVEL SECURITY;
    `);
    await queryRunner.query(`
      CREATE POLICY "tenant_isolation_loans_inv" ON elnegocio.loans_inv
      FOR ALL
      USING (business_id = NULLIF(current_setting('app.current_business_id', true), '')::uuid)
      WITH CHECK (business_id = NULLIF(current_setting('app.current_business_id', true), '')::uuid);
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.movements_inv
        ADD COLUMN loan_id uuid,
        ADD CONSTRAINT "FK_movements_inv_loan" FOREIGN KEY (loan_id)
          REFERENCES elnegocio.loans_inv (id) ON DELETE SET NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_movements_inv_loan_id" ON elnegocio.movements_inv (loan_id);
    `);

    // Lo que ya estaba fuera: un préstamo abierto por artículo
    await queryRunner.query(`
      INSERT INTO elnegocio.loans_inv (business_id, item_id, party, quantity, created_by)
      SELECT business_id, id, 'Sin anotar', stock_out, owner_id
      FROM elnegocio.items_inv
      WHERE stock_out > 0;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS elnegocio."IDX_movements_inv_loan_id";`,
    );
    await queryRunner.query(`
      ALTER TABLE elnegocio.movements_inv
        DROP CONSTRAINT "FK_movements_inv_loan",
        DROP COLUMN loan_id;
    `);
    await queryRunner.query(`DROP TABLE elnegocio.loans_inv;`);

    // Postgres no quita valores de un enum: se recrea sin 'lost'. Lo que no regresó
    // queda como una salida, que también lo descuenta.
    await queryRunner.query(`
      ALTER TYPE elnegocio.inventory_movement_type_enum
        RENAME TO inventory_movement_type_enum_old;
    `);
    await queryRunner.query(`
      CREATE TYPE elnegocio.inventory_movement_type_enum AS ENUM
        ('in', 'out', 'transfer', 'adjustment', 'checkout', 'checkin');
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.movements_inv
        ALTER COLUMN type TYPE elnegocio.inventory_movement_type_enum
        USING (CASE WHEN type::text = 'lost' THEN 'out' ELSE type::text END)
          ::elnegocio.inventory_movement_type_enum;
    `);
    await queryRunner.query(
      `DROP TYPE elnegocio.inventory_movement_type_enum_old;`,
    );
  }
}
