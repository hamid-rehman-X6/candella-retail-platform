"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listStores, type StoreLocation } from "@/lib/store-api";

function storePreference(tenantId: string, nextId?: string) {
  try {
    const key = `candella.store.${tenantId}`;
    if (nextId !== undefined) sessionStorage.setItem(key, nextId);
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useStoreSelection(tenantId: string) {
  const [loaded, setLoaded] = useState<{
    tenantId: string;
    stores: StoreLocation[];
    error: string;
  }>();
  const [selection, setSelection] = useState<{
    tenantId: string;
    id: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const loadID = useRef(0);

  const refresh = useCallback(async () => {
    const requestID = ++loadID.current;
    setLoading(true);
    try {
      const data = await listStores(tenantId);
      if (requestID !== loadID.current) return;
      const stored = storePreference(tenantId);
      const selected =
        data.stores.find((store) => store.id === stored && store.accessible) ??
        data.stores.find((store) => store.isDefault && store.accessible) ??
        data.stores.find((store) => store.accessible);
      setSelection({ tenantId, id: selected?.id ?? "" });
      setLoaded({ tenantId, stores: data.stores, error: "" });
    } catch (cause) {
      if (requestID !== loadID.current) return;
      setSelection({ tenantId, id: "" });
      setLoaded({
        tenantId,
        stores: [],
        error:
          cause instanceof Error ? cause.message : "Could not load stores.",
      });
    } finally {
      if (requestID === loadID.current) setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    const requestRef = loadID;
    const timer = setTimeout(() => {
      void refresh();
    }, 0);
    return () => {
      clearTimeout(timer);
      requestRef.current++;
    };
  }, [refresh]);

  const current = loaded?.tenantId === tenantId ? loaded : undefined;
  const stores = current?.stores ?? [];
  const storeId = selection?.tenantId === tenantId ? selection.id : "";
  const selectedStore = stores.find((store) => store.id === storeId) ?? null;
  function select(id: string) {
    if (!stores.some((store) => store.id === id && store.accessible)) return;
    setSelection({ tenantId, id });
    storePreference(tenantId, id);
  }

  return {
    stores,
    storeId,
    selectedStore,
    select,
    loading: loading || !current,
    error: current?.error ?? "",
    refresh,
  };
}
