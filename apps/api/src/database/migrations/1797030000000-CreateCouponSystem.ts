import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableCheck,
  TableColumn,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

export class CreateCouponSystem1797030000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'coupon',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          { name: 'code', type: 'varchar', length: '50' },
          { name: 'type', type: 'varchar', length: '20' },
          { name: 'value', type: 'numeric', precision: 12, scale: 2 },
          {
            name: 'minimumOrderAmount',
            type: 'numeric',
            precision: 12,
            scale: 2,
            default: 0,
          },
          { name: 'usageLimit', type: 'integer', isNullable: true },
          {
            name: 'perCustomerUsageLimit',
            type: 'integer',
            isNullable: true,
          },
          { name: 'startsAt', type: 'timestamptz', isNullable: true },
          { name: 'expiresAt', type: 'timestamptz', isNullable: true },
          { name: 'isActive', type: 'boolean', default: true },
          { name: 'createdAt', type: 'timestamptz', default: 'now()' },
          { name: 'updatedAt', type: 'timestamptz', default: 'now()' },
        ],
        indices: [
          new TableIndex({
            name: 'UQ_coupon_code',
            columnNames: ['code'],
            isUnique: true,
          }),
        ],
        checks: [
          { name: 'CHK_coupon_value', expression: '"value" > 0' },
          {
            name: 'CHK_coupon_percentage_value',
            expression: `"type" <> 'PERCENTAGE' OR "value" <= 100`,
          },
          {
            name: 'CHK_coupon_minimumOrderAmount',
            expression: '"minimumOrderAmount" >= 0',
          },
          {
            name: 'CHK_coupon_usageLimit',
            expression: '"usageLimit" IS NULL OR "usageLimit" > 0',
          },
          {
            name: 'CHK_coupon_perCustomerUsageLimit',
            expression:
              '"perCustomerUsageLimit" IS NULL OR "perCustomerUsageLimit" > 0',
          },
          {
            name: 'CHK_coupon_type',
            expression: `"type" IN ('PERCENTAGE', 'FIXED_AMOUNT')`,
          },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'couponUsage',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          { name: 'couponId', type: 'uuid' },
          { name: 'orderId', type: 'uuid' },
          { name: 'userId', type: 'uuid' },
          {
            name: 'discountAmount',
            type: 'numeric',
            precision: 12,
            scale: 2,
          },
          {
            name: 'status',
            type: 'varchar',
            length: '20',
            default: "'RESERVED'",
          },
          { name: 'createdAt', type: 'timestamptz', default: 'now()' },
        ],
        indices: [
          new TableIndex({
            name: 'UQ_couponUsage_orderId',
            columnNames: ['orderId'],
            isUnique: true,
          }),
          new TableIndex({
            name: 'IDX_couponUsage_couponId_status',
            columnNames: ['couponId', 'status'],
          }),
          new TableIndex({
            name: 'IDX_couponUsage_couponId_userId_status',
            columnNames: ['couponId', 'userId', 'status'],
          }),
        ],
        checks: [
          {
            name: 'CHK_couponUsage_discountAmount',
            expression: '"discountAmount" >= 0',
          },
          {
            name: 'CHK_couponUsage_status',
            expression: `"status" IN ('RESERVED', 'REDEEMED', 'RELEASED')`,
          },
        ],
      }),
    );

    await queryRunner.createForeignKeys('couponUsage', [
      new TableForeignKey({
        columnNames: ['couponId'],
        referencedTableName: 'coupon',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
      new TableForeignKey({
        columnNames: ['orderId'],
        referencedTableName: 'order',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
      new TableForeignKey({
        columnNames: ['userId'],
        referencedTableName: 'userAccount',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    ]);

    await queryRunner.addColumn(
      'order',
      new TableColumn({
        name: 'discountAmount',
        type: 'numeric',
        precision: 12,
        scale: 2,
        default: '0',
      }),
    );

    await queryRunner.addColumn(
      'order',
      new TableColumn({
        name: 'couponCode',
        type: 'varchar',
        length: '50',
        isNullable: true,
      }),
    );

    await queryRunner.createCheckConstraint(
      'order',
      new TableCheck({
        name: 'CHK_order_discountAmount',
        expression: '"discountAmount" >= 0',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropCheckConstraint('order', 'CHK_order_discountAmount');
    await queryRunner.dropColumn('order', 'couponCode');
    await queryRunner.dropColumn('order', 'discountAmount');
    await queryRunner.dropTable('couponUsage', true);
    await queryRunner.dropTable('coupon', true);
  }
}
