import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const worker = fs.readFileSync(path.join(root, 'index.mjs'), 'utf8');

assert.match(worker, /try \{\s*upstream = await fetch\(current, \{ redirect: 'manual' \}\);\s*\} catch \{\s*return \{ error: 'Image request failed', status: 502 \};/s);
assert.match(worker, /return text\('Image request failed', 502\);/);
assert.match(worker, /if \(url\.pathname === '\/api\/image'\) return text\('Image request failed', 502\);/);
assert.doesNotMatch(worker, /error\.stack/);
assert.doesNotMatch(worker, /Image request failed[\s\S]{0,80}stack/);

console.log('image error tests passed');
