/**
 * Password hashing using Node's native `crypto.scrypt` (zero native addons).
 *
 * - Per-user random 16-byte salt.
 * - `timingSafeEqual` for constant-time comparison.
 * - Cost params tuned for an internal admin panel (N=16384, r=8, p=1).
 *
 * Server-only by convention: only imported from route handlers / server components.
 */
import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto'

const SALT_BYTES = 16
const KEY_BYTES = 64
const SCRYPT_OPTIONS: ScryptOptions = { N: 16384, r: 8, p: 1 }

export interface PasswordHash {
  salt: string // hex
  hash: string // hex
}

/** Wraps the callback-based `crypto.scrypt` in a Promise so options can be passed. */
function scryptAsync(
  password: string,
  salt: string,
  keylen: number,
  options: ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (err, derived) => {
      if (err) reject(err)
      else resolve(derived as Buffer)
    })
  })
}

/** Hashes a plaintext password into `{ salt, hash }` (both hex). */
export async function hashPassword(password: string): Promise<PasswordHash> {
  const salt = randomBytes(SALT_BYTES).toString('hex')
  const derived = await scryptAsync(password, salt, KEY_BYTES, SCRYPT_OPTIONS)
  return { salt, hash: derived.toString('hex') }
}

/**
 * Verifies a plaintext password against a stored `{ salt, hash }`.
 * Returns `false` in constant time when lengths differ.
 */
export async function verifyPassword(
  password: string,
  stored: PasswordHash,
): Promise<boolean> {
  const derived = await scryptAsync(
    password,
    stored.salt,
    KEY_BYTES,
    SCRYPT_OPTIONS
  )
  const expected = Buffer.from(stored.hash, 'hex')
  if (derived.length !== expected.length) {
    return false
  }
  return timingSafeEqual(derived, expected)
}

/** Parses a stored `PasswordHash` from a raw `salt.hash` string. */
export function parsePasswordHash(input: string): PasswordHash | null {
  const [salt, hash] = input.split('.')
  if (!salt || !hash) return null
  return { salt, hash }
}

export function serializePasswordHash(stored: PasswordHash): string {
  return `${stored.salt}.${stored.hash}`
}
