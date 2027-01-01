"use client";

import {
  WorkspaceEmpty,
  WorkspaceHeading,
  WorkspaceLink,
  WorkspaceNotice,
  workspaceButton,
  WorkspaceStoreStatus,
} from "@/components/app/workspace-ui";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { ArrowDownToLine, ClipboardCheck, Search } from "lucide-react";
import { useApp, workspacePath } from "@/components/app/app-context";
import { useStoreSelection } from "@/lib/use-store-selection";
import { formatDateTime } from "@/lib/datetime";
import { Select } from "@/components/ui/select";
import { Modal, modalButton } from "@/components/ui/modal";
import { ReorderPanel } from "@/components/inventory/reorder-panel";
import {
  getCatalogSummary,
  listMovements,
  listStock,
  recordMovement,
  type Movement,
  type CatalogSummary,
  type StockItem,
} from "@/lib/catalog-api";

const field =
  "w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent";

export default function InventoryPage() {
  const { current } = useApp();
  const {
    stores,
    storeId,
    select: selectStore,
    loading: storesLoading,
    error: storeError,
    refresh: retryStores,
  } = useStoreSelection(current.id);
  const editable = current.role === "owner" || current.role === "admin";
  const [items, setItems] = useState<StockItem[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [summary, setSummary] = useState<CatalogSummary | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState<StockItem | null>(null);
  const movementFormId = useId();
  const [kind, setKind] = useState<"receive" | "count">("receive");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const requestKey = useRef<string | null>(null);
  const loadID = useRef(0);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [reorderItem, setReorderItem] = useState<StockItem | null>(null);
  const [reorderVersion, setReorderVersion] = useState(0);

  const refresh = useCallback(
    async (q = search) => {
      if (!storeId) return;
      const requestID = ++loadID.current;
      setLoading(true);
      setListError("");
      try {
        const [stock, ledger, counts] = await Promise.all([
          listStock(current.id, storeId, q),
          listMovements(current.id, storeId),
          getCatalogSummary(current.id, storeId),
        ]);
        if (requestID !== loadID.current) return;
        setItems(stock.items);
        setMovements(ledger.movements);
        setSummary(counts.summary);
        setReorderVersion((v) => v + 1);
        setOffset(0);
        setHasMore(stock.items.length === 100);
      } catch (e) {
        if (requestID !== loadID.current) return;
        setListError(
          e instanceof Error ? e.message : "Could not load inventory.",
        );
      } finally {
        if (requestID === loadID.current) setLoading(false);
      }
    },
    [current.id, storeId, search],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void refresh(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [refresh, search, storeId]);

  function changeStore(id: string) {
    if (busy) return;
    loadID.current++;
    setItems([]);
    setMovements([]);
    setSummary(null);
    setSelected(null);
    setReorderItem(null);
    requestKey.current = null;
    selectStore(id);
  }

  function closeMovement() {
    requestKey.current = null;
    setSelected(null);
  }

  function open(item: StockItem, nextKind: "receive" | "count") {
    if (busy) return;
    requestKey.current = null;
    setSelected(item);
    setKind(nextKind);
    setQuantity(nextKind === "count" ? String(item.quantity) : "");
    setNote("");
    setError("");
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!selected || busy) return;
    const amount = Number(quantity);
    if (
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      amount > 1_000_000_000 ||
      (kind === "receive" && amount === 0)
    ) {
      setError(
        kind === "receive"
          ? "Enter a whole number greater than zero."
          : "Enter a whole number of zero or more.",
      );
      return;
    }
    if (kind === "count" && !note.trim()) {
      setError("Add a reason for this count correction.");
      return;
    }
    setBusy(true);
    setError("");
    requestKey.current ??= crypto.randomUUID();
    try {
      if (kind === "receive")
        await recordMovement(current.id, {
          idempotencyKey: requestKey.current,
          storeId,
          variantId: selected.variantId,
          kind,
          quantity: amount,
          note,
        });
      else
        await recordMovement(current.id, {
          idempotencyKey: requestKey.current,
          storeId,
          variantId: selected.variantId,
          kind,
          countedQuantity: amount,
          note,
        });
      requestKey.current = null;
      setSelected(null);
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save stock movement.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function loadMore() {
    const nextOffset = offset + 100;
    const requestID = loadID.current;
    try {
      const result = await listStock(current.id, storeId, search, nextOffset);
      if (requestID !== loadID.current) return;
      setItems((previous) => [...previous, ...result.items]);
      setOffset(nextOffset);
      setHasMore(result.items.length === 100);
    } catch (e) {
      if (requestID !== loadID.current) return;
      setError(e instanceof Error ? e.message : "Could not load more stock.");
    }
  }

  if (!storeId) {
    return (
      <div className="space-y-6">
        <WorkspaceHeading
          title="Inventory"
          description="Check what’s on the shelf and record stock coming in or going out."
        />
        <WorkspaceStoreStatus
          loading={storesLoading}
          error={storeError}
          retry={() => void retryStores()}
          settingsHref={
            editable ? workspacePath(current.slug, "/stores") : undefined
          }
        />
      </div>
    );
  }
  return (
    <div className="space-y-7">
      <div>
        <WorkspaceHeading
          title="Inventory"
          description="Check what’s on the shelf and record stock coming in or going out."
        />
      </div>
      <label className="block max-w-xs text-sm font-medium">
        Store
        <Select
          ariaLabel="Inventory store"
          className={`${field} mt-2`}
          value={storeId}
          onValueChange={changeStore}
          disabled={busy}
          options={[
            ...(!storeId ? [{ value: "", label: "Select a store" }] : []),
            ...stores
              .filter((store) => store.accessible)
              .map((store) => ({
                value: store.id,
                label: `${store.name}${store.isDefault ? " (default)" : ""}`,
              })),
          ]}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Product options", summary?.variantCount ?? "—"],
          ["Units in stock", summary?.unitsOnHand ?? "—"],
          ["Out of stock", summary?.outOfStock ?? "—"],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-line bg-surface p-5"
          >
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      {editable && (
        <ReorderPanel
          key={storeId}
          tenantId={current.id}
          slug={current.slug}
          storeId={storeId}
          version={reorderVersion}
          selected={reorderItem}
          onClose={() => setReorderItem(null)}
          onConfigured={() => void refresh()}
        />
      )}
      <label className="relative block max-w-xl">
        <span className="sr-only">Search inventory</span>
        <Search className="absolute top-3 left-3 text-muted" size={17} />
        <input
          className={`${field} pl-10`}
          placeholder="Search by product, item code or barcode"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-danger-ink"
        >
          {error}
        </p>
      )}
      {listError ? (
        <WorkspaceNotice
          error
          action={
            <button
              type="button"
              className={workspaceButton.secondary}
              onClick={() => void refresh()}
            >
              Try again
            </button>
          }
        >
          {listError}
        </WorkspaceNotice>
      ) : loading ? (
        <WorkspaceNotice>Loading inventory…</WorkspaceNotice>
      ) : items.length === 0 ? (
        <WorkspaceEmpty
          title={search ? "No matching stock" : "No stock items yet"}
          description={
            search
              ? "Try another product name or item code."
              : editable
                ? "Add a product first. Then record how many units are on the shelf."
                : "Products and stock quantities appear here when a manager adds them."
          }
          action={
            search ? (
              <button
                type="button"
                className={workspaceButton.secondary}
                onClick={() => setSearch("")}
              >
                Clear search
              </button>
            ) : (
              <WorkspaceLink href={workspacePath(current.slug, "/products")}>
                {editable ? "Go to products" : "View products"}
              </WorkspaceLink>
            )
          }
        />
      ) : (
        <div
          className="overflow-x-auto rounded-xl border border-line bg-surface"
          role="region"
          aria-label="Stock levels"
          tabIndex={0}
        >
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Product / variant</th>
                <th className="px-5 py-3 font-medium">Item code</th>
                <th className="px-5 py-3 font-medium">In stock</th>
                <th className="px-5 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.map((item) => (
                <tr key={item.variantId}>
                  <td className="px-5 py-4">
                    <span className="font-medium">{item.productName}</span>
                    <span className="ml-2 text-muted">{item.variantName}</span>
                  </td>
                  <td className="px-5 py-4 font-mono text-muted">{item.sku}</td>
                  <td
                    className={`px-5 py-4 font-semibold ${item.quantity === 0 ? "text-warning-ink" : ""}`}
                  >
                    {item.quantity}
                  </td>
                  <td className="px-5 py-4">
                    {editable && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => open(item, "receive")}
                          className="rounded-lg border border-line px-2 py-1.5 text-xs hover:border-accent"
                        >
                          Receive stock
                        </button>
                        <button
                          type="button"
                          onClick={() => open(item, "count")}
                          className="rounded-lg border border-line px-2 py-1.5 text-xs hover:border-accent"
                        >
                          Update count
                        </button>
                        <button
                          type="button"
                          onClick={() => setReorderItem(item)}
                          className="cursor-pointer rounded-lg border border-line px-2 py-1.5 text-xs hover:border-accent"
                        >
                          {item.reorderThreshold == null
                            ? "Set alert"
                            : `Alert ≤ ${item.reorderThreshold}`}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hasMore && (
        <button
          type="button"
          onClick={() => void loadMore()}
          className="rounded-xl border border-line px-4 py-2 text-sm"
        >
          Load more
        </button>
      )}
      <section>
        <h2 className="text-lg font-semibold">Stock history</h2>
        <p className="mt-1 text-sm text-muted">
          Vendor deliveries, stock receipts, count corrections and sales appear
          here after they are saved.
        </p>
        <div className="mt-4 space-y-2">
          {movements.length === 0 ? (
            <p className="rounded-xl border border-line p-5 text-sm text-muted">
              No stock movements yet.
            </p>
          ) : (
            movements.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 text-sm"
              >
                <div>
                  <p className="font-medium">
                    {m.productName} · {m.variantName}
                  </p>
                  <p className="mt-1 text-muted">
                    {m.kind === "receive"
                      ? "Received"
                      : m.kind === "purchase"
                        ? "Vendor delivery"
                        : m.kind === "sale"
                          ? "Sold"
                          : m.kind === "return"
                            ? "Returned by customer"
                            : "Count corrected"}{" "}
                    · {m.sku} · {formatDateTime(m.createdAt, current.timezone)}
                  </p>
                  {m.note && <p className="mt-1 text-muted">{m.note}</p>}
                  {m.orderId && (
                    <Link
                      href={workspacePath(current.slug, `/sales/${m.orderId}`)}
                      className="mt-1 inline-block text-xs text-accent-ink hover:underline"
                    >
                      Open sale receipt
                    </Link>
                  )}
                  {m.purchaseOrderId && (
                    <Link
                      href={workspacePath(
                        current.slug,
                        `/purchases/${m.purchaseOrderId}`,
                      )}
                      className="mt-1 inline-block text-xs text-accent-ink hover:underline"
                    >
                      Open purchase order
                    </Link>
                  )}
                </div>
                <div className="text-right">
                  <p
                    className={
                      m.delta >= 0 ? "text-success-ink" : "text-warning-ink"
                    }
                  >
                    {m.delta >= 0 ? "+" : ""}
                    {m.delta}
                  </p>
                  <p className="text-xs text-muted">
                    {m.quantityBefore} → {m.quantityAfter}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
      <Modal
        open={!!selected}
        onClose={closeMovement}
        busy={busy}
        icon={
          kind === "receive" ? (
            <ArrowDownToLine size={20} />
          ) : (
            <ClipboardCheck size={20} />
          )
        }
        title={kind === "receive" ? "Receive stock" : "Correct count"}
        description={
          selected
            ? `${selected.productName} · ${selected.variantName} · ${selected.quantity} on hand now`
            : undefined
        }
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={closeMovement}
              className={modalButton.secondary}
            >
              Cancel
            </button>
            <button
              type="submit"
              form={movementFormId}
              disabled={busy}
              className={modalButton.primary}
            >
              {busy
                ? "Saving…"
                : kind === "receive"
                  ? "Receive stock"
                  : "Save count"}
            </button>
          </>
        }
      >
        <form
          id={movementFormId}
          onSubmit={(e) => void submit(e)}
          className="space-y-4"
        >
          <label className="block text-sm font-medium">
            {kind === "receive" ? "Quantity received" : "Counted quantity"}
            <input
              className={`${field} mt-1.5`}
              type="number"
              inputMode="numeric"
              min={kind === "receive" ? 1 : 0}
              step={1}
              required
              value={quantity}
              onChange={(e) => {
                requestKey.current = null;
                setQuantity(e.target.value);
              }}
            />
          </label>
          <label className="block text-sm font-medium">
            {kind === "receive" ? "Reference" : "Reason"}{" "}
            <span className="font-normal text-muted">
              {kind === "receive" ? "(optional)" : "(required)"}
            </span>
            <textarea
              className={`${field} mt-1.5 resize-y`}
              rows={2}
              maxLength={500}
              required={kind === "count"}
              placeholder={
                kind === "receive"
                  ? "e.g. Supplier delivery 1024"
                  : "e.g. Physical count after damage"
              }
              value={note}
              onChange={(e) => {
                requestKey.current = null;
                setNote(e.target.value);
              }}
            />
          </label>
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-danger-ink"
            >
              {error}
            </p>
          )}
        </form>
      </Modal>
    </div>
  );
}
