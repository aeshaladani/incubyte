import { useEffect, useId, useRef } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmTone?: "danger" | "primary";
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  confirmTone = "danger",
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isPending, onCancel]);

  if (!open) {
    return null;
  }

  const confirmClasses =
    confirmTone === "danger"
      ? "bg-rose-600 text-white hover:bg-rose-700"
      : "bg-[#C84B31] text-white hover:bg-[#AE3D25]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#121620]/50 p-4 backdrop-blur-xs"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="w-full max-w-md rounded-2xl border border-[#E5DFD3] bg-white p-6 shadow-xl"
      >
        <h2 id={titleId} className="text-xl font-bold text-[#121620]">
          {title}
        </h2>
        <p id={descId} className="mt-2 text-sm text-[#535C6E]">
          {description}
        </p>

        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={isPending}
            onClick={onCancel}
            className="rounded-xl border border-[#D7CFC0] bg-white px-4 py-2 text-sm font-semibold text-[#121620] transition hover:bg-[#F3EFE6] disabled:opacity-50"
          >
            Keep it
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${confirmClasses}`}
          >
            {isPending ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
