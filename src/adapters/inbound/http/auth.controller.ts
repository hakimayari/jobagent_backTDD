import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Request, Response } from 'express';
import { AuthenticationService } from '../../../application/authentication.service';
import { Public } from './public.decorator';

const SESSION_COOKIE = 'jobagent_access';
const SESSION_MAX_AGE_SECONDS = 60 * 60;

class LoginDto {
  @ApiProperty({ example: 'ayari.hakim1@gmail.com' })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ type: 'string', format: 'password', writeOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  password: string;
}

interface AuthenticatedRequest extends Request {
  user: { id: number; email: string };
}

@Controller('auth')
@ApiTags('authentication')
export class AuthController {
  constructor(
    private readonly authentication: AuthenticationService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  @Post('login')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Ouvrir une session administrateur' })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ schema: { example: { id: 1, email: 'admin@example.com' } } })
  @ApiUnauthorizedResponse({ description: 'Identifiants incorrects' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ id: number; email: string }> {
    const user = await this.authentication.authenticate(dto.email, dto.password);
    if (!user) throw new UnauthorizedException('Adresse e-mail ou mot de passe incorrect.');

    const token = await this.jwt.signAsync(
      { email: user.email, role: 'admin' },
      { subject: String(user.id) },
    );
    const secure = this.config.get('NODE_ENV') === 'production' ? '; Secure' : '';
    response.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${token}; Max-Age=${SESSION_MAX_AGE_SECONDS}; Path=/api; HttpOnly; SameSite=Strict${secure}`,
    );
    response.setHeader('Cache-Control', 'no-store');
    return user;
  }

  @Get('me')
  @ApiSecurity('jobagentSession')
  @ApiOperation({ summary: 'Vérifier la session administrateur' })
  @ApiOkResponse({ schema: { example: { id: 1, email: 'admin@example.com' } } })
  current(@Req() request: AuthenticatedRequest): { id: number; email: string } {
    return request.user;
  }

  @Post('logout')
  @HttpCode(204)
  @ApiSecurity('jobagentSession')
  @ApiOperation({ summary: 'Fermer la session administrateur' })
  logout(@Res({ passthrough: true }) response: Response): void {
    const secure = this.config.get('NODE_ENV') === 'production' ? '; Secure' : '';
    response.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/api; HttpOnly; SameSite=Strict${secure}`,
    );
  }
}
