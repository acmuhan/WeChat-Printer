import { CircleAlert, CircleCheck, Info } from 'lucide-react';

export default function NoticeBanner({ notice }) {
  const Icon = notice.type === 'error' ? CircleAlert : notice.type === 'success' ? CircleCheck : Info;
  return (
    <div className={`notice ${notice.type || 'info'}`} role="status" aria-live="polite">
      <div className="notice-icon"><Icon size={16} /></div>
      <div>
        <strong>{notice.title}</strong>
        <p>{notice.message}</p>
      </div>
    </div>
  );
}
