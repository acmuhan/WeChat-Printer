const assert = require('assert');
const {
  allowedImageType,
  imageProxyHeaders,
  isBlockedImageHost,
  isBlockedImageUrl,
  resolveImageType,
  sniffImageType,
} = require('./image-proxy');

assert.strictEqual(allowedImageType('image/png'), 'image/png');
assert.strictEqual(allowedImageType('image/jpeg; charset=binary'), 'image/jpeg');
assert.strictEqual(allowedImageType('image/jpg'), 'image/jpeg');
assert.strictEqual(allowedImageType('image/gif'), 'image/gif');
assert.strictEqual(allowedImageType('image/webp'), 'image/webp');
assert.strictEqual(allowedImageType('image/bmp'), 'image/bmp');
assert.strictEqual(allowedImageType('image/svg+xml'), '');
assert.strictEqual(allowedImageType('text/html'), '');
assert.strictEqual(allowedImageType(''), '');

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
const gif = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const bmp = Uint8Array.from([0x42, 0x4d, 0, 0]);
const svg = Uint8Array.from(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'));

assert.strictEqual(sniffImageType(png), 'image/png');
assert.strictEqual(sniffImageType(jpeg), 'image/jpeg');
assert.strictEqual(sniffImageType(gif), 'image/gif');
assert.strictEqual(sniffImageType(webp), 'image/webp');
assert.strictEqual(sniffImageType(bmp), 'image/bmp');
assert.strictEqual(sniffImageType(svg), '');
assert.strictEqual(resolveImageType('image/png', png), 'image/png');
assert.strictEqual(resolveImageType('image/svg+xml', svg), '');
assert.strictEqual(resolveImageType('image/png', svg), '');

const headers = imageProxyHeaders('image/png');
assert.strictEqual(headers['X-Content-Type-Options'], 'nosniff');
assert.strictEqual(headers['Content-Disposition'], 'inline');
assert.strictEqual(headers['Content-Security-Policy'], "default-src 'none'; sandbox");

assert.strictEqual(isBlockedImageHost('127.0.0.1'), true);
assert.strictEqual(isBlockedImageHost('localhost'), true);
assert.strictEqual(isBlockedImageHost('10.0.0.8'), true);
assert.strictEqual(isBlockedImageHost('192.168.1.20'), true);
assert.strictEqual(isBlockedImageHost('172.16.0.4'), true);
assert.strictEqual(isBlockedImageHost('169.254.169.254'), true);
assert.strictEqual(isBlockedImageHost('::1'), true);
assert.strictEqual(isBlockedImageHost('[fe80::1]'), true);
assert.strictEqual(isBlockedImageHost('example.com'), false);
assert.strictEqual(isBlockedImageUrl('https://example.com/a.png'), false);
assert.strictEqual(isBlockedImageUrl('http://127.0.0.1/secret'), true);
assert.strictEqual(isBlockedImageUrl('https://user:pass@example.com/a.png'), true);

console.log('image proxy tests passed');
