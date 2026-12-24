import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Eraser, FileInput, Printer, RotateCcw, Save, Send, Trash2 } from 'lucide-react';
import ContentEditor from '../components/ContentEditor.jsx';
import CropModal from '../components/CropModal.jsx';
import Modal from '../components/Modal.jsx';
import ReceiptPreview from '../components/ReceiptPreview.jsx';
import { developerPreviewIssue, validateDeveloperJson } from '../lib/payload.js';

export default function PrintView({ app, developerMode }) {
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [cropTarget, setCropTarget] = useState(null);
  const [lastValidDeveloperPayload, setLastValidDeveloperPayload] = useState(null);
  const itemsRef = useRef(app.contentItems);
  itemsRef.current = app.contentItems;
  const cropItem = cropTarget ? app.contentItems.find((item) => item.id === cropTarget.id) : null;

  useEffect(() => {
    if (!developerMode) {
      setLastValidDeveloperPayload(null);
      return;
    }
    const validation = validateDeveloperJson(app.developerJson);
    if (validation.ok && !developerPreviewIssue(validation.value)) setLastValidDeveloperPayload(validation.value);
  }, [app.developerJson, developerMode]);

  const developerPreview = useMemo(() => {
    if (!developerMode) return { payload: null, label: '预览来自当前票面内容。' };
    const validation = validateDeveloperJson(app.developerJson);
    if (!validation.ok) {
      return {
        payload: lastValidDeveloperPayload,
        label: lastValidDeveloperPayload
          ? 'JSON 无效，预览仍显示上一份有效票面内容。修正 JSON 后会按请求内容更新预览。'
          : 'JSON 无效，预览仍显示当前票面内容。修正 JSON 后会按请求内容更新预览。',
      };
    }
    if (developerPreviewIssue(validation.value)) {
      return { payload: validation.value, label: 'JSON 可以解析，但部分节点结构无法预览。请按预览中的说明修正。' };
    }
    return { payload: validation.value, label: '预览来自当前开发者 JSON，而不是左侧表单。本地未上传图片可能不会出现在 JSON 预览中。' };
  }, [app.developerJson, developerMode, lastValidDeveloperPayload]);

  async function openImageEditor(item) {
    const itemId = item.id;
    const stillPresent = () => itemsRef.current.some((entry) => entry.id === itemId);
    if (item.processedDataUrl && item.sourceDataUrl) {
      const blob = await (await fetch(item.sourceDataUrl)).blob();
      if (!stillPresent()) return;
      setCropTarget({ file: new File([blob], 'receipt-image', { type: blob.type || 'image/png' }), id: itemId });
      return;
    }
    if (item.url && !item.processedDataUrl) {
      try {
        const response = await fetch(`/api/image?url=${encodeURIComponent(item.url.trim())}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (!stillPresent()) return;
        setCropTarget({ file: new File([blob], 'remote-image', { type: blob.type || 'image/png' }), id: itemId });
      } catch (error) {
        app.showNotice('error', '图片无法编辑', `远程图片加载失败：${error.message}`);
      }
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (file && stillPresent()) setCropTarget({ file, id: itemId });
    };
    input.click();
  }

  return (
    <>
      <header className="page-intro">
        <div>
          <p className="kicker">{developerMode ? '开发者模式' : '文本打印'}</p>
          <h1>{developerMode ? '直接编辑请求 JSON，并对照预览。' : '把要打印的内容排成一张小票。'}</h1>
          <p className="lede">58 mm 热敏纸，图片固定 280×280 黑白输出。设备信息会与 Telegram 监听共用。</p>
        </div>
        <div className={`status-chip ${app.printStatus === '已发送' ? 'ok' : app.printStatus.includes('失败') || app.printStatus.includes('失效') ? 'bad' : ''}`}>{app.printStatus}</div>
      </header>

      <div className="print-layout">
        <div className="stack">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="kicker">共享设备</p>
                <h2>设备与接口</h2>
              </div>
            </div>
            <label className="field"><span>设备 SN <em>必填</em></span><input value={app.device.sn} onChange={(event) => app.updateDevice({ sn: event.target.value })} placeholder="例如：SN202408220001" autoComplete="off" /></label>
            <label className="field"><span>设备 SID <em>必填</em></span><input value={app.device.sid} onChange={(event) => app.updateDevice({ sid: event.target.value })} placeholder="例如：wx-smart-device-sid" autoComplete="off" /></label>
            <label className="field"><span>account_type <em>必填</em></span><input value={app.device.accountType} inputMode="numeric" onChange={(event) => app.updateDevice({ accountType: event.target.value })} placeholder="例如：2" autoComplete="off" /></label>
            <div className="device-actions">
              <label className="field grow">
                <span>已保存设备</span>
                <select defaultValue="" onChange={(event) => { if (event.target.value) app.loadSavedDevice(event.target.value); }}>
                  <option value="">选择已保存设备</option>
                  {app.savedDevices.map((saved) => (
                    <option key={`${saved.sn}-${saved.sid}`} value={JSON.stringify([saved.sn, saved.sid, saved.account_type])}>
                      {saved.sn} · {saved.sid} · account_type {saved.account_type}
                    </option>
                  ))}
                </select>
              </label>
              <button className="icon-button" type="button" onClick={app.deleteSavedDevice} aria-label="删除已保存设备"><Trash2 size={16} /></button>
              <button className="button secondary" type="button" onClick={app.saveDevice}><Save size={16} />保存当前设备</button>
              <button className="button secondary" type="button" onClick={() => { setImportText(''); setImportOpen(true); }}><FileInput size={16} />从 JSON 导入</button>
            </div>
            <p className="help">当前仅保存一组共享设备。文本打印、已保存设备和 Telegram 监听都使用这一组 SN / SID / account_type。</p>
          </section>

          <ContentEditor items={app.contentItems} setItems={app.setContentItems} onUnsupported={app.notifyUnsupported} onEditImage={(item) => openImageEditor(item)} />

          <div className="print-actions">
            <button className="button secondary" type="button" onClick={app.clearContent}><Eraser size={16} />清空内容</button>
            {developerMode ? null : (
              <button className="button primary" type="button" disabled={app.printing} onClick={() => app.printReceipt({ developerMode: false })}>
                <Printer size={16} />{app.printing ? '发送中…' : '发送打印'}
              </button>
            )}
          </div>
          <p className="help">
            {app.storageMode === 'local'
              ? '设备与 Telegram 配置当前保存在项目目录的 config.json。'
              : '设备与 Telegram 配置当前保存在这个浏览器。'}
            清空内容只会重置票面，不会清除设备信息。
          </p>
        </div>

        <div className="stack">
          <ReceiptPreview
            items={app.contentItems}
            payload={developerPreview.payload}
            sourceLabel={developerPreview.label}
          />
          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="kicker">请求内容</p>
                <h2>请求 JSON</h2>
              </div>
              <div className="inline-actions">
                <button className="chip-button" type="button" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(developerMode ? app.developerJson : app.jsonText);
                    app.showNotice('success', '已复制', '请求 JSON 已复制到剪贴板。');
                  } catch {
                    app.showNotice('error', '复制失败', '当前浏览器不允许访问剪贴板，请手动选择 JSON 文本复制。');
                  }
                }}
                >
                  <Copy size={16} />复制
                </button>
                {developerMode ? <button className="chip-button" type="button" onClick={app.resetDeveloperJson}><RotateCcw size={16} />恢复当前内容</button> : null}
              </div>
            </div>
            {developerMode ? (
              <>
                <textarea className={`json-editor${app.developerStatus.type === 'invalid' ? ' invalid' : ''}`} spellCheck="false" value={app.developerJson} onChange={(event) => app.changeDeveloperJson(event.target.value)} aria-label="开发者模式请求 JSON" />
                <div className="developer-footer">
                  <p className={`help ${app.developerStatus.type}`}>{app.developerStatus.message}</p>
                  <button className="button primary" type="button" disabled={app.printing} onClick={() => app.printReceipt({ developerMode: true })}>
                    <Send size={16} />{app.printing ? '发送中…' : '校验并发送'}
                  </button>
                </div>
              </>
            ) : (
              <pre className="json-code">{app.jsonText}</pre>
            )}
          </section>
          {developerMode ? (
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="kicker">服务器返回</p>
                  <h2>打印接口响应</h2>
                </div>
                <button className="chip-button" type="button" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(app.serverResponse);
                    app.showNotice('success', '已复制', '服务器返回已复制到剪贴板。');
                  } catch {
                    app.showNotice('error', '复制失败', '当前浏览器不允许访问剪贴板。');
                  }
                }}
                >
                  <Copy size={16} />复制
                </button>
              </div>
              <pre className="json-code">{app.serverResponse}</pre>
            </section>
          ) : null}
        </div>
      </div>

      <Modal open={importOpen} title="从 JSON 导入设备" kicker="设备导入" onClose={() => setImportOpen(false)} wide>
        <p className="help">粘贴包含顶层 device_sn、sid 和 account_type 的 JSON。导入后会保存并选中该设备。</p>
        <textarea className="json-editor" value={importText} onChange={(event) => setImportText(event.target.value)} spellCheck="false" aria-label="设备 JSON" />
        <div className="modal-actions">
          <button className="button secondary" type="button" onClick={() => setImportOpen(false)}>取消</button>
          <button className="button primary" type="button" onClick={() => { if (app.importDeviceJson(importText)) setImportOpen(false); }}>导入并选中</button>
        </div>
      </Modal>

      <CropModal
        file={cropItem ? cropTarget?.file || null : null}
        item={cropItem}
        onClose={() => setCropTarget(null)}
        onApply={(patch) => {
          const itemId = cropTarget?.id;
          if (itemId) {
            app.setContentItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
          }
          setCropTarget(null);
        }}
      />
    </>
  );
}
