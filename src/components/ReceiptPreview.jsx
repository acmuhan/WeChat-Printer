import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { printableText } from '../lib/compat.js';
import { drawBinaryPreview, processRemoteImage } from '../lib/imageProcess.js';
import { payloadRoot } from '../lib/payload.js';
import {
  splitTextIntoLines,
  tableColumnCapacity,
  tableColumnLayout,
  textColumnValues,
  textFlowLines,
  totalTextCapacity,
} from '../lib/textLayout.js';

const previewCache = new Map();

function BinaryImage({ item }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    let cancelled = false;
    async function draw() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      try {
        if (item.processedDataUrl) {
          const bitmap = await createImageBitmap(await (await fetch(item.processedDataUrl)).blob());
          if (cancelled) { bitmap.close(); return; }
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          canvas.getContext('2d').drawImage(bitmap, 0, 0);
          bitmap.close();
          return;
        }
        const imageUrl = (item.url || '').trim();
        if (!imageUrl) {
          canvas.width = 0;
          canvas.height = 0;
          return;
        }
        const cached = previewCache.get(imageUrl);
        if (cached) {
          drawBinaryPreview(cached, canvas);
          return;
        }
        const source = await processRemoteImage(imageUrl);
        if (cancelled) return;
        previewCache.set(imageUrl, source);
        drawBinaryPreview(source, canvas);
      } catch {
        if (cancelled || !canvasRef.current) return;
        const failed = canvasRef.current;
        const context = failed.getContext('2d');
        failed.width = 220;
        failed.height = 158;
        context.fillStyle = '#fff';
        context.fillRect(0, 0, failed.width, failed.height);
        context.fillStyle = '#5b6b7c';
        context.font = '14px sans-serif';
        context.textAlign = 'center';
        context.fillText('图片暂时无法加载', failed.width / 2, failed.height / 2);
      }
    }
    draw();
    return () => { cancelled = true; };
  }, [item.processedDataUrl, item.url]);
  return <canvas ref={canvasRef} role="img" aria-label="小票图片二值化预览" />;
}

function QrPreview({ value }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let cancelled = false;
    if (!value) { setSrc(''); return undefined; }
    QRCode.toDataURL(value, { width: 132, margin: 0, color: { dark: '#000000', light: '#ffffff' }, errorCorrectionLevel: 'M' })
      .then((url) => { if (!cancelled) setSrc(url); })
      .catch(() => { if (!cancelled) setSrc(''); });
    return () => { cancelled = true; };
  }, [value]);
  if (!value) return <span className="receipt-qr-empty">请输入二维码内容</span>;
  if (!src) return <span className="receipt-qr-empty">二维码预览不可用</span>;
  return <img src={src} alt="二维码预览" width="132" height="132" />;
}

function TextBlock({ item }) {
  const columns = textColumnValues(item);
  if (!columns.some((value) => printableText(value).trim())) return null;
  return (
    <div className="receipt-text align-0">
      {textFlowLines(columns).map((row, rowIndex) => (
        <div className="receipt-text-flow-row" key={rowIndex}>
          {row.columns.map((value, columnIndex) => (
            <span className="receipt-text-flow-cell" key={columnIndex}>{value || '\u00a0'}</span>
          ))}
        </div>
      ))}
    </div>
  );
}

function ScaledTextBlock({ text, alignment = 1, height = 0, width = 0 }) {
  const printable = printableText(text);
  if (!printable) return null;
  return (
    <div
      className={`receipt-text scaled-receipt-text align-${alignment} font-height-${Number(height) || 0} font-width-${Number(width) || 0}`}
      style={{ textAlign: alignment === 0 ? 'left' : alignment === 2 ? 'right' : 'center' }}
    >
      {splitTextIntoLines(printable, totalTextCapacity(width)).map((line, index) => (
        <span className="receipt-text-line" key={index}>{line || '\u00a0'}</span>
      ))}
    </div>
  );
}

function TableBlock({ columns, rows, height = 0, width = 0 }) {
  const visibleRows = rows.filter((row) => row.some((value) => printableText(value).trim()));
  if (!visibleRows.length) return null;
  const layout = tableColumnLayout(columns, width);
  return (
    <div className={`receipt-table-wrap font-height-${Number(height) || 0} font-width-${Number(width) || 0}`}>
      {visibleRows.map((row, rowIndex) => (
        <div className="receipt-table-row" key={rowIndex} style={{ gridTemplateColumns: layout.map((value) => `${Math.max(0.01, value)}fr`).join(' ') }}>
          {columns.map((column, columnIndex) => {
            const alignment = Number.isInteger(column.alignment) ? column.alignment : 1;
            const capacity = tableColumnCapacity(columns, columnIndex, width);
            return (
              <div className={`receipt-table-cell align-${alignment}`} key={columnIndex} style={{ textAlign: alignment === 0 ? 'left' : alignment === 2 ? 'right' : 'center' }}>
                {splitTextIntoLines(row[columnIndex] || '', capacity).map((line, lineIndex) => (
                  <span className="receipt-table-cell-line" key={lineIndex}>{line || '\u00a0'}</span>
                ))}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function PreviewFromItems({ items }) {
  return items.map((item) => {
    if (item.type === 'image') {
      return (
        <div className={`receipt-image-wrap align-${item.alignment ?? 1}`} key={item.id}>
          <BinaryImage item={item} />
        </div>
      );
    }
    if (item.type === 'qrcode') {
      return (
        <div className={`receipt-qr-wrap align-${item.alignment ?? 1}`} key={item.id}>
          <div className="receipt-qr"><QrPreview value={printableText(item.value).trim()} /></div>
        </div>
      );
    }
    if (item.type === 'table') return <TableBlock key={item.id} columns={item.columns} rows={item.rows} height={item.height} width={item.width} />;
    if (item.type === 'scaledText') return <ScaledTextBlock key={item.id} text={item.text} alignment={item.alignment ?? 1} height={item.height} width={item.width} />;
    if (item.type === 'eol') return <div className="receipt-eol" aria-label="空行" key={item.id} />;
    return <TextBlock item={item} key={item.id} />;
  });
}

function PreviewFromPayload({ payload }) {
  const root = payloadRoot(payload);
  if (!root.length) return <p className="receipt-empty">当前 JSON 没有可预览的票面节点。</p>;
  return root.map((node, index) => {
    if (node?.icon?.type === 3) {
      return (
        <div className={`receipt-image-wrap align-${node.icon.style?.justification ?? 1}`} key={index}>
          <BinaryImage item={{ url: node.icon.value || '' }} />
        </div>
      );
    }
    if (node?.icon?.type === 1) {
      return (
        <div className={`receipt-qr-wrap align-${node.icon.style?.justification ?? 1}`} key={index}>
          <div className="receipt-qr"><QrPreview value={printableText(node.icon.value || '').trim()} /></div>
        </div>
      );
    }
    if (node?.text) {
      if (!Array.isArray(node.text.column)) {
        return <p className="receipt-empty" key={index}>无法预览：text.column 必须是数组。</p>;
      }
      const values = node.text.column.map((column) => column?.value || '');
      if (values.length === 1 && values[0] === '__EOL__') return <div className="receipt-eol" aria-label="空行" key={index} />;
      return <TextBlock item={{ columns: values }} key={index} />;
    }
    if (node?.content) {
      if (node.content.column_align != null && !Array.isArray(node.content.column_align)) {
        return <p className="receipt-empty" key={index}>无法预览：content.column_align 必须是数组。</p>;
      }
      if (node.content.lines?.linelist != null && !Array.isArray(node.content.lines.linelist)) {
        return <p className="receipt-empty" key={index}>无法预览：content.lines.linelist 必须是数组。</p>;
      }
      const columns = (node.content.column_align || []).map((column) => ({
        width: column.column_width,
        alignment: column.style?.justification ?? 1,
      }));
      const linelist = node.content.lines?.linelist || [];
      if (linelist.some((line) => line?.column != null && !Array.isArray(line.column))) {
        return <p className="receipt-empty" key={index}>无法预览：表格行的 column 必须是数组。</p>;
      }
      const rows = linelist.map((line) => line.column || []);
      const maxcolumn = Number(node.content.maxcolumn) || columns.length || 1;
      if (maxcolumn <= 1) {
        const alignment = columns[0]?.alignment ?? node.content.style?.justification ?? 1;
        return rows.map((row, rowIndex) => (
          <ScaledTextBlock
            key={`${index}-${rowIndex}`}
            text={row[0] || ''}
            alignment={alignment}
            height={node.content.style?.height}
            width={node.content.style?.width}
          />
        ));
      }
      return <TableBlock key={index} columns={columns.length ? columns : Array.from({ length: maxcolumn }, () => ({ alignment: 1 }))} rows={rows} height={node.content.style?.height} width={node.content.style?.width} />;
    }
    return null;
  });
}

export default function ReceiptPreview({ items, payload, sourceLabel }) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">实时预览</p>
          <h2 className="text-base font-semibold">小票预览</h2>
        </div>
        <span className="text-xs text-muted-foreground">58 mm · 二值化 · 280×280</span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{sourceLabel}</p>
      <div className="preview-stage">
        <div className="receipt-paper">
          <p className="receipt-brand">58 MM RECEIPT</p>
          <div className="receipt-content">
            {payload ? <PreviewFromPayload payload={payload} /> : items?.length ? <PreviewFromItems items={items} /> : <p className="receipt-empty">还没有可预览的票面内容。</p>}
          </div>
        </div>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">图片会按 Floyd-Steinberg 转为纯黑/纯白。二维码尺寸由设备固定。普通文字每行最多 32 个半角位。</p>
    </section>
  );
}
