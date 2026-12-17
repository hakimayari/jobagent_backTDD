import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function createOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('JobAgent API')
    .setDescription('API de recherche et de consultation des offres d’emploi.')
    .setVersion('1.0.0')
    .addSecurity('jobagentSession', {
      type: 'apiKey',
      in: 'cookie',
      name: 'jobagent_access',
    })
    .addTag('searches', 'Gestion des recherches d’offres')
    .addTag('jobs', 'Consultation des offres enregistrées')
    .addTag('authentication', 'Connexion, gestion de session et réinitialisation du mot de passe')
    .build();

  return SwaggerModule.createDocument(app, config);
}
