import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface CentreKey {
  publicKeyHex: string;
  sign(message: string): string;
}

/**
 * The centre's Ed25519 key. Generated on first start and kept in DATA_DIR/keys,
 * so the same key signs every sheet from this centre.
 */
export function loadOrCreateCentreKey(dataDir: string): CentreKey {
  const dir = path.join(dataDir, 'keys');
  const file = path.join(dir, 'centre-ed25519.pem');
  fs.mkdirSync(dir, { recursive: true });
  let privateKey: crypto.KeyObject;
  if (fs.existsSync(file)) {
    privateKey = crypto.createPrivateKey(fs.readFileSync(file, 'utf8'));
  } else {
    const pair = crypto.generateKeyPairSync('ed25519');
    privateKey = pair.privateKey;
    fs.writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }) as string, { mode: 0o600 });
  }
  const publicKey = crypto.createPublicKey(privateKey);
  const jwk = publicKey.export({ format: 'jwk' }) as { x: string };
  const publicKeyHex = Buffer.from(jwk.x, 'base64url').toString('hex');
  fs.writeFileSync(path.join(dir, 'centre-ed25519.pub.hex'), publicKeyHex + '\n');
  return {
    publicKeyHex,
    sign: (message) => crypto.sign(null, Buffer.from(message, 'utf8'), privateKey).toString('hex'),
  };
}
