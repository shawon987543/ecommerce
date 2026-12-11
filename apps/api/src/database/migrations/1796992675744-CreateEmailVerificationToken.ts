import { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateEmailVerificationToken1796992675744 implements MigrationInterface {
  name = 'CreateEmailVerificationToken1796992675744';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "emailVerificationToken" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL,
        "tokenHash" character varying(64) NOT NULL,
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "usedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),

        CONSTRAINT "PK_emailVerificationToken_id"
          PRIMARY KEY ("id"),

        CONSTRAINT "UQ_emailVerificationToken_tokenHash"
          UNIQUE ("tokenHash"),

        CONSTRAINT "FK_emailVerificationToken_userId"
          FOREIGN KEY ("userId")
          REFERENCES "userAccount"("id")
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_emailVerificationToken_userId"
      ON "emailVerificationToken" ("userId")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_emailVerificationToken_one_unused_per_user"
      ON "emailVerificationToken" ("userId")
      WHERE "usedAt" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "emailVerificationToken"
    `);
  }
}
