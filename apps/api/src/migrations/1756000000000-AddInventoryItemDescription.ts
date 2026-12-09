import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Descripción opcional del artículo: marca, medidas, color… Así el nombre puede
 * quedarse corto, como se lo diría el negocio a un cliente.
 */
export class AddInventoryItemDescription1756000000000 implements MigrationInterface {
  name = 'AddInventoryItemDescription1756000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        ADD COLUMN description varchar(500);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE elnegocio.items_inv
        DROP COLUMN description;
    `);
  }
}
