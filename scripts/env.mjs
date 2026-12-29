import { randomBytes } from 'node:crypto';
import { writeFileSync, existsSync } from 'node:fs';

if (!existsSync('.env')) {
  const password = randomBytes(24).toString('hex');
  const root = randomBytes(24).toString('hex');
  writeFileSync('.env', [
    'MYSQL_ROOT_PASSWORD=' + root,
    'MYSQL_PASSWORD=' + password,
    'DATABASE_URL=mysql://sillage:' + password + '@127.0.0.1:3307/sillage',
    ''
  ].join('\n'), {flag:'wx',mode:0o600});
  console.log('Credenciales locales guardadas en .env');
}
