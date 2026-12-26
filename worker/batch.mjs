import printerText from '../printable-text.js';

const printableText = printerText.printableText;

export const MERGE_WINDOW_MS = 500;

export function reserveUserTask(userTasks, userId, maxPerMinute, alreadyQueued, now = Date.now()) {
  const next = { ...(userTasks || {}) };
  if (!maxPerMinute || alreadyQueued) return { allowed: true, userTasks: next };
  const recent = (next[userId] || []).filter((stamp) => now - stamp < 60_000);
  if (recent.length >= maxPerMinute) {
    next[userId] = recent;
    return { allowed: false, userTasks: next };
  }
  next[userId] = [...recent, now];
  return { allowed: true, userTasks: next };
}

export function captionNodes(caption) {
  const printable = printableText(caption).trim();
  if (!printable) return [];
  return [{ text: { column: [{ value: printable }] } }];
}

export function textTaskNodes(sender, text) {
  const printable = printableText(text).trim();
  return {
    printable,
    nodes: [
      { text: { column: [{ value: `${sender}：`, style: { bold: 1 } }] } },
      { text: { column: [{ value: printable }] } },
    ],
    continuationNodes: [{ text: { column: [{ value: printable }] } }],
  };
}

export function photoTaskNodes(sender, directUrl, caption) {
  const imageNode = { icon: { value: directUrl, style: { justification: 1 }, type: 3 } };
  const captions = captionNodes(caption);
  return {
    nodes: [
      { text: { column: [{ value: `${sender}：`, style: { bold: 1 } }] } },
      imageNode,
      ...captions,
    ],
    continuationNodes: [imageNode, ...captions],
  };
}
