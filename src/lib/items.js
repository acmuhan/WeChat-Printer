import { createId } from './ids.js';

export function createTextItem() {
  return { id: createId(), type: 'text', columns: [''] };
}

export function createImageItem() {
  return { id: createId(), type: 'image', url: '', alignment: 1 };
}

export function createQrItem() {
  return { id: createId(), type: 'qrcode', value: '', alignment: 1 };
}

export function createTableItem() {
  return {
    id: createId(),
    type: 'table',
    columns: [{ width: 15, alignment: 0 }, { width: 15, alignment: 2 }],
    rows: [['', '']],
    height: 0,
    width: 0,
  };
}

export function createScaledTextItem() {
  return { id: createId(), type: 'scaledText', text: '', alignment: 1, height: 1, width: 1 };
}

export function createEolItem() {
  return { id: createId(), type: 'eol' };
}

export function defaultContentItems() {
  return [createTextItem()];
}
