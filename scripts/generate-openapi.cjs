const fs = require('node:fs/promises');
const path = require('node:path');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { SwaggerModule } = require('@nestjs/swagger');
const { ConfigService } = require('@nestjs/config');
const { JwtService } = require('@nestjs/jwt');
const YAML = require('yaml');
const { AuthController } = require('../dist/adapters/inbound/http/auth.controller');
const { SearchesController } = require('../dist/adapters/inbound/http/searches.controller');
const { AuthenticationService } = require('../dist/application/authentication.service');
const { PasswordResetService } = require('../dist/application/password-reset.service');
const { SearchApplicationService } = require('../dist/application/search-application.service');
const { createOpenApiDocument } = require('../dist/openapi');

class OpenApiModule {}

Module({
  controllers: [AuthController, SearchesController],
  providers: [
    { provide: AuthenticationService, useValue: {} },
    { provide: PasswordResetService, useValue: {} },
    { provide: ConfigService, useValue: {} },
    { provide: JwtService, useValue: {} },
    { provide: SearchApplicationService, useValue: {} },
  ],
})(OpenApiModule);

async function generate() {
  const app = await NestFactory.create(OpenApiModule, { logger: false });
  try {
    app.setGlobalPrefix('api');
    const document = createOpenApiDocument(app);
    const outputPath = path.resolve(__dirname, '../documentation/openapi.yaml');
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, YAML.stringify(document), 'utf8');
    console.log(`Generated ${outputPath}`);
  } finally {
    await app.close();
  }
}

generate().catch((error) => {
  console.error('Failed to generate OpenAPI specification:', error);
  process.exitCode = 1;
});
