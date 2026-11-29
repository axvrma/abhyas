import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

function getEncryptionKey(): Buffer {
  const secret = process.env.SESSION_SECRET || 'abhyas-dev-fallback-secret-change-me';
  return createHash('sha256').update(secret).digest();
}

export function sha256Hex(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

export function generateRandomToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}

export function encryptSecret(plainText: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(':');
  if (!ivHex || !tagHex || !dataHex) throw new Error('Malformed encrypted secret');
  const key = getEncryptionKey();
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Prevents SSRF against cloud metadata / internal non-allowed endpoints.
 */
export function validateSafeExternalEndpoint(
  rawUrl: string,
  allowLocalhostOllama = false,
): { safe: boolean; reason?: string; url?: URL } {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return { safe: false, reason: 'Only http/https protocols are permitted.' };
    }
    const host = u.hostname.toLowerCase();
    // Always block cloud metadata and link-local addresses
    if (
      host === '169.254.169.254' ||
      host.startsWith('169.254.') ||
      host === 'metadata.google.internal' ||
      host === '0.0.0.0'
    ) {
      return { safe: false, reason: 'Link-local and metadata endpoints are blocked.' };
    }

    const isLocal =
      host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === 'ollama';
    if (isLocal) {
      if (!allowLocalhostOllama) {
        return { safe: false, reason: 'Localhost endpoints are disabled by server configuration.' };
      }
      return { safe: true, url: u };
    }

    // Block RFC1918 private IPs for arbitrary remote endpoints unless explicitly localhost Ollama
    if (
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return { safe: false, reason: 'Private RFC1918 network addresses are blocked.' };
    }

    return { safe: true, url: u };
  } catch {
    return { safe: false, reason: 'Invalid URL format.' };
  }
}
