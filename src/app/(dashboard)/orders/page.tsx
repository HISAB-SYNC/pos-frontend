"use client";

import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Filter,
  Landmark,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShoppingCart,
  Smartphone,
  TrendingDown,
  TrendingUp,
  WifiOff,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TablePagination, usePagination } from "@/components/shared/table-pagination";
import { useDismiss } from "@/hooks/use-dismiss";
import { useFormat } from "@/lib/i18n/use-format";
import { useT } from "@/lib/i18n/use-t";

import { ListSkeleton } from "@/components/shared/skeletons";
import { getOwedOnSale, getSales, processSaleReturn } from "@/lib/api/app-data";
import type { Sale } from "@/lib/api/types";
import {
  useOfflineStatus,
  getPendingSales,
  cacheSalesHistory,
  getCachedSalesHistory,
  offlineSaleToSale,
} from "@/lib/offline";
import { MOCK_IDS } from "@/lib/mock/data";
import { netQuantity, netSaleTotal, paidUnitPrice } from "@/lib/utils/sale-net";
import { exportToCsv } from "@/lib/utils/export";
import { useAuthStore } from "@/stores/auth-store";
import { useShopStore } from "@/stores/shop-store";

const PAGE_SIZE = 10;

type DatePreset = "ALL" | "TODAY" | "THIS_WEEK" | "THIS_MONTH" | "CUSTOM";

/* ------------------------------------------------------------------ */
/* Financial & Status Helpers                                         */
/* ------------------------------------------------------------------ */
function isSaleReturned(status?: string): boolean {
  const s = (status || "").toUpperCase();
  return s === "RETURNED" || s === "REFUNDED";
}

function isSalePartiallyReturned(status?: string): boolean {
  const s = (status || "").toUpperCase();
  return s === "PARTIAL_RETURN" || s === "PARTIALLY_REFUNDED";
}

function isSaleCancelled(status?: string): boolean {
  const s = (status || "").toUpperCase();
  return s === "CANCELLED" || s === "VOIDED";
}

function isSaleActive(status?: string): boolean {
  return !isSaleCancelled(status) && !isSaleReturned(status);
}

function computeSaleFinancials(sale: Sale) {
  if (isSaleCancelled(sale.status) || isSaleReturned(sale.status)) {
    return { revenue: 0, cogs: 0, netProfit: 0, marginPct: 0, hasCostData: false };
  }

  const revenue = netSaleTotal(sale);
  let cogs = 0;
  let hasCostData = false;

  if (sale.items && sale.items.length > 0) {
    for (const it of sale.items) {
      const rawCost =
        (it as any).costPrice ??
        (it as any).buyingPrice ??
        it.product?.buyingPrice ??
        (it.product as any)?.costPrice;
      const bp =
        rawCost !== undefined && rawCost !== null
          ? parseFloat(String(rawCost))
          : undefined;
      if (bp !== undefined && !isNaN(bp)) {
        cogs += netQuantity(it) * bp;
        hasCostData = true;
      }
    }
  }

  const netProfit = hasCostData ? revenue - cogs : undefined;
  const marginPct =
    netProfit !== undefined && revenue > 0 ? (netProfit / revenue) * 100 : undefined;

  return { revenue, cogs, netProfit, marginPct, hasCostData };
}

/**
 * Date range sent to the server for a preset, so the page only downloads the
 * sales it shows. "All Time" (and an empty custom range) loads everything.
 */
function getPresetRange(
  preset: DatePreset,
  startStr: string,
  endStr: string,
): { startDate?: string; endDate?: string } {
  const now = new Date();
  if (preset === "TODAY") {
    return { startDate: new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString() };
  }
  if (preset === "THIS_WEEK") {
    return { startDate: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString() };
  }
  if (preset === "THIS_MONTH") {
    return { startDate: new Date(now.getFullYear(), now.getMonth(), 1).toISOString() };
  }
  if (preset === "CUSTOM") {
    const range: { startDate?: string; endDate?: string } = {};
    if (startStr) {
      const start = new Date(startStr);
      start.setHours(0, 0, 0, 0);
      range.startDate = start.toISOString();
    }
    if (endStr) {
      const end = new Date(endStr);
      end.setHours(23, 59, 59, 999);
      range.endDate = end.toISOString();
    }
    return range;
  }
  return {};
}

function isDateInFilter(
  dateStr: string,
  preset: DatePreset,
  startStr: string,
  endStr: string,
): boolean {
  if (preset === "ALL") return true;
  const d = new Date(dateStr);
  const now = new Date();

  if (preset === "TODAY") {
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }

  if (preset === "THIS_WEEK") {
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return d >= oneWeekAgo && d <= now;
  }

  if (preset === "THIS_MONTH") {
    return (
      d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
    );
  }

  if (preset === "CUSTOM") {
    if (startStr) {
      const start = new Date(startStr);
      start.setHours(0, 0, 0, 0);
      if (d < start) return false;
    }
    if (endStr) {
      const end = new Date(endStr);
      end.setHours(23, 59, 59, 999);
      if (d > end) return false;
    }
    return true;
  }

  return true;
}

/* ------------------------------------------------------------------ */
/* Modal: Product Return & Refund Flow                                */
/* ------------------------------------------------------------------ */
function SaleReturnModal({
  sale,
  shopId,
  onClose,
  onSuccess,
}: {
  sale: Sale;
  shopId: string;
  onClose: () => void;
  onSuccess: (updatedSale: Sale) => void;
}) {
  const t = useT();
  const [returnItems, setReturnItems] = useState<
    Array<{
      productId: string;
      name: string;
      soldQty: number;
      unitPrice: number;
      returnQty: number;
      reason: string;
    }>
  >(() => {
    return (sale.items || [])
      .filter((it) => netQuantity(it) > 0)
      .map((it) => ({
        productId: it.productId,
        name: it.product?.name || it.name || t("orders.item"),
        soldQty: netQuantity(it),
        unitPrice: paidUnitPrice(it),
        returnQty: 0,
        reason: "Defective / Damaged",
      }));
  });

  const [refundMethod, setRefundMethod] = useState<string>("CASH");
  const [generalNotes, setGeneralNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const totalRefundAmount = useMemo(() => {
    return returnItems.reduce(
      (sum, item) => sum + item.returnQty * item.unitPrice,
      0,
    );
  }, [returnItems]);

  const totalReturnQty = useMemo(() => {
    return returnItems.reduce((sum, item) => sum + item.returnQty, 0);
  }, [returnItems]);

  // A return comes off what the customer still owes first; only the rest is cash.
  // A sale paid in full at the till cannot have a debt.
  const paidAtTill =
    sale.amountPaid !== undefined && sale.amountPaid !== null && Number(sale.amountPaid) >= Number(sale.totalAmount);
  const [owed, setOwed] = useState<number | null>(paidAtTill ? 0 : null);
  const [owedFailed, setOwedFailed] = useState(false);

  useEffect(() => {
    if (paidAtTill) return;
    let cancelled = false;
    getOwedOnSale(shopId, sale.id)
      .then((value) => !cancelled && setOwed(value))
      .catch(() => !cancelled && setOwedFailed(true));
    return () => {
      cancelled = true;
    };
  }, [paidAtTill, shopId, sale.id]);

  const refundRounded = Math.round(totalRefundAmount * 100) / 100;
  const offDebt = Math.min(owed ?? 0, refundRounded);
  const cashBack = Math.max(0, refundRounded - offDebt);

  function updateItemQty(productId: string, qty: number) {
    setReturnItems((prev) =>
      prev.map((item) => {
        if (item.productId === productId) {
          const clamped = Math.max(0, Math.min(item.soldQty, qty));
          return { ...item, returnQty: clamped };
        }
        return item;
      }),
    );
  }

  function updateItemReason(productId: string, reason: string) {
    setReturnItems((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, reason } : item,
      ),
    );
  }

  async function handleConfirmReturn(e: React.FormEvent) {
    e.preventDefault();
    if (totalReturnQty === 0) {
      setErrorMsg(t("orders.errNoQty"));
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const activeReturns = returnItems
        .filter((it) => it.returnQty > 0)
        .map((it) => ({
          productId: it.productId,
          quantity: it.returnQty,
          refundAmount: it.returnQty * it.unitPrice,
          reason: it.reason,
        }));

      const res = await processSaleReturn(shopId, sale.id, {
        items: activeReturns,
        refundMethod,
        notes: generalNotes || `Return for Receipt #${sale.id.slice(0, 8)}`,
      });

      const isAllReturned = returnItems.every(
        (it) => it.returnQty === it.soldQty,
      );
      const backendSale =
        (res as any)?.sale ?? (res as any)?.data?.sale ?? null;
      const resolvedStatus =
        backendSale?.status || (isAllReturned ? "RETURNED" : "PARTIAL_RETURN");

      const totalRefunded = activeReturns.reduce((sum, it) => sum + it.refundAmount, 0);
      const remainingTotal = Math.max(0, (parseFloat(String(sale.totalAmount || "0")) || 0) - totalRefunded);

      const remainingItems = (sale.items || []).map((it) => {
        const ret = activeReturns.find((r) => r.productId === it.productId);
        if (!ret) return it;
        return {
          ...it,
          quantity: Math.max(0, it.quantity - ret.quantity),
        };
      });

      const updated: Sale = {
        ...sale,
        ...(backendSale || {}),
        status: resolvedStatus,
        totalAmount: backendSale?.totalAmount ?? (isAllReturned ? sale.totalAmount : remainingTotal.toFixed(2)),
        items: backendSale?.items ?? (isAllReturned ? sale.items : remainingItems),
      };

      onSuccess(updated);
      onClose();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : t("orders.errReturnFailed");
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-indigo-50 text-[#5B4FE9] ring-1 ring-[#5B4FE9]/15">
              <RotateCcw className="size-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight text-zinc-900">
                {t("orders.returnTitle")}
              </h3>
              <p className="font-mono text-[10px] text-zinc-500">
                {t("orders.receiptCustomer", {
                  id: sale.id.slice(0, 8).toUpperCase(),
                  name: sale.customer?.name || t("orders.walkIn"),
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-md border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleConfirmReturn} className="mt-4 space-y-4 text-xs">
          {/* Items Selector */}
          <div className="space-y-2">
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              {t("orders.selectItems")}
            </label>
            <div className="max-h-56 overflow-y-auto divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-zinc-50/50 p-2">
              {returnItems.map((item) => (
                <div key={item.productId} className="py-2.5 px-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-zinc-900">{item.name}</p>
                      <p className="font-mono text-[10px] text-zinc-500">
                        {t("orders.soldLine", { qty: item.soldQty, price: item.unitPrice.toFixed(2) })}
                      </p>
                    </div>
                    {/* Stepper */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.productId, item.returnQty - 1)}
                        disabled={item.returnQty <= 0}
                        className="flex size-7 items-center justify-center rounded-md border border-zinc-200 bg-white font-bold text-zinc-700 shadow-2xs hover:bg-zinc-50 disabled:opacity-40 transition-colors"
                      >
                        -
                      </button>
                      <span className="font-mono font-bold text-zinc-900 w-6 text-center tabular-nums">
                        {item.returnQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.productId, item.returnQty + 1)}
                        disabled={item.returnQty >= item.soldQty}
                        className="flex size-7 items-center justify-center rounded-md border border-zinc-200 bg-white font-bold text-zinc-700 shadow-2xs hover:bg-zinc-50 disabled:opacity-40 transition-colors"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {item.returnQty > 0 && (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-dashed border-zinc-200">
                      <select
                        value={item.reason}
                        onChange={(e) => updateItemReason(item.productId, e.target.value)}
                        className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] text-zinc-800 focus:border-[#5B4FE9] focus:outline-hidden"
                      >
                        <option value="Defective / Damaged">{t("orders.reasonDefective")}</option>
                        <option value="Customer Changed Mind">{t("orders.reasonChangedMind")}</option>
                        <option value="Wrong Item Supplied">{t("orders.reasonWrongItem")}</option>
                        <option value="Expired / Quality Issue">{t("orders.reasonExpired")}</option>
                        <option value="Other">{t("orders.reasonOther")}</option>
                      </select>
                      <span className="font-mono font-bold text-[#5B4FE9] text-[11px] tabular-nums">
                        {t("orders.refundLine", { amount: (item.returnQty * item.unitPrice).toFixed(2) })}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Refund Tender Method */}
          <div className="space-y-1.5">
            <label className="font-semibold text-zinc-700">
              {t("orders.refundTender")}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "CASH", label: t("orders.cashRefund") },
                { id: "BANK", label: t("orders.bankReturn") },
                { id: "TELEBIRR", label: t("orders.telebirrReturn") },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRefundMethod(m.id)}
                  className={`rounded-md border py-2 text-center text-xs font-semibold transition-all ${
                    refundMethod === m.id
                      ? "border-slate-900 bg-slate-900 text-white shadow-2xs font-bold"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Refund Notes */}
          <div className="space-y-1">
            <label className="font-semibold text-zinc-700">
              {t("orders.returnNotes")}
            </label>
            <input
              type="text"
              value={generalNotes}
              onChange={(e) => setGeneralNotes(e.target.value)}
              placeholder={t("orders.returnNotesPlaceholder")}
              className="h-8.5 w-full rounded-md border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#5B4FE9] focus:outline-hidden"
            />
          </div>

          {/* Summary Box */}
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-zinc-900 block">
                {t("orders.totalRefund")}
              </span>
              <span className="text-[10px] text-zinc-500">
                {t.n("orders.itemsReturning", totalReturnQty)}
              </span>
            </div>
            <span className="font-mono text-base font-bold text-zinc-900 tabular-nums">
              {totalRefundAmount.toFixed(2)} {t("shared.etb")}
            </span>
          </div>

          {/* Debt and cash split */}
          {owed === null ? (
            <p role="status" className={`text-xs ${owedFailed ? "text-rose-700" : "text-zinc-500"}`}>
              {owedFailed ? t("orders.debtCheckFailed") : t("orders.checkingDebt")}
            </p>
          ) : (
            owed > 0 && (
              <dl className="rounded-md border border-amber-200 bg-amber-50/80 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-amber-900">
                  <dt>{t("orders.takenOffDebt")}</dt>
                  <dd className="font-mono tabular-nums">
                    {offDebt.toFixed(2)} {t("shared.etb")}
                  </dd>
                </div>
                <div className="flex items-center justify-between font-bold text-zinc-900">
                  <dt>{t("orders.cashToGiveBack")}</dt>
                  <dd className="font-mono text-base tabular-nums">
                    {cashBack.toFixed(2)} {t("shared.etb")}
                  </dd>
                </div>
              </dl>
            )
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-md border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors"
            >
              {t("shared.cancel")}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || totalReturnQty === 0 || owed === null}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-slate-800 active:scale-95 transition-all disabled:opacity-50"
            >
              <RotateCcw className="size-3.5 text-indigo-400" />
              <span>{isSubmitting ? t("orders.processing") : t("orders.confirmReturn")}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal: Digital Sale Receipt                                        */
/* ------------------------------------------------------------------ */
function SaleReceiptModal({
  sale,
  shopName,
  isCashier,
  onClose,
  onOpenReturn,
}: {
  sale: Sale | null;
  shopName: string;
  isCashier: boolean;
  onClose: () => void;
  onOpenReturn?: (sale: Sale) => void;
}) {
  const t = useT();
  const { formatDateTime } = useFormat();
  if (!sale) return null;

  const totalNum = parseFloat(String(sale.totalAmount || "0"));
  const subtotalNum = sale.subtotal
    ? parseFloat(String(sale.subtotal))
    : Math.round((totalNum / 1.15) * 100) / 100;
  const taxNum = sale.taxAmount
    ? parseFloat(String(sale.taxAmount))
    : Math.round((totalNum - subtotalNum) * 100) / 100;
  const discountNum = sale.discountAmount
    ? parseFloat(String(sale.discountAmount))
    : 0;
  const deliveryNum = sale.isDelivery
    ? parseFloat(String(sale.deliveryFee || "0"))
    : 0;

  const method = (sale.paymentMethod || "CASH").toUpperCase();
  const paymentMethodLabel =
    method === "BANK" || method === "CARD" || method === "BANK_TRANSFER"
      ? t("orders.payBank")
      : method === "TELEBIRR" || method === "MOBILE"
      ? t("orders.payTelebirr")
      : t("orders.payCash");

  const financials = computeSaleFinancials(sale);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900 ring-1 ring-zinc-200">
              <Receipt className="size-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight text-zinc-900">{t("orders.receiptTitle")}</h3>
              <p className="font-mono text-[10px] text-zinc-400">
                #RCP-{sale.id.slice(0, 8).toUpperCase()}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Receipt Body */}
        <div className="my-4 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 text-xs space-y-3">
          <div className="text-center pb-2 border-b border-dashed border-zinc-200">
            <h4 className="font-bold text-sm text-zinc-900">{shopName}</h4>
            <p className="text-[11px] text-zinc-500">{t("orders.registerName")}</p>
            <p className="mt-1 font-mono text-[10px] text-zinc-400">
              {formatDateTime(sale.createdAt)}
            </p>
          </div>

          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-500">{t("orders.customerLabel")}</span>
            <span className="font-semibold text-zinc-800">
              {sale.customer?.name || t("orders.walkInCustomer")}
            </span>
          </div>

          {/* Items List */}
          <div className="border-t border-b border-zinc-200/80 py-2 space-y-1.5">
            {sale.items && sale.items.length > 0 ? (
              sale.items.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="flex justify-between items-center text-[11px]"
                >
                  <div>
                    <p className="font-medium text-zinc-800">
                      {item.product?.name || item.name || t("orders.itemN", { n: idx + 1 })}
                    </p>
                    <p className="font-mono text-[10px] text-zinc-400 tabular-nums flex flex-wrap items-center gap-1.5">
                      <span>
                        {item.quantity} ×{" "}
                        {parseFloat(String(item.unitPrice || "0")).toFixed(2)} {t("shared.etb")}
                      </span>
                      {item.originalPrice !== undefined &&
                        item.originalPrice !== null &&
                        Math.abs(Number(item.originalPrice) - parseFloat(String(item.unitPrice || "0"))) > 0.01 && (
                          <span className="rounded bg-amber-100 px-1 py-0.2 text-[9px] font-bold text-amber-900 border border-amber-200">
                            {Number(item.originalPrice).toFixed(2)} → {parseFloat(String(item.unitPrice || "0")).toFixed(2)}
                          </span>
                        )}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                    {Number(
                      item.subtotal ?? item.quantity * (parseFloat(String(item.unitPrice || "0")) || 0),
                    ).toFixed(2)}{" "} {t("shared.etb")}</span>
                </div>
              ))
            ) : (
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-600">{t("orders.generalSale")}</span>
                <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                  {totalNum.toFixed(2)} {t("shared.etb")}
                </span>
              </div>
            )}
          </div>

          {/* Financial Breakdown */}
          <div className="space-y-1 text-[11px] pt-1">
            <div className="flex justify-between text-zinc-500">
              <span>{t("shared.subtotal")}:</span>
              <span className="font-mono tabular-nums">{subtotalNum.toFixed(2)} {t("shared.etb")}</span>
            </div>
            {taxNum > 0 && (
              <div className="flex justify-between text-zinc-500">
                <span>{t("orders.vat")}:</span>
                <span className="font-mono tabular-nums">{taxNum.toFixed(2)} {t("shared.etb")}</span>
              </div>
            )}
            {discountNum > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>{t("orders.discount")}:</span>
                <span className="font-mono tabular-nums">-{discountNum.toFixed(2)} {t("shared.etb")}</span>
              </div>
            )}
            {sale.isDelivery && (
              <div className="flex justify-between text-indigo-700">
                <span>{t("orders.deliveryFee")}:</span>
                <span className="font-mono tabular-nums">+{deliveryNum.toFixed(2)} {t("shared.etb")}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-zinc-200 pt-1.5 text-xs font-bold text-zinc-900">
              <span>{t("orders.totalAmount")}:</span>
              <span className="font-mono text-sm tabular-nums">
                {totalNum.toLocaleString()} {t("shared.etb")}
              </span>
            </div>
          </div>

          {/* Payment & Channel Details */}
          <div className="pt-2 border-t border-dashed border-zinc-200 space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="text-zinc-500">{t("orders.paymentMethod")}:</span>
              <span className="font-semibold text-zinc-800">{paymentMethodLabel}</span>
            </div>
            {sale.bankName && (
              <div className="flex justify-between">
                <span className="text-zinc-500">{t("orders.bankChannel")}:</span>
                <span className="font-semibold text-zinc-800">{sale.bankName}</span>
              </div>
            )}
            {sale.paymentReference && (
              <div className="flex justify-between">
                <span className="text-zinc-500">{t("orders.txRef")}:</span>
                <span className="font-mono font-semibold text-zinc-800">
                  {sale.paymentReference}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span className="text-zinc-500">{t("shared.status")}:</span>
              {isSaleCancelled(sale.status) ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] uppercase font-bold text-rose-700">
                  {t("orders.statusVoided")}
                </span>
              ) : isSaleReturned(sale.status) ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 font-mono text-[10px] uppercase font-bold text-purple-700">
                  {t("orders.statusRefunded")}
                </span>
              ) : isSalePartiallyReturned(sale.status) ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] uppercase font-bold text-amber-700">
                  {t("orders.statusPartRefunded")}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] uppercase font-bold text-emerald-700">
                  {t("orders.statusCompleted")}
                </span>
              )}
            </div>
          </div>

          {/* Manager/Admin Profit Insight */}
          {!isCashier && financials.netProfit !== undefined && (
            <div
              className={`rounded-md border p-2 text-[11px] space-y-0.5 ${
                financials.netProfit < 0
                  ? "border-rose-200 bg-rose-50/80 text-rose-900"
                  : "border-emerald-200 bg-emerald-50/80 text-emerald-900"
              }`}
            >
              <div className="flex justify-between font-semibold">
                <span>{t("orders.netMargin")}:</span>
                <span className="font-mono tabular-nums">
                  {financials.netProfit >= 0 ? "+" : ""}{financials.netProfit.toFixed(2)} {t("shared.etb")} ({financials.marginPct?.toFixed(1)}%)
                </span>
              </div>
              <div
                className={`flex justify-between text-[10px] ${
                  financials.netProfit < 0 ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                <span>{t("orders.cogs")}:</span>
                <span className="font-mono tabular-nums">{financials.cogs.toFixed(2)} {t("shared.etb")}</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
          {!isCashier && onOpenReturn && !isSaleCancelled(sale.status) && !isSaleReturned(sale.status) ? (
            <button
              type="button"
              onClick={() => onOpenReturn(sale)}
              className="inline-flex items-center gap-1.5 rounded-md border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-800 hover:bg-purple-100 transition-colors shadow-2xs"
            >
              <RotateCcw className="size-3.5" />
              <span>{t("orders.processReturn")}</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors shadow-2xs"
            >
              {t("shared.close")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-slate-800 transition-all active:scale-95"
            >
              <Printer className="size-3.5" />
              <span>{t("orders.printReceipt")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal: Financial Audit Report & Print Ledger                       */
/* ------------------------------------------------------------------ */
function FinancialAuditReportModal({
  sales,
  shopName,
  dateLabel,
  isCashier,
  onClose,
}: {
  sales: Sale[];
  shopName: string;
  dateLabel: string;
  isCashier: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const { formatTime } = useFormat();
  const activeSales = sales.filter((s) => isSaleActive(s.status));

  const totalRevenue = activeSales.reduce(
    (sum, s) => sum + netSaleTotal(s),
    0,
  );

  const totalCOGS = activeSales.reduce((sum, s) => {
    const f = computeSaleFinancials(s);
    return sum + (f.hasCostData ? f.cogs : 0);
  }, 0);

  const netGrossProfit = totalRevenue - totalCOGS;
  const overallMargin = totalRevenue > 0 ? (netGrossProfit / totalRevenue) * 100 : 0;

  // Tender Breakdown
  const cashTotal = activeSales
    .filter((s) => (s.paymentMethod || "").toUpperCase() === "CASH")
    .reduce((sum, s) => sum + netSaleTotal(s), 0);

  const bankTotal = activeSales
    .filter((s) => {
      const m = (s.paymentMethod || "").toUpperCase();
      return m === "BANK" || m === "CARD" || m === "BANK_TRANSFER";
    })
    .reduce((sum, s) => sum + netSaleTotal(s), 0);

  const telebirrTotal = activeSales
    .filter((s) => {
      const m = (s.paymentMethod || "").toUpperCase();
      return m === "TELEBIRR" || m === "MOBILE";
    })
    .reduce((sum, s) => sum + netSaleTotal(s), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-slate-900 text-indigo-400 shadow-2xs">
              <FileText className="size-4" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight text-zinc-900">
                {t("orders.auditTitle")}
              </h3>
              <p className="text-xs text-zinc-500">
                {t("orders.auditTimeframe", { shop: shopName, period: dateLabel })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Audit Content for print/review */}
        <div className="my-5 space-y-4 text-xs">
          {/* Top High-level Figures */}
          <div
            className={`grid gap-3 ${
              isCashier ? "grid-cols-2" : "grid-cols-3"
            }`}
          >
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                {t("orders.grossRevenue")}
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-zinc-900 tabular-nums">
                {Math.round(totalRevenue).toLocaleString()}{" "}
                <span className="text-xs font-normal text-zinc-500">{t("shared.etb")}</span>
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                {t.n("orders.transactions", activeSales.length)}
              </p>
            </div>

            {!isCashier && (
              <>
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    {t("orders.cogs")}
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-zinc-700 tabular-nums">
                    {Math.round(totalCOGS).toLocaleString()}{" "}
                    <span className="text-xs font-normal text-zinc-500">{t("shared.etb")}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">{t("orders.wholesaleBase")}</p>
                </div>

                <div
                  className={`rounded-xl border p-3.5 ${
                    netGrossProfit < 0
                      ? "border-rose-200/80 bg-rose-50/70"
                      : "border-emerald-200/80 bg-emerald-50/70"
                  }`}
                >
                  <p
                    className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                      netGrossProfit < 0 ? "text-rose-800" : "text-emerald-800"
                    }`}
                  >
                    {t("orders.netGrossProfit")}
                  </p>
                  <p
                    className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                      netGrossProfit < 0 ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {netGrossProfit >= 0 ? "+" : ""}
                    {Math.round(netGrossProfit).toLocaleString()}{" "}
                    <span
                      className={`text-xs font-normal ${
                        netGrossProfit < 0 ? "text-rose-600" : "text-emerald-600"
                      }`}
                    >
                      {t("shared.etb")}
                    </span>
                  </p>
                  <p
                    className={`mt-0.5 text-[11px] font-medium font-mono ${
                      netGrossProfit < 0 ? "text-rose-800" : "text-emerald-800"
                    }`}
                  >
                    {t("orders.marginPct", { pct: overallMargin.toFixed(1) })}
                  </p>
                </div>
              </>
            )}

            {isCashier && (
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  {t("orders.averageTicket")}
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-zinc-900 tabular-nums">
                  {activeSales.length > 0
                    ? Math.round(totalRevenue / activeSales.length).toLocaleString()
                    : 0}{" "}
                  <span className="text-xs font-normal text-zinc-500">{t("shared.etb")}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">{t("orders.perTransaction")}</p>
              </div>
            )}
          </div>

          {/* Tender Settlement Breakdown */}
          <div className="rounded-xl border border-zinc-200/80 bg-white p-4 space-y-2.5">
            <h4 className="font-mono font-bold text-zinc-900 text-[10px] uppercase tracking-wider">
              {t("orders.settlementBreakdown")}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex items-center justify-between rounded-lg border border-emerald-200/80 bg-emerald-50/60 p-2.5">
                <div className="flex items-center gap-2">
                  <Banknote className="size-4 text-emerald-600" />
                  <span className="font-semibold text-emerald-900">{t("orders.cashRegister")}</span>
                </div>
                <span className="font-mono font-bold text-emerald-950 tabular-nums">
                  {cashTotal.toLocaleString()} {t("shared.etb")}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-blue-200/80 bg-blue-50/60 p-2.5">
                <div className="flex items-center gap-2">
                  <Landmark className="size-4 text-blue-600" />
                  <span className="font-semibold text-blue-900">{t("orders.payBank")}</span>
                </div>
                <span className="font-mono font-bold text-blue-950 tabular-nums">
                  {bankTotal.toLocaleString()} {t("shared.etb")}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-indigo-200/80 bg-indigo-50/60 p-2.5">
                <div className="flex items-center gap-2">
                  <Smartphone className="size-4 text-[#5B4FE9]" />
                  <span className="font-semibold text-indigo-950">{t("orders.telebirrMobile")}</span>
                </div>
                <span className="font-mono font-bold text-indigo-950 tabular-nums">
                  {telebirrTotal.toLocaleString()} {t("shared.etb")}
                </span>
              </div>
            </div>
          </div>

          {/* Itemized Sales Register */}
          <div className="rounded-xl border border-zinc-200/80 overflow-hidden">
            <div className="bg-zinc-50/80 px-4 py-2 border-b border-zinc-200/80 flex justify-between items-center">
              <span className="font-mono font-bold text-zinc-800 text-[10px] uppercase tracking-wider">
                {t("orders.auditedTransactions", { count: activeSales.length })}
              </span>
              <span className="text-[10px] text-zinc-500 font-mono">
                {t("orders.printedAt", { time: formatTime(new Date()) })}
              </span>
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-zinc-100 text-[11px]">
              {activeSales.map((s) => {
                const f = computeSaleFinancials(s);
                return (
                  <div
                    key={s.id}
                    className="p-3 flex items-center justify-between gap-3 hover:bg-zinc-50/60 transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-zinc-900">
                          #RCP-{s.id.slice(0, 8).toUpperCase()}
                        </span>
                        <span className="text-zinc-600">
                          {s.customer?.name || t("orders.walkIn")}
                        </span>
                        <span className="rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-600">
                          {s.paymentMethod || "CASH"}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-zinc-400 mt-0.5">
                        {formatTime(s.createdAt)}{" "}
                        •{" "}
                        {s.items && s.items.length > 0
                          ? s.items
                              .map(
                                (it) =>
                                  `${it.quantity}x ${it.product?.name || it.name || t("orders.item")}`,
                              )
                              .join(", ")
                          : t("orders.generalSale")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold text-zinc-900 tabular-nums">
                        {parseFloat(String(s.totalAmount || "0")).toFixed(2)} {t("shared.etb")}
                      </p>
                      {!isCashier && f.netProfit !== undefined && (
                        <p
                          className={`font-mono text-[10px] font-medium tabular-nums ${
                            f.netProfit < 0 ? "text-rose-600" : "text-emerald-600"
                          }`}
                        >
                          {t("orders.profitLine", { amount: `${f.netProfit >= 0 ? "+" : ""}${f.netProfit.toFixed(2)}` })}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors shadow-2xs"
          >
            {t("shared.close")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-slate-800 active:scale-95 transition-all"
          >
            <Printer className="size-3.5" />
            <span>{t("orders.printAudit")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page Component: Sales History & Receipts Ledger                    */
/* ------------------------------------------------------------------ */
export default function SalesHistoryPage() {
  const t = useT();
  const { formatDateTime } = useFormat();
  const activeShopId = useShopStore((state) => state.activeShopId);
  const activeShopName = useShopStore((state) => state.activeShopName) || t("orders.shop");
  const shopId = activeShopId ?? MOCK_IDS.shop;

  const authUser = useAuthStore((state) => state.user);
  const isCashier = authUser?.role === "SALES";

  const [sales, setSales] = useState<Sale[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Search & Filter State
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DatePreset>("THIS_MONTH");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [selectedMethod, setSelectedMethod] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  const filterRef = useDismiss<HTMLDivElement>(showFilterDropdown, () => setShowFilterDropdown(false));

  // Modal State
  const [activeReceipt, setActiveReceipt] = useState<Sale | null>(null);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [returnTargetSale, setReturnTargetSale] = useState<Sale | null>(null);
  const [notificationToast, setNotificationToast] = useState("");

  const { isOnline, pendingCount } = useOfflineStatus(shopId);
  // True when the server couldn't be reached and the list is this device's saved copy.
  const [showingSavedCopy, setShowingSavedCopy] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setShowingSavedCopy(false);
    try {
      const pendingOffline = await getPendingSales(shopId);
      const pendingMapped = pendingOffline.map(offlineSaleToSale);

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const cached = await getCachedSalesHistory(shopId);
        setSales([...pendingMapped, ...cached]);
        return;
      }

      try {
        const data = await getSales(shopId, getPresetRange(dateFilter, customStartDate, customEndDate));
        const validData = Array.isArray(data) ? data : [];
        cacheSalesHistory(shopId, validData).catch(() => {});
        setSales([...pendingMapped, ...validData]);
      } catch (apiErr) {
        console.warn("Could not load sales history from server, falling back to cache:", apiErr);
        const cached = await getCachedSalesHistory(shopId);
        setSales([...pendingMapped, ...cached]);
        setShowingSavedCopy(true);
      }
    } catch (err) {
      console.warn("Could not load sales history:", err);
      setSales([]);
      setShowingSavedCopy(true);
    } finally {
      setIsLoading(false);
    }
  }, [shopId, dateFilter, customStartDate, customEndDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function handleReturnSuccess(updatedSale: Sale) {
    setSales((prev) =>
      prev.map((s) => (s.id === updatedSale.id ? { ...s, ...updatedSale, status: updatedSale.status } : s)),
    );
    setNotificationToast(
      t("orders.returnSuccess", { id: updatedSale.id.slice(0, 8).toUpperCase() }),
    );
    setTimeout(() => {
      setNotificationToast("");
    }, 5000);
  }

  // Client-side filtering including item-level matching & date ranges
  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();

    return sales.filter((s) => {
      // 1. Text Search: receipt id, customer name, phone, tx reference, bank, and inside sale.items
      const idMatch = s.id.toLowerCase().includes(q);
      const custMatch = Boolean(s.customer?.name?.toLowerCase().includes(q));
      const phoneMatch = Boolean(s.customer?.phone?.includes(q));
      const refMatch = Boolean(s.paymentReference?.toLowerCase().includes(q));
      const bankMatch = Boolean(s.bankName?.toLowerCase().includes(q));
      const itemMatch = Boolean(
        s.items &&
          s.items.some((it) =>
            (it.product?.name || it.name || "").toLowerCase().includes(q),
          ),
      );

      const matchesSearch =
        !q || idMatch || custMatch || phoneMatch || refMatch || bankMatch || itemMatch;

      // 2. Tender Filter
      const methodUpper = (s.paymentMethod || "").toUpperCase();
      let matchesMethod = selectedMethod === "ALL";
      if (selectedMethod === "CASH") matchesMethod = methodUpper === "CASH";
      else if (selectedMethod === "BANK")
        matchesMethod =
          methodUpper === "BANK" ||
          methodUpper === "CARD" ||
          methodUpper === "BANK_TRANSFER";
      else if (selectedMethod === "TELEBIRR")
        matchesMethod = methodUpper === "TELEBIRR" || methodUpper === "MOBILE";

      // 3. Status Filter
      const statusUpper = (s.status || "COMPLETED").toUpperCase();
      let matchesStatus = selectedStatus === "ALL";
      if (selectedStatus === "COMPLETED") {
        matchesStatus = statusUpper === "COMPLETED";
      } else if (selectedStatus === "REFUNDED" || selectedStatus === "RETURNED") {
        matchesStatus = statusUpper === "REFUNDED" || statusUpper === "RETURNED";
      } else if (selectedStatus === "PARTIALLY_REFUNDED" || selectedStatus === "PARTIAL_RETURN") {
        matchesStatus = statusUpper === "PARTIALLY_REFUNDED" || statusUpper === "PARTIAL_RETURN";
      } else if (selectedStatus === "CANCELLED" || selectedStatus === "VOIDED") {
        matchesStatus = statusUpper === "CANCELLED" || statusUpper === "VOIDED";
      }

      // 4. Date Range Filter
      const matchesDate = isDateInFilter(
        s.createdAt,
        dateFilter,
        customStartDate,
        customEndDate,
      );

      return matchesSearch && matchesMethod && matchesStatus && matchesDate;
    });
  }, [
    sales,
    search,
    selectedMethod,
    selectedStatus,
    dateFilter,
    customStartDate,
    customEndDate,
  ]);

  const pagination = usePagination(filteredSales, PAGE_SIZE);
  const { setPage } = pagination;
  const currentSales = pagination.pageItems;

  // Financial Summary Metrics
  const activeFilteredSales = useMemo(
    () => filteredSales.filter((s) => isSaleActive(s.status)),
    [filteredSales],
  );

  const totalRevenue = useMemo(
    () =>
      activeFilteredSales.reduce(
        (sum, s) => sum + netSaleTotal(s),
        0,
      ),
    [activeFilteredSales],
  );

  const totalCOGS = useMemo(
    () =>
      activeFilteredSales.reduce((sum, s) => {
        const f = computeSaleFinancials(s);
        return sum + (f.hasCostData ? f.cogs : 0);
      }, 0),
    [activeFilteredSales],
  );

  const totalNetProfit = totalRevenue - totalCOGS;
  const overallMargin = totalRevenue > 0 ? (totalNetProfit / totalRevenue) * 100 : 0;

  const todayDateStr = new Date().toDateString();
  const todaySalesList = useMemo(
    () =>
      sales.filter(
        (s) =>
          new Date(s.createdAt).toDateString() === todayDateStr &&
          isSaleActive(s.status),
      ),
    [sales, todayDateStr],
  );
  const todayRevenue = useMemo(
    () =>
      todaySalesList.reduce(
        (sum, s) => sum + netSaleTotal(s),
        0,
      ),
    [todaySalesList],
  );

  const completedCount = activeFilteredSales.length;
  const avgTicket = completedCount > 0 ? Math.round(totalRevenue / completedCount) : 0;

  // Date label description for reports
  const dateLabel = useMemo(() => {
    switch (dateFilter) {
      case "TODAY":
        return t("shared.today");
      case "THIS_WEEK":
        return t("orders.rangeWeek");
      case "THIS_MONTH":
        return t("orders.rangeMonth");
      case "CUSTOM":
        return t("orders.rangeCustom", {
          start: customStartDate || t("orders.rangeStart"),
          end: customEndDate || t("orders.rangeNow"),
        });
      default:
        return t("orders.rangeAll");
    }
  }, [dateFilter, customStartDate, customEndDate, t]);

  // Comprehensive Financial Export to CSV
  function handleDownload() {
    const columns: Parameters<typeof exportToCsv<Sale>>[2] = [
      {
        header: t("orders.csvReceiptId"),
        formatter: (s) => `#RCP-${s.id.slice(0, 8).toUpperCase()}`,
      },
      {
        header: t("orders.csvDateTime"),
        formatter: (s) => new Date(s.createdAt).toLocaleString(),
      },
      {
        header: t("orders.customer"),
        formatter: (s) => s.customer?.name || t("orders.walkInCustomer"),
      },
      {
        header: t("orders.csvItemsSold"),
        formatter: (s) =>
          s.items && s.items.length > 0
            ? s.items
                .map((it) => {
                  const name = it.product?.name || it.name || t("orders.item");
                  const sp = it.unitPrice || it.product?.price;
                  const bp = it.product?.buyingPrice;
                  const priceDetails =
                    bp !== undefined && bp !== null
                      ? ` ${t("orders.csvBuySell", { buy: parseFloat(String(bp)).toFixed(2), sell: sp ? parseFloat(String(sp)).toFixed(2) : "—" })}`
                      : sp
                      ? ` ${t("orders.csvSellOnly", { sell: parseFloat(String(sp)).toFixed(2) })}`
                      : "";
                  return `${it.quantity}x ${name}${priceDetails}`;
                })
                .join("; ")
            : t("orders.generalSale"),
      },
      { header: t("orders.csvPaymentChannel"), key: "paymentMethod" },
      { header: t("orders.csvBankProvider"), formatter: (s) => s.bankName || "-" },
      { header: t("orders.csvTxRef"), formatter: (s) => s.paymentReference || "-" },
      {
        header: t("orders.csvSubtotal"),
        formatter: (s) =>
          s.subtotal
            ? parseFloat(String(s.subtotal)).toFixed(2)
            : (parseFloat(String(s.totalAmount || "0")) / 1.15).toFixed(2),
      },
      {
        header: t("orders.csvDiscount"),
        formatter: (s) =>
          s.discountAmount
            ? parseFloat(String(s.discountAmount)).toFixed(2)
            : "0.00",
      },
      {
        header: t("orders.csvVat"),
        formatter: (s) =>
          s.taxAmount ? parseFloat(String(s.taxAmount)).toFixed(2) : "0.00",
      },
      {
        header: t("orders.csvDeliveryFee"),
        formatter: (s) =>
          s.isDelivery ? parseFloat(String(s.deliveryFee || "0")).toFixed(2) : "0.00",
      },
      {
        header: t("orders.csvTotalRevenue"),
        formatter: (s) => parseFloat(String(s.totalAmount || "0")).toFixed(2),
      },
    ];

    if (!isCashier) {
      columns.push(
        {
          header: t("orders.csvCogs"),
          formatter: (s) => {
            const f = computeSaleFinancials(s);
            return f.hasCostData ? f.cogs.toFixed(2) : t("orders.na");
          },
        },
        {
          header: t("orders.csvNetProfit"),
          formatter: (s) => {
            const f = computeSaleFinancials(s);
            return f.netProfit !== undefined ? f.netProfit.toFixed(2) : t("orders.na");
          },
        },
        {
          header: t("orders.csvProfitMargin"),
          formatter: (s) => {
            const f = computeSaleFinancials(s);
            return f.marginPct !== undefined
              ? `${f.marginPct.toFixed(1)}%`
              : t("orders.na");
          },
        },
      );
    }

    columns.push({
      header: t("shared.status"),
      formatter: (s) => s.status || "COMPLETED",
    });

    exportToCsv(`sales-audit-${dateFilter.toLowerCase()}`, filteredSales, columns);
  }

  return (
    <>
      <SaleReceiptModal
        sale={activeReceipt}
        shopName={activeShopName}
        isCashier={isCashier}
        onClose={() => setActiveReceipt(null)}
        onOpenReturn={(s) => {
          setActiveReceipt(null);
          setReturnTargetSale(s);
        }}
      />

      {returnTargetSale && (
        <SaleReturnModal
          sale={returnTargetSale}
          shopId={shopId}
          onClose={() => setReturnTargetSale(null)}
          onSuccess={handleReturnSuccess}
        />
      )}

      {isAuditModalOpen && (
        <FinancialAuditReportModal
          sales={filteredSales}
          shopName={activeShopName}
          dateLabel={dateLabel}
          isCashier={isCashier}
          onClose={() => setIsAuditModalOpen(false)}
        />
      )}

      <div className="space-y-4">
        {/* Notification Toast */}
        {notificationToast && (
          <div className="flex items-center justify-between rounded-xl border border-purple-200 bg-purple-50 p-3 text-xs text-purple-900 animate-in fade-in duration-150">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-purple-700 shrink-0" />
              <span className="font-medium">{notificationToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotificationToast("")}
              className="text-purple-600 hover:text-purple-900"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* Top KPI Summary Cards */}
        <div className="grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200/80 bg-white p-4.5 sm:p-5 shadow-2xs">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              {t("orders.totalRevenueRange", { range: dateLabel })}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-zinc-900 tabular-nums">
              {Math.round(totalRevenue).toLocaleString()}{" "}
              <span className="text-xs font-semibold text-zinc-500">{t("shared.etb")}</span>
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {t.n("orders.completedSales", completedCount)}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200/80 bg-white p-4.5 sm:p-5 shadow-2xs">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              {t("orders.todayRevenue")}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
              {Math.round(todayRevenue).toLocaleString()}{" "}
              <span className="text-xs font-semibold text-zinc-500">{t("shared.etb")}</span>
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {t.n("orders.salesToday", todaySalesList.length)}
            </p>
          </div>

          {/* If Owner/Admin show Net Profit, else show Completed Transactions */}
          {!isCashier ? (
            <div
              className={`rounded-xl border bg-white p-4.5 sm:p-5 shadow-2xs ${
                totalNetProfit < 0 ? "border-rose-200/80" : "border-emerald-200/80"
              }`}
            >
              <div className="flex items-center justify-between">
                <p
                  className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                    totalNetProfit < 0 ? "text-rose-800" : "text-emerald-800"
                  }`}
                >
                  {t("orders.netGrossProfit")}
                </p>
                <span
                  className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    totalNetProfit < 0
                      ? "border-rose-200/60 bg-rose-50 text-rose-800"
                      : "border-emerald-200/60 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {totalNetProfit < 0 ? (
                    <TrendingDown className="size-3" />
                  ) : (
                    <TrendingUp className="size-3" />
                  )}
                  {overallMargin.toFixed(1)}%
                </span>
              </div>
              <p
                className={`mt-2 font-mono text-2xl font-bold tracking-tight tabular-nums ${
                  totalNetProfit < 0 ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                {totalNetProfit >= 0 ? "+" : ""}
                {Math.round(totalNetProfit).toLocaleString()}{" "}
                <span
                  className={`text-xs font-semibold ${
                    totalNetProfit < 0 ? "text-rose-600" : "text-emerald-600"
                  }`}
                >
                  {t("shared.etb")}
                </span>
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {t("orders.cogsShort")}: {Math.round(totalCOGS).toLocaleString()} {t("shared.etb")}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4.5 sm:p-5 shadow-2xs">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                {t("orders.completedTransactions")}
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-zinc-900 tabular-nums">
                {completedCount}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {t("orders.allTickets")}
              </p>
            </div>
          )}

          <div className="rounded-xl border border-zinc-200/80 bg-white p-4.5 sm:p-5 shadow-2xs">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              {t("orders.avgTicketAov")}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-zinc-900 tabular-nums">
              {avgTicket.toLocaleString()}{" "}
              <span className="text-xs font-semibold text-zinc-500">{t("shared.etb")}</span>
            </p>
            <p className="mt-1 text-xs text-zinc-500">{t("orders.perCheckout")}</p>
          </div>
        </div>

        {/* Main Table Card */}
        <div className="rounded-xl border border-zinc-200/80 bg-white shadow-2xs overflow-hidden">
          {/* Header Toolbar with Date Presets & Search */}
          <div className="border-b border-zinc-200/80 px-3.5 sm:px-5 py-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-bold text-zinc-900 tracking-tight">
                  {t("orders.title")}
                </h1>
                <span className="rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-600">
                  {filteredSales.length}
                </span>
                {!isOnline && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-300">
                    <WifiOff className="size-2.5 text-amber-600" />
                    <span>{t("orders.offlineMode")}</span>
                  </span>
                )}
                {isOnline && showingSavedCopy && (
                  <button
                    type="button"
                    onClick={loadData}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-800 hover:bg-rose-100"
                  >
                    <WifiOff className="size-2.5 text-rose-600" />
                    <span>{t("orders.savedCopy")}</span>
                  </button>
                )}
                {pendingCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 border border-indigo-200">
                    <span className="size-1.5 rounded-full bg-indigo-500 animate-pulse" />
                    <span>{t("orders.offlineQueued", { count: pendingCount })}</span>
                  </span>
                )}
              </div>

              {/* Action Buttons: Audit Print & Export */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAuditModalOpen(true)}
                  className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 transition-colors shadow-2xs"
                >
                  <FileText className="size-3.5 text-zinc-500" />
                  <span>{t("orders.auditStatement")}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 transition-colors shadow-2xs"
                >
                  <Download className="size-3.5 text-zinc-500" />
                  <span>{t("orders.exportCsv")}</span>
                </button>

                <Link
                  href="/pos"
                  className="flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-semibold text-white shadow-2xs transition-all hover:bg-slate-800 active:scale-95"
                >
                  <ShoppingCart className="size-3.5 text-indigo-400" />
                  <span>{t("orders.newSale")}</span>
                </Link>
              </div>
            </div>

            {/* Filter Bar: Date Preset Pills & Search Input */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              {/* Date Presets Segmented Bar */}
              <div className="inline-flex rounded-lg border border-zinc-200/80 bg-zinc-100/70 p-1 flex-wrap items-center gap-1 text-xs">
                {(
                  [
                    { id: "ALL", label: t("orders.presetAll") },
                    { id: "TODAY", label: t("shared.today") },
                    { id: "THIS_WEEK", label: t("orders.presetWeek") },
                    { id: "THIS_MONTH", label: t("orders.presetMonth") },
                    { id: "CUSTOM", label: t("orders.presetCustom") },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setDateFilter(preset.id);
                      setPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                      dateFilter === preset.id
                        ? "bg-white text-zinc-900 shadow-2xs border border-zinc-200/80 font-semibold"
                        : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/50"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Search Bar & Advanced Filter Popover */}
              <div className="flex items-center gap-2 flex-1 sm:flex-none justify-end">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder={t("orders.searchPlaceholder")}
                    className="h-8 w-full rounded-md border border-zinc-200/80 bg-zinc-50/70 pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-800 focus:bg-white focus:outline-none transition-colors"
                  />
                </div>

                <div className="relative" ref={filterRef}>
                  <button
                    type="button"
                    onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                    className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors shadow-2xs ${
                      selectedMethod !== "ALL" || selectedStatus !== "ALL"
                        ? "border-[#5B4FE9] bg-[#5B4FE9]/10 text-zinc-950 font-semibold"
                        : "border-zinc-200/80 bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    <Filter className="size-3.5" />
                    <span>{t("shared.filters")}</span>
                    {(selectedMethod !== "ALL" || selectedStatus !== "ALL") && (
                      <span className="size-1.5 rounded-full bg-[#5B4FE9]" />
                    )}
                  </button>

                  {showFilterDropdown && (
                    <div className="absolute right-0 top-10 z-30 w-64 rounded-xl border border-zinc-200/80 bg-white p-3.5 shadow-xl text-xs space-y-3">
                      <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
                        <span className="font-bold text-zinc-900">
                          {t("orders.filterTransactions")}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMethod("ALL");
                            setSelectedStatus("ALL");
                            setDateFilter("ALL");
                            setCustomStartDate("");
                            setCustomEndDate("");
                            setShowFilterDropdown(false);
                          }}
                          className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-900"
                        >
                          <RotateCcw className="size-3" />
                          {t("shared.reset")}
                        </button>
                      </div>

                      <div>
                        <label className="mb-1 block font-medium text-zinc-600">
                          {t("orders.paymentTender")}
                        </label>
                        <select
                          value={selectedMethod}
                          onChange={(e) => setSelectedMethod(e.target.value)}
                          className="h-8 w-full rounded-md border border-zinc-200/80 bg-white px-2 text-xs text-zinc-900 focus:outline-none focus:border-zinc-800"
                        >
                          <option value="ALL">{t("orders.allTenders")}</option>
                          <option value="CASH">{t("orders.payCash")}</option>
                          <option value="BANK">{t("orders.filterBank")}</option>
                          <option value="TELEBIRR">{t("orders.filterTelebirr")}</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block font-medium text-zinc-600">
                          {t("shared.status")}
                        </label>
                        <select
                          value={selectedStatus}
                          onChange={(e) => setSelectedStatus(e.target.value)}
                          className="h-8 w-full rounded-md border border-zinc-200/80 bg-white px-2 text-xs text-zinc-900 focus:outline-none focus:border-zinc-800"
                        >
                          <option value="ALL">{t("orders.allStatuses")}</option>
                          <option value="COMPLETED">{t("orders.statusCompleted")}</option>
                          <option value="PARTIALLY_REFUNDED">{t("orders.filterPartRefunded")}</option>
                          <option value="REFUNDED">{t("orders.filterRefunded")}</option>
                          <option value="CANCELLED">{t("orders.filterVoided")}</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Custom Range Picker row when "CUSTOM" selected */}
            {dateFilter === "CUSTOM" && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2 text-xs animate-in fade-in duration-150">
                <CalendarDays className="size-4 text-zinc-500" />
                <span className="font-semibold text-zinc-700">{t("orders.from")}</span>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="h-7 rounded-md border border-zinc-200/80 bg-white px-2 text-xs font-mono text-zinc-800 focus:outline-none focus:border-zinc-800"
                />
                <span className="font-semibold text-zinc-700 ml-1">{t("orders.to")}</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="h-7 rounded-md border border-zinc-200/80 bg-white px-2 text-xs font-mono text-zinc-800 focus:outline-none focus:border-zinc-800"
                />
                {(customStartDate || customEndDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomStartDate("");
                      setCustomEndDate("");
                    }}
                    className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 ml-2"
                  >
                    {t("orders.clearDates")}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Phone: one card per sale */}
          <div className="sm:hidden">
            {isLoading ? (
              <ListSkeleton rows={6} />
            ) : currentSales.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <p className="text-xs font-bold text-zinc-800">{t("orders.noMatch")}</p>
                <p className="mt-1 text-[11px] text-zinc-400">{t("orders.noMatchHint")}</p>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {currentSales.map((sale) => {
                  const f = computeSaleFinancials(sale);
                  const totalVal = parseFloat(String(sale.totalAmount || "0"));
                  const voided = isSaleCancelled(sale.status);
                  const refunded = isSaleReturned(sale.status);
                  const partial = isSalePartiallyReturned(sale.status);
                  const [statusText, statusCls] = voided
                    ? [t("orders.statusVoided"), "border-red-200/70 bg-red-50/80 text-red-700"]
                    : refunded
                      ? [t("orders.statusRefunded"), "border-purple-200/70 bg-purple-50/80 text-purple-700"]
                      : partial
                        ? [t("orders.statusPartRefunded"), "border-amber-200/70 bg-amber-50/80 text-amber-700"]
                        : sale.status === "PENDING"
                          ? [t("orders.statusPending"), "border-amber-300 bg-amber-50 text-amber-800"]
                          : [t("orders.statusCompleted"), "border-emerald-200/70 bg-emerald-50/80 text-emerald-700"];
                  return (
                    <li key={sale.id} className="space-y-2.5 px-4 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-zinc-900">
                            {sale.customer?.name || t("orders.walkInCustomer")}
                          </p>
                          <p className="font-mono text-[11px] text-zinc-400">
                            #RCP-{sale.id.slice(0, 8).toUpperCase()} ·{" "}
                            {formatDateTime(sale.createdAt, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <p className="text-[13px] font-bold text-zinc-900">
                            {totalVal.toLocaleString()} {t("shared.etb")}
                          </p>
                          {!isCashier && !voided && !refunded && f.netProfit !== undefined && (
                            <p className={`text-[11px] font-semibold ${f.netProfit < 0 ? "text-rose-600" : "text-emerald-700"}`}>
                              {f.netProfit >= 0 ? "+" : ""}
                              {f.netProfit.toFixed(2)}
                            </p>
                          )}
                        </div>
                      </div>
                      <p className="truncate text-[11px] text-zinc-500">
                        {sale.items && sale.items.length > 0
                          ? sale.items.map((it) => `${it.quantity}x ${it.product?.name || it.name || t("orders.item")}`).join(", ")
                          : t("orders.generalSale")}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${statusCls}`}>
                            {statusText}
                          </span>
                          {sale.isDelivery && (
                            <span className="inline-flex items-center rounded-md border border-indigo-200/80 bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-indigo-700">
                              {t("orders.delivery")}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveReceipt(sale)}
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 shadow-2xs"
                          >
                            <Eye className="size-3.5 text-zinc-500" />
                            <span>{t("orders.receipt")}</span>
                          </button>
                          {!isCashier && !voided && !refunded && (
                            <button
                              type="button"
                              disabled={!isOnline || sale.status === "PENDING"}
                              onClick={() => setReturnTargetSale(sale)}
                              className="inline-flex items-center gap-1 rounded-md border border-purple-200/80 bg-purple-50/70 px-2.5 py-1.5 text-xs font-semibold text-purple-800 shadow-2xs disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <RotateCcw className="size-3 text-purple-600" />
                              <span>{t("orders.returnBtn")}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Sales History Table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-xs text-zinc-600">
              <thead className="border-b border-zinc-200/80 bg-zinc-50/60 font-mono text-[10px] uppercase font-bold tracking-wider text-zinc-500">
                <tr>
                  <th className="px-5 py-3 font-bold">{t("orders.colReceipt")}</th>
                  <th className="px-5 py-3 font-bold">{t("orders.csvDateTime")}</th>
                  <th className="px-5 py-3 font-bold">{t("orders.colCustomerItems")}</th>
                  <th className="px-5 py-3 font-bold">{t("orders.colPaymentChannel")}</th>
                  <th className="px-5 py-3 font-bold">{t("orders.colTotalRevenue")}</th>
                  {!isCashier && (
                    <th className="px-5 py-3 font-bold text-emerald-800">
                      {t("orders.colEstProfit")}
                    </th>
                  )}
                  <th className="px-5 py-3 font-bold">{t("shared.status")}</th>
                  <th className="px-5 py-3 text-right font-bold">{t("shared.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={isCashier ? 7 : 8} className="p-0">
<ListSkeleton rows={6} />
</td>
                  </tr>
                ) : currentSales.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isCashier ? 7 : 8}
                      className="py-12 text-center text-zinc-400"
                    >
                      <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400">
                        <Receipt className="size-6" />
                      </div>
                      <p className="mt-3 text-xs font-bold text-zinc-800">
                        {t("orders.noMatch")}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        {t("orders.noMatchHint")}
                      </p>
                      <Link
                        href="/pos"
                        className="mt-3.5 inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors shadow-2xs"
                      >
                        <Plus className="size-3.5" />
                        <span>{t("orders.goToPos")}</span>
                      </Link>
                    </td>
                  </tr>
                ) : (
                  currentSales.map((sale) => {
                    const method = (sale.paymentMethod || "").toUpperCase();
                    const isCash = method === "CASH";
                    const isBank =
                      method === "BANK" ||
                      method === "CARD" ||
                      method === "BANK_TRANSFER";
                    const isTelebirr = method === "TELEBIRR" || method === "MOBILE";
                    const totalVal = parseFloat(String(sale.totalAmount || "0"));
                    const f = computeSaleFinancials(sale);

                    return (
                      <tr
                        key={sale.id}
                        className="transition-colors hover:bg-zinc-50/80"
                      >
                        <td className="px-5 py-3.5 font-mono text-xs font-bold text-zinc-900">
                          #RCP-{sale.id.slice(0, 8).toUpperCase()}
                        </td>
                        <td className="px-5 py-3.5 text-zinc-500 font-mono text-[11px]">
                          {formatDateTime(sale.createdAt, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="px-5 py-3.5 max-w-xs">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-zinc-900 truncate">
                              {sale.customer?.name || t("orders.walkInCustomer")}
                            </p>
                            {sale.isDelivery && (
                              <span className="shrink-0 inline-flex items-center rounded border border-indigo-200/80 bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-indigo-700">
                                {t("orders.delivery")}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                            {sale.items && sale.items.length > 0
                              ? sale.items
                                  .map(
                                    (it) =>
                                      `${it.quantity}x ${it.product?.name || it.name || t("orders.item")}`,
                                  )
                                  .join(", ")
                              : t("orders.generalSale")}
                          </p>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-col gap-0.5">
                            {isCash && (
                              <span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-emerald-200/70 bg-emerald-50/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-800">
                                <Banknote className="size-3 text-emerald-600" />
                                {t("orders.payCash")}
                              </span>
                            )}
                            {isBank && (
                              <span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-blue-200/70 bg-blue-50/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-blue-800">
                                <Landmark className="size-3 text-blue-600" />
                                {sale.bankName
                                  ? sale.bankName.slice(0, 18)
                                  : t("orders.payBank")}
                              </span>
                            )}
                            {isTelebirr && (
                              <span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-amber-200/70 bg-amber-50/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-800">
                                <Smartphone className="size-3 text-amber-600" />
                                {t("orders.payTelebirr")}
                              </span>
                            )}
                            {!isCash && !isBank && !isTelebirr && (
                              <span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-zinc-700">
                                {sale.paymentMethod || t("orders.payOther")}
                              </span>
                            )}
                            {sale.paymentReference && (
                              <span className="font-mono text-[10px] text-zinc-400">
                                {t("orders.refLine", { ref: sale.paymentReference })}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-mono font-bold text-zinc-900 tabular-nums">
                          {totalVal.toLocaleString()} {t("shared.etb")}
                        </td>
                        {!isCashier && (
                          <td className="px-5 py-3.5 font-mono tabular-nums">
                            {isSaleCancelled(sale.status) || isSaleReturned(sale.status) ? (
                              <span className="text-zinc-400 text-[11px]">—</span>
                            ) : f.netProfit !== undefined ? (
                              <div>
                                <span
                                  className={`font-bold ${
                                    f.netProfit < 0 ? "text-rose-600" : "text-emerald-700"
                                  }`}
                                >
                                  {f.netProfit >= 0 ? "+" : ""}
                                  {f.netProfit.toFixed(2)} {t("shared.etb")}
                                </span>
                                <span
                                  className={`block font-mono text-[10px] ${
                                    f.netProfit < 0 ? "text-rose-700" : "text-emerald-800"
                                  }`}
                                >
                                  {t("orders.marginPct", { pct: f.marginPct?.toFixed(1) ?? "0" })}
                                </span>
                              </div>
                            ) : (
                              <span className="text-zinc-400 text-[11px]">—</span>
                            )}
                          </td>
                        )}
                        <td className="px-5 py-3.5">
                          {isSaleCancelled(sale.status) ? (
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200/70 bg-red-50/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-red-700">
                              <span className="size-1.5 rounded-full bg-red-600" />
                              {t("orders.statusVoided")}
                            </span>
                          ) : isSaleReturned(sale.status) ? (
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-purple-200/70 bg-purple-50/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-purple-700">
                              <span className="size-1.5 rounded-full bg-purple-600" />
                              {t("orders.statusRefunded")}
                            </span>
                          ) : isSalePartiallyReturned(sale.status) ? (
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200/70 bg-amber-50/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-700">
                              <span className="size-1.5 rounded-full bg-amber-600" />
                              {t("orders.statusPartRefunded")}
                            </span>
                          ) : sale.status === "PENDING" ? (
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-800">
                              <span className="size-1.5 rounded-full bg-amber-500 animate-pulse" />
                              {t("orders.statusPending")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200/70 bg-emerald-50/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-700">
                              <span className="size-1.5 rounded-full bg-emerald-600" />
                              {t("orders.statusCompleted")}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setActiveReceipt(sale)}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 transition-colors shadow-2xs"
                            >
                              <Eye className="size-3.5 text-zinc-500" />
                              <span>{t("orders.receipt")}</span>
                            </button>
                            {!isCashier &&
                              !isSaleCancelled(sale.status) &&
                              !isSaleReturned(sale.status) && (
                                <button
                                  type="button"
                                  disabled={!isOnline || sale.status === "PENDING"}
                                  onClick={() => setReturnTargetSale(sale)}
                                  title={
                                    !isOnline
                                      ? t("orders.returnNeedsInternet")
                                      : sale.status === "PENDING"
                                      ? t("orders.returnNeedsSync")
                                      : t("orders.returnTitleBtn")
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-purple-200/80 bg-purple-50/70 px-2.5 py-1 text-xs font-semibold text-purple-800 hover:bg-purple-100 transition-colors shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  <RotateCcw className="size-3 text-purple-600" />
                                  <span>{t("orders.returnBtn")}</span>
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <TablePagination pagination={pagination} noun={t("orders.receiptsNoun")} />
        </div>
      </div>
    </>
  );
}
