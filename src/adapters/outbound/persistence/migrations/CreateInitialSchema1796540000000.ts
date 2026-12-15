import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateInitialSchema1796540000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const hasSearch = await queryRunner.hasTable('search_entity');
    const hasJob = await queryRunner.hasTable('job_entity');
    if (hasSearch && hasJob) return;
    if (hasSearch || hasJob) {
      throw new Error('Schéma JobAgent incomplet : search_entity et job_entity doivent exister ensemble.');
    }

    await queryRunner.createTable(new Table({
      name: 'search_entity',
      columns: [
        { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
        { name: 'title', type: 'character varying', isNullable: false },
        { name: 'location', type: 'character varying', isNullable: false },
        { name: 'status', type: 'character varying', default: "'idle'", isNullable: false },
        { name: 'lastRunAt', type: 'timestamp with time zone', isNullable: true },
        { name: 'lastError', type: 'text', isNullable: true },
        { name: 'createdAt', type: 'timestamp without time zone', default: 'now()', isNullable: false },
      ],
    }));

    await queryRunner.createTable(new Table({
      name: 'job_entity',
      columns: [
        { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
        { name: 'title', type: 'character varying', isNullable: false },
        { name: 'company', type: 'character varying', isNullable: false },
        { name: 'location', type: 'character varying', isNullable: true },
        { name: 'contract', type: 'character varying', isNullable: true },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'url', type: 'character varying', isNullable: false },
        { name: 'searchId', type: 'integer', isNullable: false },
        { name: 'foundAt', type: 'timestamp without time zone', default: 'now()', isNullable: false },
        { name: 'appliedAt', type: 'timestamp with time zone', isNullable: true },
        { name: 'rejectedAt', type: 'timestamp with time zone', isNullable: true },
      ],
      uniques: [{ name: 'UQ_jobs_offer_identity', columnNames: ['url', 'title', 'company'] }],
      foreignKeys: [{
        name: 'FK_job_entity_search',
        columnNames: ['searchId'],
        referencedTableName: 'search_entity',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }],
    }));

    await queryRunner.createTable(new Table({
      name: 'job_searches',
      columns: [
        { name: 'jobId', type: 'integer', isPrimary: true },
        { name: 'searchId', type: 'integer', isPrimary: true },
      ],
      foreignKeys: [
        {
          name: 'FK_job_searches_job',
          columnNames: ['jobId'],
          referencedTableName: 'job_entity',
          referencedColumnNames: ['id'],
          onDelete: 'CASCADE',
        },
        {
          name: 'FK_job_searches_search',
          columnNames: ['searchId'],
          referencedTableName: 'search_entity',
          referencedColumnNames: ['id'],
          onDelete: 'CASCADE',
        },
      ],
    }));
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('job_searches', true);
    await queryRunner.dropTable('job_entity', true);
    await queryRunner.dropTable('search_entity', true);
  }
}
