"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useApp, workspacePath } from "@/components/app/app-context";
import {
  isWorkspaceManager,
  settings,
  workspaceRoleName,
} from "@/components/app/workspace-navigation";
import {
  WorkspaceEmpty,
  WorkspaceHeading,
  WorkspaceLink,
} from "@/components/app/workspace-ui";
import { industryLabel } from "@/lib/industries";

export default function BusinessSettingsPage() {
  const { current } = useApp();
  if (!isWorkspaceManager(current.role)) {
    return (
      <WorkspaceEmpty
        title="Business settings are managed by your team"
        description="Ask a workspace owner or manager to change stores, team access, taxes or discounts."
        action={
          <WorkspaceLink href={workspacePath(current.slug)}>
            Back to overview
          </WorkspaceLink>
        }
      />
    );
  }
  return (
    <div className="space-y-7">
      <WorkspaceHeading
        title="Business settings"
        description="Manage how your business is set up in Candella."
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <nav
          aria-label="Business settings"
          className="divide-y divide-line rounded-xl border border-line bg-surface"
        >
          {settings.map(({ label, description, path, icon: Icon }) => (
            <Link
              key={path}
              href={workspacePath(current.slug, path)}
              className="flex items-center gap-4 px-4 py-4 first:rounded-t-xl last:rounded-b-xl hover:bg-surface-2 sm:px-5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent-ink">
                <Icon size={19} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block text-sm text-muted">{description}</span>
              </span>
              <ChevronRight
                size={17}
                className="shrink-0 text-muted"
                aria-hidden
              />
            </Link>
          ))}
        </nav>
        <section
          aria-labelledby="business-details"
          className="rounded-xl border border-line bg-surface p-5"
        >
          <h2 id="business-details" className="font-semibold">
            Your business
          </h2>
          <dl className="mt-4 space-y-3 text-sm">
            {[
              ["Business name", current.name],
              ["Business type", industryLabel(current.industryType)],
              ["Currency", current.currencyCode],
              ["Time zone", current.timezone.replaceAll("_", " ")],
              ["Your access", workspaceRoleName(current.role)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2"
              >
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
