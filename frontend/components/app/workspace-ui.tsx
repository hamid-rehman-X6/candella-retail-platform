import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export const workspaceButton = {
  primary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-accent-bright disabled:opacity-50",
  secondary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-line-strong hover:bg-surface-2 disabled:opacity-50",
};

export function WorkspaceHeading({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-[-0.045em] break-words sm:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function WorkspaceEmpty({
  title,
  description,
  icon: Icon,
  action,
  className,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-6 sm:p-8",
        className,
      )}
    >
      {Icon && <Icon size={22} className="text-accent-ink" aria-hidden />}
      <div>
        <p className="font-semibold text-foreground">{title}</p>
        <p className="mt-1 max-w-lg text-sm leading-relaxed text-muted">
          {description}
        </p>
      </div>
      {action}
    </div>
  );
}

export function WorkspaceNotice({
  children,
  error = false,
  action,
}: {
  children: ReactNode;
  error?: boolean;
  action?: ReactNode;
}) {
  return (
    <div
      role={error ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm",
        error
          ? "border-danger-ink/25 bg-danger-ink/5 text-danger-ink"
          : "border-line bg-surface-2 text-muted",
      )}
    >
      <span>{children}</span>
      {action}
    </div>
  );
}

export function WorkspaceLink({
  href,
  children,
  primary = false,
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={primary ? workspaceButton.primary : workspaceButton.secondary}
    >
      {children}
    </Link>
  );
}

export function WorkspaceStoreStatus({
  loading,
  error,
  retry,
  settingsHref,
}: {
  loading: boolean;
  error: string;
  retry: () => void;
  settingsHref?: string;
}) {
  if (loading) return <WorkspaceNotice>Finding your stores…</WorkspaceNotice>;
  if (error)
    return (
      <WorkspaceNotice
        error
        action={
          <button
            type="button"
            className={workspaceButton.secondary}
            onClick={retry}
          >
            Try again
          </button>
        }
      >
        We couldn’t load your stores.
      </WorkspaceNotice>
    );
  return (
    <WorkspaceEmpty
      title="No store available"
      description={
        settingsHref
          ? "Add a selling location to get started."
          : "Ask your workspace owner or manager for access to a store."
      }
      action={
        settingsHref && (
          <WorkspaceLink href={settingsHref}>Manage stores</WorkspaceLink>
        )
      }
    />
  );
}
