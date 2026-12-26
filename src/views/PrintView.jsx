import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Printer, RotateCcw } from 'lucide-react';
import ContentEditor from '../components/ContentEditor.jsx';
import CropModal from '../components/CropModal.jsx';
import ReceiptPreview from '../components/ReceiptPreview.jsx';
import { developerPreviewIssue, validateDeveloperJson } from '../lib/payload.js';
import { Button } from '../components/ui/button.jsx';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select.jsx';
import { Textarea } from '../components/ui/textarea.jsx';

function deviceReady(device) {
  return Boolean(device.sn.trim() && device.sid.trim() && String(device.accountType).trim() && Number.isFinite(Number(device.accountType)));
}

export default function PrintView({ app, developerMode }) {
  const [cropTarget, setCropTarget] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [lastValidDeveloperPayload, setLastValidDeveloperPayload] = useState(null);
  const itemsRef = useRef(app.contentItems);
  itemsRef.current = app.contentItems;
  const cropItem = cropTarget ? app.contentItems.find((item) => item.id === cropTarget.id) : null;
  const ready = deviceReady(app.device);

  useEffect(() => {
    if (!developerMode) {
      setLastValidDeveloperPayload(null);
      return;
    }
    const validation = validateDeveloperJson(app.developerJson);
    if (validation.ok && !developerPreviewIssue(validation.value)) setLastValidDeveloperPayload(validation.value);
  }, [app.developerJson, developerMode]);

  const developerPreview = useMemo(() => {
    if (!developerMode) return { payload: null, hint: '' };
    const validation = validateDeveloperJson(app.developerJson);
    if (!validation.ok) {
      return { payload: lastValidDeveloperPayload, hint: lastValidDeveloperPayload ? 'JSON 无效，仍显示上一份预览' : 'JSON 无效' };
    }
    if (developerPreviewIssue(validation.value)) {
      return { payload: validation.value, hint: '部分节点无法预览' };
    }
    return { payload: validation.value, hint: '' };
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
        app.showNotice('error', '图片无法打开', error.message);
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

  const preview = (
    <ReceiptPreview
      items={app.contentItems}
      payload={developerPreview.payload}
    />
  );

  return (
    <>
      <header className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{developerMode ? '开发者' : '打印'}</h1>
        {developerMode ? null : ready ? (
          app.savedDevices.length > 1 ? (
            <Select onValueChange={(value) => { if (value) app.loadSavedDevice(value); }}>
              <SelectTrigger className="h-9 w-auto min-w-36" aria-label="选择设备">
                <SelectValue placeholder={app.device.sn} />
              </SelectTrigger>
              <SelectContent>
                {app.savedDevices.map((saved) => (
                  <SelectItem key={`${saved.sn}-${saved.sid}`} value={JSON.stringify([saved.sn, saved.sid, saved.account_type])}>
                    {saved.sn}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Link to="/settings" className="rounded-md border px-3 py-1.5 text-sm">{app.device.sn}</Link>
          )
        ) : (
          <Link to="/settings" className="rounded-md border border-dashed px-3 py-1.5 text-sm text-muted-foreground">未配置设备</Link>
        )}
      </header>

      {developerMode ? (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)]">
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium">请求 JSON</h2>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" type="button" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(app.developerJson);
                    app.showNotice('success', '已复制', '');
                  } catch {
                    app.showNotice('error', '复制失败', '请手动复制。');
                  }
                }}
                >
                  <Copy />复制
                </Button>
                <Button variant="ghost" size="sm" type="button" onClick={app.resetDeveloperJson}><RotateCcw />恢复</Button>
              </div>
            </div>
            <Textarea className={`min-h-72 font-mono text-xs ${app.developerStatus.type === 'invalid' ? 'border-destructive' : ''}`} spellCheck="false" value={app.developerJson} onChange={(event) => app.changeDeveloperJson(event.target.value)} aria-label="请求 JSON" />
            {app.developerStatus.message ? <p className={`text-sm ${app.developerStatus.type === 'invalid' ? 'text-destructive' : 'text-muted-foreground'}`}>{app.developerStatus.message}</p> : null}
            <Button type="button" disabled={app.printing} onClick={() => app.printReceipt({ developerMode: true })}>
              <Printer />{app.printing ? '打印中' : '打印'}
            </Button>
            <section className="space-y-2 pt-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium">接口返回</h2>
                <Button variant="ghost" size="sm" type="button" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(app.serverResponse);
                    app.showNotice('success', '已复制', '');
                  } catch {
                    app.showNotice('error', '复制失败', '请手动复制。');
                  }
                }}
                >
                  <Copy />复制
                </Button>
              </div>
              <pre className="max-h-64 overflow-auto rounded-md bg-muted/50 p-3 font-mono text-xs whitespace-pre-wrap">{app.serverResponse || '—'}</pre>
            </section>
          </section>
          <div className="lg:sticky lg:top-6">
            {developerPreview.hint ? <p className="mb-2 text-sm text-muted-foreground">{developerPreview.hint}</p> : null}
            {preview}
          </div>
        </div>
      ) : (
        <div className="pb-16 md:pb-0">
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
            <div>
              <ContentEditor items={app.contentItems} setItems={app.setContentItems} onUnsupported={app.notifyUnsupported} onEditImage={(item) => openImageEditor(item)} />
              <div className="mt-4 flex items-center gap-2">
                <Button variant="ghost" type="button" onClick={app.clearContent}>清空</Button>
                <Button className="lg:hidden" variant="outline" type="button" onClick={() => setPreviewOpen(true)}>预览</Button>
                <Button className="ml-auto hidden md:inline-flex" type="button" disabled={app.printing} onClick={() => app.printReceipt({ developerMode: false })}>
                  <Printer />{app.printing ? '打印中' : '打印'}
                </Button>
              </div>
            </div>
            <div className="hidden lg:sticky lg:top-6 lg:block">
              {preview}
            </div>
          </div>
          <div className="fixed inset-x-0 bottom-14 z-20 border-t bg-background p-3 md:hidden">
            <Button className="w-full" type="button" disabled={app.printing} onClick={() => app.printReceipt({ developerMode: false })}>
              <Printer />{app.printing ? '打印中' : '打印'}
            </Button>
          </div>
          <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto">
              <DialogHeader>
                <DialogTitle>预览</DialogTitle>
                <DialogDescription className="sr-only">小票预览</DialogDescription>
              </DialogHeader>
              <ReceiptPreview items={app.contentItems} payload={developerPreview.payload} hideTitle />
            </DialogContent>
          </Dialog>
        </div>
      )}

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
