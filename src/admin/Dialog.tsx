import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** While true the dialog cannot be dismissed. */
  busy?: boolean;
}

/** Native modal: the browser handles focus, Escape and the inert background. */
export function Dialog({ title, onClose, children, busy = false }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // File inputs inside the dialog also emit a bubbling `cancel`.
        if (event.target !== ref.current) return;
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="bg-surface backdrop:bg-ink-950/50 m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-e4)] sm:m-auto sm:max-w-xl sm:rounded-3xl sm:p-7"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id={titleId} className="text-ink-900 text-lg font-semibold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Cerrar"
          className="text-ink-600 hover:bg-ink-100 -mr-2 grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full disabled:opacity-40"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="bg-danger-100 text-danger-700 rounded-xl px-4 py-3 text-sm font-medium"
    >
      {children}
    </p>
  );
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Algo falló. Inténtalo de nuevo.';
