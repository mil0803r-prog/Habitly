// Cifra las claves de terceros antes de guardarlas en la base
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

// El secreto vive en las variables del servidor, nunca en la base
const key = () => createHash('sha256').update(process.env.APP_SECRET || `habitly|${process.env.DATABASE_URL || ''}|${process.env.DATABASE_PASSWORD || ''}`).digest();

export function seal(text, owner) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv).setAAD(Buffer.from(String(owner)));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

/** Devuelve null si cambió el secreto o el dato no es de esa persona */
export function open(sealed, owner) {
  try {
    const raw = Buffer.from(sealed, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12)).setAAD(Buffer.from(String(owner)));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
