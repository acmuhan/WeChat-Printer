const assert = require('assert');
const { isSidExpired, printApiResult } = require('./print-response');

assert.strictEqual(isSidExpired({ msg: 'session_key失效' }), true);
assert.strictEqual(isSidExpired({ errcode: 1, msg: '请求失败：session_key失效，请重试' }), true);
assert.strictEqual(isSidExpired('session_key失效'), true);
assert.strictEqual(isSidExpired({ errmsg: 'session_key失效' }), true);
assert.strictEqual(isSidExpired({ msg: '其他错误' }), false);
assert.strictEqual(isSidExpired(null), false);

assert.deepStrictEqual(printApiResult(200, '{"errcode":0}'), { ok: true, error: '', replyError: '' });
assert.strictEqual(printApiResult(200, '{"errcode":1,"msg":"busy"}').ok, false);
assert.strictEqual(printApiResult(200, '{"errcode":1,"msg":"busy"}').error, 'busy');
assert.strictEqual(printApiResult(200, '{"msg":"session_key失效"}').error, 'SID 已失效，请重新填写。');
assert.strictEqual(printApiResult(502, '{"errcode":0}').ok, false);
assert.strictEqual(printApiResult(200, 'not-json').ok, false);

console.log('Print response checks passed.');
