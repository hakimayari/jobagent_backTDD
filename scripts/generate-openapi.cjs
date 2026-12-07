const fs = require('node:fs/promises');
const path = require('node:path');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { SwaggerModule } = require('@nestjs/swagger');
const YAML = require('yaml');
const { SearchesController } = require('../dist/adapters/inbound/http/searches.controller');
const { SearchApplicationService } = require('../dist/application/search-application.service');
const { createOpenApiDocument } = require('../dist/openapi');

class OpenApiModule {}

Module({
  controllers: [SearchesController],
  providers: [{ provide: SearchApplicationService, useValue: {} }],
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
