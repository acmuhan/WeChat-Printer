const assert = require('assert');
const {
  accountTypeText,
  hasAccountType,
  normalizeAccountType,
  accountTypeForPayload,
  isDeviceConfigured,
} = require('./account-type');

assert.strictEqual(accountTypeText('  kAccountTypeSJT  '), 'kAccountTypeSJT');
assert.strictEqual(accountTypeText(2), '2');
assert.strictEqual(accountTypeText(null), '');

assert.strictEqual(hasAccountType('kAccountTypeSJT'), true);
assert.strictEqual(hasAccountType('kAccountTypeWeChat'), true);
assert.strictEqual(hasAccountType(2), true);
assert.strictEqual(hasAccountType('2'), true);
assert.strictEqual(hasAccountType(0), true);
assert.strictEqual(hasAccountType(''), false);
assert.strictEqual(hasAccountType('   '), false);
assert.strictEqual(hasAccountType(null), false);
assert.strictEqual(hasAccountType(true), false);
assert.strictEqual(hasAccountType(false), false);
assert.strictEqual(hasAccountType({}), false);
assert.strictEqual(hasAccountType([]), false);
assert.strictEqual(hasAccountType(Number.NaN), false);
assert.strictEqual(accountTypeText(true), '');
assert.strictEqual(accountTypeText({ type: 'kAccountTypeSJT' }), '');

assert.strictEqual(normalizeAccountType(2), 2);
assert.strictEqual(normalizeAccountType('2'), 2);
assert.strictEqual(normalizeAccountType(' 2 '), 2);
assert.strictEqual(normalizeAccountType('kAccountTypeSJT'), 'kAccountTypeSJT');
assert.strictEqual(normalizeAccountType('kAccountTypeWeChat'), 'kAccountTypeWeChat');
assert.strictEqual(normalizeAccountType(''), '');
assert.strictEqual(normalizeAccountType(undefined), 2);
assert.strictEqual(normalizeAccountType(null), 2);
assert.strictEqual(normalizeAccountType('not-a-number', null), 'not-a-number');
assert.strictEqual(normalizeAccountType('', null), '');
assert.strictEqual(normalizeAccountType(undefined, null), null);
assert.strictEqual(normalizeAccountType(true), 2);
assert.strictEqual(normalizeAccountType({}), 2);
assert.strictEqual(normalizeAccountType(true, null), null);

assert.strictEqual(accountTypeForPayload('2'), 2);
assert.strictEqual(accountTypeForPayload(2), 2);
assert.strictEqual(accountTypeForPayload('kAccountTypeSJT'), 'kAccountTypeSJT');
assert.strictEqual(accountTypeForPayload(' kAccountTypeWeChat '), 'kAccountTypeWeChat');

const screenshotDevice = {
  sn: 'A3RKSFFXGK*PRA02ZBO',
  sid: 'i_KVMFKTl6S2aHVEwlhkGAug',
  accountType: 'kAccountTypeSJT',
};
assert.strictEqual(isDeviceConfigured(screenshotDevice), true);
assert.strictEqual(isDeviceConfigured({ sn: 'SN1', sid: 'SID1', accountType: 2 }), true);
assert.strictEqual(isDeviceConfigured({ sn: 'SN1', sid: 'SID1', account_type: '2' }), true);
assert.strictEqual(isDeviceConfigured({ sn: 'SN1', sid: 'SID1', accountType: '' }), false);
assert.strictEqual(isDeviceConfigured({ sn: '', sid: 'SID1', accountType: 'kAccountTypeSJT' }), false);
assert.strictEqual(isDeviceConfigured({ sn: 'SN1', sid: 'SID1', accountType: true }), false);
assert.strictEqual(isDeviceConfigured({ sn: 'SN1', sid: 'SID1', account_type: {} }), false);

console.log('Account type compatibility checks passed.');
