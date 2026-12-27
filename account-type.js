(function definePrinterAccountType(root, factory) {
  const helpers = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = helpers;
  if (root) root.PrinterAccountType = helpers;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  function isSupportedAccountType(value) {
    return (typeof value === 'string' && value.trim() !== '')
      || (typeof value === 'number' && Number.isFinite(value));
  }

  function accountTypeText(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    if (typeof value === 'string') return value.trim();
    return '';
  }

  function hasAccountType(value) {
    return isSupportedAccountType(value);
  }

  function normalizeAccountType(value, fallback = 2) {
    if (value === undefined || value === null) return fallback;
    if (typeof value === 'string' && value.trim() === '') return '';
    if (!isSupportedAccountType(value)) return fallback;
    const text = accountTypeText(value);
    const number = Number(text);
    return Number.isFinite(number) ? number : text;
  }

  function accountTypeForPayload(value) {
    return normalizeAccountType(value, '');
  }

  function isDeviceConfigured(device) {
    const sn = String(device?.sn ?? '').trim();
    const sid = String(device?.sid ?? '').trim();
    const accountType = device?.accountType ?? device?.account_type;
    return Boolean(sn && sid && hasAccountType(accountType));
  }

  return {
    accountTypeText,
    hasAccountType,
    isSupportedAccountType,
    normalizeAccountType,
    accountTypeForPayload,
    isDeviceConfigured,
  };
});
