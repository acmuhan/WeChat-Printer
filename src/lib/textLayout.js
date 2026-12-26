import { printableText } from './compat.js';
import { TEXT_LINE_CAPACITY, UINT32_MAX } from './constants.js';
import { clamp } from './ids.js';

export function characterWidth(character) {
  const codePoint = character.codePointAt(0);
  if (codePoint > 0xff || /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff01-\uff60\uffe0-\uffe6]/u.test(character)) return 2;
  if (character === '8') return 1.45;
  if (/[MWmw@#%&]/.test(character)) return 1.4;
  if (/[1\s.,:;!'`|iIl\[\]()]/.test(character)) return 1;
  return 1;
}

export function splitTextIntoLines(text, capacity = TEXT_LINE_CAPACITY) {
  const lines = [];
  printableText(text).replace(/\r\n/g, '\n').split('\n').forEach((paragraph) => {
    let line = '';
    let width = 0;
    for (const character of Array.from(paragraph)) {
      const nextWidth = characterWidth(character);
      if (line && width + nextWidth > capacity) {
        lines.push(line);
        line = '';
        width = 0;
      }
      line += character;
      width += nextWidth;
    }
    if (line || !paragraph) lines.push(line);
  });
  return lines.length ? lines : [''];
}

export function columnWidthValue(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return clamp(Math.trunc(number), 0, UINT32_MAX);
}

export function tableColumnWidth(column) {
  return column.width === null || column.width === undefined || column.width === '' ? null : columnWidthValue(column.width);
}

export function totalTextCapacity(widthLevel = 0) {
  return [32, 16, 10][clamp(Number(widthLevel) || 0, 0, 2)];
}

export function tableColumnLayout(columns, widthLevel = 0) {
  const capacity = totalTextCapacity(widthLevel);
  const weights = columns.map((column) => Math.max(0, tableColumnWidth(column) ?? 0));
  const positiveTotal = weights.reduce((sum, value) => sum + value, 0);
  const zeroCount = weights.filter((value) => value === 0).length;
  if (!positiveTotal) return weights.map(() => capacity / Math.max(1, weights.length));
  if (!zeroCount) return weights.map((value) => capacity * value / positiveTotal);
  const fixedTotal = Math.min(capacity, positiveTotal);
  const scale = positiveTotal > capacity ? fixedTotal / positiveTotal : 1;
  const remaining = Math.max(0, capacity - fixedTotal);
  const zeroShare = zeroCount ? remaining / zeroCount : 0;
  return weights.map((value) => (value > 0 ? value * scale : zeroShare));
}

export function tableColumnCapacity(columns, columnIndex, widthLevel = 0) {
  return Math.max(1, Math.floor(tableColumnLayout(columns, widthLevel)[columnIndex] || 1));
}

export function textColumnValues(item) {
  if (Array.isArray(item.columns) && item.columns.length) return item.columns;
  return [typeof item.text === 'string' ? item.text : ''];
}

export function textFlowLines(columns, widthLevel = 0) {
  const values = columns.map((value) => printableText(value));
  const capacity = totalTextCapacity(widthLevel);
  const rows = [];
  for (let offset = 0; offset < values.length; offset += 4) {
    const group = values.slice(offset, offset + 4);
    const columnCapacity = capacity / Math.max(1, group.length);
    const lines = group.map((value) => splitTextIntoLines(value, columnCapacity));
    const rowCount = Math.max(...lines.map((items) => items.length), 1);
    for (let row = 0; row < rowCount; row += 1) {
      rows.push({ columns: lines.map((items) => items[row] ?? '') });
    }
  }
  return rows;
}
