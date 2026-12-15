import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAuthVersionToUserAccount1797011000000 implements MigrationInterface {
  name = 'AddAuthVersionToUserAccount1797011000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "userAccount"
      ADD COLUMN "authVersion" integer NOT NULL DEFAULT 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "userAccount"
      DROP COLUMN "authVersion"
    `);
  }
}
