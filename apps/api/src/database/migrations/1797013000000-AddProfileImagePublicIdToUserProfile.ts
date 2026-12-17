import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProfileImagePublicIdToUserProfile1797013000000 implements MigrationInterface {
  name = 'AddProfileImagePublicIdToUserProfile1797013000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "userProfile"
      ADD "profileImagePublicId" character varying(255)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "userProfile"
      DROP COLUMN "profileImagePublicId"
    `);
  }
}
