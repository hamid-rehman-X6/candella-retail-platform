"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { LogoMark } from "@/components/ui/logo";
import { useApp, workspacePath } from "@/components/app/app-context";
import {
  home,
  isWorkspaceManager,
  navigation,
  workspaceLocation,
  type WorkspaceDestination,
} from "@/components/app/workspace-navigation";
import { cn } from "@/lib/cn";

export function SidebarLinks({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { current } = useApp();
  const pathname = usePathname();
  const base = workspacePath(current.slug);
  const location = workspaceLocation(pathname.slice(base.length));
  const manager = isWorkspaceManager(current.role);

  function item(destination: WorkspaceDestination) {
    const Icon = destination.icon;
    const href = base + destination.path;
    const active =
      location.path === destination.path ||
      (destination.path === "/settings" &&
        ["/stores", "/staff", "/taxes", "/promotions"].includes(location.path));
    return (
      <Link
        key={href}
        href={href}
        onClick={onNavigate}
        title={collapsed ? destination.label : undefined}
        aria-current={
          active ? (pathname === href ? "page" : "location") : undefined
        }
        className={cn(
          "flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          collapsed && "justify-center px-0",
          active
            ? "bg-accent/15 font-semibold text-accent-ink"
            : "text-muted hover:bg-surface-2 hover:text-foreground",
        )}
      >
        <Icon size={17} className="shrink-0" aria-hidden />
        <span className={collapsed ? "sr-only" : undefined}>
          {destination.label}
        </span>
      </Link>
    );
  }

  return (
    <nav
      aria-label="Workspace navigation"
      className="flex-1 overflow-y-auto px-3 py-3"
    >
      {item(home)}
      {navigation.map((group) => (
        <section
          key={group.title}
          aria-label={group.title}
          className="mt-4 border-t border-line pt-2.5"
        >
          {!collapsed && (
            <p className="px-3 pt-1 pb-1.5 text-xs font-semibold text-subtle">
              {group.title}
            </p>
          )}
          <div className="space-y-0.5">
            {group.items
              .filter(
                (entry: WorkspaceDestination) => !entry.manager || manager,
              )
              .map(item)}
          </div>
        </section>
      ))}
    </nav>
  );
}

export function Sidebar({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const { current } = useApp();
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-canvas-raised lg:flex print:hidden",
        collapsed ? "w-[4.5rem]" : "w-60",
      )}
    >
      <div
        className={cn(
          "flex h-16 shrink-0 items-center justify-between gap-2 px-4",
          collapsed && "justify-center px-0",
        )}
      >
        {!collapsed && (
          <Link
            href={workspacePath(current.slug)}
            className="flex min-w-0 items-center gap-2 font-semibold tracking-tight"
          >
            <LogoMark className="size-7 shrink-0" /> Candella
          </Link>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          title={collapsed ? "Expand navigation" : "Collapse navigation"}
          className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2"
        >
          {collapsed ? (
            <PanelLeftOpen size={17} aria-hidden />
          ) : (
            <PanelLeftClose size={17} aria-hidden />
          )}
        </button>
      </div>
      <SidebarLinks collapsed={collapsed} />
    </aside>
  );
}
