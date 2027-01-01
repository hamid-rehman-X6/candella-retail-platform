"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Plus,
  Search,
} from "lucide-react";
import { useApp, workspacePath } from "@/components/app/app-context";
import { SidebarLinks } from "@/components/app/sidebar";
import { WorkspaceDialog } from "@/components/app/workspace-dialog";
import {
  home,
  isWorkspaceManager,
  navigation,
  settings,
  workspaceLocation,
  workspaceRoleName,
  type WorkspaceDestination,
} from "@/components/app/workspace-navigation";
import { logout } from "@/lib/auth-api";
import { clearSession } from "@/lib/session-store";
import { toast } from "@/lib/toast";
import { industryLabel } from "@/lib/industries";
import { initials } from "@/lib/user-name";
import { ThemeToggle } from "@/components/ui/theme-toggle";

type Panel = "navigation" | "business" | "account" | "search";

export function Topbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, workspaces, current } = useApp();
  const base = workspacePath(current.slug);
  const currentSection = workspaceLocation(pathname.slice(base.length));
  const [panel, setPanel] = useState<Panel | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    function openSearch(event: KeyboardEvent) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector('dialog[open], [aria-modal="true"]')
      ) {
        event.preventDefault();
        setPanel("search");
      }
    }
    window.addEventListener("keydown", openSearch);
    return () => window.removeEventListener("keydown", openSearch);
  }, []);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
      clearSession();
      setPanel(null);
      toast.success("Signed out");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  function close() {
    setPanel(null);
  }
  const iconButton =
    "grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-foreground";

  return (
    <header className="sticky top-0 z-30 flex min-w-0 items-center gap-1.5 border-b border-line bg-canvas-raised px-2.5 py-2 sm:gap-3 sm:px-5 print:hidden">
      <button
        type="button"
        onClick={() => setPanel("navigation")}
        aria-label="Open navigation"
        aria-haspopup="dialog"
        className={iconButton + " lg:hidden"}
      >
        <Menu size={20} aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => setPanel("business")}
        aria-haspopup="dialog"
        aria-label={`Switch business, current business ${current.name}`}
        className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-1.5 text-left hover:bg-surface-2 sm:px-2"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent/15 text-sm font-bold text-accent-ink">
          {initials(current.name)}
        </span>
        <span className="min-w-0 truncate text-sm font-semibold">
          {current.name}
        </span>
        <ChevronDown size={14} className="shrink-0 text-muted" aria-hidden />
      </button>
      {currentSection.path && (
        <span className="hidden min-w-0 items-center gap-3 text-sm text-muted md:flex">
          <ChevronRight size={15} aria-hidden />
          <span className="truncate">{currentSection.label}</span>
        </span>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
        <button
          type="button"
          onClick={() => setPanel("search")}
          aria-label="Find a page"
          aria-haspopup="dialog"
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm text-muted hover:bg-surface-2 sm:border sm:border-line sm:px-3"
        >
          <Search size={17} aria-hidden />
          <span className="hidden sm:inline">Find a page</span>
          <kbd className="ml-2 hidden rounded border border-line px-1.5 text-[11px] lg:inline">
            Ctrl / ⌘ K
          </kbd>
        </button>
        <ThemeToggle className="size-11" />
        <button
          type="button"
          onClick={() => setPanel("account")}
          aria-label="Your account"
          aria-haspopup="dialog"
          className={iconButton}
        >
          <span className="grid size-8 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-foreground">
            {initials(user.fullName)}
          </span>
        </button>
      </div>
      {panel === "navigation" && (
        <WorkspaceDialog title="Workspace navigation" onClose={close} drawer>
          <SidebarLinks onNavigate={close} />
        </WorkspaceDialog>
      )}
      {panel === "business" && (
        <WorkspaceDialog title="Switch business" onClose={close}>
          <div className="p-3">
            {workspaces.map((business) => (
              <Link
                key={business.id}
                href={workspacePath(business.slug)}
                onClick={close}
                aria-current={business.id === current.id ? "true" : undefined}
                className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 hover:bg-surface-2"
              >
                <div className="min-w-0">
                  <span className="block text-sm font-semibold break-words">
                    {business.name}
                  </span>
                  <span className="text-xs text-muted">
                    {industryLabel(business.industryType)},{" "}
                    {workspaceRoleName(business.role)}
                  </span>
                </div>
                {business.id === current.id && (
                  <Check
                    size={17}
                    className="shrink-0 text-accent-ink"
                    aria-hidden
                  />
                )}
              </Link>
            ))}
            <Link
              href={`/onboarding?from=${encodeURIComponent(current.slug)}`}
              onClick={close}
              className="mt-2 flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold hover:bg-surface-2"
            >
              <Plus size={17} aria-hidden /> Set up another business
            </Link>
          </div>
        </WorkspaceDialog>
      )}
      {panel === "account" && (
        <WorkspaceDialog title="Your account" onClose={close}>
          <div className="space-y-3 p-4">
            <div>
              <p className="font-semibold break-words">{user.fullName}</p>
              <p className="text-sm break-words text-muted">{user.email}</p>
            </div>
            {user.mfaEnabled ? (
              <p className="text-sm text-muted">Two-step sign-in is enabled.</p>
            ) : (
              <Link
                href="/two-factor/setup"
                onClick={close}
                className="block rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-surface-2"
              >
                Set up two-step sign-in
              </Link>
            )}
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleLogout()}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-surface-2"
            >
              <LogOut size={17} aria-hidden />{" "}
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </WorkspaceDialog>
      )}
      {panel === "search" && (
        <WorkspaceSearch
          base={base}
          manager={isWorkspaceManager(current.role)}
          onClose={close}
        />
      )}
    </header>
  );
}

function WorkspaceSearch({
  base,
  manager,
  onClose,
}: {
  base: string;
  manager: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const resultList = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const destinations: WorkspaceDestination[] = [
    home,
    ...navigation.flatMap((group) => group.items),
    ...settings,
  ];
  const matches = destinations.filter(
    (entry) =>
      (!entry.manager || manager) &&
      `${entry.label} ${entry.description}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <WorkspaceDialog title="Find a page" onClose={onClose}>
      <div className="p-4">
        <label htmlFor="workspace-search" className="sr-only">
          Search workspace pages
        </label>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!query.trim() || !matches[0]) return;
            router.push(base + matches[0].path);
            onClose();
          }}
        >
          <input
            id="workspace-search"
            data-initial-focus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" && matches.length) {
                event.preventDefault();
                resultList.current?.querySelector("a")?.focus();
              }
            }}
            type="search"
            placeholder="Try receipts, stock or team"
            className="min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm"
          />
        </form>
        <ul
          ref={resultList}
          className="mt-3 max-h-[min(22rem,50dvh)] overflow-y-auto"
        >
          {matches.map((entry) => (
            <li key={entry.path}>
              <Link
                href={base + entry.path}
                onClick={onClose}
                className="flex items-center gap-3 rounded-lg p-2.5 hover:bg-surface-2"
              >
                <entry.icon
                  size={17}
                  className="shrink-0 text-muted"
                  aria-hidden
                />
                <span>
                  <span className="block text-sm font-semibold">
                    {entry.label}
                  </span>
                  <span className="block text-xs text-muted">
                    {entry.description}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {!matches.length && (
          <p role="status" className="py-3 text-sm text-muted">
            No pages match. Try a shorter search.
          </p>
        )}
      </div>
    </WorkspaceDialog>
  );
}
