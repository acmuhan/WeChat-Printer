import { accountTypeForPayload, printableText } from './compat.js';
import { clamp } from './ids.js';
import { tableColumnWidth, textColumnValues } from './textLayout.js';

export function buildPayload(device, contentItems) {
  const root = [];
  contentItems.forEach((item) => {
    const alignment = Number.isInteger(item.alignment) ? item.alignment : 1;
    if (item.type === 'image' && item.url.trim()) {
      root.push({ icon: { value: item.url.trim(), style: { justification: alignment }, type: 3 } });
    }
    if (item.type === 'qrcode' && printableText(item.value).trim()) {
      root.push({ icon: { value: printableText(item.value).trim(), style: { justification: alignment }, type: 1 } });
    }
    if (item.type === 'text') {
      const columns = textColumnValues(item).map((value) => printableText(value));
      if (columns.some((value) => value.trim())) {
        root.push({ text: { column: columns.map((value) => ({ value })), column_align: columns.map(() => ({})) } });
      }
    }
    if (item.type === 'eol') root.push({ text: { column: [{ value: '__EOL__' }], column_align: [{}] } });
    const scaledText = printableText(item.text);
    if (item.type === 'scaledText' && scaledText.trim()) {
      root.push({
        content: {
          column_align: [{ column_width: 32, style: { justification: alignment } }],
          lines: { linelist: [{ column: [scaledText] }] },
          maxcolumn: 1,
          style: { height: clamp(Number(item.height) || 0, 0, 2), width: clamp(Number(item.width) || 0, 0, 2), justification: alignment },
        },
      });
    }
    if (item.type === 'table') {
      item.rows.forEach((row) => {
        const printableRow = row.map((value) => printableText(value));
        if (!printableRow.some((value) => value.trim())) return;
        root.push({
          content: {
            column_align: item.columns.map((column) => {
              const columnWidth = tableColumnWidth(column);
              return {
                ...(columnWidth === null ? {} : { column_width: columnWidth }),
                style: { justification: Number.isInteger(column.alignment) ? column.alignment : 1 },
              };
            }),
            lines: { linelist: [{ column: item.columns.map((_, columnIndex) => printableRow[columnIndex] || '') }] },
            maxcolumn: item.columns.length,
            style: { height: clamp(Number(item.height) || 0, 0, 2), justification: 1, width: clamp(Number(item.width) || 0, 0, 2) },
          },
        });
      });
    }
  });
  return {
    device_sn: device.sn.trim(),
    ad_content: { user_define_template: { root } },
    account_type: accountTypeForPayload(device.accountType),
    sid: device.sid.trim(),
  };
}

export function generatedJson(device, contentItems) {
  return JSON.stringify(buildPayload(device, contentItems), null, 2);
}

export function validateDeveloperJson(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return { ok: false, message: 'JSON 不能为空' };
  try {
    const value = JSON.parse(trimmed);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, message: 'JSON 根节点必须是对象' };
    }
    return { ok: true, value, message: '' };
  } catch (error) {
    return { ok: false, message: `JSON 格式错误：${error.message}` };
  }
}

export function payloadRoot(payload) {
  const root = payload?.ad_content?.user_define_template?.root;
  return Array.isArray(root) ? root : [];
}

export function developerPreviewIssue(payload) {
  const root = payloadRoot(payload);
  for (const node of root) {
    if (node?.text && !Array.isArray(node.text.column)) return 'text.column 必须是数组。';
    if (!node?.content) continue;
    if (node.content.column_align != null && !Array.isArray(node.content.column_align)) return 'content.column_align 必须是数组。';
    if (node.content.lines?.linelist != null && !Array.isArray(node.content.lines.linelist)) return 'content.lines.linelist 必须是数组。';
    const linelist = Array.isArray(node.content.lines?.linelist) ? node.content.lines.linelist : [];
    if (linelist.some((line) => line?.column != null && !Array.isArray(line.column))) return '表格行的 column 必须是数组。';
  }
  return '';
}
