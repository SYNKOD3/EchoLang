// Generates an RSA key pair used as manifest.key in development, which pins
// the extension ID (and therefore its chrome-extension:// origin).
import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

if (existsSync('keys/public-key.txt')) {
  console.error('keys/public-key.txt already exists; delete keys/ to regenerate.');
  process.exit(1);
}

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const der = publicKey.export({ type: 'spki', format: 'der' });
const id = createHash('sha256')
  .update(der)
  .digest('hex')
  .slice(0, 32)
  .split('')
  .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
  .join('');

mkdirSync('keys', { recursive: true });
writeFileSync('keys/public-key.txt', der.toString('base64'));
writeFileSync('keys/private-key.pem', privateKey.export({ type: 'pkcs8', format: 'pem' }));
writeFileSync('keys/extension-id.txt', id);
console.log(`Extension ID: ${id}`);
console.log(`Origin: chrome-extension://${id}`);
