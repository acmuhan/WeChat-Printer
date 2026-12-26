import assert from 'node:assert/strict';
import { readCookie, sessionSecret, signSession, timingSafeEqual, verifySession } from './auth.mjs';
import { bytesToBase64 } from './bytes.mjs';
import { loginAllowed, recordLoginFailure } from './login-limit.mjs';

const secret = 'test-password';

assert.equal(await timingSafeEqual('abc', 'abc'), true);
assert.equal(await timingSafeEqual('abc', 'abd'), false);
assert.equal(await timingSafeEqual('abc', 'abcd'), false);

const token = await signSession(secret, Date.now() + 60_000);
assert.equal(await verifySession(secret, token), true);
assert.equal(await verifySession('other', token), false);
assert.equal(await verifySession(secret, await signSession(secret, Date.now() - 1000)), false);
assert.equal(await verifySession(secret, 'v1.1.bad'), false);
assert.equal(await verifySession(secret, '%%%'), false);
assert.equal(await verifySession(secret, 'v1.not-a-number.abc'), false);

const derived = await sessionSecret({ SITE_PASSWORD: 'site-password' });
const again = await sessionSecret({ SITE_PASSWORD: 'site-password' });
const explicit = await sessionSecret({ SITE_PASSWORD: 'site-password', SESSION_SECRET: 'separate-secret' });
assert.equal(derived, again);
assert.notEqual(derived, 'site-password');
assert.equal(explicit, 'separate-secret');
assert.equal(await sessionSecret({}), '');

const derivedToken = await signSession(derived, Date.now() + 60_000);
assert.equal(await verifySession(derived, derivedToken), true);
assert.equal(await verifySession('site-password', derivedToken), false);

const malformed = { headers: { get: () => 'wp_session=%E0%A4%A' } };
assert.equal(readCookie(malformed), '');
const broken = { headers: { get: () => 'wp_session=%' } };
assert.equal(readCookie(broken), '');

const sample = Uint8Array.from({ length: 9000 }, (_, index) => index % 251);
assert.equal(bytesToBase64(sample), Buffer.from(sample).toString('base64'));

let record = {};
for (let index = 0; index < 4; index += 1) record = recordLoginFailure(record, 1_000 + index);
assert.equal(loginAllowed(record, 1_010).allowed, true);
record = recordLoginFailure(record, 1_020);
assert.equal(loginAllowed(record, 1_030).allowed, false);
assert.equal(loginAllowed(record, 1_030 + 15 * 60 * 1000 + 1).allowed, true);

console.log('worker auth tests passed');
