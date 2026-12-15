import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateAdminUser1796840000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('admin_user')) return;
    await queryRunner.createTable(new Table({
      name: 'admin_user',
      columns: [
        { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
        { name: 'email', type: 'character varying', length: '254', isNullable: false },
        { name: 'passwordHash', type: 'character varying', length: '100', isNullable: false },
        { name: 'createdAt', type: 'timestamp without time zone', default: 'now()', isNullable: false },
      ],
      uniques: [{ name: 'UQ_admin_user_email', columnNames: ['email'] }],
    }));
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('admin_user', true);
  }
}
