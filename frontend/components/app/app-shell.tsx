"use client";

import { useState } from "react";
import { AppProvider } from "@/components/app/app-context";
import { Sidebar } from "@/components/app/sidebar";
import { Topbar } from "@/components/app/topbar";
import type { AuthUser, Workspace } from "@/lib/auth-api";
import "./workspace.css";

export function AppShell({
  user,
  workspaces,
  current,
  children,
}: {
  user: AuthUser;
  workspaces: Workspace[];
  current: Workspace;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <AppProvider user={user} workspaces={workspaces} current={current}>
      <div className="workspace-shell min-h-screen bg-canvas print:bg-white">
        <a
          href="#workspace-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-surface focus:px-4 focus:py-3"
        >
          Skip to content
        </a>
        <Sidebar
          collapsed={collapsed}
          onToggle={() => setCollapsed((value) => !value)}
        />
        <div
          className={
            collapsed ? "lg:pl-[4.5rem] print:pl-0" : "lg:pl-60 print:pl-0"
          }
        >
          <Topbar />
          <main
            id="workspace-content"
            tabIndex={-1}
            className="workspace-content mx-auto w-full max-w-[90rem] min-w-0 scroll-mt-20 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 print:max-w-none print:p-0"
          >
            {children}
          </main>
        </div>
      </div>
    </AppProvider>
  );
}
