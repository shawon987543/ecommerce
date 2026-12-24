import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSslcommerzPaymentSession1797027000000 implements MigrationInterface {
  name = 'AddSslcommerzPaymentSession1797027000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order"
        ADD COLUMN "paymentGatewaySessionKey" varchar(50),
        ADD COLUMN "paymentGatewayUrl" varchar(255)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order"
        DROP COLUMN "paymentGatewayUrl",
        DROP COLUMN "paymentGatewaySessionKey"
    `);
  }
}