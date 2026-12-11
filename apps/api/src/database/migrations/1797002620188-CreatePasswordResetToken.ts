import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePasswordResetToken1797002620188 implements MigrationInterface {
  name = 'CreatePasswordResetToken1797002620188';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "passwordResetToken" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL,
        "tokenHash" character varying(64) NOT NULL,
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "usedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),

        CONSTRAINT "PK_passwordResetToken_id"
          PRIMARY KEY ("id"),

        CONSTRAINT "UQ_passwordResetToken_tokenHash"
          UNIQUE ("tokenHash"),

        CONSTRAINT "FK_passwordResetToken_userId"
          FOREIGN KEY ("userId")
          REFERENCES "userAccount"("id")
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_passwordResetToken_userId"
      ON "passwordResetToken" ("userId")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_passwordResetToken_one_unused_per_user"
      ON "passwordResetToken" ("userId")
      WHERE "usedAt" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "passwordResetToken"
    `);
  }
}
