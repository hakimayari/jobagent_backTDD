import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  JoinColumn,
  Index,
  ManyToMany,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { SearchStatus } from '../../../domain/search';

@Entity()
export class SearchEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column()
  location: string;

  @Column({ type: 'varchar', default: 'idle' })
  status: SearchStatus;

  @Column({ type: 'timestamptz', nullable: true })
  lastRunAt: Date | null;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => JobEntity, (job) => job.search)
  jobs: JobEntity[];

  @ManyToMany(() => JobEntity, (job) => job.searches)
  matchingJobs: JobEntity[];
}

@Entity()
@Unique('UQ_jobs_offer_identity', ['url', 'title', 'company'])
@Index('IDX_job_entity_foundAt_id', ['foundAt', 'id'])
export class JobEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column()
  company: string;

  @Column({ nullable: true })
  location: string;

  @Column({ nullable: true })
  contract: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column()
  url: string;

  @Column()
  searchId: number;

  @ManyToOne(() => SearchEntity, (search) => search.jobs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'searchId' })
  search: SearchEntity;

  @ManyToMany(() => SearchEntity, (search) => search.matchingJobs)
  @JoinTable({
    name: 'job_searches',
    joinColumn: { name: 'jobId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'searchId', referencedColumnName: 'id' },
  })
  searches: SearchEntity[];

  @CreateDateColumn()
  foundAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  appliedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  rejectedAt: Date | null;
}

@Entity('admin_user')
@Unique('UQ_admin_user_email', ['email'])
export class AdminUserEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'integer', default: 0 })
  sessionVersion: number;

  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ type: 'varchar', length: 100 })
  passwordHash: string;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('admin_password_reset')
@Unique('UQ_admin_password_reset_admin_user', ['adminUserId'])
@Unique('UQ_admin_password_reset_token_hash', ['tokenHash'])
export class PasswordResetEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  adminUserId: number;

  @Column({ type: 'char', length: 64 })
  tokenHash: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  consumedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => AdminUserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'adminUserId' })
  adminUser: AdminUserEntity;
}
