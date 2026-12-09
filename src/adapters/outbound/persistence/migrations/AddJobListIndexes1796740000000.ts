import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddJobListIndexes1796740000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('job_entity'))) return;

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_job_entity_foundAt_id"
      ON "job_entity" ("foundAt" DESC, "id" DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_job_entity_applied_foundAt_id"
      ON "job_entity" ("foundAt" DESC, "id" DESC)
      WHERE "appliedAt" IS NOT NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_job_entity_applied_foundAt_id"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_job_entity_foundAt_id"');
  }
}
