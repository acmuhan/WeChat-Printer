import { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  GripVertical,
  ImagePlus,
  Plus,
  QrCode,
  Table2,
  Trash2,
  Type,
  UnfoldVertical,
} from 'lucide-react';
import { MAX_TABLE_COLUMNS, MAX_TEXT_COLUMNS } from '../lib/constants.js';
import {
  createEolItem,
  createImageItem,
  createQrItem,
  createScaledTextItem,
  createTableItem,
  createTextItem,
} from '../lib/items.js';
import { textColumnValues } from '../lib/textLayout.js';
import { Button } from './ui/button.jsx';
import { Input } from './ui/input.jsx';
import { Label } from './ui/label.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select.jsx';
import { Textarea } from './ui/textarea.jsx';
import { cn } from '../lib/utils.js';

const ADDERS = [
  { id: 'text', label: '文字', icon: Type, create: createTextItem },
  { id: 'scaledText', label: '大字', icon: UnfoldVertical, create: createScaledTextItem },
  { id: 'eol', label: '空行', icon: CornerDownLeft, create: createEolItem },
  { id: 'image', label: '图片', icon: ImagePlus, create: createImageItem },
  { id: 'qrcode', label: '二维码', icon: QrCode, create: createQrItem },
  { id: 'table', label: '表格', icon: Table2, create: createTableItem },
];

const LABELS = { text: '文字', scaledText: '大字', image: '图片', qrcode: '二维码', table: '表格', eol: '空行' };

function AlignGroup({ value, onChange, label }) {
  return (
    <div className="inline-flex rounded-md border p-0.5" role="group" aria-label={label}>
      {[{ id: 0, icon: AlignLeft, title: '左对齐' }, { id: 1, icon: AlignCenter, title: '居中' }, { id: 2, icon: AlignRight, title: '右对齐' }].map((option) => {
        const Icon = option.icon;
        return (
          <button
            key={option.id}
            type="button"
            className={cn('grid h-8 w-8 place-items-center rounded-sm text-muted-foreground', Number(value ?? 1) === option.id && 'bg-accent text-foreground')}
            title={option.title}
            aria-pressed={Number(value ?? 1) === option.id}
            onClick={() => onChange(option.id)}
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
}

function ItemChrome({ item, index, total, onMove, onRemove, onDragStart, onDrop, children }) {
  return (
    <article
      className="space-y-3 border-b py-4 last:border-b-0"
      onDragOver={(event) => event.preventDefault()}
      onDrop={() => onDrop(index)}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="grid h-8 w-8 cursor-grab place-items-center text-muted-foreground"
            draggable
            aria-label="拖动排序"
            onDragStart={() => onDragStart(index)}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <strong className="text-sm font-medium">{LABELS[item.type]}</strong>
        </div>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="上移"><ChevronUp /></Button>
          <Button variant="ghost" size="icon" type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label="下移"><ChevronDown /></Button>
          <Button variant="ghost" size="icon" type="button" onClick={() => onRemove(index)} aria-label="删除"><Trash2 /></Button>
        </div>
      </div>
      {children}
    </article>
  );
}

export default function ContentEditor({ items, setItems, onUnsupported, onEditImage }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);

  function updateItem(index, patch) {
    setItems((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  function moveItem(index, delta) {
    setItems((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function dropItem(target) {
    if (dragIndex == null || dragIndex === target) return;
    setItems((current) => {
      const next = [...current];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setDragIndex(null);
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium">内容</h2>
        <div className="relative">
          <Button variant="outline" size="sm" type="button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen} aria-haspopup="menu">
            <Plus />添加
          </Button>
          {menuOpen ? (
            <div className="absolute right-0 z-20 mt-1 w-36 rounded-md border bg-popover p-1 shadow-md" role="menu">
              {ADDERS.map((adder) => {
                const Icon = adder.icon;
                return (
                  <button
                    key={adder.id}
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-2 text-left text-sm hover:bg-accent"
                    onClick={() => {
                      setItems((current) => [...current, adder.create()]);
                      setMenuOpen(false);
                    }}
                  >
                    <Icon className="h-4 w-4" />
                    {adder.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
      {items.length === 0 ? <p className="py-8 text-sm text-muted-foreground">还没有内容</p> : null}
      {items.map((item, index) => (
        <ItemChrome
          key={item.id}
          item={item}
          index={index}
          total={items.length}
          onMove={moveItem}
          onRemove={(itemIndex) => setItems((current) => current.filter((_, currentIndex) => currentIndex !== itemIndex))}
          onDragStart={setDragIndex}
          onDrop={dropItem}
        >
          {item.type === 'text' ? (
            <>
              {textColumnValues(item).map((value, columnIndex) => (
                <div className="space-y-2" key={columnIndex}>
                  {textColumnValues(item).length > 1 ? <Label>第 {columnIndex + 1} 列</Label> : null}
                  <Textarea
                    rows="2"
                    maxLength={500}
                    value={value}
                    placeholder="输入文字"
                    onChange={(event) => {
                      const columns = [...textColumnValues(item)];
                      columns[columnIndex] = event.target.value;
                      onUnsupported(event.target.value);
                      updateItem(index, { columns });
                    }}
                  />
                  {textColumnValues(item).length > 1 ? (
                    <Button variant="ghost" size="sm" type="button" onClick={() => updateItem(index, { columns: textColumnValues(item).filter((_, currentIndex) => currentIndex !== columnIndex) })}>
                      删除此列
                    </Button>
                  ) : null}
                </div>
              ))}
              {textColumnValues(item).length < MAX_TEXT_COLUMNS ? (
                <Button variant="ghost" size="sm" type="button" onClick={() => updateItem(index, { columns: [...textColumnValues(item), ''] })}>
                  <Plus />加一列
                </Button>
              ) : null}
            </>
          ) : null}

          {item.type === 'scaledText' ? (
            <>
              <Textarea rows="2" maxLength={500} value={item.text} placeholder="输入大字" onChange={(event) => { onUnsupported(event.target.value); updateItem(index, { text: event.target.value }); }} />
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>对齐</Label>
                  <Select value={String(item.alignment ?? 1)} onValueChange={(value) => updateItem(index, { alignment: Number(value) })}>
                    <SelectTrigger aria-label="对齐"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">左</SelectItem>
                      <SelectItem value="1">中</SelectItem>
                      <SelectItem value="2">右</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>高度</Label>
                  <Select value={String(item.height ?? 0)} onValueChange={(value) => updateItem(index, { height: Number(value) })}>
                    <SelectTrigger aria-label="高度"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">普通</SelectItem>
                      <SelectItem value="1">较高</SelectItem>
                      <SelectItem value="2">最高</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>宽度</Label>
                  <Select value={String(item.width ?? 0)} onValueChange={(value) => updateItem(index, { width: Number(value) })}>
                    <SelectTrigger aria-label="宽度"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">普通</SelectItem>
                      <SelectItem value="1">较宽</SelectItem>
                      <SelectItem value="2">最宽</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </>
          ) : null}

          {item.type === 'image' ? (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1 space-y-2">
                  <Label>图片地址</Label>
                  <Input type="url" value={item.url} placeholder="https://" onChange={(event) => updateItem(index, { url: event.target.value, processedDataUrl: '', sourceDataUrl: '', uploadedUrl: '' })} />
                </div>
                <Button variant="secondary" type="button" onClick={() => onEditImage(item, index)}>
                  {item.processedDataUrl ? '重新裁剪' : item.url ? '调整' : '上传'}
                </Button>
              </div>
              <AlignGroup value={item.alignment} onChange={(alignment) => updateItem(index, { alignment })} label={`图片 ${index + 1} 对齐`} />
            </>
          ) : null}

          {item.type === 'qrcode' ? (
            <>
              <Textarea rows="2" maxLength={1000} value={item.value} placeholder="链接或文字" onChange={(event) => { onUnsupported(event.target.value); updateItem(index, { value: event.target.value }); }} />
              <AlignGroup value={item.alignment} onChange={(alignment) => updateItem(index, { alignment })} label={`二维码 ${index + 1} 对齐`} />
            </>
          ) : null}

          {item.type === 'table' ? (
            <>
              <div className="overflow-x-auto">
                <div className="mb-3 flex gap-3">
                  {item.columns.map((column, columnIndex) => (
                    <div className="min-w-32 space-y-2" key={columnIndex}>
                      <Label>列 {columnIndex + 1}</Label>
                      <Input
                        type="number"
                        min="0"
                        value={column.width ?? ''}
                        placeholder="自动"
                        title="列宽，留空为自动"
                        onChange={(event) => {
                          const columns = item.columns.map((current, currentIndex) => currentIndex === columnIndex ? { ...current, width: event.target.value === '' ? null : event.target.value } : current);
                          updateItem(index, { columns });
                        }}
                      />
                      <AlignGroup
                        value={column.alignment}
                        onChange={(alignment) => updateItem(index, { columns: item.columns.map((current, currentIndex) => currentIndex === columnIndex ? { ...current, alignment } : current) })}
                        label={`第 ${columnIndex + 1} 列对齐`}
                      />
                    </div>
                  ))}
                </div>
                {item.rows.map((row, rowIndex) => (
                  <div className="mb-2 flex items-center gap-2" key={rowIndex}>
                    {item.columns.map((_, columnIndex) => (
                      <Input
                        key={columnIndex}
                        value={row[columnIndex] || ''}
                        maxLength={500}
                        aria-label={`第 ${rowIndex + 1} 行第 ${columnIndex + 1} 列`}
                        onChange={(event) => {
                          onUnsupported(event.target.value);
                          const rows = item.rows.map((current, currentIndex) => currentIndex === rowIndex ? current.map((cell, cellIndex) => cellIndex === columnIndex ? event.target.value : cell) : current);
                          updateItem(index, { rows });
                        }}
                      />
                    ))}
                    <Button variant="ghost" size="icon" type="button" disabled={item.rows.length <= 1} onClick={() => updateItem(index, { rows: item.rows.filter((_, currentIndex) => currentIndex !== rowIndex) })} aria-label={`删除第 ${rowIndex + 1} 行`}><Trash2 /></Button>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>高度</Label>
                  <Select value={String(item.height ?? 0)} onValueChange={(value) => updateItem(index, { height: Number(value) })}>
                    <SelectTrigger aria-label="表格高度"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">普通</SelectItem>
                      <SelectItem value="1">较高</SelectItem>
                      <SelectItem value="2">最高</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>宽度</Label>
                  <Select value={String(item.width ?? 0)} onValueChange={(value) => updateItem(index, { width: Number(value) })}>
                    <SelectTrigger aria-label="表格宽度"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">普通</SelectItem>
                      <SelectItem value="1">较宽</SelectItem>
                      <SelectItem value="2">最宽</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" type="button" disabled={item.columns.length >= MAX_TABLE_COLUMNS} onClick={() => updateItem(index, { columns: [...item.columns, { width: 15, alignment: 1 }], rows: item.rows.map((row) => [...row, '']) })}>加列</Button>
                <Button variant="outline" size="sm" type="button" disabled={item.columns.length <= 1} onClick={() => updateItem(index, { columns: item.columns.slice(0, -1), rows: item.rows.map((row) => row.slice(0, -1)) })}>删末列</Button>
                <Button variant="outline" size="sm" type="button" onClick={() => updateItem(index, { rows: [...item.rows, item.columns.map(() => '')] })}>加行</Button>
              </div>
            </>
          ) : null}
        </ItemChrome>
      ))}
    </section>
  );
}
