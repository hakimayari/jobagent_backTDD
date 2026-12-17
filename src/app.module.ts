import { Logger, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ADMIN_USER_REPOSITORY,
  APPLICATION_LOGGER,
  EMAIL_SENDER,
  JOB_FINDER,
  JOB_EXTRACTOR,
  JOB_REPOSITORY,
  JOB_SEARCH,
  PASSWORD_HASHER,
  PASSWORD_RESET_REPOSITORY,
  SEARCH_REPOSITORY,
} from './application/ports/injection-tokens';
import type { AdminUserRepositoryPort } from './application/ports/admin-user-repository.port';
import type { ApplicationLoggerPort } from './application/ports/application-logger.port';
import type { EmailSenderPort } from './application/ports/email-sender.port';
import type { JobExtractionPort } from './application/ports/job-extraction.port';
import type { JobFinderPort } from './application/ports/job-finder.port';
import type { JobRepositoryPort } from './application/ports/job-repository.port';
import type { JobSearchPort } from './application/ports/job-search.port';
import type { PasswordHasherPort } from './application/ports/password-hasher.port';
import type { PasswordResetRepositoryPort } from './application/ports/password-reset-repository.port';
import type { SearchRepositoryPort } from './application/ports/search-repository.port';
import { AuthenticationService } from './application/authentication.service';
import { PasswordResetService } from './application/password-reset.service';
import { JobResearchService } from './application/job-research.service';
import { SearchApplicationService } from './application/search-application.service';
import { BcryptPasswordHasher } from './adapters/outbound/auth/bcrypt-password-hasher';
import { SmtpEmailAdapter } from './adapters/outbound/auth/smtp-email.adapter';
import { TypeOrmPasswordResetRepository } from './adapters/outbound/auth/typeorm-password-reset.repository';
import { GeminiJobExtractor } from './adapters/outbound/agent/gemini-job-extractor';
import { TavilySearchAdapter } from './adapters/outbound/search/tavily-search.adapter';
import { DailySearchScheduler } from './adapters/inbound/scheduler/daily-search.scheduler';
import { AuthController } from './adapters/inbound/http/auth.controller';
import { JwtAuthGuard } from './adapters/inbound/http/jwt-auth.guard';
import { SearchesController } from './adapters/inbound/http/searches.controller';
import { TypeOrmAdminUserRepository } from './adapters/outbound/persistence/typeorm-admin-user.repository';
import { TypeOrmJobRepository } from './adapters/outbound/persistence/typeorm-job.repository';
import {
  AdminUserEntity,
  JobEntity,
  PasswordResetEntity,
  SearchEntity,
} from './adapters/outbound/persistence/typeorm.entities';
import { TypeOrmSearchRepository } from './adapters/outbound/persistence/typeorm-search.repository';
import { CreateInitialSchema1796540000000 } from './adapters/outbound/persistence/migrations/CreateInitialSchema1796540000000';
import { MergeDuplicateJobs1796640000000 } from './adapters/outbound/persistence/migrations/MergeDuplicateJobs1796640000000';
import { AddJobListIndexes1796740000000 } from './adapters/outbound/persistence/migrations/AddJobListIndexes1796740000000';
import { CreateAdminUser1796840000000 } from './adapters/outbound/persistence/migrations/CreateAdminUser1796840000000';
import { AddPasswordReset1796920000000 } from './adapters/outbound/persistence/migrations/AddPasswordReset1796920000000';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_SECRET');
        if (!secret || Buffer.byteLength(secret) < 32) {
          throw new Error('JWT_SECRET doit contenir au moins 32 octets.');
        }
        return { secret, signOptions: { expiresIn: '1h' } };
      },
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => {
        const production = c.get('NODE_ENV') === 'production';
        const username = c.get<string>('DB_USER') || (production ? '' : 'jobagent');
        const password = c.get<string>('DB_PASSWORD') || (production ? '' : 'jobagent');
        if (production && (!username || !password)) {
          throw new Error('DB_USER et DB_PASSWORD doivent être configurés en production.');
        }
        return {
          type: 'postgres' as const,
          host: c.get<string>('DB_HOST') || 'localhost',
          port: Number(c.get<string>('DB_PORT') || '5432'),
          username,
          password,
          database: c.get<string>('DB_NAME') || 'jobagent',
          entities: [SearchEntity, JobEntity, AdminUserEntity, PasswordResetEntity],
          migrations: [
            CreateInitialSchema1796540000000,
            MergeDuplicateJobs1796640000000,
            AddJobListIndexes1796740000000,
            CreateAdminUser1796840000000,
            AddPasswordReset1796920000000,
          ],
          migrationsRun: true,
          synchronize: !production,
        };
      },
    }),
    TypeOrmModule.forFeature([SearchEntity, JobEntity, AdminUserEntity, PasswordResetEntity]),
  ],
  controllers: [AuthController, SearchesController],
  providers: [
    TypeOrmAdminUserRepository,
    TypeOrmPasswordResetRepository,
    TypeOrmSearchRepository,
    TypeOrmJobRepository,
    SmtpEmailAdapter,
    GeminiJobExtractor,
    TavilySearchAdapter,
    { provide: SEARCH_REPOSITORY, useExisting: TypeOrmSearchRepository },
    { provide: ADMIN_USER_REPOSITORY, useExisting: TypeOrmAdminUserRepository },
    { provide: PASSWORD_RESET_REPOSITORY, useExisting: TypeOrmPasswordResetRepository },
    { provide: EMAIL_SENDER, useExisting: SmtpEmailAdapter },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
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
    AuthenticationService,
    {
      provide: PasswordResetService,
      useFactory: (
        users: AdminUserRepositoryPort,
        resetTokens: PasswordResetRepositoryPort,
        passwords: PasswordHasherPort,
        email: EmailSenderPort,
        logger: ApplicationLoggerPort,
        config: ConfigService,
      ) => new PasswordResetService(
        users,
        resetTokens,
        passwords,
        email,
        logger,
        config.get<string>('FRONTEND_URL') || 'http://localhost:4200',
      ),
      inject: [
        ADMIN_USER_REPOSITORY,
        PASSWORD_RESET_REPOSITORY,
        PASSWORD_HASHER,
        EMAIL_SENDER,
        APPLICATION_LOGGER,
        ConfigService,
      ],
    },
    JwtAuthGuard,
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    DailySearchScheduler,
  ],
})
export class AppModule {}
