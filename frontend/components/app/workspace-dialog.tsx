"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export function WorkspaceDialog({
  title,
  onClose,
  children,
  drawer = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    const initialFocus = dialog?.querySelector<HTMLElement>(
      "[data-initial-focus]",
    );
    initialFocus?.focus();
    return () => {
      if (dialog?.open) dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const { top, bottom, left, right } =
            event.currentTarget.getBoundingClientRect();
          if (
            event.clientY < top ||
            event.clientY > bottom ||
            event.clientX < left ||
            event.clientX > right
          )
            onClose();
        }
      }}
      className={cn(
        "workspace-dialog fixed max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border border-line bg-canvas-raised p-0 text-foreground shadow-xl backdrop:bg-black/45",
        drawer
          ? "inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(20rem,90%)] max-w-none"
          : "inset-0 m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl",
      )}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-canvas-raised px-4 py-2">
        <h2 id={titleId} className="text-base font-semibold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2"
        >
          <X size={19} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  );
}
