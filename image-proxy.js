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

  function parseNumericToken(token) {
    const text = String(token || '').trim().toLowerCase();
    if (!text || /[.+-]/.test(text)) return null;
    if (/^0x[0-9a-f]+$/.test(text)) {
      const value = Number.parseInt(text.slice(2), 16);
      return Number.isSafeInteger(value) ? value : null;
    }
    if (text.length > 1 && /^0[0-7]+$/.test(text)) {
      const value = Number.parseInt(text, 8);
      return Number.isSafeInteger(value) ? value : null;
    }
    if (/^\d+$/.test(text)) {
      const value = Number(text);
      return Number.isSafeInteger(value) ? value : null;
    }
    return null;
  }

  function octetsFromInt(value) {
    const address = value >>> 0;
    return [(address >>> 24) & 255, (address >>> 16) & 255, (address >>> 8) & 255, address & 255];
  }

  function parseIpv4(host) {
    const text = String(host || '').trim().toLowerCase();
    if (!text || text.includes(':') || !/^(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+)){0,3}$/.test(text)) return null;
    const parts = text.split('.').map(parseNumericToken);
    if (parts.some((part) => part == null || part < 0)) return null;
    let value = null;
    if (parts.length === 1 && parts[0] <= 0xffffffff) value = parts[0];
    if (parts.length === 2 && parts[0] <= 0xff && parts[1] <= 0xffffff) value = parts[0] * 0x1000000 + parts[1];
    if (parts.length === 3 && parts[0] <= 0xff && parts[1] <= 0xff && parts[2] <= 0xffff) value = parts[0] * 0x1000000 + parts[1] * 0x10000 + parts[2];
    if (parts.length === 4 && parts.every((part) => part <= 0xff)) value = parts[0] * 0x1000000 + parts[1] * 0x10000 + parts[2] * 0x100 + parts[3];
    if (value == null || value > 0xffffffff) return null;
    return octetsFromInt(value);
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
    let raw = String(host || '').toLowerCase();
    const embedded = raw.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
    if (embedded) {
      const octets = parseIpv4(embedded[2]);
      if (!octets) return null;
      const high = ((octets[0] << 8) | octets[1]).toString(16);
      const low = ((octets[2] << 8) | octets[3]).toString(16);
      raw = `${embedded[1]}${high}:${low}`;
    }
    if (!raw.includes(':') || raw.includes(':::')) return null;
    const halves = raw.split('::');
    if (halves.length > 2) return null;
    const head = halves[0] ? halves[0].split(':') : [];
    const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
    if (halves.length === 2) {
      const fill = 8 - head.length - tail.length;
      if (fill < 0) return null;
      return [...head, ...Array(fill).fill('0'), ...tail].map((part) => Number.parseInt(part || '0', 16));
    }
    if (head.length !== 8) return null;
    return head.map((part) => Number.parseInt(part || '0', 16));
  }

  function ipv4FromIpv6(words) {
    if (!words || words.length !== 8 || words.some((word) => !Number.isInteger(word) || word < 0 || word > 0xffff)) return null;
    const mapped = words.slice(0, 5).every((word) => word === 0) && words[5] === 0xffff;
    const compatible = words.slice(0, 6).every((word) => word === 0) && (words[6] !== 0 || words[7] !== 0);
    if (!mapped && !compatible) return null;
    return [(words[6] >> 8) & 255, words[6] & 255, (words[7] >> 8) & 255, words[7] & 255];
  }

  function isBlockedIpv6(host) {
    const words = expandIpv6(host);
    if (!words || words.some((word) => !Number.isInteger(word) || word < 0 || word > 0xffff)) return false;
    const embedded = ipv4FromIpv6(words);
    if (embedded) return isBlockedIpv4(embedded);
    const first = words[0];
    if (words.every((word) => word === 0)) return true;
    if (words.slice(0, 7).every((word) => word === 0) && words[7] === 1) return true;
    if ((first & 0xffc0) === 0xfe80) return true;
    if ((first & 0xfe00) === 0xfc00) return true;
    if ((first & 0xff00) === 0xff00) return true;
    return false;
  }

  function hostnameOf(value) {
    return String(value || '').trim().replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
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
