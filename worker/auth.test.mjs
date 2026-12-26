import assert from 'node:assert/strict';
import { signSession, timingSafeEqual, verifySession } from './auth.mjs';

const secret = 'test-password';

assert.equal(await timingSafeEqual('abc', 'abc'), true);
assert.equal(await timingSafeEqual('abc', 'abd'), false);
assert.equal(await timingSafeEqual('abc', 'abcd'), false);

const token = await signSession(secret, Date.now() + 60_000);
assert.equal(await verifySession(secret, token), true);
assert.equal(await verifySession('other', token), false);
assert.equal(await verifySession(secret, await signSession(secret, Date.now() - 1000)), false);
assert.equal(await verifySession(secret, 'v1.1.bad'), false);

console.log('worker auth tests passed');
