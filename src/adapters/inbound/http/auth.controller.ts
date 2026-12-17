import {
  Body,
  BadRequestException,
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
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { Request, Response } from 'express';
import { AuthenticationService } from '../../../application/authentication.service';
import { PasswordResetService } from '../../../application/password-reset.service';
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

class PasswordResetRequestDto {
  @ApiProperty({
    example: 'admin@example.com',
    format: 'email',
    maxLength: 254,
    description: 'Adresse e-mail du compte administrateur.',
  })
  @IsEmail()
  @MaxLength(254)
  email: string;
}

class PasswordResetConfirmationDto {
  @ApiProperty({
    type: 'string',
    minLength: 32,
    maxLength: 100,
    writeOnly: true,
    description: 'Jeton à usage unique reçu dans l’e-mail de réinitialisation.',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(32)
  @MaxLength(100)
  token: string;

  @ApiProperty({
    type: 'string',
    format: 'password',
    minLength: 12,
    maxLength: 200,
    writeOnly: true,
    description: 'Nouveau mot de passe (12 à 200 caractères).',
  })
  @IsString()
  @MinLength(12)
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
    private readonly passwordReset: PasswordResetService,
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
      { email: user.email, role: 'admin', sessionVersion: user.sessionVersion },
      { subject: String(user.id) },
    );
    const secure = this.config.get('NODE_ENV') === 'production' ? '; Secure' : '';
    response.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${token}; Max-Age=${SESSION_MAX_AGE_SECONDS}; Path=/api; HttpOnly; SameSite=Strict${secure}`,
    );
    response.setHeader('Cache-Control', 'no-store');
    return { id: user.id, email: user.email };
  }

  @Post('password-reset')
  @Public()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Demander un lien de réinitialisation du mot de passe',
    description: 'Route publique. La réponse reste identique que l’adresse corresponde ou non à un compte. Pour un compte existant, un lien à usage unique est envoyé par e-mail; il expire après 15 minutes et une nouvelle demande est limitée à une par minute.',
  })
  @ApiBody({ type: PasswordResetRequestDto })
  @ApiAcceptedResponse({
    description: 'Même réponse que l’adresse corresponde ou non à un compte, afin de ne pas révéler son existence.',
    schema: {
      example: {
        message: 'Si un compte est associé à cette adresse, un e-mail de réinitialisation a été envoyé.',
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Adresse e-mail invalide ou trop longue.' })
  async requestPasswordReset(@Body() dto: PasswordResetRequestDto): Promise<{ message: string }> {
    await this.passwordReset.requestPasswordReset(dto.email);
    return {
      message: 'Si un compte est associé à cette adresse, un e-mail de réinitialisation a été envoyé.',
    };
  }

  @Post('password-reset/confirm')
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Définir un nouveau mot de passe avec un lien valide',
    description: 'Route publique. Le jeton reçu par e-mail est à usage unique. Après le changement du mot de passe, les sessions déjà ouvertes sont invalidées.',
  })
  @ApiBody({ type: PasswordResetConfirmationDto })
  @ApiOkResponse({
    description: 'Mot de passe modifié; les sessions précédemment ouvertes sont invalidées.',
    schema: { example: { message: 'Mot de passe modifié. Vous pouvez vous connecter.' } },
  })
  @ApiBadRequestResponse({ description: 'Lien invalide ou expiré, ou mot de passe trop court' })
  async confirmPasswordReset(
    @Body() dto: PasswordResetConfirmationDto,
  ): Promise<{ message: string }> {
    const changed = await this.passwordReset.completePasswordReset(dto.token, dto.password);
    if (!changed) throw new BadRequestException('Le lien de réinitialisation est invalide ou expiré.');
    return { message: 'Mot de passe modifié. Vous pouvez vous connecter.' };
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
