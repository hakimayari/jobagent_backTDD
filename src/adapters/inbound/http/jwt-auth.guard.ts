import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ADMIN_USER_REPOSITORY } from '../../../application/ports/injection-tokens';
import type { AdminUserRepositoryPort } from '../../../application/ports/admin-user-repository.port';
import { IS_PUBLIC_KEY } from './public.decorator';

const SESSION_COOKIE = 'jobagent_access';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @Inject(ADMIN_USER_REPOSITORY)
    private readonly users: AdminUserRepositoryPort,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      method: string;
      headers: { cookie?: string; origin?: string };
      user?: { id: number; email: string };
    }>();

    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase())) {
      const allowedOrigins = [
        this.config.get<string>('FRONTEND_URL') || 'http://localhost:4200',
        this.config.get<string>('API_ORIGIN') || 'http://localhost:3000',
      ].map((origin) => new URL(origin).origin);
      if (!request.headers.origin || !allowedOrigins.includes(request.headers.origin)) {
        throw new ForbiddenException('Origine de requête non autorisée.');
      }
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const token = this.getCookie(request.headers.cookie, SESSION_COOKIE);
    if (!token) throw new UnauthorizedException();

    let payload: { sub: string; email: string; sessionVersion?: number };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException();
    }

    const id = Number(payload.sub);
    if (!Number.isInteger(id) || id < 1 || typeof payload.email !== 'string') {
      throw new UnauthorizedException();
    }
    const tokenVersion = payload.sessionVersion ?? 0;
    if (!Number.isInteger(tokenVersion)) throw new UnauthorizedException();
    const currentVersion = await this.users.findSessionVersion(id);
    if (currentVersion === null || tokenVersion !== currentVersion) throw new UnauthorizedException();

    request.user = { id, email: payload.email };
    return true;
  }

  private getCookie(header: string | undefined, name: string): string | null {
    if (!header) return null;
    const prefix = `${name}=`;
    const value = header.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
    return value ? value.slice(prefix.length) || null : null;
  }
}
