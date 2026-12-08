import SwaggerParser from '@apidevtools/swagger-parser';

const api = await SwaggerParser.validate('docs/openapi.yaml');
console.log(`OpenAPI ${api.openapi} valid: ${Object.keys(api.paths).length} paths`);
