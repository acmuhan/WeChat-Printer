import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card.jsx';
import { Input } from './ui/input.jsx';
import { Label } from './ui/label.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select.jsx';
import { Textarea } from './ui/textarea.jsx';
import { cn } from '../lib/utils.js';

const ADDERS = [
  { id: 'text', label: '文字', icon: Type, create: createTextItem },
  { id: 'scaledText', label: '放大文字', icon: UnfoldVertical, create: createScaledTextItem },
  { id: 'image', label: '图片', icon: ImagePlus, create: createImageItem },
  { id: 'qrcode', label: '二维码', icon: QrCode, create: createQrItem },
  { id: 'table', label: '表格', icon: Table2, create: createTableItem },
  { id: 'eol', label: '空行', icon: CornerDownLeft, create: createEolItem },
];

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

function ItemChrome({ item, index, total, onMove, onRemove, children }) {
  const labels = { text: '文字', scaledText: '放大文字', image: '图片', qrcode: '二维码', table: '表格', eol: '空行' };
  return (
    <article className="space-y-3 rounded-lg border bg-background p-4">
      <div className="flex items-center justify-between gap-3">
        <strong className="text-sm">{labels[item.type]} · {index + 1}</strong>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="上移节点"><ChevronUp /></Button>
          <Button variant="ghost" size="icon" type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label="下移节点"><ChevronDown /></Button>
          <Button variant="ghost" size="icon" type="button" onClick={() => onRemove(index)} aria-label="删除节点"><Trash2 /></Button>
        </div>
      </div>
      {children}
    </article>
  );
}

export default function ContentEditor({ items, setItems, onUnsupported, onEditImage }) {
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

  return (
    <Card>
      <CardHeader>
        <CardDescription>票面内容</CardDescription>
        <CardTitle>按顺序编排节点</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">每个条目对应 JSON 中的一个 text、content 或 icon 节点。打印机不支持的 emoji、上下标和修饰字符会被过滤。表格最多 16 列，普通文字每行最多 4 项。</p>
        <div className="flex flex-wrap gap-2">
          {ADDERS.map((adder) => {
            const Icon = adder.icon;
            return (
              <Button key={adder.id} variant="outline" size="sm" type="button" onClick={() => setItems((current) => [...current, adder.create()])}>
                <Icon />
                <span>添加{adder.label}</span>
              </Button>
            );
          })}
        </div>
        <div className="space-y-3">
          {items.length === 0 ? <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">还没有票面节点。先添加文字、图片或表格。</p> : null}
          {items.map((item, index) => (
            <ItemChrome key={item.id} item={item} index={index} total={items.length} onMove={moveItem} onRemove={(itemIndex) => setItems((current) => current.filter((_, currentIndex) => currentIndex !== itemIndex))}>
              {item.type === 'text' ? (
                <>
                  {textColumnValues(item).map((value, columnIndex) => (
                    <div className="space-y-2" key={columnIndex}>
                      <Label>文本项 {columnIndex + 1}</Label>
                      <Textarea
                        rows="2"
                        maxLength={500}
                        value={value}
                        onChange={(event) => {
                          const columns = [...textColumnValues(item)];
                          columns[columnIndex] = event.target.value;
                          onUnsupported(event.target.value);
                          updateItem(index, { columns });
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        disabled={textColumnValues(item).length <= 1}
                        onClick={() => updateItem(index, { columns: textColumnValues(item).filter((_, currentIndex) => currentIndex !== columnIndex) })}
                      >
                        删除此项
                      </Button>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-muted-foreground">每行最多 4 项，普通文字固定左对齐。</span>
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      disabled={textColumnValues(item).length >= MAX_TEXT_COLUMNS}
                      onClick={() => updateItem(index, { columns: [...textColumnValues(item), ''] })}
                    >
                      <Plus />添加文本项
                    </Button>
                  </div>
                </>
              ) : null}

              {item.type === 'scaledText' ? (
                <>
                  <div className="space-y-2">
                    <Label>放大文字</Label>
                    <Textarea rows="2" maxLength={500} value={item.text} onChange={(event) => { onUnsupported(event.target.value); updateItem(index, { text: event.target.value }); }} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-2">
                      <Label>对齐</Label>
                      <Select value={String(item.alignment ?? 1)} onValueChange={(value) => updateItem(index, { alignment: Number(value) })}>
                        <SelectTrigger aria-label="放大文字对齐"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">左</SelectItem>
                          <SelectItem value="1">中</SelectItem>
                          <SelectItem value="2">右</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>纵向倍率</Label>
                      <Select value={String(item.height ?? 0)} onValueChange={(value) => updateItem(index, { height: Number(value) })}>
                        <SelectTrigger aria-label="纵向倍率"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">普通</SelectItem>
                          <SelectItem value="1">放大 1</SelectItem>
                          <SelectItem value="2">放大 2</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>横向倍率</Label>
                      <Select value={String(item.width ?? 0)} onValueChange={(value) => updateItem(index, { width: Number(value) })}>
                        <SelectTrigger aria-label="横向倍率"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">普通 · 32 字</SelectItem>
                          <SelectItem value="1">放大 1 · 16 字</SelectItem>
                          <SelectItem value="2">放大 2 · 10 字</SelectItem>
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
                      <Label>图片 URL</Label>
                      <Input type="url" value={item.url} placeholder="https://example.com/image.png" onChange={(event) => updateItem(index, { url: event.target.value, processedDataUrl: '', sourceDataUrl: '', uploadedUrl: '' })} />
                    </div>
                    <Button variant="secondary" type="button" onClick={() => onEditImage(item, index)}>
                      {item.processedDataUrl ? '重新裁剪' : item.url ? '调整效果' : '上传图片'}
                    </Button>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm">对齐</span>
                    <AlignGroup value={item.alignment} onChange={(alignment) => updateItem(index, { alignment })} label={`图片 ${index + 1} 对齐`} />
                  </div>
                  <p className="text-sm text-muted-foreground">{item.processedDataUrl ? '已完成 1:1 裁剪与 Floyd-Steinberg 二值化，打印前会自动上传图床。输出固定 280×280。' : '可填写图片 URL，或上传本地图片后裁剪。'}</p>
                </>
              ) : null}

              {item.type === 'qrcode' ? (
                <>
                  <div className="space-y-2">
                    <Label>二维码内容</Label>
                    <Textarea rows="2" maxLength={1000} value={item.value} onChange={(event) => { onUnsupported(event.target.value); updateItem(index, { value: event.target.value }); }} />
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm">对齐</span>
                    <AlignGroup value={item.alignment} onChange={(alignment) => updateItem(index, { alignment })} label={`二维码 ${index + 1} 对齐`} />
                  </div>
                  <p className="text-sm text-muted-foreground">二维码尺寸由设备固定，内容写入 icon.value。</p>
                </>
              ) : null}

              {item.type === 'table' ? (
                <>
                  <p className="text-sm text-muted-foreground">列设置 · {item.columns.length} / {MAX_TABLE_COLUMNS} 列。不支持合并单元格。</p>
                  <div className="overflow-x-auto">
                    <div className="mb-3 flex gap-3">
                      {item.columns.map((column, columnIndex) => (
                        <div className="min-w-40 space-y-2" key={columnIndex}>
                          <Label>第 {columnIndex + 1} 列宽度</Label>
                          <Input
                            type="number"
                            min="0"
                            value={column.width ?? ''}
                            placeholder="自动"
                            onChange={(event) => {
                              const columns = item.columns.map((current, currentIndex) => currentIndex === columnIndex ? { ...current, width: event.target.value === '' ? null : event.target.value } : current);
                              updateItem(index, { columns });
                            }}
                          />
                          <AlignGroup
                            value={column.alignment}
                            onChange={(alignment) => updateItem(index, { columns: item.columns.map((current, currentIndex) => currentIndex === columnIndex ? { ...current, alignment } : current) })}
                            label={`表格第 ${columnIndex + 1} 列对齐`}
                          />
                        </div>
                      ))}
                    </div>
                    {item.rows.map((row, rowIndex) => (
                      <div className="mb-2 flex items-center gap-2" key={rowIndex}>
                        <span className="w-12 shrink-0 text-xs text-muted-foreground">行 {rowIndex + 1}</span>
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
                      <Label>纵向倍率</Label>
                      <Select value={String(item.height ?? 0)} onValueChange={(value) => updateItem(index, { height: Number(value) })}>
                        <SelectTrigger aria-label="表格纵向倍率"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">普通</SelectItem>
                          <SelectItem value="1">放大 1</SelectItem>
                          <SelectItem value="2">放大 2</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>横向倍率</Label>
                      <Select value={String(item.width ?? 0)} onValueChange={(value) => updateItem(index, { width: Number(value) })}>
                        <SelectTrigger aria-label="表格横向倍率"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">普通 · 32 字</SelectItem>
                          <SelectItem value="1">放大 1 · 16 字</SelectItem>
                          <SelectItem value="2">放大 2 · 10 字</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" type="button" disabled={item.columns.length >= MAX_TABLE_COLUMNS} onClick={() => updateItem(index, { columns: [...item.columns, { width: 15, alignment: 1 }], rows: item.rows.map((row) => [...row, '']) })}>添加列</Button>
                    <Button variant="outline" size="sm" type="button" disabled={item.columns.length <= 1} onClick={() => updateItem(index, { columns: item.columns.slice(0, -1), rows: item.rows.map((row) => row.slice(0, -1)) })}>删除末列</Button>
                    <Button variant="outline" size="sm" type="button" onClick={() => updateItem(index, { rows: [...item.rows, item.columns.map(() => '')] })}>添加行</Button>
                  </div>
                </>
              ) : null}

              {item.type === 'eol' ? <p className="text-sm text-muted-foreground">打印一行空白，不会把 __EOL__ 显示为文字。</p> : null}
            </ItemChrome>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
