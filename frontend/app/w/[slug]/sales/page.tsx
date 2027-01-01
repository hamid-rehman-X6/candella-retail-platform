"use client";

import {
  WorkspaceEmpty,
  WorkspaceHeading,
  WorkspaceLink,
  WorkspaceStoreStatus,
} from "@/components/app/workspace-ui";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Minus, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import { useApp, workspacePath } from "@/components/app/app-context";
import { useStoreSelection } from "@/lib/use-store-selection";
import { useCounter } from "@/lib/use-counter";
import { Select } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/modal";
import { ShiftPanel } from "@/components/app/shift-panel";
import { ApiError } from "@/lib/api";
import { listStock, type StockItem } from "@/lib/catalog-api";
import { formatMoney, minorDigits, parseMoney } from "@/lib/money";
import { checkout } from "@/lib/sales-api";
import { price, type PriceResult } from "@/lib/pricing";
import {
  getDiscountSettings,
  listPromotions,
  usableOn,
  type Promotion,
} from "@/lib/promotions-api";
import {
  DiscountPanel,
  parsePercent,
  promotionLabel,
  type OrderDiscount,
} from "@/components/app/discount-panel";
import { listCustomers, type Customer } from "@/lib/customers-api";

type CartLine = { item: StockItem; quantity: number };

const field =
  "w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent";
const button =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-black hover:bg-accent-bright disabled:cursor-not-allowed disabled:opacity-50";

export default function SalesPage() {
  const { current } = useApp();
  return <SalesWorkspace key={current.id} />;
}

function SalesWorkspace() {
  const { current } = useApp();
  const {
    stores,
    storeId,
    select: selectStore,
    loading: storesLoading,
    error: storeError,
    refresh: retryStores,
  } = useStoreSelection(current.id);
  const counter = useCounter(current.id, storeId);
  const shiftOpen = !!counter.register?.openSession;
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const requestKey = useRef<string | null>(null);
  const scanGeneration = useRef(0);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<StockItem[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cash, setCash] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [nextStoreId, setNextStoreId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState<Customer[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [cashierLimitBps, setCashierLimitBps] = useState(0);
  const [linePromotions, setLinePromotions] = useState<Record<string, string>>(
    {},
  );
  const [orderDiscount, setOrderDiscount] = useState<OrderDiscount>({
    mode: "none",
  });
  const manager = current.role === "owner" || current.role === "admin";

  useEffect(() => {
    let cancelled = false;
    // Promotions are optional; without them the till simply sells at price.
    void Promise.all([
      listPromotions(current.id),
      getDiscountSettings(current.id),
    ])
      .then(([promos, settings]) => {
        if (cancelled) return;
        setPromotions(promos.promotions);
        setCashierLimitBps(settings.settings.cashierLimitBps);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [current.id]);

  // Promotions run by business day in the workspace's timezone.
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: current.timezone,
  }).format(new Date());
  const usable = promotions.filter((p) => usableOn(p, today));
  const orderPromotions = usable.filter((p) => p.appliesTo === "order");
  const itemPromotions = usable.filter((p) => p.appliesTo === "item");

  function changeDiscount(next: OrderDiscount) {
    setOrderDiscount(next);
    requestKey.current = null;
  }

  function changeLinePromotion(variantId: string, promotionId: string) {
    setLinePromotions((old) => ({ ...old, [variantId]: promotionId }));
    requestKey.current = null;
  }

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void listCustomers(current.id, customerSearch)
        .then(({ customers }) => {
          if (!cancelled)
            setCustomerResults(customers.filter((c) => c.status === "active"));
        })
        .catch(() => {
          if (!cancelled) setCustomerResults([]);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [current.id, customerSearch]);

  function changeStore(id: string) {
    if (busy || id === storeId) return;
    if (cart.length) {
      setNextStoreId(id);
      return;
    }
    switchStore(id);
  }

  function switchStore(id: string) {
    scanGeneration.current++;
    setCart([]);
    setResults([]);
    setCash("");
    setSearch("");
    setCustomer(null);
    setCustomerSearch("");
    setLinePromotions({});
    setOrderDiscount({ mode: "none" });
    requestKey.current = null;
    setLoading(true);
    selectStore(id);
    setNextStoreId(null);
  }

  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    const generation = scanGeneration.current;
    const timer = setTimeout(
      async () => {
        try {
          const data = await listStock(current.id, storeId, search);
          if (!cancelled && generation === scanGeneration.current) {
            setResults(data.items);
            setError("");
          }
        } catch (e) {
          if (!cancelled && generation === scanGeneration.current) {
            setResults([]);
            setError(
              e instanceof Error ? e.message : "Could not load products.",
            );
          }
        } finally {
          if (!cancelled && generation === scanGeneration.current)
            setLoading(false);
        }
      },
      search ? 200 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [current.id, storeId, search]);

  function add(item: StockItem) {
    if (item.quantity <= 0) {
      setError(`${item.sku} is out of stock. Receive stock before selling it.`);
      return;
    }
    const existing = cart.find(
      (line) => line.item.variantId === item.variantId,
    );
    if (existing && existing.quantity >= item.quantity) {
      setError(`Only ${item.quantity} unit(s) of ${item.sku} are available.`);
      return;
    }
    setCart((old) => {
      const currentLine = old.find(
        (line) => line.item.variantId === item.variantId,
      );
      if (currentLine) {
        return old.map((line) =>
          line.item.variantId === item.variantId
            ? { item, quantity: Math.min(line.quantity + 1, item.quantity) }
            : line,
        );
      }
      return [...old, { item, quantity: 1 }];
    });
    requestKey.current = null;
    setError("");
    setSearch("");
    searchRef.current?.focus();
  }

  async function scan(e: FormEvent) {
    e.preventDefault();
    if (!storeId) return;
    const query = search.trim();
    if (!query) return;
    const generation = scanGeneration.current;
    try {
      // Fetch on Enter as well, so a fast barcode scanner does not wait for debounce.
      const data = await listStock(current.id, storeId, query);
      if (generation !== scanGeneration.current) return;
      setResults(data.items);
      const exact = data.items.find(
        (item) =>
          item.sku.toLowerCase() === query.toLowerCase() ||
          item.barcode?.toLowerCase() === query.toLowerCase(),
      );
      if (exact) add(exact);
      else if (data.items.length === 0)
        setError("No matching product. Check the SKU or barcode.");
    } catch (e) {
      if (generation !== scanGeneration.current) return;
      setError(e instanceof Error ? e.message : "Could not search products.");
    }
  }

  function changeQuantity(variantId: string, quantity: number) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return;
    setCart((old) =>
      old.map((line) =>
        line.item.variantId === variantId
          ? { ...line, quantity: Math.min(quantity, line.item.quantity) }
          : line,
      ),
    );
    requestKey.current = null;
    setError("");
  }

  function remove(variantId: string) {
    setCart((old) => old.filter((line) => line.item.variantId !== variantId));
    requestKey.current = null;
    setError("");
  }

  // The same discounts and tax the server applies; it re-checks on confirm.
  const promotionById = new Map(usable.map((p) => [p.id, p]));
  const asDiscount = (p: Promotion) =>
    p.kind === "amount"
      ? { amountMinor: p.amountMinor ?? 0 }
      : { percentBps: p.percentBps ?? 0 };
  const lineChoice = (variantId: string) => {
    const id = linePromotions[variantId];
    return id ? promotionById.get(id) : undefined;
  };
  const hasItemPromotion = cart.some(
    ({ item }) => !!lineChoice(item.variantId),
  );
  const manualBps =
    orderDiscount.mode === "manual"
      ? parsePercent(orderDiscount.percent)
      : null;
  const orderPromotion =
    orderDiscount.mode === "promotion"
      ? promotionById.get(orderDiscount.promotionId)
      : undefined;
  let discountProblem = "";
  if (orderDiscount.mode === "manual") {
    if (manualBps === null)
      discountProblem = "Enter the discount as a percentage, e.g. 10.";
    else if (orderDiscount.reason.trim().length < 3)
      discountProblem = "Enter a reason for the discount.";
    else if (!manager && manualBps > cashierLimitBps)
      discountProblem = "This discount is above your limit.";
  }
  const subtotalAtPrice = cart.reduce(
    (sum, line) => sum + line.item.priceMinor * line.quantity,
    0,
  );
  if (orderPromotion && subtotalAtPrice < orderPromotion.minSubtotalMinor)
    discountProblem = `${orderPromotion.name} needs a bill of at least ${formatMoney(orderPromotion.minSubtotalMinor, current.currencyCode)}.`;
  let priced: PriceResult | null = null;
  try {
    priced = price(
      cart.map(({ item, quantity }) => {
        const promo = lineChoice(item.variantId);
        return {
          lineMinor: item.priceMinor * quantity,
          quantity,
          item: promo ? asDiscount(promo) : undefined,
          taxRateBps: item.taxRateBps,
          taxInclusive: item.taxInclusive,
        };
      }),
      orderPromotion
        ? asDiscount(orderPromotion)
        : manualBps !== null && !discountProblem
          ? { percentBps: manualBps }
          : undefined,
    );
  } catch (e) {
    discountProblem = e instanceof Error ? e.message : "Check the discount.";
  }
  const subtotal = priced?.subtotalMinor ?? subtotalAtPrice;
  const discountTotal = priced?.discountMinor ?? 0;
  const includedTax = priced?.includedTaxMinor ?? 0;
  const addedTax = priced?.addedTaxMinor ?? 0;
  const total = priced?.totalMinor ?? subtotal;
  const cashMinor = parseMoney(cash, current.currencyCode);
  const change = cashMinor === null ? null : cashMinor - total;
  const canSell =
    !!storeId &&
    shiftOpen &&
    cart.length > 0 &&
    !discountProblem &&
    Number.isSafeInteger(total) &&
    total <= 1_000_000_000_000 &&
    cashMinor !== null &&
    cashMinor >= total &&
    !busy;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSell || cashMinor === null) return;
    setBusy(true);
    setError("");
    requestKey.current ??= crypto.randomUUID();
    try {
      const { sale } = await checkout(current.id, {
        storeId,
        registerId: counter.registerId,
        customerId: customer?.id,
        idempotencyKey: requestKey.current,
        items: cart.map(({ item, quantity }) => ({
          variantId: item.variantId,
          quantity,
          promotionId: lineChoice(item.variantId)?.id,
        })),
        cashReceivedMinor: cashMinor,
        discount:
          orderDiscount.mode === "promotion"
            ? { promotionId: orderDiscount.promotionId }
            : orderDiscount.mode === "manual" && manualBps !== null
              ? { percentBps: manualBps, reason: orderDiscount.reason.trim() }
              : undefined,
      });
      router.push(workspacePath(current.slug, `/sales/${sale.id}`));
    } catch (e) {
      // Keep the same key for retry if the network failed after the sale committed.
      setError(e instanceof Error ? e.message : "Checkout failed. Try again.");
      // The shift was closed from another screen: show the counter as it is now.
      if (e instanceof ApiError && e.code === "shift_required")
        void counter.refresh();
      setBusy(false);
    }
  }

  if (!storeId) {
    return (
      <div className="space-y-6">
        <WorkspaceHeading
          title="Checkout"
          description="Add products, take a cash payment and open the receipt."
        />
        <WorkspaceStoreStatus
          loading={storesLoading}
          error={storeError}
          retry={() => void retryStores()}
          settingsHref={
            manager ? workspacePath(current.slug, "/stores") : undefined
          }
        />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <WorkspaceHeading
        title="Checkout"
        description="Add products, take a cash payment and open the receipt."
        actions={
          <>
            <div className="flex flex-wrap gap-3">
              <Link
                href={workspacePath(current.slug, "/sales/shifts")}
                className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:border-accent/50"
              >
                Cash shifts
              </Link>
              <Link
                href={workspacePath(current.slug, "/sales/history")}
                className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:border-accent/50"
              >
                Sales history
              </Link>
            </div>
          </>
        }
      />
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-danger-ink"
        >
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-4">
        <label className="block w-full max-w-xs text-sm font-medium">
          Selling from
          <Select
            ariaLabel="Selling store"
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
          <span className="mt-1 block text-xs text-muted">
            Switching stores clears the current cart.
          </span>
        </label>
        {storeId && counter.registers.length > 0 && (
          <label className="block w-full max-w-xs text-sm font-medium">
            Counter
            <Select
              ariaLabel="Counter"
              className={`${field} mt-2`}
              value={counter.registerId}
              onValueChange={counter.select}
              disabled={busy}
              options={counter.registers.map((register) => ({
                value: register.id,
                label: `${register.name}${register.openSession ? " (open)" : ""}`,
              }))}
            />
            <span className="mt-1 block text-xs text-muted">
              Choose the drawer where you’ll put the cash.
            </span>
          </label>
        )}
      </div>
      {counter.error && (
        <p role="alert" className="text-sm text-danger-ink">
          {counter.error}
        </p>
      )}
      {storeId && counter.register && (
        <ShiftPanel
          storeId={storeId}
          register={counter.register}
          onChanged={() => void counter.refresh()}
        />
      )}
      {storeId &&
        !counter.loading &&
        !counter.error &&
        counter.registers.length === 0 && (
          <WorkspaceEmpty
            title="This store has no cash counter"
            description={
              manager
                ? "Add a counter before taking cash at this store."
                : "Ask a manager to add a cash counter for this store."
            }
            action={
              manager ? (
                <WorkspaceLink
                  href={workspacePath(current.slug, "/sales/shifts")}
                >
                  Set up a counter
                </WorkspaceLink>
              ) : undefined
            }
          />
        )}

      {cart.length > 0 && (
        <a
          href="#checkout-payment"
          className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-4 text-sm font-semibold xl:hidden"
        >
          Go to payment ({cart.length} {cart.length === 1 ? "item" : "items"})
        </a>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
        <section className="space-y-4" aria-label="Product search">
          <form onSubmit={(e) => void scan(e)}>
            <label className="block text-sm font-medium">
              Find a product by name, item code or barcode
              <span className="relative mt-2 block">
                <Search className="absolute top-3 left-3 h-4 w-4 text-muted" />
                <input
                  ref={searchRef}
                  autoFocus
                  className={`${field} pl-10`}
                  placeholder="Scan a barcode or type to search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setLoading(true);
                  }}
                />
              </span>
            </label>
          </form>
          <div className="space-y-2">
            {loading ? (
              <p className="text-sm text-muted">Loading products…</p>
            ) : results.length === 0 ? (
              <div className="rounded-2xl border border-line bg-surface p-8 text-center text-sm text-muted">
                {search
                  ? "No matching stocked product."
                  : "No products available yet."}{" "}
                <Link
                  href={workspacePath(current.slug, "/inventory")}
                  className="text-accent-ink hover:underline"
                >
                  View inventory
                </Link>
              </div>
            ) : (
              results.map((item) => (
                <button
                  key={item.variantId}
                  type="button"
                  disabled={item.quantity === 0}
                  onClick={() => add(item)}
                  className="flex w-full items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-4 text-left transition-colors hover:border-accent/40 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {item.productName}
                      {item.variantName !== "Standard" &&
                        ` · ${item.variantName}`}
                    </span>
                    <span className="mt-1 block truncate font-mono text-xs text-muted">
                      {item.sku}
                      {item.barcode && ` · ${item.barcode}`}
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      {item.quantity} available
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold text-accent-ink">
                      {formatMoney(item.priceMinor, current.currencyCode)}
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      {item.quantity ? "Add to cart" : "Out of stock"}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        </section>

        <form
          onSubmit={(e) => void submit(e)}
          id="checkout-payment"
          tabIndex={-1}
          className="scroll-mt-24 rounded-xl border border-line bg-surface p-4 sm:p-5 xl:sticky xl:top-20"
        >
          <details className="mb-4 rounded-lg border border-line px-3 py-2">
            <summary className="cursor-pointer py-1 text-sm font-semibold">
              {customer
                ? `Customer: ${customer.name}`
                : "Add a customer (optional)"}
            </summary>
            <div className="mt-3 space-y-2 pb-2">
              <label className="block text-sm font-medium">
                Customer (optional)
                <input
                  className={`${field} mt-2`}
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search by name, phone or email"
                  disabled={busy}
                />
              </label>
              <Select
                ariaLabel="Customer for this sale"
                className={field}
                value={customer?.id ?? ""}
                disabled={busy}
                onValueChange={(id) => {
                  setCustomer(
                    customerResults.find((c) => c.id === id) ??
                      (customer?.id === id ? customer : null),
                  );
                  requestKey.current = null;
                }}
                options={[
                  { value: "", label: "Walk-in customer" },
                  ...[
                    ...(customer &&
                    !customerResults.some((c) => c.id === customer.id)
                      ? [customer]
                      : []),
                    ...customerResults,
                  ].map((c) => ({
                    value: c.id,
                    label: `${c.name}${c.phone ? ` · ${c.phone}` : ""} · ${c.id.slice(-4)}`,
                  })),
                ]}
              />
              <Link
                href={workspacePath(current.slug, "/customers")}
                className="text-xs text-accent-ink hover:underline"
              >
                Manage customers
              </Link>
            </div>
          </details>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShoppingCart className="h-5 w-5 text-accent-ink" /> Cart
            <span className="ml-auto text-xs font-normal text-muted">
              {cart.reduce((sum, line) => sum + line.quantity, 0)} items
            </span>
          </h2>
          {cart.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">
              Scan or select a stocked product to start.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-line border-t border-line">
              {cart.map(({ item, quantity }, index) => (
                <div key={item.variantId} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {item.productName}
                        {item.variantName !== "Standard" &&
                          ` · ${item.variantName}`}
                      </p>
                      <p className="mt-1 font-mono text-xs text-muted">
                        {item.sku}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(item.variantId)}
                      aria-label={`Remove ${item.productName} from cart`}
                      className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger-ink"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center rounded-lg border border-line">
                      <button
                        type="button"
                        disabled={quantity <= 1}
                        onClick={() =>
                          changeQuantity(item.variantId, quantity - 1)
                        }
                        aria-label={`Decrease quantity for ${item.productName}`}
                        className="grid size-10 place-items-center disabled:opacity-30"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        max={item.quantity}
                        value={quantity}
                        aria-label={`Quantity for ${item.productName}`}
                        onChange={(e) =>
                          changeQuantity(item.variantId, Number(e.target.value))
                        }
                        className="w-12 bg-transparent text-center text-sm outline-none"
                      />
                      <button
                        type="button"
                        disabled={quantity >= item.quantity}
                        onClick={() =>
                          changeQuantity(item.variantId, quantity + 1)
                        }
                        aria-label={`Increase quantity for ${item.productName}`}
                        className="grid size-10 place-items-center disabled:opacity-30"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="text-right text-sm font-medium">
                      {(priced?.lines[index]?.discountMinor ?? 0) > 0 && (
                        <span className="block text-xs font-normal text-muted line-through">
                          {formatMoney(
                            item.priceMinor * quantity,
                            current.currencyCode,
                          )}
                        </span>
                      )}
                      {formatMoney(
                        priced?.lines[index]?.netMinor ??
                          item.priceMinor * quantity,
                        current.currencyCode,
                      )}
                    </span>
                  </div>
                  {itemPromotions.length > 0 &&
                    orderDiscount.mode === "none" && (
                      <Select
                        ariaLabel={`Promotion for ${item.sku}`}
                        className="mt-2 w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-foreground"
                        value={lineChoice(item.variantId)?.id ?? ""}
                        disabled={busy}
                        onValueChange={(id) =>
                          changeLinePromotion(item.variantId, id)
                        }
                        options={[
                          { value: "", label: "No item promotion" },
                          ...itemPromotions.map((p) => ({
                            value: p.id,
                            label: promotionLabel(p, current.currencyCode),
                          })),
                        ]}
                      />
                    )}
                </div>
              ))}
            </div>
          )}
          {cart.length > 0 && (
            <div className="mb-4">
              <DiscountPanel
                value={orderDiscount}
                onChange={changeDiscount}
                promotions={orderPromotions}
                cashierLimitBps={cashierLimitBps}
                blockedByItems={hasItemPromotion}
                disabled={busy}
              />
              {discountProblem && (
                <p role="alert" className="mt-2 text-xs text-danger-ink">
                  {discountProblem}
                </p>
              )}
            </div>
          )}
          <div className="space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between text-muted">
              <span>Subtotal</span>
              <span>{formatMoney(subtotal, current.currencyCode)}</span>
            </div>
            {discountTotal > 0 && (
              <div className="flex justify-between text-success-ink">
                <span>Discount</span>
                <span>−{formatMoney(discountTotal, current.currencyCode)}</span>
              </div>
            )}
            {addedTax > 0 && (
              <div className="flex justify-between text-muted">
                <span>Tax added</span>
                <span>{formatMoney(addedTax, current.currencyCode)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold">
              <span>Total</span>
              <span>{formatMoney(total, current.currencyCode)}</span>
            </div>
            {includedTax > 0 && (
              <p className="text-right text-xs text-muted">
                Includes {formatMoney(includedTax, current.currencyCode)} tax
              </p>
            )}
          </div>
          <div className="mt-5 space-y-3">
            <label className="block text-sm font-medium">
              Cash received ({current.currencyCode})
              <input
                className={`${field} mt-2`}
                inputMode="decimal"
                placeholder="0.00"
                value={cash}
                onChange={(e) => {
                  setCash(e.target.value);
                  requestKey.current = null;
                }}
              />
            </label>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => {
                setCash(
                  (total / 10 ** minorDigits(current.currencyCode)).toFixed(
                    minorDigits(current.currencyCode),
                  ),
                );
                requestKey.current = null;
              }}
              className="text-xs text-accent-ink hover:underline disabled:opacity-40"
            >
              Exact cash
            </button>
            <div className="flex justify-between border-t border-line pt-3 text-sm">
              <span className="text-muted">Change due</span>
              <span className="font-semibold">
                {change !== null && change >= 0
                  ? formatMoney(change, current.currencyCode)
                  : "—"}
              </span>
            </div>
          </div>
          <button
            type="submit"
            disabled={!canSell}
            className={`${button} mt-5 w-full`}
          >
            {busy ? "Completing sale…" : "Complete sale and open receipt"}
          </button>
          {cart.length > 0 &&
            shiftOpen &&
            !busy &&
            (cashMinor === null || cashMinor < total) && (
              <p className="mt-3 text-sm text-muted">
                Enter enough cash to cover the total before completing the sale.
              </p>
            )}
          {!shiftOpen && counter.register && (
            <p className="mt-3 text-xs text-danger-ink">
              Open a shift on {counter.register.name} before taking cash.
            </p>
          )}
          <p className="mt-3 text-xs text-muted">
            Prices and stock are checked again when you confirm. The receipt
            shows the final charged amounts.
          </p>
        </form>
      </div>
      <ConfirmDialog
        open={nextStoreId !== null}
        title="Switch stores and clear this cart?"
        message="Stock is tracked separately at each store. Switching removes the items, customer and payment details from this sale."
        confirmLabel="Switch stores"
        onCancel={() => setNextStoreId(null)}
        onConfirm={() => {
          if (!busy && nextStoreId) switchStore(nextStoreId);
        }}
      />
    </div>
  );
}
