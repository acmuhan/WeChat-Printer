(function definePrinterAccountType(root, factory) {
  const helpers = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = helpers;
  if (root) root.PrinterAccountType = helpers;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  function accountTypeText(value) {
    return value == null ? '' : String(value).trim();
  }

  function hasAccountType(value) {
    return accountTypeText(value) !== '';
  }

  function normalizeAccountType(value, fallback = 2) {
    if (value === undefined || value === null) return fallback;
    const text = accountTypeText(value);
    if (!text) return '';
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
    normalizeAccountType,
    accountTypeForPayload,
    isDeviceConfigured,
  };
});
