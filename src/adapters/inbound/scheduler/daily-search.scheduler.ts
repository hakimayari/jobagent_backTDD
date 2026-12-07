import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SearchApplicationService } from '../../../application/search-application.service';

@Injectable()
export class DailySearchScheduler implements OnModuleInit {
  private readonly logger = new Logger(DailySearchScheduler.name);

  constructor(private readonly searches: SearchApplicationService) {}

  async onModuleInit(): Promise<void> {
    await this.searches.recoverInterruptedSearches();
  }

  @Cron('0 8 * * *', { name: 'daily-job-search', timeZone: 'Europe/Paris' })
  async daily(): Promise<void> {
    this.logger.log('Déclenchement des recherches quotidiennes');
    await this.searches.runDaily();
  }
}
