import { useEffect, useRef, useState } from 'react';
import { clamp } from '../lib/ids.js';
import { createProcessedCropCanvas } from '../lib/imageProcess.js';
import Modal from './Modal.jsx';

export default function CropModal({ file, item, onClose, onApply }) {
  const canvasRef = useRef(null);
  const previewRef = useRef(null);
  const [cropState, setCropState] = useState(null);
  const dragRef = useRef(null);

  useEffect(() => {
    setCropState(null);
    dragRef.current = null;
    if (!file) return undefined;
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (cancelled) return;
      const image = new Image();
      image.onload = () => {
        if (cancelled) return;
        const maxDisplay = 320;
        const scale = Math.min(maxDisplay / image.width, maxDisplay / image.height);
        const displayWidth = Math.max(1, Math.round(image.width * scale));
        const displayHeight = Math.max(1, Math.round(image.height * scale));
        const offsetX = Math.round((maxDisplay - displayWidth) / 2);
        const offsetY = Math.round((maxDisplay - displayHeight) / 2);
        const size = Math.min(displayWidth, displayHeight);
        setCropState({
          image,
          sourceDataUrl: reader.result,
          isPng: file.type.toLowerCase() === 'image/png',
          phase: 'crop',
          alphaBackground: item?.alphaBackground || 'white',
          displayWidth,
          displayHeight,
          offsetX,
          offsetY,
          crop: { x: offsetX, y: offsetY, size },
          gamma: Number(item?.gamma) || 1,
          contrast: Number(item?.contrast) || 0,
        });
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
    return () => { cancelled = true; };
  }, [file, item]);

  useEffect(() => {
    if (!cropState || cropState.phase !== 'crop' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = 320;
    canvas.height = 320;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, 320, 320);
    context.fillStyle = '#e8eef2';
    context.fillRect(0, 0, 320, 320);
    context.drawImage(cropState.image, cropState.offsetX, cropState.offsetY, cropState.displayWidth, cropState.displayHeight);
  }, [cropState]);

  useEffect(() => {
    if (!cropState || cropState.phase !== 'processing' || !previewRef.current) return;
    const processed = createProcessedCropCanvas(cropState);
    if (!processed) return;
    const preview = previewRef.current;
    preview.width = processed.width;
    preview.height = processed.height;
    preview.getContext('2d').drawImage(processed, 0, 0);
  }, [cropState]);

  function updateCrop(next) {
    setCropState((current) => (current ? { ...current, crop: next } : current));
  }

  function onPointerDown(event) {
    if (!cropState) return;
    event.preventDefault();
    const handle = event.target.dataset.handle;
    dragRef.current = { mode: handle ? 'resize' : 'move', handle, startX: event.clientX, startY: event.clientY, start: { ...cropState.crop } };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event) {
    if (!dragRef.current || !cropState || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const scale = rect.width ? 320 / rect.width : 1;
    const dx = (event.clientX - dragRef.current.startX) * scale;
    const dy = (event.clientY - dragRef.current.startY) * scale;
    const bounds = {
      left: cropState.offsetX,
      top: cropState.offsetY,
      right: cropState.offsetX + cropState.displayWidth,
      bottom: cropState.offsetY + cropState.displayHeight,
    };
    if (dragRef.current.mode === 'move') {
      updateCrop({
        ...cropState.crop,
        x: clamp(dragRef.current.start.x + dx, bounds.left, bounds.right - cropState.crop.size),
        y: clamp(dragRef.current.start.y + dy, bounds.top, bounds.bottom - cropState.crop.size),
      });
      return;
    }
    const handle = dragRef.current.handle;
    const start = dragRef.current.start;
    const outward = handle === 'nw' ? Math.max(-dx, -dy)
      : handle === 'ne' ? Math.max(dx, -dy)
        : handle === 'sw' ? Math.max(-dx, dy)
          : Math.max(dx, dy);
    const maxSize = Math.min(cropState.displayWidth, cropState.displayHeight);
    const size = clamp(start.size + outward, 1, maxSize);
    const nextX = handle.includes('w') ? start.x + start.size - size : start.x;
    const nextY = handle.includes('n') ? start.y + start.size - size : start.y;
    updateCrop({
      size,
      x: clamp(nextX, cropState.offsetX, cropState.offsetX + cropState.displayWidth - size),
      y: clamp(nextY, cropState.offsetY, cropState.offsetY + cropState.displayHeight - size),
    });
  }

  const selectionStyle = cropState ? {
    left: `${(cropState.crop.x / 320) * 100}%`,
    top: `${(cropState.crop.y / 320) * 100}%`,
    width: `${(cropState.crop.size / 320) * 100}%`,
    height: `${(cropState.crop.size / 320) * 100}%`,
  } : undefined;

  return (
    <Modal open={Boolean(file)} title={cropState?.phase === 'processing' ? '调整打印效果' : '裁剪图片'} kicker="图片编辑" onClose={onClose} wide>
      {!cropState ? <p className="help">正在读取图片…</p> : (
        <>
          {cropState.phase === 'crop' ? (
            <div className="crop-stage">
              <canvas ref={canvasRef} />
              <div className="crop-selection" style={selectionStyle} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={() => { dragRef.current = null; }}>
                <span className="crop-handle nw" data-handle="nw" />
                <span className="crop-handle ne" data-handle="ne" />
                <span className="crop-handle sw" data-handle="sw" />
                <span className="crop-handle se" data-handle="se" />
              </div>
            </div>
          ) : (
            <div className="crop-preview">
              <span>处理预览 · 280 × 280</span>
              <canvas ref={previewRef} />
            </div>
          )}
          {cropState.phase === 'crop' ? (
            <label className="field">
              <span>裁剪大小 {Math.round(cropState.crop.size)} × {Math.round(cropState.crop.size)}</span>
              <input
                type="range"
                min={Math.max(1, Math.round(Math.min(cropState.displayWidth, cropState.displayHeight) * 0.15))}
                max={Math.min(cropState.displayWidth, cropState.displayHeight)}
                value={Math.round(cropState.crop.size)}
                onChange={(event) => {
                  const size = Number(event.target.value);
                  updateCrop({
                    size,
                    x: clamp(cropState.crop.x, cropState.offsetX, cropState.offsetX + cropState.displayWidth - size),
                    y: clamp(cropState.crop.y, cropState.offsetY, cropState.offsetY + cropState.displayHeight - size),
                  });
                }}
              />
            </label>
          ) : (
            <>
              <div className="double-grid">
                <label className="field"><span>伽马 {cropState.gamma.toFixed(2)}</span><input type="range" min="0.4" max="2.5" step="0.05" value={cropState.gamma} onChange={(event) => setCropState((current) => ({ ...current, gamma: Number(event.target.value) || 1 }))} /></label>
                <label className="field"><span>对比度 {cropState.contrast > 0 ? `+${cropState.contrast}` : cropState.contrast}</span><input type="range" min="-100" max="100" step="1" value={cropState.contrast} onChange={(event) => setCropState((current) => ({ ...current, contrast: Number(event.target.value) || 0 }))} /></label>
              </div>
              {cropState.isPng ? (
                <label className="field">
                  <span>PNG 透明区域</span>
                  <select value={cropState.alphaBackground} onChange={(event) => setCropState((current) => ({ ...current, alphaBackground: event.target.value === 'black' ? 'black' : 'white' }))}>
                    <option value="white">替换为白色</option>
                    <option value="black">替换为黑色</option>
                  </select>
                </label>
              ) : null}
              <p className="help">打印机无法保留透明图层。输出为 280×280 黑白图。</p>
            </>
          )}
          <div className="modal-actions">
            <button className="button secondary" type="button" onClick={() => {
              if (cropState.phase === 'processing') setCropState((current) => ({ ...current, phase: 'crop' }));
              else onClose();
            }}
            >
              {cropState.phase === 'processing' ? '返回裁剪' : '取消'}
            </button>
            <button
              className="button primary"
              type="button"
              onClick={() => {
                if (cropState.phase === 'crop') {
                  setCropState((current) => ({ ...current, phase: 'processing' }));
                  return;
                }
                const canvas = createProcessedCropCanvas(cropState);
                onApply({
                  sourceDataUrl: cropState.sourceDataUrl,
                  processedDataUrl: canvas.toDataURL('image/png'),
                  gamma: cropState.gamma,
                  contrast: cropState.contrast,
                  alphaBackground: cropState.alphaBackground,
                  url: '',
                  uploadedUrl: '',
                });
              }}
            >
              {cropState.phase === 'crop' ? '应用裁剪并继续' : '完成并使用图片'}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
