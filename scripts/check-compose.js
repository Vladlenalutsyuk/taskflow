import { readFile } from 'node:fs/promises';
import YAML from 'yaml';

const compose = YAML.parse(await readFile('docker-compose.yml', 'utf8'));
for (const service of ['db', 'migrate', 'app']) {
  if (!compose.services?.[service]) throw new Error(`Missing Compose service: ${service}`);
}
if (compose.services.app.depends_on?.migrate?.condition !== 'service_completed_successfully') {
  throw new Error('App must wait for the migration service to complete successfully');
}
console.log('docker-compose.yml parses and defines db, migrate, and app dependencies');
