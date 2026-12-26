import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const worker = fs.readFileSync(path.join(root, 'index.mjs'), 'utf8');

assert.match(worker, /try \{\s*upstream = await fetch\(current, \{ redirect: 'manual' \}\);\s*\} catch \{\s*return \{ error: 'Image request failed', status: 502 \};/s);
assert.match(worker, /return text\('Image request failed', 502\);/);
assert.match(worker, /if \(url\.pathname === '\/api\/image'\) return text\('Image request failed', 502\);/);
assert.match(worker, /if \(url\.pathname\.startsWith\('\/api\/'\)\) return await handleApi\(request, env, url\);/);
assert.match(worker, /if \(url\.pathname\.startsWith\('\/api\/'\)\) return json\(\{ error: 'Request failed' \}, 500\);/);
assert.match(worker, /try \{\s*userId = decodeURIComponent\(url\.pathname\.slice\('\/api\/telegram\/blacklist\/'\.length\)\);\s*\} catch \{\s*return json\(\{ error: 'invalid userId' \}, 400\);/s);
assert.doesNotMatch(worker, /error\.stack/);
assert.doesNotMatch(worker, /Image request failed[\s\S]{0,80}stack/);
assert.doesNotMatch(worker, /Request failed[\s\S]{0,80}stack/);
assert.doesNotMatch(worker, /return handleApi\(request, env, url\);/);

console.log('image error tests passed');
