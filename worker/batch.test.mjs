import assert from 'node:assert/strict';
import { captionNodes, photoTaskNodes, reserveUserTask, textTaskNodes } from './batch.mjs';
import layout from '../telegram-layout.js';

const first = reserveUserTask({}, '42', 1, false, 1_000);
assert.equal(first.allowed, true);
const second = reserveUserTask(first.userTasks, '42', 1, false, 1_100);
assert.equal(second.allowed, false);
const merged = reserveUserTask(first.userTasks, '42', 1, true, 1_100);
assert.equal(merged.allowed, true);
assert.deepEqual(merged.userTasks['42'], first.userTasks['42']);

assert.deepEqual(captionNodes('  午饭  '), [{ text: { column: [{ value: '午饭' }] } }]);
assert.deepEqual(captionNodes(''), []);

const photo = photoTaskNodes('阿明', 'https://img.example/a.jpg', '加辣');
assert.equal(photo.nodes[1].icon.value, 'https://img.example/a.jpg');
assert.equal(photo.nodes[2].text.column[0].value, '加辣');
assert.equal(photo.continuationNodes[1].text.column[0].value, '加辣');

const text = textTaskNodes('阿明', '第一句');
const batch = layout.telegramPrintNodes([
  { userId: '42', kind: 'text', nodes: text.nodes, continuationNodes: text.continuationNodes },
  { userId: '42', kind: 'image', nodes: photo.nodes, continuationNodes: photo.continuationNodes },
], [{ text: { column: [{ value: '-----------' }] } }]);
assert.equal(batch[0].text.column[0].value, '阿明：');
assert.equal(batch.at(-1).text.column[0].value, '加辣');
assert.equal(batch.some((node) => node.icon?.type === 3), true);

console.log('worker batch tests passed');
