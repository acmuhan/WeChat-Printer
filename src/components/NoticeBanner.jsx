import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function NoticeBanner({ notice }) {
  const Icon = notice.type === 'error' ? CircleAlert : notice.type === 'success' ? CircleCheck : Info;
  const variant = notice.type === 'error' ? 'destructive' : notice.type === 'success' ? 'success' : 'default';
  return (
    <Alert variant={variant} className="mb-4" aria-live="polite">
      <div className="flex gap-3">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <AlertTitle>{notice.title}</AlertTitle>
          <AlertDescription>{notice.message}</AlertDescription>
        </div>
      </div>
    </Alert>
  );
}
