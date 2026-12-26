(function definePrintResponse(root, factory) {
  const response = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = response;
  if (root) root.PrinterResponse = response;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  function isSidExpired(response) {
    const messages = typeof response === 'string'
      ? [response]
      : [response?.msg, response?.errmsg, response?.error];
    return messages.some((message) => typeof message === 'string' && message.includes('session_key失效'));
  }

  function printApiResult(statusCode, bodyText) {
    const status = Number(statusCode) || 0;
    const text = typeof bodyText === 'string' ? bodyText : '';
    if (status < 200 || status >= 300) {
      return { ok: false, error: `打印接口 HTTP ${status || 502}`, replyError: '' };
    }
    try {
      const response = text ? JSON.parse(text) : {};
      const replyError = typeof response.msg === 'string' ? response.msg.trim() : '';
      if (isSidExpired(response) || isSidExpired(text)) {
        return { ok: false, error: 'SID 已失效，请重新填写。', replyError: '' };
      }
      if (response.errcode) {
        return { ok: false, error: replyError || `打印接口错误码 ${response.errcode}`, replyError };
      }
      return { ok: true, error: '', replyError: '' };
    } catch (parseError) {
      if (isSidExpired(text)) return { ok: false, error: 'SID 已失效，请重新填写。', replyError: '' };
      return { ok: false, error: parseError.message || '打印接口返回无法解析', replyError: '' };
    }
  }

  return { isSidExpired, printApiResult };
});
