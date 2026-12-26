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
    <div className="segmented" role="group" aria-label={label}>
      {[{ id: 0, icon: AlignLeft, title: '左对齐' }, { id: 1, icon: AlignCenter, title: '居中' }, { id: 2, icon: AlignRight, title: '右对齐' }].map((option) => {
        const Icon = option.icon;
        return (
          <button
            key={option.id}
            type="button"
            className={Number(value ?? 1) === option.id ? 'active' : ''}
            title={option.title}
            aria-pressed={Number(value ?? 1) === option.id}
            onClick={() => onChange(option.id)}
          >
            <Icon size={16} />
          </button>
        );
      })}
    </div>
  );
}

function ItemChrome({ item, index, total, onMove, onRemove, children }) {
  const labels = { text: '文字', scaledText: '放大文字', image: '图片', qrcode: '二维码', table: '表格', eol: '空行' };
  return (
    <article className="content-item">
      <div className="content-item-head">
        <strong>{labels[item.type]} · {index + 1}</strong>
        <div className="content-item-tools">
          <button className="icon-button" type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="上移节点"><ChevronUp size={16} /></button>
          <button className="icon-button" type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label="下移节点"><ChevronDown size={16} /></button>
          <button className="icon-button danger" type="button" onClick={() => onRemove(index)} aria-label="删除节点"><Trash2 size={16} /></button>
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
    <section className="panel">
      <div className="panel-heading">
        <div>
          <p className="kicker">票面内容</p>
          <h2>按顺序编排节点</h2>
        </div>
      </div>
      <p className="help">每个条目对应 JSON 中的一个 text、content 或 icon 节点。打印机不支持的 emoji、上下标和修饰字符会被过滤。表格最多 16 列，普通文字每行最多 4 项。</p>
      <div className="add-row">
        {ADDERS.map((adder) => {
          const Icon = adder.icon;
          return (
            <button key={adder.id} className="chip-button" type="button" onClick={() => setItems((current) => [...current, adder.create()])}>
              <Icon size={16} />
              <span>添加{adder.label}</span>
            </button>
          );
        })}
      </div>
      <div className="content-list">
        {items.length === 0 ? <p className="empty-state">还没有票面节点。先添加文字、图片或表格。</p> : null}
        {items.map((item, index) => (
          <ItemChrome key={item.id} item={item} index={index} total={items.length} onMove={moveItem} onRemove={(itemIndex) => setItems((current) => current.filter((_, currentIndex) => currentIndex !== itemIndex))}>
            {item.type === 'text' ? (
              <>
                {textColumnValues(item).map((value, columnIndex) => (
                  <label className="field" key={columnIndex}>
                    <span>文本项 {columnIndex + 1}</span>
                    <textarea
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
                    <button
                      className="text-button"
                      type="button"
                      disabled={textColumnValues(item).length <= 1}
                      onClick={() => updateItem(index, { columns: textColumnValues(item).filter((_, currentIndex) => currentIndex !== columnIndex) })}
                    >
                      删除此项
                    </button>
                  </label>
                ))}
                <div className="inline-actions">
                  <span className="help">每行最多 4 项，普通文字固定左对齐。</span>
                  <button
                    className="chip-button"
                    type="button"
                    disabled={textColumnValues(item).length >= MAX_TEXT_COLUMNS}
                    onClick={() => updateItem(index, { columns: [...textColumnValues(item), ''] })}
                  >
                    <Plus size={16} />添加文本项
                  </button>
                </div>
              </>
            ) : null}

            {item.type === 'scaledText' ? (
              <>
                <label className="field">
                  <span>放大文字</span>
                  <textarea rows="2" maxLength={500} value={item.text} onChange={(event) => { onUnsupported(event.target.value); updateItem(index, { text: event.target.value }); }} />
                </label>
                <div className="triple-grid">
                  <label className="field"><span>对齐</span><select value={item.alignment ?? 1} onChange={(event) => updateItem(index, { alignment: Number(event.target.value) })}><option value="0">左</option><option value="1">中</option><option value="2">右</option></select></label>
                  <label className="field"><span>纵向倍率</span><select value={item.height ?? 0} onChange={(event) => updateItem(index, { height: Number(event.target.value) })}><option value="0">普通</option><option value="1">放大 1</option><option value="2">放大 2</option></select></label>
                  <label className="field"><span>横向倍率</span><select value={item.width ?? 0} onChange={(event) => updateItem(index, { width: Number(event.target.value) })}><option value="0">普通 · 32 字</option><option value="1">放大 1 · 16 字</option><option value="2">放大 2 · 10 字</option></select></label>
                </div>
              </>
            ) : null}

            {item.type === 'image' ? (
              <>
                <div className="image-row">
                  <label className="field grow">
                    <span>图片 URL</span>
                    <input type="url" value={item.url} placeholder="https://example.com/image.png" onChange={(event) => updateItem(index, { url: event.target.value, processedDataUrl: '', sourceDataUrl: '', uploadedUrl: '' })} />
                  </label>
                  <button className="button secondary" type="button" onClick={() => onEditImage(item, index)}>
                    {item.processedDataUrl ? '重新裁剪' : item.url ? '调整效果' : '上传图片'}
                  </button>
                </div>
                <div className="inline-actions">
                  <span>对齐</span>
                  <AlignGroup value={item.alignment} onChange={(alignment) => updateItem(index, { alignment })} label={`图片 ${index + 1} 对齐`} />
                </div>
                <p className="help">{item.processedDataUrl ? '已完成 1:1 裁剪与 Floyd-Steinberg 二值化，打印前会自动上传图床。输出固定 280×280。' : '可填写图片 URL，或上传本地图片后裁剪。'}</p>
              </>
            ) : null}

            {item.type === 'qrcode' ? (
              <>
                <label className="field">
                  <span>二维码内容</span>
                  <textarea rows="2" maxLength={1000} value={item.value} onChange={(event) => { onUnsupported(event.target.value); updateItem(index, { value: event.target.value }); }} />
                </label>
                <div className="inline-actions">
                  <span>对齐</span>
                  <AlignGroup value={item.alignment} onChange={(alignment) => updateItem(index, { alignment })} label={`二维码 ${index + 1} 对齐`} />
                </div>
                <p className="help">二维码尺寸由设备固定，内容写入 icon.value。</p>
              </>
            ) : null}

            {item.type === 'table' ? (
              <>
                <p className="help">列设置 · {item.columns.length} / {MAX_TABLE_COLUMNS} 列。不支持合并单元格。</p>
                <div className="table-scroll">
                  <div className="table-columns">
                    {item.columns.map((column, columnIndex) => (
                      <div className="table-column" key={columnIndex}>
                        <label className="field">
                          <span>第 {columnIndex + 1} 列宽度</span>
                          <input
                            type="number"
                            min="0"
                            value={column.width ?? ''}
                            placeholder="自动"
                            onChange={(event) => {
                              const columns = item.columns.map((current, currentIndex) => currentIndex === columnIndex ? { ...current, width: event.target.value === '' ? null : event.target.value } : current);
                              updateItem(index, { columns });
                            }}
                          />
                        </label>
                        <AlignGroup
                          value={column.alignment}
                          onChange={(alignment) => updateItem(index, { columns: item.columns.map((current, currentIndex) => currentIndex === columnIndex ? { ...current, alignment } : current) })}
                          label={`表格第 ${columnIndex + 1} 列对齐`}
                        />
                      </div>
                    ))}
                  </div>
                  {item.rows.map((row, rowIndex) => (
                    <div className="table-row" key={rowIndex}>
                      <span>行 {rowIndex + 1}</span>
                      {item.columns.map((_, columnIndex) => (
                        <input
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
                      <button className="icon-button danger" type="button" disabled={item.rows.length <= 1} onClick={() => updateItem(index, { rows: item.rows.filter((_, currentIndex) => currentIndex !== rowIndex) })} aria-label={`删除第 ${rowIndex + 1} 行`}><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
                <div className="triple-grid">
                  <label className="field"><span>纵向倍率</span><select value={item.height ?? 0} onChange={(event) => updateItem(index, { height: Number(event.target.value) })}><option value="0">普通</option><option value="1">放大 1</option><option value="2">放大 2</option></select></label>
                  <label className="field"><span>横向倍率</span><select value={item.width ?? 0} onChange={(event) => updateItem(index, { width: Number(event.target.value) })}><option value="0">普通 · 32 字</option><option value="1">放大 1 · 16 字</option><option value="2">放大 2 · 10 字</option></select></label>
                </div>
                <div className="inline-actions">
                  <button className="chip-button" type="button" disabled={item.columns.length >= MAX_TABLE_COLUMNS} onClick={() => updateItem(index, { columns: [...item.columns, { width: 15, alignment: 1 }], rows: item.rows.map((row) => [...row, '']) })}>添加列</button>
                  <button className="chip-button" type="button" disabled={item.columns.length <= 1} onClick={() => updateItem(index, { columns: item.columns.slice(0, -1), rows: item.rows.map((row) => row.slice(0, -1)) })}>删除末列</button>
                  <button className="chip-button" type="button" onClick={() => updateItem(index, { rows: [...item.rows, item.columns.map(() => '')] })}>添加行</button>
                </div>
              </>
            ) : null}

            {item.type === 'eol' ? <p className="help">打印一行空白，不会把 __EOL__ 显示为文字。</p> : null}
          </ItemChrome>
        ))}
      </div>
    </section>
  );
}
