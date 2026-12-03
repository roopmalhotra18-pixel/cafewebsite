import { AlertTriangle, X } from 'lucide-react';

interface GoogleSignInButtonProps {
  onClick: () => void;
  loading?: boolean;
  label?: string;
}

export function GoogleSignInButton({
  onClick,
  loading = false,
  label = 'Sign in with Google',
}: GoogleSignInButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="gsi-material-button"
      aria-label={label}
    >
      <div className="gsi-material-button-state" />
      <div className="gsi-material-button-content-wrapper">
        <div className="gsi-material-button-icon">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            style={{ display: 'block' }}
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
        </div>
        <span className="gsi-material-button-contents">
          {loading ? 'Connecting Google...' : label}
        </span>
        <span style={{ display: 'none' }}>{label}</span>
      </div>
    </button>
  );
}

export interface SheetConfirmRequest {
  title: string;
  description: string;
  details: string[];
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
}

interface SheetConfirmModalProps {
  request: SheetConfirmRequest | null;
  busy?: boolean;
  onCancel: () => void;
}

export function SheetConfirmModal({ request, busy = false, onCancel }: SheetConfirmModalProps) {
  if (!request) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-label={request.title}
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#161913] border border-[#465a24]/25 dark:border-[#9cb36b]/30 shadow-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <h4 className="font-display text-xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
              {request.title}
            </h4>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Cancel confirmation"
            className="p-1 text-[#6f7866] hover:text-[#1f2419] dark:hover:text-[#f7f8f3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#4a5343] dark:text-[#c5cbbd] leading-relaxed">
          {request.description}
        </p>

        {request.details.length > 0 && (
          <ul className="p-3.5 rounded-xl bg-[#faf8f3] dark:bg-[#121510] border border-[#465a24]/15 dark:border-[#9cb36b]/20 text-xs text-[#4a5343] dark:text-[#c5cbbd] space-y-1.5">
            {request.details.map((line, i) => (
              <li key={i}>• {line}</li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 rounded-full text-xs font-semibold border border-[#465a24]/25 dark:border-[#9cb36b]/30 text-[#4a5343] dark:text-[#c5cbbd] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => request.onConfirm()}
            disabled={busy}
            className="px-5 py-2 rounded-full text-xs font-semibold bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#38481c] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Applying...' : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
