import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserAddress1797010000000 implements MigrationInterface {
  name = 'CreateUserAddress1797010000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "userAddress" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL,
        "label" character varying(20) NOT NULL DEFAULT 'HOME',
        "recipientName" character varying(150) NOT NULL,
        "phoneNumber" character varying(20) NOT NULL,
        "addressLine1" character varying(255) NOT NULL,
        "addressLine2" character varying(255),
        "city" character varying(100) NOT NULL,
        "state" character varying(100),
        "postalCode" character varying(20) NOT NULL,
        "country" character varying(100) NOT NULL,
        "isDefault" boolean NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_userAddress_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_userAddress_userAccount"
          FOREIGN KEY ("userId")
          REFERENCES "userAccount"("id")
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_userAddress_userId"
      ON "userAddress" ("userId")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_userAddress_single_default_per_user"
      ON "userAddress" ("userId")
      WHERE "isDefault" = true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "userAddress"
    `);
  }
}
