import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableUnique,
} from 'typeorm';

export class MergeDuplicateJobs1796640000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('job_entity'))) return;

    if (!(await queryRunner.hasTable('job_searches'))) {
      await queryRunner.createTable(new Table({
        name: 'job_searches',
        columns: [
          { name: 'jobId', type: 'integer', isPrimary: true },
          { name: 'searchId', type: 'integer', isPrimary: true },
        ],
        foreignKeys: [
          new TableForeignKey({
            name: 'FK_job_searches_job',
            columnNames: ['jobId'],
            referencedTableName: 'job_entity',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
          }),
          new TableForeignKey({
            name: 'FK_job_searches_search',
            columnNames: ['searchId'],
            referencedTableName: 'search_entity',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
          }),
        ],
      }));
    }

    const jobTable = await queryRunner.getTable('job_entity');
    if (!jobTable) throw new Error('Table job_entity introuvable pendant la migration.');
    if (!jobTable.findColumnByName('appliedAt')) {
      await queryRunner.query('ALTER TABLE "job_entity" ADD COLUMN "appliedAt" TIMESTAMPTZ');
    }
    if (!jobTable.findColumnByName('rejectedAt')) {
      await queryRunner.query('ALTER TABLE "job_entity" ADD COLUMN "rejectedAt" TIMESTAMPTZ');
    }

    await queryRunner.query(`
      INSERT INTO "job_searches" ("jobId", "searchId")
      SELECT "id", "searchId"
      FROM "job_entity"
      ON CONFLICT ("jobId", "searchId") DO NOTHING
    `);

    await queryRunner.query(`
      WITH grouped_jobs AS (
        SELECT
          "id",
          MIN("id") OVER (PARTITION BY "url", "title", "company") AS "keptId"
        FROM "job_entity"
      )
      INSERT INTO "job_searches" ("jobId", "searchId")
      SELECT grouped_jobs."keptId", job_searches."searchId"
      FROM grouped_jobs
      JOIN "job_searches" ON job_searches."jobId" = grouped_jobs."id"
      ON CONFLICT ("jobId", "searchId") DO NOTHING
    `);

    await queryRunner.query(`
      WITH ranked_jobs AS (
        SELECT
          "id",
          MIN("id") OVER (PARTITION BY "url", "title", "company") AS "keptId",
          MIN("foundAt") OVER (PARTITION BY "url", "title", "company") AS "firstFoundAt",
          "appliedAt",
          "rejectedAt",
          ROW_NUMBER() OVER (
            PARTITION BY "url", "title", "company"
            ORDER BY
              ("appliedAt" IS NOT NULL OR "rejectedAt" IS NOT NULL) DESC,
              GREATEST(
                COALESCE("appliedAt", '-infinity'::timestamptz),
                COALESCE("rejectedAt", '-infinity'::timestamptz)
              ) DESC,
              "foundAt" DESC,
              "id" DESC
          ) AS "statusRank"
        FROM "job_entity"
      ),
      latest_status AS (
        SELECT "keptId", "firstFoundAt", "appliedAt", "rejectedAt"
        FROM ranked_jobs
        WHERE "statusRank" = 1
      )
      UPDATE "job_entity" AS kept_job
      SET
        "foundAt" = latest_status."firstFoundAt",
        "appliedAt" = latest_status."appliedAt",
        "rejectedAt" = latest_status."rejectedAt"
      FROM latest_status
      WHERE kept_job."id" = latest_status."keptId"
    `);

    await queryRunner.query(`
      WITH grouped_jobs AS (
        SELECT
          "id",
          MIN("id") OVER (PARTITION BY "url", "title", "company") AS "keptId"
        FROM "job_entity"
      )
      DELETE FROM "job_entity" AS duplicate_job
      USING grouped_jobs
      WHERE duplicate_job."id" = grouped_jobs."id"
        AND grouped_jobs."id" <> grouped_jobs."keptId"
    `);

    const oldIdentityColumns = ['company', 'searchId', 'title', 'url'];
    const globalIdentityColumns = ['company', 'title', 'url'];
    for (const unique of jobTable.uniques) {
      const columns = [...unique.columnNames].sort();
      if (columns.join(',') === oldIdentityColumns.join(',')) {
        await queryRunner.dropUniqueConstraint('job_entity', unique);
      }
    }

    const refreshedTable = await queryRunner.getTable('job_entity');
    const hasGlobalUnique = refreshedTable?.uniques.some(
      (unique) => [...unique.columnNames].sort().join(',') === globalIdentityColumns.join(','),
    );
    if (!hasGlobalUnique) {
      await queryRunner.createUniqueConstraint('job_entity', new TableUnique({
        name: 'UQ_jobs_offer_identity',
        columnNames: ['url', 'title', 'company'],
      }));
    }
  }

  async down(): Promise<void> {
    throw new Error('La fusion des doublons est irréversible : les enregistrements supprimés ne peuvent pas être reconstruits.');
  }
}
