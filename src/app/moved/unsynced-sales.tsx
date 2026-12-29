"use client";

import { useEffect, useState } from "react";

import { openDatabase, STORES } from "@/lib/offline/db";
import type { OfflineSale } from "@/lib/offline/types";

const money = (value: number) =>
  `${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ETB`;

/**
 * Every sale still in this browser's outbox, for all shops and statuses.
 * Synced sales are deleted from it, so whatever is left was never confirmed.
 */
async function readOutbox(): Promise<OfflineSale[]> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const request = db.transaction(STORES.OFFLINE_SALES, "readonly").objectStore(STORES.OFFLINE_SALES).getAll();
    request.onsuccess = () => resolve(request.result as OfflineSale[]);
    request.onerror = () => reject(request.error);
  });
}

export function UnsyncedSales({ newHost }: { newHost: string }) {
  const [sales, setSales] = useState<OfflineSale[]>([]);

  useEffect(() => {
    readOutbox()
      .then((all) => setSales(all.sort((a, b) => a.createdAt.localeCompare(b.createdAt))))
      // No IndexedDB (private window, old browser) means nothing was queued here.
      .catch(() => {});
  }, []);

  if (sales.length === 0) return null;

  return (
    <section aria-labelledby="unsynced-title" className="mt-10 rounded-lg border border-amber-300 bg-amber-50 p-4">
      <h2 id="unsynced-title" className="font-semibold text-amber-950">
        {sales.length === 1 ? "1 sale" : `${sales.length} sales`} on this device may not have been saved
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-amber-900">
        These were made offline. Check Orders on {newHost} first, then enter again only the ones that are missing.
      </p>

      <ul className="mt-4 divide-y divide-amber-200 text-sm text-amber-950">
        {sales.map((sale) => (
          <li key={sale.clientSaleId} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span>{new Date(sale.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
              <span className="font-semibold tabular-nums">{money(sale.totalAmount)}</span>
            </div>
            <ul className="mt-1 text-amber-900">
              {sale.items.map((item, index) => (
                <li key={index}>
                  {item.name || "Product"}: {item.quantity} {item.unit} × {money(item.unitPrice)}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-amber-900">
              Paid by {sale.paymentMethod.replaceAll("_", " ").toLowerCase()}
              {sale.customerName ? `, customer ${sale.customerName}` : ""}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
