import { Activity, AlertTriangle, Inbox, LoaderCircle } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { LogLevel } from '../../../shared/contracts';

export const number = new Intl.NumberFormat('en-US');
const time = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export const formatTime = (value: string) => time.format(new Date(value));

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Activity size={21} strokeWidth={2.5} />
      </span>
      <span>LogTrack</span>
    </div>
  );
}

export function Severity({ level }: { level: LogLevel }) {
  return (
    <span className={`severity severity-${level.toLowerCase()}`}>
      <span />
      {level}
    </span>
  );
}

export function Feedback({
  loading,
  error,
  empty,
  retry,
}: {
  loading?: boolean;
  error?: string;
  empty?: string;
  retry?: () => void;
}) {
  if (loading)
    return (
      <div className="feedback" role="status">
        <LoaderCircle className="animate-spin" size={21} /> Loading…
      </div>
    );
  if (error)
    return (
      <div className="feedback error" role="alert">
        <AlertTriangle size={21} /> <span>{error}</span>
        {retry && (
          <button className="button secondary" onClick={retry}>
            Try again
          </button>
        )}
      </div>
    );
  if (empty)
    return (
      <div className="feedback">
        <Inbox size={23} /> {empty}
      </div>
    );
  return null;
}

export function Dialog({
  title,
  children,
  close,
  busy,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <h2 id="dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}
