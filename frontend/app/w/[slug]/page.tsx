"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Boxes,
  Check,
  ChevronRight,
  Package,
  Receipt,
  Store,
  Wallet,
} from "lucide-react";
import { useApp, workspacePath } from "@/components/app/app-context";
import { isWorkspaceManager } from "@/components/app/workspace-navigation";
import {
  WorkspaceEmpty,
  WorkspaceHeading,
  WorkspaceLink,
  WorkspaceNotice,
  workspaceButton,
} from "@/components/app/workspace-ui";
import { getCatalogSummary, type CatalogSummary } from "@/lib/catalog-api";
import { businessToday } from "@/lib/datetime";
import { formatMoney } from "@/lib/money";
import { getDailyReport, type ReportDay } from "@/lib/reports-api";
import { listSales, type SaleSummary } from "@/lib/sales-api";
import { Select } from "@/components/ui/select";
import { useStoreSelection } from "@/lib/use-store-selection";

export default function DashboardPage() {
  const { user, current } = useApp();
  const store = useStoreSelection(current.id);
  const manager = isWorkspaceManager(current.role);
  const base = workspacePath(current.slug);
  const accessible = store.stores.filter((location) => location.accessible);
  const today = businessToday(current.timezone);

  return (
    <div className="space-y-7">
      <WorkspaceHeading
        title={`Welcome, ${user.fullName.trim().split(/\s+/)[0]}`}
        description={current.name}
        actions={
          store.storeId ? (
            <WorkspaceLink href={base + "/sales"}>
              <Store size={17} aria-hidden /> Open checkout
            </WorkspaceLink>
          ) : undefined
        }
      />
      {store.loading ? (
        <WorkspaceNotice>Finding your stores…</WorkspaceNotice>
      ) : store.error ? (
        <WorkspaceNotice
          error
          action={
            <button
              type="button"
              className={workspaceButton.secondary}
              onClick={() => void store.refresh()}
            >
              Try again
            </button>
          }
        >
          We couldn’t load your stores.
        </WorkspaceNotice>
      ) : store.storeId ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold">
              Showing stock and totals for
            </span>
            {accessible.length > 1 ? (
              <Select
                ariaLabel="Overview store"
                className="flex min-h-11 w-full max-w-xs items-center justify-between rounded-lg border border-line bg-surface px-3 text-sm"
                value={store.storeId}
                onValueChange={store.select}
                options={accessible.map(({ id, name }) => ({
                  value: id,
                  label: name,
                }))}
              />
            ) : (
              <span className="text-sm font-medium text-muted">
                {store.selectedStore?.name}
              </span>
            )}
          </div>
          <StoreOverview
            key={JSON.stringify([current.id, store.storeId, today, manager])}
            storeId={store.storeId}
            today={today}
            manager={manager}
          />
        </>
      ) : (
        <WorkspaceEmpty
          icon={Store}
          title={
            manager ? "Set up a store" : "You don’t have access to a store yet"
          }
          description={
            manager
              ? "A store keeps track of its own stock and sales. Add a selling location to get started."
              : "Ask your workspace owner or manager to give you access to a selling location."
          }
          action={
            manager ? (
              <WorkspaceLink href={base + "/stores"} primary>
                Manage stores
              </WorkspaceLink>
            ) : undefined
          }
        />
      )}
    </div>
  );
}

function StoreOverview({
  storeId,
  today,
  manager,
}: {
  storeId: string;
  today: string;
  manager: boolean;
}) {
  const { current } = useApp();
  const base = workspacePath(current.slug);
  const [summary, setSummary] = useState<CatalogSummary>();
  const [totals, setTotals] = useState<ReportDay>();
  const [recent, setRecent] = useState<SaleSummary[]>();
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const tenantId = current.id;

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      getCatalogSummary(tenantId, storeId),
      manager
        ? getDailyReport(tenantId, storeId, today, today)
        : Promise.resolve(null),
      listSales(tenantId, { limit: 5 }),
    ]).then(([stock, daily, sales]) => {
      if (!active) return;
      setSummary(
        stock.status === "fulfilled" ? stock.value.summary : undefined,
      );
      setTotals(
        daily.status === "fulfilled" ? daily.value?.report.totals : undefined,
      );
      setRecent(sales.status === "fulfilled" ? sales.value.sales : undefined);
      setError(
        [stock, daily, sales].some((result) => result.status === "rejected"),
      );
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [tenantId, storeId, today, manager, attempt]);

  const showSetup = manager && summary && recent?.length === 0;
  const setupSteps = [
    {
      name: "Add a product",
      detail: "Enter its name and selling price.",
      path: "/products",
      done: Boolean(summary?.productCount),
    },
    {
      name: "Record the stock you have",
      detail: "Enter the quantity on the shelf.",
      path: "/inventory",
      done: Boolean(summary && summary.unitsOnHand > 0),
    },
    {
      name: "Make your first sale",
      detail: "Open a cash shift in Checkout, then take payment.",
      path: "/sales",
      done: Boolean(recent?.length),
    },
  ];
  const next = setupSteps.find((step) => !step.done);
  const actions = [
    {
      label: "Products",
      detail: manager
        ? "Add or update what you sell"
        : "Look up what your store sells",
      path: "/products",
      icon: Package,
    },
    {
      label: "Inventory",
      detail: "Check what’s in stock",
      path: "/inventory",
      icon: Boxes,
    },
    {
      label: "Cash shifts",
      detail: "Review counter shifts",
      path: "/sales/shifts",
      icon: Wallet,
    },
    ...(manager
      ? [
          {
            label: "Reports",
            detail: "Review sales and refunds",
            path: "/reports",
            icon: BarChart3,
          },
        ]
      : []),
  ];
  const metrics = [
    ...(manager
      ? [
          {
            label: "Sales after refunds",
            value:
              totals && formatMoney(totals.netSalesMinor, current.currencyCode),
          },
          { label: "Completed sales", value: totals?.salesCount },
        ]
      : []),
    { label: "Products you sell", value: summary?.productCount },
    { label: "Units in stock", value: summary?.unitsOnHand },
  ];

  return (
    <>
      {loading && (
        <WorkspaceNotice>Loading your business overview…</WorkspaceNotice>
      )}
      {error && (
        <WorkspaceNotice
          error
          action={
            <button
              type="button"
              className={workspaceButton.secondary}
              onClick={() => {
                setError(false);
                setLoading(true);
                setAttempt((value) => value + 1);
              }}
            >
              Try again
            </button>
          }
        >
          Some information couldn’t load. You can still use the workspace.
        </WorkspaceNotice>
      )}
      {showSetup && next && (
        <section
          aria-labelledby="start-selling"
          className="grid gap-5 rounded-2xl border border-accent/25 bg-accent/8 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
        >
          <div>
            <h2
              id="start-selling"
              className="text-2xl font-semibold tracking-tight"
            >
              Get ready to sell
            </h2>
            <p className="mt-1.5 mb-4 text-sm text-muted">
              {setupSteps.filter((step) => step.done).length} of{" "}
              {setupSteps.length} steps complete
            </p>
            <WorkspaceLink href={base + next.path} primary>
              {next.name}
              <ChevronRight size={16} aria-hidden />
            </WorkspaceLink>
          </div>
          <ol className="divide-y divide-line">
            {setupSteps.map((step, index) => (
              <li
                key={step.path}
                className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <span
                  aria-label={step.done ? "Complete" : undefined}
                  className="grid size-7 shrink-0 place-items-center rounded-full border border-line bg-surface text-xs font-semibold"
                >
                  {step.done ? (
                    <Check size={15} className="text-success-ink" aria-hidden />
                  ) : (
                    index + 1
                  )}
                </span>
                <span>
                  <Link
                    href={base + step.path}
                    className="block text-sm font-semibold hover:underline"
                  >
                    {step.name}
                  </Link>
                  <span className="block text-xs text-muted">
                    {step.detail}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {!loading && metrics.some(({ value }) => value !== undefined) && (
        <section
          aria-labelledby="today-summary"
          className="rounded-xl border border-line bg-surface"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 id="today-summary" className="font-semibold">
              Store summary
            </h2>
            {manager && (
              <span className="text-xs text-muted">Sales for today</span>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-b-xl bg-line md:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
            {metrics.map(({ label, value }) => (
              <div key={label} className="min-w-0 bg-surface px-4 py-4 sm:px-5">
                <dt className="text-xs font-medium text-muted sm:text-sm">
                  {label}
                </dt>
                <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
                  {value === undefined
                    ? "Unavailable"
                    : typeof value === "number"
                      ? value.toLocaleString()
                      : value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="recent-sales"
          className="min-w-0 rounded-xl border border-line bg-surface"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div>
              <h2 id="recent-sales" className="font-semibold">
                Recent sales
              </h2>
              <p className="text-xs text-muted">
                Across the stores you can access
              </p>
            </div>
            <Link
              href={base + "/sales/history"}
              className="text-sm font-semibold text-accent-ink hover:underline"
            >
              Sales history
            </Link>
          </div>
          {recent?.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {recent.map((sale) => (
                <li key={sale.id}>
                  <Link
                    href={base + "/sales/" + encodeURIComponent(sale.id)}
                    className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-4 py-3 last:rounded-b-xl hover:bg-surface-2 sm:gap-3 sm:px-5"
                  >
                    <Receipt size={17} className="text-muted" aria-hidden />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {sale.orderNumber}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {sale.storeName}
                      </span>
                    </span>
                    <span className="text-right text-sm font-semibold tabular-nums">
                      {formatMoney(sale.grandTotalMinor, sale.currencyCode)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-line px-5 py-5 text-sm text-muted">
              {loading
                ? "Loading recent sales…"
                : recent
                  ? "Completed sales will appear here with links to their receipts."
                  : "Recent sales are unavailable."}
            </p>
          )}
        </section>
        <section
          aria-labelledby="quick-actions"
          className="rounded-xl border border-line bg-surface"
        >
          <h2 id="quick-actions" className="px-5 py-4 font-semibold">
            Quick actions
          </h2>
          <ul className="divide-y divide-line border-t border-line">
            {actions.map(({ label, detail, path, icon: Icon }) => (
              <li key={path}>
                <Link
                  href={base + path}
                  className="flex items-center gap-3 px-5 py-3 last:rounded-b-xl hover:bg-surface-2"
                >
                  <Icon
                    size={18}
                    className="shrink-0 text-accent-ink"
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className="block text-xs text-muted">{detail}</span>
                  </span>
                  <ArrowUpRight
                    size={15}
                    className="shrink-0 text-muted"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
