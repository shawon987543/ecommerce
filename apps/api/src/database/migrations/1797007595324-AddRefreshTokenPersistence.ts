import { MigrationInterface, QueryRunner } from 'typeorm';
export class AddRefreshTokenPersistence1797007595324 implements MigrationInterface {
  name = 'AddRefreshTokenPersistence1797007595324';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "refreshToken"
      ADD COLUMN "isPersistent" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "refreshToken"
      DROP COLUMN "isPersistent"
    `);
  }
}
