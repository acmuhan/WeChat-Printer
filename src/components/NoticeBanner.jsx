import { CircleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function NoticeBanner({ notice }) {
  if (!notice || notice.type !== 'error' || !notice.title) return null;
  return (
    <Alert variant="destructive" className="mb-4" aria-live="polite">
      <div className="flex gap-3">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <AlertTitle>{notice.title}</AlertTitle>
          <AlertDescription>{notice.message}</AlertDescription>
        </div>
      </div>
    </Alert>
  );
}
