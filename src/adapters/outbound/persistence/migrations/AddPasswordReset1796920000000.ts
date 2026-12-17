import { MigrationInterface, QueryRunner, Table, TableColumn } from 'typeorm';

export class AddPasswordReset1796920000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('admin_user')) {
      if (!(await queryRunner.hasColumn('admin_user', 'sessionVersion'))) {
        await queryRunner.addColumn('admin_user', new TableColumn({
          name: 'sessionVersion',
          type: 'integer',
          default: '0',
          isNullable: false,
        }));
      }
    }

    if (await queryRunner.hasTable('admin_password_reset')) return;
    await queryRunner.createTable(new Table({
      name: 'admin_password_reset',
      columns: [
        { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
        { name: 'adminUserId', type: 'integer', isNullable: false },
        { name: 'tokenHash', type: 'char', length: '64', isNullable: false },
        { name: 'expiresAt', type: 'timestamp with time zone', isNullable: false },
        { name: 'consumedAt', type: 'timestamp with time zone', isNullable: true },
        { name: 'createdAt', type: 'timestamp with time zone', default: 'now()', isNullable: false },
      ],
      uniques: [
        { name: 'UQ_admin_password_reset_admin_user', columnNames: ['adminUserId'] },
        { name: 'UQ_admin_password_reset_token_hash', columnNames: ['tokenHash'] },
      ],
      foreignKeys: [{
        name: 'FK_admin_password_reset_admin_user',
        columnNames: ['adminUserId'],
        referencedTableName: 'admin_user',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }],
    }));
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('admin_password_reset')) {
      await queryRunner.dropTable('admin_password_reset', true);
    }
    if (await queryRunner.hasTable('admin_user')
      && await queryRunner.hasColumn('admin_user', 'sessionVersion')) {
      await queryRunner.dropColumn('admin_user', 'sessionVersion');
    }
  }
}
