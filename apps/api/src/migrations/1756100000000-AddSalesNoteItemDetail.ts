import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Detalle del concepto de una nota: la descripción del artículo del inventario,
 * copiada al armar la nota. Se copia (no se lee en vivo) para que una nota ya
 * emitida no cambie si después se edita el artículo.
 */
export class AddSalesNoteItemDetail1756100000000 implements MigrationInterface {
  name = 'AddSalesNoteItemDetail1756100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_note_items
        ADD COLUMN detail varchar(500);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE elnegocio.sales_note_items
        DROP COLUMN detail;
    `);
  }
}
