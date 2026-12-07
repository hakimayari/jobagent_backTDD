import {
  ApiAcceptedResponse,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiPropertyOptional,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { SearchApplicationService } from '../../../application/search-application.service';
import { Job } from '../../../domain/job';
import { Search, SearchStatus } from '../../../domain/search';

class CreateSearchDto {
  @ApiProperty({ example: 'Développeur web', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title: string;

  @ApiProperty({ example: 'Lyon', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  location: string;
}

class UpdateJobApplicationDto {
  @ApiProperty({ example: true, description: 'Indique si l’offre a été postulée' })
  @IsBoolean()
  applied: boolean;
}

class UpdateJobRejectionDto {
  @ApiProperty({ example: true, description: 'Indique si la candidature a été refusée' })
  @IsBoolean()
  rejected: boolean;
}

class SearchResponseDto implements Search {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'Développeur web' })
  title: string;

  @ApiProperty({ example: 'Lyon' })
  location: string;

  @ApiProperty({ enum: ['idle', 'running', 'error'], example: 'running' })
  status: SearchStatus;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastRunAt: Date | null;

  @ApiProperty({ nullable: true, example: null })
  lastError: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;
}

class JobResponseDto implements Job {
  @ApiProperty({ example: 12 })
  id: number;

  @ApiProperty({ example: 1 })
  searchId: number;

  @ApiProperty({ example: [1, 2], type: [Number] })
  searchIds: number[];

  @ApiProperty({ example: 'Développeur TypeScript' })
  title: string;

  @ApiProperty({ example: 'Acme' })
  company: string;

  @ApiPropertyOptional({ example: 'Lyon' })
  location?: string;

  @ApiProperty({ example: 'https://example.com/jobs/12' })
  url: string;

  @ApiPropertyOptional({ example: 'Développement de services web.' })
  description?: string;

  @ApiPropertyOptional({ example: 'CDI' })
  contract?: string;

  @ApiProperty({ type: String, format: 'date-time' })
  foundAt: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  appliedAt: Date | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  rejectedAt: Date | null;
}

@Controller()
@ApiTags('searches')
export class SearchesController {
  constructor(private readonly searches: SearchApplicationService) {}

  @Get('searches')
  @ApiOperation({ summary: 'Lister les recherches enregistrées' })
  @ApiOkResponse({ type: SearchResponseDto, isArray: true })
  list() {
    return this.searches.listSearches();
  }

  @Post('searches')
  @ApiOperation({ summary: 'Créer une recherche et lancer son exécution' })
  @ApiBody({ type: CreateSearchDto })
  @ApiCreatedResponse({ type: SearchResponseDto })
  create(@Body() dto: CreateSearchDto) {
    return this.searches.createSearch(dto.title, dto.location);
  }

  @Post('searches/:id/run')
  @HttpCode(202)
  @ApiOperation({ summary: 'Lancer une recherche enregistrée' })
  @ApiParam({ name: 'id', type: Number, description: 'Identifiant de la recherche' })
  @ApiAcceptedResponse({ type: SearchResponseDto })
  run(@Param('id', ParseIntPipe) id: number) {
    return this.searches.startSearch(id);
  }

  @Delete('searches/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une recherche et ses offres' })
  @ApiParam({ name: 'id', type: Number, description: 'Identifiant de la recherche' })
  @ApiNoContentResponse({ description: 'Recherche supprimée' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.searches.deleteSearch(id);
  }

  @Get('jobs')
  @ApiTags('jobs')
  @ApiOperation({ summary: 'Lister les offres enregistrées' })
  @ApiQuery({
    name: 'searchId',
    required: false,
    type: Number,
    description: 'Filtrer les offres par identifiant de recherche',
  })
  @ApiOkResponse({ type: JobResponseDto, isArray: true })
  listJobs(@Query('searchId') searchId?: string) {
    return this.searches.listJobs(searchId ? Number(searchId) : undefined);
  }

  @Patch('jobs/:id/application')
  @ApiTags('jobs')
  @ApiOperation({ summary: 'Marquer ou démarquer une offre comme postulée' })
  @ApiParam({ name: 'id', type: Number, description: 'Identifiant de l’offre' })
  @ApiBody({ type: UpdateJobApplicationDto })
  @ApiOkResponse({ type: JobResponseDto })
  @ApiNotFoundResponse({ description: 'Offre introuvable' })
  async setJobApplicationStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateJobApplicationDto,
  ) {
    const job = await this.searches.setJobApplicationStatus(id, dto.applied);
    if (!job) throw new NotFoundException(`Offre ${id} introuvable.`);
    return job;
  }

  @Patch('jobs/:id/rejection')
  @ApiTags('jobs')
  @ApiOperation({ summary: 'Marquer ou démarquer une candidature comme refusée' })
  @ApiParam({ name: 'id', type: Number, description: 'Identifiant de l’offre' })
  @ApiBody({ type: UpdateJobRejectionDto })
  @ApiOkResponse({ type: JobResponseDto })
  @ApiNotFoundResponse({ description: 'Offre introuvable ou non postulée' })
  async setJobRejectionStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateJobRejectionDto,
  ) {
    const job = await this.searches.setJobRejectionStatus(id, dto.rejected);
    if (!job) throw new NotFoundException(`Offre ${id} introuvable ou non postulée.`);
    return job;
  }
}
