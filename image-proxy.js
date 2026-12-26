(function defineImageProxy(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.PrinterImageProxy = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const ALLOWED_IMAGE_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'image/bmp',
  ]);

  function normalizeContentType(value) {
    return String(value || '').split(';')[0].trim().toLowerCase();
  }

  function allowedImageType(value) {
    const type = normalizeContentType(value);
    if (type === 'image/jpg') return 'image/jpeg';
    if (type === 'image/x-ms-bmp' || type === 'image/x-bmp') return 'image/bmp';
    return ALLOWED_IMAGE_TYPES.has(type) ? type : '';
  }

  function parseIpv4(host) {
    const parts = String(host || '').split('.');
    if (parts.length !== 4) return null;
    const nums = parts.map((part) => Number(part));
    if (parts.some((part) => !/^\d{1,3}$/.test(part)) || nums.some((num) => !Number.isInteger(num) || num < 0 || num > 255)) return null;
    return nums;
  }

  function ipv4FromMapped(host) {
    const mapped = String(host || '').toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? parseIpv4(mapped[1]) : null;
  }

  function isBlockedIpv4(nums) {
    const [a, b] = nums;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  function expandIpv6(host) {
    const raw = String(host || '').toLowerCase();
    if (!raw.includes(':')) return null;
    const [left, right] = raw.split('::');
    const head = left ? left.split(':') : [];
    const tail = right ? right.split(':') : [];
    if (raw.includes('::')) {
      const fill = 8 - head.length - tail.length;
      if (fill < 0) return null;
      return [...head, ...Array(fill).fill('0'), ...tail];
    }
    return raw.split(':').length === 8 ? raw.split(':') : null;
  }

  function isBlockedIpv6(host) {
    const mapped = ipv4FromMapped(host);
    if (mapped) return isBlockedIpv4(mapped);
    const parts = expandIpv6(host);
    if (!parts) return false;
    const first = parseInt(parts[0] || '0', 16);
    if (parts.every((part) => parseInt(part || '0', 16) === 0)) return true;
    if (parts.slice(0, 7).every((part) => parseInt(part || '0', 16) === 0) && parseInt(parts[7] || '0', 16) === 1) return true;
    if ((first & 0xffc0) === 0xfe80) return true;
    if ((first & 0xfe00) === 0xfc00) return true;
    return false;
  }

  function hostnameOf(value) {
    return String(value || '').replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  }

  function isBlockedImageHost(hostname) {
    const host = hostnameOf(hostname);
    if (!host) return true;
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan')) return true;
    const ipv4 = parseIpv4(host);
    if (ipv4) return isBlockedIpv4(ipv4);
    if (host.includes(':')) return isBlockedIpv6(host);
    return false;
  }

  function isBlockedImageUrl(target) {
    try {
      const url = target instanceof URL ? target : new URL(String(target));
      if (!['http:', 'https:'].includes(url.protocol)) return true;
      if (url.username || url.password) return true;
      return isBlockedImageHost(url.hostname);
    } catch {
      return true;
    }
  }

  function sniffImageType(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    if (data.length >= 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return 'image/png';
    if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
    if (data.length >= 6 && data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x38 && (data[4] === 0x37 || data[4] === 0x39) && data[5] === 0x61) return 'image/gif';
    if (data.length >= 12 && data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46 && data[8] === 0x57 && data[9] === 0x45 && data[10] === 0x42 && data[11] === 0x50) return 'image/webp';
    if (data.length >= 2 && data[0] === 0x42 && data[1] === 0x4d) return 'image/bmp';
    return '';
  }

  function resolveImageType(contentType, bytes) {
    const declared = allowedImageType(contentType);
    const sniffed = sniffImageType(bytes);
    if (declared && sniffed && declared === sniffed) return declared;
    if (!declared && sniffed) return sniffed;
    return '';
  }

  function imageProxyHeaders(contentType) {
    return {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    };
  }

  return {
    ALLOWED_IMAGE_TYPES,
    allowedImageType,
    imageProxyHeaders,
    isBlockedImageHost,
    isBlockedImageUrl,
    resolveImageType,
    sniffImageType,
  };
});
