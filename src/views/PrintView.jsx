import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Eraser, FileInput, Printer, RotateCcw, Save, Send, Trash2 } from 'lucide-react';
import ContentEditor from '../components/ContentEditor.jsx';
import CropModal from '../components/CropModal.jsx';
import Modal from '../components/Modal.jsx';
import ReceiptPreview from '../components/ReceiptPreview.jsx';
import { developerPreviewIssue, validateDeveloperJson } from '../lib/payload.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Input } from '../components/ui/input.jsx';
import { Label } from '../components/ui/label.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select.jsx';
import { Textarea } from '../components/ui/textarea.jsx';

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
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{developerMode ? '开发者模式' : '文本打印'}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{developerMode ? '直接编辑请求 JSON，并对照预览。' : '把要打印的内容排成一张小票。'}</h1>
          <p className="mt-2 text-sm text-muted-foreground">58 mm 热敏纸，图片固定 280×280 黑白输出。设备信息会与 Telegram 监听共用。</p>
        </div>
        <Badge variant={app.printStatus === '已发送' ? 'success' : app.printStatus.includes('失败') || app.printStatus.includes('失效') ? 'destructive' : 'secondary'}>{app.printStatus}</Badge>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)]">
        <div className="grid gap-5">
          <Card>
            <CardHeader>
              <CardDescription>共享设备</CardDescription>
              <CardTitle>设备与接口</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
            <div className="space-y-2"><Label>设备 SN <span className="text-destructive">必填</span></Label><Input value={app.device.sn} onChange={(event) => app.updateDevice({ sn: event.target.value })} placeholder="例如：SN202408220001" autoComplete="off" /></div>
            <div className="space-y-2"><Label>设备 SID <span className="text-destructive">必填</span></Label><Input value={app.device.sid} onChange={(event) => app.updateDevice({ sid: event.target.value })} placeholder="例如：wx-smart-device-sid" autoComplete="off" /></div>
            <div className="space-y-2"><Label>account_type <span className="text-destructive">必填</span></Label><Input value={app.device.accountType} inputMode="numeric" onChange={(event) => app.updateDevice({ accountType: event.target.value })} placeholder="例如：2" autoComplete="off" /></div>
            <div className="space-y-2">
              <Label>已保存设备</Label>
              <Select onValueChange={(value) => { if (value) app.loadSavedDevice(value); }}>
                <SelectTrigger aria-label="选择已保存设备">
                  <SelectValue placeholder="选择已保存设备" />
                </SelectTrigger>
                <SelectContent>
                  {app.savedDevices.map((saved) => (
                    <SelectItem key={`${saved.sn}-${saved.sid}`} value={JSON.stringify([saved.sn, saved.sid, saved.account_type])}>
                      {saved.sn} · {saved.sid} · account_type {saved.account_type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="icon" type="button" onClick={app.deleteSavedDevice} aria-label="删除已保存设备"><Trash2 /></Button>
                <Button variant="secondary" type="button" onClick={app.saveDevice}><Save />保存当前设备</Button>
                <Button variant="secondary" type="button" onClick={() => { setImportText(''); setImportOpen(true); }}><FileInput />从 JSON 导入</Button>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">当前仅保存一组共享设备。文本打印、已保存设备和 Telegram 监听都使用这一组 SN / SID / account_type。</p>
            </CardContent>
          </Card>

          <ContentEditor items={app.contentItems} setItems={app.setContentItems} onUnsupported={app.notifyUnsupported} onEditImage={(item) => openImageEditor(item)} />

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" type="button" onClick={app.clearContent}><Eraser />清空内容</Button>
            {developerMode ? null : (
              <Button type="button" disabled={app.printing} onClick={() => app.printReceipt({ developerMode: false })}>
                <Printer />{app.printing ? '发送中…' : '发送打印'}
              </Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {app.storageMode === 'local'
              ? '设备与 Telegram 配置当前保存在项目目录的 config.json。'
              : '设备与 Telegram 配置当前保存在这个浏览器。'}
            清空内容只会重置票面，不会清除设备信息。
          </p>
        </div>

        <div className="grid gap-5">
          <ReceiptPreview
            items={app.contentItems}
            payload={developerPreview.payload}
            sourceLabel={developerPreview.label}
          />
          <Card>
            <CardHeader className="flex-row items-start justify-between">
              <div>
                <CardDescription>请求内容</CardDescription>
                <CardTitle>请求 JSON</CardTitle>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" type="button" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(developerMode ? app.developerJson : app.jsonText);
                    app.showNotice('success', '已复制', '请求 JSON 已复制到剪贴板。');
                  } catch {
                    app.showNotice('error', '复制失败', '当前浏览器不允许访问剪贴板，请手动选择 JSON 文本复制。');
                  }
                }}
                >
                  <Copy />复制
                </Button>
                {developerMode ? <Button variant="outline" size="sm" type="button" onClick={app.resetDeveloperJson}><RotateCcw />恢复当前内容</Button> : null}
              </div>
            </CardHeader>
            <CardContent>
            {developerMode ? (
              <>
                <Textarea className={`min-h-56 font-mono text-xs ${app.developerStatus.type === 'invalid' ? 'border-destructive' : ''}`} spellCheck="false" value={app.developerJson} onChange={(event) => app.changeDeveloperJson(event.target.value)} aria-label="开发者模式请求 JSON" />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className={`text-sm ${app.developerStatus.type === 'invalid' ? 'text-destructive' : app.developerStatus.type === 'valid' ? 'text-emerald-600' : 'text-muted-foreground'}`}>{app.developerStatus.message}</p>
                  <Button type="button" disabled={app.printing} onClick={() => app.printReceipt({ developerMode: true })}>
                    <Send />{app.printing ? '发送中…' : '校验并发送'}
                  </Button>
                </div>
              </>
            ) : (
              <pre className="max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap">{app.jsonText}</pre>
            )}
            </CardContent>
          </Card>
          {developerMode ? (
            <Card>
              <CardHeader className="flex-row items-start justify-between">
                <div>
                  <CardDescription>服务器返回</CardDescription>
                  <CardTitle>打印接口响应</CardTitle>
                </div>
                <Button variant="outline" size="sm" type="button" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(app.serverResponse);
                    app.showNotice('success', '已复制', '服务器返回已复制到剪贴板。');
                  } catch {
                    app.showNotice('error', '复制失败', '当前浏览器不允许访问剪贴板。');
                  }
                }}
                >
                  <Copy />复制
                </Button>
              </CardHeader>
              <CardContent>
                <pre className="max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap">{app.serverResponse}</pre>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <Modal open={importOpen} title="从 JSON 导入设备" kicker="设备导入" onClose={() => setImportOpen(false)} wide>
        <p className="text-sm text-muted-foreground">粘贴包含顶层 device_sn、sid 和 account_type 的 JSON。导入后会保存并选中该设备。</p>
        <Textarea className="min-h-48 font-mono text-xs" value={importText} onChange={(event) => setImportText(event.target.value)} spellCheck="false" aria-label="设备 JSON" />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={() => setImportOpen(false)}>取消</Button>
          <Button type="button" onClick={() => { if (app.importDeviceJson(importText)) setImportOpen(false); }}>导入并选中</Button>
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
