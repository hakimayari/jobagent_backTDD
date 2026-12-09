import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  APPLICATION_LOGGER,
  JOB_FINDER,
  JOB_EXTRACTOR,
  JOB_REPOSITORY,
  JOB_SEARCH,
  SEARCH_REPOSITORY,
} from './application/ports/injection-tokens';
import type { ApplicationLoggerPort } from './application/ports/application-logger.port';
import type { JobExtractionPort } from './application/ports/job-extraction.port';
import type { JobFinderPort } from './application/ports/job-finder.port';
import type { JobRepositoryPort } from './application/ports/job-repository.port';
import type { JobSearchPort } from './application/ports/job-search.port';
import type { SearchRepositoryPort } from './application/ports/search-repository.port';
import { JobResearchService } from './application/job-research.service';
import { SearchApplicationService } from './application/search-application.service';
import { GeminiJobExtractor } from './adapters/outbound/agent/gemini-job-extractor';
import { TavilySearchAdapter } from './adapters/outbound/search/tavily-search.adapter';
import { DailySearchScheduler } from './adapters/inbound/scheduler/daily-search.scheduler';
import { SearchesController } from './adapters/inbound/http/searches.controller';
import { TypeOrmJobRepository } from './adapters/outbound/persistence/typeorm-job.repository';
import { SearchEntity, JobEntity } from './adapters/outbound/persistence/typeorm.entities';
import { TypeOrmSearchRepository } from './adapters/outbound/persistence/typeorm-search.repository';
import { MergeDuplicateJobs1796640000000 } from './adapters/outbound/persistence/migrations/MergeDuplicateJobs1796640000000';
import { AddJobListIndexes1796740000000 } from './adapters/outbound/persistence/migrations/AddJobListIndexes1796740000000';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        type: 'postgres',
        host: c.get('DB_HOST', 'localhost'),
        port: Number(c.get('DB_PORT', 5432)),
        username: c.get('DB_USER', 'jobagent'),
        password: c.get('DB_PASSWORD', 'jobagent'),
        database: c.get('DB_NAME', 'jobagent'),
        entities: [SearchEntity, JobEntity],
        migrations: [MergeDuplicateJobs1796640000000, AddJobListIndexes1796740000000],
        migrationsRun: true,
        synchronize: true, // dev uniquement : utiliser des migrations en production
      }),
    }),
    TypeOrmModule.forFeature([SearchEntity, JobEntity]),
  ],
  controllers: [SearchesController],
  providers: [
    TypeOrmSearchRepository,
    TypeOrmJobRepository,
    GeminiJobExtractor,
    TavilySearchAdapter,
    { provide: SEARCH_REPOSITORY, useExisting: TypeOrmSearchRepository },
    { provide: JOB_REPOSITORY, useExisting: TypeOrmJobRepository },
    { provide: JOB_EXTRACTOR, useExisting: GeminiJobExtractor },
    { provide: JOB_SEARCH, useExisting: TavilySearchAdapter },
    {
      provide: JOB_FINDER,
      useFactory: (search: JobSearchPort, extraction: JobExtractionPort) =>
        new JobResearchService(search, extraction),
      inject: [JOB_SEARCH, JOB_EXTRACTOR],
    },
    { provide: APPLICATION_LOGGER, useValue: new Logger(SearchApplicationService.name) },
    {
      provide: SearchApplicationService,
      useFactory: (
        searches: SearchRepositoryPort,
        jobs: JobRepositoryPort,
        finder: JobFinderPort,
        logger: ApplicationLoggerPort,
      ) =>
        new SearchApplicationService(searches, jobs, finder, logger),
      inject: [SEARCH_REPOSITORY, JOB_REPOSITORY, JOB_FINDER, APPLICATION_LOGGER],
    },
    DailySearchScheduler,
  ],
})
export class AppModule {}
