import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * El inventario deja de estar pensado solo para rentar mobiliario y sirve a cualquier
 * negocio (abarrotes, ferretería, escuela…):
 *
 * - Cada artículo dice qué pasa con él (`kind`): se vende, se usa y se acaba, o sale y
 *   regresa. Sustituye a `type`; lo que tenía precio de renta queda como "sale y regresa".
 * - "Rentado" pasa a "Fuera" (`out`): rentado o prestado.
 * - Unidades con decimales (kg, metro, litro…), costo, mínimo para resurtir y foto.
 * - Las existencias se llevan por ubicación (`item_stock_inv`), no en una sola.
 * - El código (`sku`) y la categoría son opcionales.
 * - Se eliminan los campos extra por categoría y el tipo de ubicación.
 * - Movimientos nuevos: salió (`checkout`) y regresó (`checkin`).
 */
export class GeneralizeInventory1755700000000 implements MigrationInterface {
  name = 'GeneralizeInventory1755700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Enums ───────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TYPE elnegocio.inventory_item_kind_enum AS ENUM ('sell', 'consume', 'return');
    `);
    await queryRunner.query(`
      ALTER TYPE elnegocio.inventory_item_status_enum RENAME VALUE 'rented' TO 'out';
    `);
    await queryRunner.query(`
      ALTER TYPE elnegocio.inventory_movement_type_enum ADD VALUE IF NOT EXISTS 'checkout';
    `);
    await queryRunner.query(`
      ALTER TYPE elnegocio.inventory_movement_type_enum ADD VALUE IF NOT EXISTS 'checkin';
    `);

    // ── Artículos ───────────────────────────────────────────────────────────
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        ADD COLUMN kind elnegocio.inventory_item_kind_enum NOT NULL DEFAULT 'sell',
        ADD COLUMN has_serials boolean NOT NULL DEFAULT false,
        ADD COLUMN unit varchar(10) NOT NULL DEFAULT 'pz',
        ADD COLUMN cost_price numeric(12, 2),
        ADD COLUMN min_stock numeric(12, 3),
        ADD COLUMN photo_url text;
    `);

    // Lo que se renta o está fuera, sale y regresa; los consumibles se usan y se acaban
    await queryRunner.query(`
      UPDATE elnegocio.items_inv
      SET kind = CASE
            WHEN rent_price IS NOT NULL OR stock_rented > 0 OR status = 'out' THEN 'return'
            WHEN type = 'consumable' THEN 'consume'
            ELSE 'sell'
          END::elnegocio.inventory_item_kind_enum,
          has_serials = (type = 'serialized');
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv RENAME COLUMN stock_rented TO stock_out;
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        ALTER COLUMN stock_total     TYPE numeric(12, 3),
        ALTER COLUMN stock_available TYPE numeric(12, 3),
        ALTER COLUMN stock_reserved  TYPE numeric(12, 3),
        ALTER COLUMN stock_out       TYPE numeric(12, 3),
        ALTER COLUMN sku DROP NOT NULL,
        ALTER COLUMN category_id DROP NOT NULL;
    `);

    // ── Existencias por ubicación ───────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE elnegocio.item_stock_inv (
        id          uuid           NOT NULL DEFAULT gen_random_uuid(),
        business_id uuid           NOT NULL,
        item_id     uuid           NOT NULL,
        location_id uuid,
        quantity    numeric(12, 3) NOT NULL DEFAULT 0,
        created_at  timestamptz    NOT NULL DEFAULT now(),
        updated_at  timestamptz    NOT NULL DEFAULT now(),
        CONSTRAINT "PK_item_stock_inv" PRIMARY KEY (id),
        CONSTRAINT "FK_item_stock_inv_business" FOREIGN KEY (business_id)
          REFERENCES elnegocio.businesses (id) ON DELETE CASCADE,
        CONSTRAINT "FK_item_stock_inv_item" FOREIGN KEY (item_id)
          REFERENCES elnegocio.items_inv (id) ON DELETE CASCADE,
        CONSTRAINT "FK_item_stock_inv_location" FOREIGN KEY (location_id)
          REFERENCES elnegocio.locations_inv (id) ON DELETE RESTRICT,
        CONSTRAINT "CHK_item_stock_inv_quantity" CHECK (quantity >= 0)
      );
    `);
    // Un renglón por artículo y ubicación; "sin ubicación" cuenta como una más
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_item_stock_inv_item_location"
        ON elnegocio.item_stock_inv
        (item_id, COALESCE(location_id, '00000000-0000-0000-0000-000000000000'::uuid));
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_item_stock_inv_item_id" ON elnegocio.item_stock_inv (item_id);
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_item_stock_inv_business_id" ON elnegocio.item_stock_inv (business_id);
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.item_stock_inv ENABLE ROW LEVEL SECURITY;
    `);
    await queryRunner.query(`
      CREATE POLICY "tenant_isolation_item_stock_inv" ON elnegocio.item_stock_inv
      FOR ALL
      USING (business_id = NULLIF(current_setting('app.current_business_id', true), '')::uuid)
      WITH CHECK (business_id = NULLIF(current_setting('app.current_business_id', true), '')::uuid);
    `);

    // Lo que estaba en el artículo pasa a su ubicación (lo que está fuera no está en ninguna)
    await queryRunner.query(`
      INSERT INTO elnegocio.item_stock_inv (business_id, item_id, location_id, quantity)
      SELECT business_id, id, location_id, stock_total - stock_out
      FROM elnegocio.items_inv
      WHERE stock_total - stock_out > 0;
    `);

    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv DROP CONSTRAINT "FK_items_inv_location";
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        DROP COLUMN location_id,
        DROP COLUMN attributes;
    `);
    await queryRunner.query(
      `DROP INDEX IF EXISTS elnegocio."IDX_items_inv_type";`,
    );
    await queryRunner.query(
      `ALTER TABLE elnegocio.items_inv DROP COLUMN type;`,
    );
    await queryRunner.query(`DROP TYPE elnegocio.inventory_item_type_enum;`);
    await queryRunner.query(`
      CREATE INDEX "IDX_items_inv_kind" ON elnegocio.items_inv (kind);
    `);

    // ── Categorías y ubicaciones ────────────────────────────────────────────
    await queryRunner.query(
      `ALTER TABLE elnegocio.categories_inv DROP COLUMN attributes;`,
    );
    await queryRunner.query(
      `ALTER TABLE elnegocio.locations_inv DROP COLUMN type;`,
    );
    await queryRunner.query(
      `DROP TYPE elnegocio.inventory_location_type_enum;`,
    );

    // ── Movimientos ─────────────────────────────────────────────────────────
    await queryRunner.query(`
      ALTER TABLE elnegocio.movements_inv
        ALTER COLUMN quantity TYPE numeric(12, 3),
        ADD COLUMN unit_cost numeric(12, 2);
    `);
    for (const column of ['snapshot_stock_before', 'snapshot_stock_after']) {
      await queryRunner.query(`
        UPDATE elnegocio.movements_inv
        SET ${column} = (${column} - 'rented') || jsonb_build_object('out', ${column} -> 'rented')
        WHERE ${column} ? 'rented';
      `);
    }
  }

  /**
   * Regresa al esquema anterior. Lo que no existía antes se pierde: unidades, costo,
   * mínimos, fotos y el reparto por ubicación (queda la ubicación con más existencias).
   * Las cantidades con decimales se redondean. No funciona si ya hay movimientos de
   * salida o regreso (`checkout`/`checkin`): Postgres no permite quitar valores de un enum.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const column of ['snapshot_stock_before', 'snapshot_stock_after']) {
      await queryRunner.query(`
        UPDATE elnegocio.movements_inv
        SET ${column} = (${column} - 'out') || jsonb_build_object('rented', ${column} -> 'out')
        WHERE ${column} ? 'out';
      `);
    }
    await queryRunner.query(`
      ALTER TABLE elnegocio.movements_inv
        DROP COLUMN unit_cost,
        ALTER COLUMN quantity TYPE integer USING round(quantity)::integer;
    `);

    await queryRunner.query(`
      CREATE TYPE elnegocio.inventory_location_type_enum AS ENUM ('warehouse', 'room', 'vehicle');
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.locations_inv
        ADD COLUMN type elnegocio.inventory_location_type_enum NOT NULL DEFAULT 'warehouse';
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.categories_inv ADD COLUMN attributes jsonb NOT NULL DEFAULT '[]';
    `);

    await queryRunner.query(`
      CREATE TYPE elnegocio.inventory_item_type_enum
        AS ENUM ('product', 'serialized', 'combo', 'consumable', 'service');
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        ADD COLUMN type elnegocio.inventory_item_type_enum NOT NULL DEFAULT 'product',
        ADD COLUMN location_id uuid,
        ADD COLUMN attributes jsonb NOT NULL DEFAULT '{}';
    `);
    await queryRunner.query(`
      UPDATE elnegocio.items_inv
      SET type = CASE
            WHEN has_serials THEN 'serialized'
            WHEN kind = 'consume' THEN 'consumable'
            ELSE 'product'
          END::elnegocio.inventory_item_type_enum;
    `);
    await queryRunner.query(`
      UPDATE elnegocio.items_inv i
      SET location_id = s.location_id
      FROM (
        SELECT DISTINCT ON (item_id) item_id, location_id
        FROM elnegocio.item_stock_inv
        ORDER BY item_id, quantity DESC
      ) s
      WHERE s.item_id = i.id;
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        ADD CONSTRAINT "FK_items_inv_location" FOREIGN KEY (location_id)
          REFERENCES elnegocio.locations_inv (id) ON DELETE SET NULL;
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_items_inv_type" ON elnegocio.items_inv (type);`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS elnegocio."IDX_items_inv_kind";`,
    );

    await queryRunner.query(`DROP TABLE elnegocio.item_stock_inv;`);

    // Los artículos sin código o sin categoría no caben en el esquema anterior
    await queryRunner.query(`
      UPDATE elnegocio.items_inv SET sku = upper(left(replace(id::text, '-', ''), 12))
      WHERE sku IS NULL;
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        ALTER COLUMN sku SET NOT NULL,
        ALTER COLUMN stock_total     TYPE integer USING round(stock_total)::integer,
        ALTER COLUMN stock_available TYPE integer USING round(stock_available)::integer,
        ALTER COLUMN stock_reserved  TYPE integer USING round(stock_reserved)::integer,
        ALTER COLUMN stock_out       TYPE integer USING round(stock_out)::integer;
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv RENAME COLUMN stock_out TO stock_rented;
    `);
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        DROP COLUMN kind,
        DROP COLUMN has_serials,
        DROP COLUMN unit,
        DROP COLUMN cost_price,
        DROP COLUMN min_stock,
        DROP COLUMN photo_url;
    `);
    await queryRunner.query(`DROP TYPE elnegocio.inventory_item_kind_enum;`);
    await queryRunner.query(`
      ALTER TYPE elnegocio.inventory_item_status_enum RENAME VALUE 'out' TO 'rented';
    `);
    // category_id queda nulo en los artículos sin categoría: el esquema anterior lo exigía,
    // pero forzarlo aquí borraría información. Se deja como está.
  }
}
