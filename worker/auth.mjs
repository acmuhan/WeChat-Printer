import { bytesToBase64Url } from './bytes.mjs';

const COOKIE_NAME = 'wp_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function encoder() {
  return new TextEncoder();
}

function fromBase64Url(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    encoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function timingSafeEqual(left, right) {
  const a = encoder().encode(String(left ?? ''));
  const b = encoder().encode(String(right ?? ''));
  const length = Math.max(a.length, b.length, 1);
  const leftPad = new Uint8Array(length);
  const rightPad = new Uint8Array(length);
  leftPad.set(a);
  rightPad.set(b);
  let diff = a.length === b.length ? 0 : 1;
  for (let index = 0; index < length; index += 1) diff |= leftPad[index] ^ rightPad[index];
  return diff === 0;
}

export async function signSession(secret, expiresAt) {
  const payload = `v1.${expiresAt}`;
  const key = await hmacKey(secret);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder().encode(payload)));
  return `${payload}.${bytesToBase64Url(signature)}`;
}

export async function verifySession(secret, token) {
  try {
    if (!secret || typeof token !== 'string' || !token) return false;
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'v1') return false;
    const expiresAt = Number(parts[1]);
    if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
    fromBase64Url(parts[2]);
    const expected = await signSession(secret, expiresAt);
    return timingSafeEqual(expected, token);
  } catch {
    return false;
  }
}

export function readCookie(request, name = COOKIE_NAME) {
  try {
    const header = request.headers.get('Cookie') || '';
    const parts = header.split(';');
    for (const part of parts) {
      const [key, ...rest] = part.trim().split('=');
      if (key === name) return decodeURIComponent(rest.join('='));
    }
    return '';
  } catch {
    return '';
  }
}

export function sessionCookie(token, request, maxAgeSeconds = SESSION_TTL_MS / 1000) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeSeconds)}${secure}`;
}

export function clearSessionCookie(request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export async function sessionSecret(env) {
  const explicit = String(env?.SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  const password = String(env?.SITE_PASSWORD || '');
  if (!password) return '';
  const key = await hmacKey(password);
  const derived = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder().encode('session')));
  return bytesToBase64Url(derived);
}

export { COOKIE_NAME, SESSION_TTL_MS };
