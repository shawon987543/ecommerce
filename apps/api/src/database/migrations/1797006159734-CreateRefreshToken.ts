import { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateRefreshToken1797006159734 implements MigrationInterface {
  name = 'CreateRefreshToken1797006159734';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "refreshToken" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL,
        "tokenHash" character varying(64) NOT NULL,
        "familyId" uuid NOT NULL,
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "usedAt" TIMESTAMP WITH TIME ZONE,
        "revokedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_refreshToken" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_refreshToken_tokenHash" UNIQUE ("tokenHash"),
        CONSTRAINT "FK_refreshToken_userId"
          FOREIGN KEY ("userId")
          REFERENCES "userAccount"("id")
          ON DELETE CASCADE
          ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_refreshToken_userId"
      ON "refreshToken" ("userId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_refreshToken_familyId"
      ON "refreshToken" ("familyId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "refreshToken"
    `);
  }
}
