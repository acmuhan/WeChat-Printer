import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export default function Modal({ open, title, kicker, onClose, children, wide = false }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className={cn('max-h-[calc(100dvh-2rem)] overflow-auto', wide && 'max-w-2xl')}>
        <DialogHeader>
          {kicker ? <DialogDescription>{kicker}</DialogDescription> : null}
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
