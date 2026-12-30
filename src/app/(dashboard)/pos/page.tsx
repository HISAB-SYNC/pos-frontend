"use client";

import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Calculator,
  Check,
  CheckCircle2,
  HandCoins,
  Landmark,
  Minus,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Scale,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CustomerCombobox } from "@/components/pos/customer-combobox";
import { useHorizontalWheel } from "@/hooks/use-horizontal-wheel";

import { PosSkeleton } from "@/components/shared/skeletons";
import { createCustomer, createSale, getCustomers, getUserProfile, saveCreditSaleItems } from "@/lib/api/app-data";
import { getDefaultPriceOverride, getProducts, updateProduct } from "@/lib/api/shops";
import type { Customer, Product, Sale } from "@/lib/api/types";
import { MOCK_IDS } from "@/lib/mock/data";
import { useFormat } from "@/lib/i18n/use-format";
import { useT } from "@/lib/i18n/use-t";
import { useAuthStore } from "@/stores/auth-store";
import { useShopStore } from "@/stores/shop-store";
import { cacheProducts, getCachedProducts, queueOfflineSale, useOfflineStatus, type OfflineSale } from "@/lib/offline";
import {
  formatQuantity,
  isFractionalUnit,
  calculateLineTotal,
  calculateQuantityFromAmount,
  FRACTION_PRESETS,
} from "@/lib/utils/units";

type CartItem = {
  product: Product;
  quantity: number;
  unitPrice: number;
  customTotal?: number;
  isCustomPrice?: boolean;
};

type PaymentMethodType = "CASH" | "CARD" | "BANK" | "BANK_TRANSFER" | "TELEBIRR" | "MOBILE" | "DEBT";

const POPULAR_BANKS = [
  "Commercial Bank of Ethiopia (CBE)",
  "Awash Bank",
  "Bank of Abyssinia (BOA)",
  "Dashen Bank",
  "Cooperative Bank of Oromia",
  "Telebirr",
  "Other Bank / Custom",
];

/* ------------------------------------------------------------------ */
/* Modal: Quick Add Customer                                          */
/* ------------------------------------------------------------------ */
function QuickAddCustomerModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (customer: Customer) => void;
}) {
  const t = useT();
  const activeShopId = useShopStore((state) => state.activeShopId) || MOCK_IDS.shop;

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [creditLimit, setCreditLimit] = useState("5000");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSubmitting(true);
    try {
      const created = await createCustomer(activeShopId, {
        name: name.trim(),
        phone: phone.trim() || "+251912345678",
        address: address.trim() || "Addis Ababa",
      });
      onCreated({
        ...created,
        creditLimit,
        debtBalance: "0",
        totalCreditPurchases: 0,
        totalPaid: 0,
        debtHistory: [],
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs animate-in fade-in duration-100">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-xl animate-in zoom-in-95 duration-100">
        <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-zinc-950">{t("pos.newCustomerTitle")}</h2>
            <p className="text-[11px] text-zinc-500">{t("pos.newCustomerSub")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("shared.close")}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-zinc-700">{t("pos.fullName")}</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("pos.fullNamePh")}
              className="h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#5B4FE9] focus:outline-none focus:ring-1 focus:ring-[#5B4FE9]/30"
              required
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-zinc-700">{t("shared.phone")}</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+251 91 234 5678"
              className="h-9 w-full rounded-md border border-zinc-200 bg-white px-3 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#5B4FE9] focus:outline-none focus:ring-1 focus:ring-[#5B4FE9]/30"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-zinc-700">{t("pos.addressLocation")}</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={t("pos.addressPh")}
              className="h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#5B4FE9] focus:outline-none focus:ring-1 focus:ring-[#5B4FE9]/30"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-zinc-700">{t("pos.creditLimit")}</label>
            <input
              type="number"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              className="h-9 w-full rounded-md border border-zinc-200 bg-white px-3 font-mono text-xs text-zinc-900 focus:border-[#5B4FE9] focus:outline-none focus:ring-1 focus:ring-[#5B4FE9]/30"
            />
          </div>

          <div className="mt-5 flex justify-end gap-2 border-t border-zinc-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 bg-white px-3.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
            >
              {t("shared.cancel")}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !name.trim()}
              className="rounded-md bg-slate-900 px-4 py-1.5 font-semibold text-white shadow-2xs hover:bg-slate-800 disabled:opacity-50"
            >
              {isSubmitting ? t("shared.saving") : t("pos.saveCustomer")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal: Debt Confirmation Dialog                                    */
/* ------------------------------------------------------------------ */
/* Modal: Order Review & Confirmation                                 */
/* ------------------------------------------------------------------ */
function OrderConfirmationModal({
  cart,
  subtotal,
  discountVal,
  isDelivery,
  deliveryFeeVal,
  total,
  effectivePaid,
  changeAmount,
  debtAdditionAmount,
  paymentMethod,
  bankName,
  paymentReference,
  customer,
  currentCustomerDebt,
  newProjectedDebt,
  onClose,
  onConfirm,
  isSubmitting,
}: {
  cart: CartItem[];
  subtotal: number;
  discountVal: number;
  isDelivery: boolean;
  deliveryFeeVal: number;
  total: number;
  effectivePaid: number;
  changeAmount: number;
  debtAdditionAmount: number;
  paymentMethod: PaymentMethodType;
  bankName?: string;
  paymentReference?: string;
  customer?: Customer | null;
  currentCustomerDebt: number;
  newProjectedDebt: number;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting: boolean;
}) {
  const t = useT();
  const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const methodLabel =
    paymentMethod === "BANK"
      ? bankName || t("pos.bankTransfer")
      : paymentMethod === "TELEBIRR"
      ? t("pos.telebirr")
      : t("pos.cash");

  // Keyboard shortcut: Press Enter to confirm, Escape to cancel/back
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Enter" && !isSubmitting) {
        e.preventDefault();
        onConfirm();
      } else if (e.key === "Escape" && !isSubmitting) {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onConfirm, onClose, isSubmitting]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs animate-in fade-in duration-100">
      <div className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-2xl animate-in zoom-in-95 duration-100">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-md bg-indigo-50 text-[#5B4FE9] ring-1 ring-[#5B4FE9]/20">
              <Receipt className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-zinc-950">{t("pos.reviewConfirmTitle")}</h2>
              <p className="text-[11px] text-zinc-500 font-mono">
                {t.n("pos.reviewSummary", cart.length, {
                  units: formatQuantity(totalItemsCount),
                  customer: customer ? customer.name : t("pos.walkInCustomer"),
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 transition-colors"
            title={t("pos.closeReview")}
            aria-label={t("pos.closeReview")}
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="my-3.5 space-y-3 text-xs">
          {/* Itemized Order Table */}
          <div className="rounded-lg border border-zinc-200/80 bg-white overflow-hidden shadow-2xs">
            <div className="grid grid-cols-[1fr_90px_90px] px-3 py-1.5 font-mono text-[10px] uppercase font-bold tracking-wider text-zinc-500 bg-zinc-50/80 border-b border-zinc-200/70">
              <span>{t("pos.itemUnitRate")}</span>
              <span className="text-center">{t("pos.qtyScale")}</span>
              <span className="text-right">{t("pos.lineTotal")}</span>
            </div>
            <div className="max-h-44 overflow-y-auto divide-y divide-zinc-100 px-3 py-0.5">
              {cart.map((item) => {
                const lineTotal = calculateLineTotal(item.quantity, item.unitPrice, item.customTotal);

                return (
                  <div key={item.product.id} className="grid grid-cols-[1fr_90px_90px] items-center py-2 text-xs">
                    <div className="min-w-0 pr-2">
                      <p className="truncate font-semibold text-zinc-900" title={item.product.name}>
                        {item.product.name}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 font-mono mt-0.5">
                        <span>
                          {t("pos.priceUnit", { price: item.unitPrice.toLocaleString(), unit: item.product.unit || "pcs" })}
                        </span>
                        {item.isCustomPrice && (
                          <span className="rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-900 border border-amber-200">
                            {t("pos.deal")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-center font-mono font-bold text-zinc-900 tabular-nums">
                      {formatQuantity(item.quantity)}{" "}
                      <span className="text-[10px] font-normal text-zinc-500">{item.product.unit || "pcs"}</span>
                    </div>
                    <div className="text-right font-mono font-bold text-zinc-950 tabular-nums">
                      {t("pos.money", { amount: lineTotal.toLocaleString() })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment & Financial Breakdown */}
          <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 space-y-2">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-zinc-600">
                <span>{t("pos.subtotalLabel")}</span>
                <span className="font-mono tabular-nums">{t("pos.money", { amount: subtotal.toLocaleString() })}</span>
              </div>
              {discountVal > 0 && (
                <div className="flex justify-between text-rose-600 font-medium">
                  <span>{t("pos.discountApplied")}</span>
                  <span className="font-mono tabular-nums">-{t("pos.money", { amount: discountVal.toLocaleString() })}</span>
                </div>
              )}
              {isDelivery && (
                <div className="flex justify-between text-indigo-700 font-medium">
                  <span>{t("pos.deliveryFeeApplied")}</span>
                  <span className="font-mono tabular-nums">+{t("pos.money", { amount: deliveryFeeVal.toLocaleString() })}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-zinc-200/70 pt-1.5 font-bold">
                <span className="text-zinc-900 uppercase text-[11px] tracking-wider">{t("pos.totalPayableLabel")}</span>
                <span className="font-mono text-base text-zinc-950 tabular-nums">
                  {total.toLocaleString()} <span className="font-sans text-xs font-semibold text-zinc-500">{t("pos.etb")}</span>
                </span>
              </div>
            </div>

            {/* Payment Channel Particulars */}
            <div className="border-t border-zinc-200/70 pt-2 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-zinc-500">{t("pos.tenderChannel")}:</span>
                <span className="font-semibold text-zinc-900">{methodLabel}</span>
              </div>
              {paymentMethod === "CASH" ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{t("pos.cashReceived")}</span>
                    <span className="font-mono font-bold text-zinc-900 tabular-nums">
                      {t("pos.money", { amount: effectivePaid.toLocaleString() })}
                    </span>
                  </div>
                  {changeAmount > 0 && (
                    <div className="flex justify-between font-bold text-emerald-800 bg-emerald-50/80 border border-emerald-200/80 rounded px-2 py-1">
                      <span>{t("pos.changeDue")}</span>
                      <span className="font-mono tabular-nums">{t("pos.money", { amount: changeAmount.toLocaleString() })}</span>
                    </div>
                  )}
                </>
              ) : (
                paymentReference && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{t("pos.txRef")}</span>
                    <span className="font-mono font-medium text-zinc-900">{paymentReference}</span>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Credit Debt Notice if applicable */}
          {debtAdditionAmount > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-amber-900">
                <HandCoins className="size-3.5 text-amber-700" />
                <span>{t("pos.creditObligation", { name: customer?.name || t("pos.customerFallback") })}</span>
              </div>
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between text-zinc-600">
                  <span>{t("pos.previousBalance")}</span>
                  <span className="font-mono tabular-nums">{t("pos.money", { amount: currentCustomerDebt.toLocaleString() })}</span>
                </div>
                <div className="flex justify-between font-semibold text-amber-800">
                  <span>{t("pos.addedToDebt")}</span>
                  <span className="font-mono text-rose-600 tabular-nums">
                    +{t("pos.money", { amount: debtAdditionAmount.toLocaleString() })}
                  </span>
                </div>
                <div className="flex justify-between border-t border-amber-200 pt-1 text-xs font-bold text-rose-700">
                  <span>{t("pos.newTotalDebt")}</span>
                  <span className="font-mono tabular-nums">{t("pos.money", { amount: newProjectedDebt.toLocaleString() })}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            {t("pos.backToCart")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className={`flex items-center gap-1.5 rounded-md px-5 py-2 text-xs font-bold text-white shadow-2xs transition-all active:scale-[0.98] disabled:opacity-50 ${
              debtAdditionAmount > 0
                ? "bg-amber-500 hover:bg-amber-600"
                : "bg-[#5B4FE9] hover:bg-[#4D40D9]"
            }`}
          >
            {isSubmitting ? (
              <span>{t("pos.processing")}</span>
            ) : debtAdditionAmount > 0 ? (
              <>
                <HandCoins className="size-3.5" />
                <span>{t("pos.confirmRecordCredit")}</span>
              </>
            ) : (
              <>
                <Check className="size-3.5 stroke-[3]" />
                <span>{t("pos.confirmCompleteSale")}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal: Sale Receipt / Success                                      */
/* ------------------------------------------------------------------ */
function SaleReceiptModal({
  sale,
  onClose,
  onNewSale,
}: {
  sale: Sale;
  onClose: () => void;
  onNewSale: () => void;
}) {
  const t = useT();
  const { formatDateTime } = useFormat();
  const paid = sale.amountPaid !== undefined ? parseFloat(String(sale.amountPaid)) : (sale.splitDetails?.cashAmount ?? parseFloat(sale.totalAmount));
  const debt = sale.debtAmount !== undefined ? parseFloat(String(sale.debtAmount)) : (sale.splitDetails?.debtAmount ?? Math.max(0, parseFloat(sale.totalAmount) - paid));
  const isDebtSale = debt > 0;

  const methodLabel =
    sale.paymentMethod === "BANK" ? t("pos.bankTransfer") : sale.paymentMethod === "TELEBIRR" ? t("pos.telebirr") : t("pos.cash");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs animate-in fade-in duration-100">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-2xl animate-in zoom-in-95 duration-100">
        {/* Receipt Header */}
        <div className="flex flex-col items-center border-b border-zinc-100 pb-3 text-center">
          <div className="flex size-10 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20">
            <CheckCircle2 className="size-5" />
          </div>
          <h2 className="mt-2.5 text-sm font-bold text-zinc-950">{t("pos.saleCompleted")}</h2>
          <p className="font-mono text-[10px] text-zinc-400">{t("pos.receiptNo", { id: sale.id.slice(0, 12).toUpperCase() })}</p>
          {sale.paymentReference?.includes("Offline") && (
            <div className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 border border-amber-200">
              {t("pos.recordedOffline")}
            </div>
          )}
        </div>

        {/* Receipt Slip */}
        <div className="my-3 space-y-2.5 text-xs">
          <div className="rounded-md border border-zinc-100 bg-zinc-50/70 p-2.5 space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <span className="text-zinc-500">{t("pos.dateTime")}</span>
              <span className="font-medium text-zinc-800">{formatDateTime(new Date())}</span>
            </div>
            {sale.customer && (
              <div className="flex justify-between">
                <span className="text-zinc-500">{t("pos.customerLabel")}</span>
                <span className="font-bold text-zinc-900">{sale.customer.name}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-zinc-500">{t("pos.tenderMethod")}</span>
              <span className="font-semibold text-zinc-900">{methodLabel}</span>
            </div>
            {sale.bankName && (
              <div className="flex justify-between">
                <span className="text-zinc-500">{t("pos.bankChannel")}</span>
                <span className="font-medium text-zinc-800">{sale.bankName}</span>
              </div>
            )}
            {sale.paymentReference && (
              <div className="flex justify-between">
                <span className="text-zinc-500">{t("pos.reference")}</span>
                <span className="font-mono text-zinc-800">{sale.paymentReference}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-zinc-200/60 pt-1">
              <span className="text-zinc-500">{t("pos.amountTendered")}</span>
              <span className="font-mono font-bold text-emerald-700 tabular-nums">{t("pos.money", { amount: paid.toLocaleString() })}</span>
            </div>
          </div>

          {/* Items Summary Table */}
          <div className="max-h-32 overflow-y-auto rounded-md border border-zinc-200/80 p-2.5 space-y-1.5 text-[11px]">
            {sale.items?.map((it, idx) => (
              <div key={idx} className="flex items-center justify-between">
                <div className="truncate pr-2">
                  <span className="font-medium text-zinc-800">
                    {formatQuantity(it.quantity, it.product?.unit || it.unit || "pcs")} × {it.product?.name || it.name || t("pos.itemFallback", { id: it.productId.slice(0, 6) })}
                  </span>
                  {it.isCustomPrice && (
                    <span className="ml-1 rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-800">
                      {t("pos.deal")}
                    </span>
                  )}
                </div>
                <span className="font-mono font-semibold text-zinc-900 tabular-nums shrink-0">{t("pos.money", { amount: it.subtotal ?? 0 })}</span>
              </div>
            ))}
          </div>

          {/* Credit Debt Notice if applicable */}
          {isDebtSale && (
            <div className="rounded-md border border-amber-200 bg-amber-50/80 p-2.5 text-[11px] space-y-1">
              <div className="flex justify-between font-bold text-amber-900">
                <span>{t("pos.creditBalanceAdded")}</span>
                <span className="font-mono text-rose-600 tabular-nums">+{t("pos.money", { amount: debt.toLocaleString() })}</span>
              </div>
            </div>
          )}

          {/* Delivery Fee if applicable */}
          {sale.isDelivery && (
            <div className="flex justify-between text-[11px] text-indigo-700 font-medium">
              <span>{t("pos.deliveryFeeApplied")}</span>
              <span className="font-mono tabular-nums">+{t("pos.money", { amount: parseFloat(sale.deliveryFee || "0").toLocaleString() })}</span>
            </div>
          )}

          {/* Total */}
          <div className="flex items-baseline justify-between border-t border-zinc-100 pt-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">{t("pos.grandTotal")}</span>
            <span className="font-mono text-base font-bold text-zinc-950 tabular-nums">
              {parseFloat(sale.totalAmount).toLocaleString()} <span className="font-sans text-xs font-semibold text-zinc-500">{t("pos.etb")}</span>
            </span>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <Printer className="size-3.5 text-zinc-500" />
            {t("pos.printDocket")}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNewSale();
            }}
            className="flex items-center gap-1.5 rounded-md bg-[#5B4FE9] px-4 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#4D40D9]"
          >
            <span>{t("pos.nextCustomer")}</span>
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal: Measure Item & Custom Price Calculator                      */
/* ------------------------------------------------------------------ */
function MeasureItemModal({
  item,
  canAdjustPrice,
  onClose,
  onSave,
}: {
  item: CartItem;
  canAdjustPrice: boolean;
  onClose: () => void;
  onSave: (quantity: number, customTotal?: number) => void;
}) {
  const t = useT();
  const [activeTab, setActiveTab] = useState<"MEASURE" | "BUDGET">("MEASURE");
  const [quantityInput, setQuantityInput] = useState<string>(String(item.quantity));
  const [budgetInput, setBudgetInput] = useState<string>("");
  const [isCustomPrice, setIsCustomPrice] = useState<boolean>(item.customTotal !== undefined);
  const [customPriceInput, setCustomPriceInput] = useState<string>(
    item.customTotal !== undefined ? String(item.customTotal) : ""
  );

  const unit = item.product.unit || "pcs";
  const unitPrice = item.unitPrice || parseFloat(item.product.price || "0");
  const parsedQty = parseFloat(quantityInput) || 0;
  const standardTotal = calculateLineTotal(parsedQty, unitPrice);
  const effectiveTotal =
    isCustomPrice && parseFloat(customPriceInput) >= 0 ? parseFloat(customPriceInput) : standardTotal;

  const handleBudgetChange = (val: string) => {
    setBudgetInput(val);
    const budgetNum = parseFloat(val) || 0;
    if (budgetNum > 0 && unitPrice > 0) {
      const computedQty = calculateQuantityFromAmount(budgetNum, unitPrice);
      setQuantityInput(String(computedQty));
    }
  };

  const handleApplyPreset = (val: number) => {
    setQuantityInput(String(val));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedQty <= 0) return;
    const finalCustomTotal =
      isCustomPrice && parseFloat(customPriceInput) >= 0 ? parseFloat(customPriceInput) : undefined;
    onSave(parsedQty, finalCustomTotal);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in duration-100">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-2xl animate-in zoom-in-95 duration-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-indigo-50 text-[#5B4FE9] ring-1 ring-[#5B4FE9]/20">
              <Scale className="size-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-zinc-950">{item.product.name}</h2>
              <p className="font-mono text-[11px] text-zinc-500">
                {t("pos.rate")} <span className="font-semibold text-zinc-800">{t("pos.priceUnit", { price: unitPrice.toLocaleString(), unit })}</span>
                {item.product.stockQuantity !== undefined && (
                  <span className="text-zinc-400"> • {t("pos.stockLabel", { qty: formatQuantity(item.product.stockQuantity, unit) })}</span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("shared.close")}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Mode Selector Tabs */}
        <div className="my-3.5 flex rounded-lg border border-zinc-200/80 bg-zinc-100/70 p-1 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab("MEASURE")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 font-medium transition-all ${
              activeTab === "MEASURE"
                ? "bg-white text-zinc-900 shadow-2xs font-semibold"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            <Scale className="size-3.5" />
            <span>{t("pos.byMeasurement", { unit })}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("BUDGET")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 font-medium transition-all ${
              activeTab === "BUDGET"
                ? "bg-white text-zinc-900 shadow-2xs font-semibold"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            <Calculator className="size-3.5" />
            <span>{t("pos.byBirr")}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {activeTab === "MEASURE" ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block font-semibold text-zinc-700">
                  {t("pos.exactQty", { unit })}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    min="0.001"
                    required
                    value={quantityInput}
                    onChange={(e) => setQuantityInput(e.target.value)}
                    placeholder={t("pos.qtyPh")}
                    className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 font-mono text-base font-bold text-zinc-900 focus:border-[#5B4FE9] focus:outline-none"
                    autoFocus
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-zinc-400">
                    {unit}
                  </span>
                </div>
              </div>

              {/* Quick Fraction Presets */}
              <div>
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  {t("pos.quickFractions")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {FRACTION_PRESETS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => handleApplyPreset(p.value)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-mono font-medium transition-colors ${
                        parseFloat(quantityInput) === p.value
                          ? "border-[#5B4FE9] bg-indigo-50 text-[#5B4FE9] font-bold"
                          : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block font-semibold text-zinc-700">
                  {t("pos.budgetLabel")}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={budgetInput}
                    onChange={(e) => handleBudgetChange(e.target.value)}
                    placeholder={t("pos.budgetPh")}
                    className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 font-mono text-base font-bold text-zinc-900 focus:border-[#5B4FE9] focus:outline-none"
                    autoFocus
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-zinc-400">
                    {t("pos.etb")}
                  </span>
                </div>
              </div>

              {/* Quick Birr Budget Chips */}
              <div className="flex flex-wrap gap-1.5">
                {[10, 20, 50, 100, 200].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => handleBudgetChange(String(b))}
                    className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-700 hover:bg-zinc-100"
                  >
                    +{t("pos.money", { amount: b })}
                  </button>
                ))}
              </div>

              {/* Calculated Weight Card */}
              {parsedQty > 0 && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50/70 p-2.5 text-emerald-900">
                  <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-700">
                    {t("pos.calcWeight")}
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold">
                    {formatQuantity(parsedQty, unit)}
                  </div>
                  <p className="mt-0.5 text-[11px] text-emerald-700">
                    {t("pos.calcFormula", { budget: budgetInput || "0", price: unitPrice, unit, qty: parsedQty })}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Custom Price / Bargain Override Section */}
          {canAdjustPrice && (
          <div className="rounded-md border border-zinc-200/80 bg-zinc-50/70 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-zinc-800">
                <input
                  type="checkbox"
                  checked={isCustomPrice}
                  onChange={(e) => {
                    setIsCustomPrice(e.target.checked);
                    if (e.target.checked && !customPriceInput) {
                      setCustomPriceInput(String(standardTotal));
                    }
                  }}
                  className="rounded border-zinc-300 text-[#5B4FE9] focus:ring-[#5B4FE9]"
                />
                <span>{t("pos.customPriceLabel")}</span>
              </label>
              {isCustomPrice && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 uppercase tracking-wider">
                  {t("pos.overrideActive")}
                </span>
              )}
            </div>

            {isCustomPrice && (
              <div className="pt-1 space-y-1.5 animate-in fade-in duration-150">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={customPriceInput}
                      onChange={(e) => setCustomPriceInput(e.target.value)}
                      placeholder={String(standardTotal)}
                      className="h-8 w-full rounded border border-zinc-200 bg-white px-2.5 font-mono text-xs font-bold text-zinc-900 focus:border-[#5B4FE9] focus:outline-none"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-zinc-400">
                      {t("pos.etbTotal")}
                    </span>
                  </div>
                </div>
                <p className="text-[10px] text-zinc-500">
                  {t("pos.standardTotalNote", { amount: t("pos.money", { amount: standardTotal.toLocaleString() }) })}
                </p>
              </div>
            )}
          </div>
          )}

          {/* Summary Box */}
          <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-100/60 px-3 py-2 text-xs">
            <div>
              <span className="text-zinc-500">{t("pos.lineTotalLabel")}</span>
              <div className="font-mono text-sm font-bold text-zinc-950 tabular-nums">
                {t("pos.money", { amount: effectiveTotal.toLocaleString() })}
              </div>
            </div>
            <div className="text-right">
              <span className="text-zinc-500">{t("pos.quantityLabel")}</span>
              <div className="font-mono text-xs font-semibold text-zinc-800">
                {formatQuantity(parsedQty, unit)}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors"
            >
              {t("shared.cancel")}
            </button>
            <button
              type="submit"
              disabled={parsedQty <= 0}
              className="rounded-md bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {t("pos.applyToCart")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal: Adjust Item Price (Bargaining / Fluctuating Price)          */
/* ------------------------------------------------------------------ */
function PriceOverrideModal({
  item,
  isOwnerOrAdmin,
  onClose,
  onSave,
}: {
  item: CartItem;
  isOwnerOrAdmin: boolean;
  onClose: () => void;
  onSave: (newUnitPrice: number, alsoUpdateDefault: boolean) => Promise<void> | void;
}) {
  const t = useT();
  const catalogPrice = parseFloat(item.product.price || "0");
  const costPrice = parseFloat(String(item.product.buyingPrice || "0"));
  const currentEffectivePrice =
    item.customTotal !== undefined && item.quantity > 0
      ? Math.round((item.customTotal / item.quantity) * 100) / 100
      : item.unitPrice;

  const [priceInput, setPriceInput] = useState(String(currentEffectivePrice));
  const [alsoUpdateDefault, setAlsoUpdateDefault] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const parsedPrice = parseFloat(priceInput);
  const isValidPrice = !isNaN(parsedPrice) && parsedPrice >= 0;
  const isBelowCost = isValidPrice && costPrice > 0 && parsedPrice < costPrice;
  const isBlockedForCashier = !isOwnerOrAdmin && isBelowCost;
  const lineTotalPreview = isValidPrice ? Math.round(parsedPrice * item.quantity * 100) / 100 : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidPrice || isBlockedForCashier) return;
    setIsSaving(true);
    try {
      await onSave(parsedPrice, isOwnerOrAdmin && alsoUpdateDefault);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200/80 bg-white shadow-xl animate-in fade-in zoom-in-95 duration-150 overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200/80 bg-zinc-50/70 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-zinc-900">{t("pos.adjustPriceTitle")}</h3>
            <p className="text-[11px] text-zinc-500 truncate max-w-[260px]">{item.product.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <div className="flex items-center justify-between rounded-md border border-zinc-200/80 bg-zinc-50 px-3 py-2 text-xs">
            <span className="text-zinc-500">{t("pos.catalogPriceLabel")}</span>
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-zinc-900">
                {t("pos.money", { amount: catalogPrice.toLocaleString() })}
              </span>
              {isValidPrice && Math.abs(parsedPrice - catalogPrice) > 0.01 && (
                <button
                  type="button"
                  onClick={() => setPriceInput(String(catalogPrice))}
                  className="text-[11px] font-semibold text-[#5B4FE9] hover:underline"
                >
                  {t("pos.resetPrice")}
                </button>
              )}
            </div>
          </div>

          {isOwnerOrAdmin && costPrice > 0 && (
            <div className="flex items-center justify-between px-1 text-[11px] text-zinc-500">
              <span>{t("pos.costPriceLabel")}</span>
              <span className="font-mono font-medium text-zinc-700">
                {t("pos.money", { amount: costPrice.toLocaleString() })}
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-800">
              {t("pos.agreedUnitPrice", { unit: item.product.unit || "pcs" })}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              autoFocus
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              className="h-9 w-full rounded-md border border-zinc-200 bg-white px-3 font-mono text-sm font-bold text-zinc-900 focus:border-[#5B4FE9] focus:outline-none focus:ring-1 focus:ring-[#5B4FE9]"
            />
          </div>

          {isBlockedForCashier && (
            <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertCircle className="size-4 shrink-0 text-rose-600" />
              <span>{t("pos.belowCostBlocked", { cost: costPrice.toLocaleString() })}</span>
            </div>
          )}

          {isOwnerOrAdmin && isBelowCost && (
            <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertCircle className="size-4 shrink-0 text-amber-600" />
              <span>{t("pos.belowCostWarning")}</span>
            </div>
          )}

          {isOwnerOrAdmin && (
            <label className="flex items-center gap-2 rounded-md border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-xs text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoUpdateDefault}
                onChange={(e) => setAlsoUpdateDefault(e.target.checked)}
                className="rounded border-zinc-300 text-[#5B4FE9] focus:ring-[#5B4FE9]"
              />
              <span>{t("pos.alsoUpdateDefaultPrice")}</span>
            </label>
          )}

          <div className="flex items-center justify-between border-t border-zinc-100 pt-2 text-xs">
            <span className="text-zinc-500">
              {t("pos.lineTotalPreview", { qty: formatQuantity(item.quantity, item.product.unit) })}
            </span>
            <span className="font-mono text-sm font-bold text-zinc-950">
              {t("pos.money", { amount: lineTotalPreview.toLocaleString() })}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-8.5 rounded-md border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              {t("pos.cancelPriceEdit")}
            </button>
            <button
              type="submit"
              disabled={!isValidPrice || isBlockedForCashier || isSaving}
              className="h-8.5 rounded-md bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isSaving ? t("pos.savingPrice") : t("pos.applyPrice")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main POS Page Component                                            */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* Editable cart quantity: type a number instead of tapping + 50 times */
/* ------------------------------------------------------------------ */
function differsFromListPrice(unitPrice: number, product: Product) {
  return Math.abs(unitPrice - parseFloat(product.price || "0")) > 0.01;
}

function QuantityInput({ value, onCommit }: { value: number; onCommit: (quantity: number) => void }) {
  const t = useT();
  // While typing, keep the raw text; otherwise show the cart value.
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft === null) return;
    const n = Math.floor(Number(draft));
    setDraft(null);
    if (!Number.isFinite(n) || n <= 0 || n === value) return; // empty / 0 / invalid keeps the old number
    onCommit(n);
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label={t("pos.quantity")}
      title={t("pos.typeQuantity")}
      value={draft ?? formatQuantity(value)}
      onFocus={(e) => {
        setDraft(String(value));
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
      className="h-6 w-10 pointer-coarse:h-9 pointer-coarse:w-12 border-x border-zinc-200 bg-white text-center font-mono text-xs font-bold text-zinc-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#5B4FE9]/40"
    />
  );
}

export default function PosPage() {
  const t = useT();
  const authUser = useAuthStore((state) => state.user);
  const isOwnerOrAdmin = authUser?.role === "OWNER" || authUser?.role === "ADMIN";
  const activeShopId = useShopStore((state) => state.activeShopId) || MOCK_IDS.shop;
  const [shopAllowPriceOverride, setShopAllowPriceOverride] = useState(false);
  const [syncToastMessage, setSyncToastMessage] = useState<string | null>(null);
  const {
    isOnline,
    isForcedOffline,
    isSyncing,
    pendingCount,
    refreshStats,
    triggerSync,
    toggleForceOffline,
    checkConnectivity,
  } = useOfflineStatus(activeShopId, {
    onSyncComplete: (result) => {
      setSyncToastMessage(t.n("pos.syncedToast", result.salesSynced));
      loadData();
      setTimeout(() => setSyncToastMessage(null), 4000);
    },
  });

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Category Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const categoryPillsRef = useHorizontalWheel<HTMLDivElement>();

  // Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountVal, setDiscountVal] = useState<number>(0);
  const [isDelivery, setIsDelivery] = useState<boolean>(false);
  const [deliveryFeeVal, setDeliveryFeeVal] = useState<number>(0);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [confirmClearCart, setConfirmClearCart] = useState(false);

  // Payment State
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("CASH");
  const [bankName, setBankName] = useState<string>("Commercial Bank of Ethiopia (CBE)");
  const [paymentReference, setPaymentReference] = useState<string>("");
  const [amountPaidInput, setAmountPaidInput] = useState<string>("");

  // Modals
  const [measuringItem, setMeasuringItem] = useState<CartItem | null>(null);
  const [priceEditItem, setPriceEditItem] = useState<CartItem | null>(null);
  const [isAddCustModalOpen, setIsAddCustModalOpen] = useState(false);
  const [isConfirmOrderModalOpen, setIsConfirmOrderModalOpen] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [validationError, setValidationError] = useState("");

  // Autofocus search on '/' key press
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "/" && document.activeElement !== searchInputRef.current && !(document.activeElement instanceof HTMLInputElement)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const loadData = useCallback(async () => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const cached = await getCachedProducts(activeShopId);
        if (cached && cached.length > 0) {
          setProducts(cached);
        }
        return;
      }

      const [prodList, custList, profileData] = await Promise.all([
        getProducts(activeShopId),
        // Selling works without the customer list; credit sales just can't pick a customer.
        getCustomers(activeShopId).catch((err) => {
          console.warn("Could not load customers for POS:", err);
          return [];
        }),
        getUserProfile().catch(() => null),
      ]);
      setProducts(prodList);
      setCustomers(custList);

      if (profileData) {
        const activeShop =
          profileData.ownedShops?.find((s) => s.id === activeShopId) ||
          (profileData.shop?.id === activeShopId ? profileData.shop : profileData.shop);
        if (activeShop) {
          setShopAllowPriceOverride(
            activeShop.allowPriceOverride !== undefined
              ? Boolean(activeShop.allowPriceOverride)
              : getDefaultPriceOverride(activeShop.businessType),
          );
        }
      }

      if (prodList && prodList.length > 0) {
        cacheProducts(activeShopId, prodList).catch(() => {});
      }
    } catch {
      try {
        const cached = await getCachedProducts(activeShopId);
        if (cached && cached.length > 0) {
          setProducts(cached);
        }
      } catch {
        // ignore
      }
    } finally {
      setLoading(false);
    }
  }, [activeShopId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Categories list
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category?.name) set.add(p.category.name);
    });
    return ["ALL", ...Array.from(set)];
  }, [products]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCat = selectedCategory === "ALL" || p.category?.name === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  // Selected Customer
  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId],
  );

  // Totals calculations
  const subtotal = useMemo(() => {
    return cart.reduce(
      (sum, item) => sum + calculateLineTotal(item.quantity, item.unitPrice, item.customTotal),
      0
    );
  }, [cart]);

  const total = useMemo(() => {
    const fee = isDelivery ? deliveryFeeVal : 0;
    return Math.max(0, subtotal - discountVal + fee);
  }, [subtotal, discountVal, isDelivery, deliveryFeeVal]);

  // Amount Paid & Debt
  const effectivePaid = useMemo(() => {
    if (amountPaidInput.trim() === "") return total;
    const val = parseFloat(amountPaidInput);
    return isNaN(val) ? total : Math.max(0, val);
  }, [amountPaidInput, total]);

  const debtAdditionAmount = useMemo(() => {
    return Math.max(0, total - effectivePaid);
  }, [total, effectivePaid]);

  const changeAmount = useMemo(() => {
    if (paymentMethod !== "CASH") return 0;
    return Math.max(0, effectivePaid - total);
  }, [paymentMethod, effectivePaid, total]);

  const currentCustomerDebt = selectedCustomer ? parseFloat(selectedCustomer.debtBalance || "0") : 0;
  const newProjectedDebt = currentCustomerDebt + debtAdditionAmount;

  // Cart Operations
  function addToCart(product: Product) {
    setValidationError("");
    if (product.stockQuantity <= 0) {
      setValidationError(t("pos.outOfStockMsg", { name: product.name }));
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        const step = isFractionalUnit(product.unit) ? 0.25 : 1;
        const nextQty = Math.round((existing.quantity + step) * 1000) / 1000;
        if (nextQty > product.stockQuantity) {
          setValidationError(
            t("pos.maxStockReached", { qty: formatQuantity(product.stockQuantity, product.unit), name: product.name }),
          );
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: nextQty, customTotal: undefined, isCustomPrice: differsFromListPrice(item.unitPrice, item.product) }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          unitPrice: parseFloat(product.price || "0"),
        },
      ];
    });
  }

  function updateCartItem(productId: string, quantity: number, customTotal?: number) {
    setValidationError("");
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id === productId) {
          if (quantity > item.product.stockQuantity) {
            setValidationError(
              t("pos.cannotExceedStock", {
                qty: formatQuantity(item.product.stockQuantity, item.product.unit),
                name: item.product.name,
              }),
            );
            return item;
          }
          return {
            ...item,
            quantity: Math.round(quantity * 1000) / 1000,
            customTotal: customTotal !== undefined && customTotal >= 0 ? customTotal : undefined,
            isCustomPrice:
              (customTotal !== undefined && customTotal >= 0) || differsFromListPrice(item.unitPrice, item.product),
          };
        }
        return item;
      })
    );
  }

  const canAdjustPrice = isOwnerOrAdmin || shopAllowPriceOverride;

  function updateCartItemPrice(productId: string, newUnitPrice: number) {
    setValidationError("");
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        return {
          ...item,
          unitPrice: newUnitPrice,
          customTotal: undefined,
          isCustomPrice: differsFromListPrice(newUnitPrice, item.product),
        };
      }),
    );
  }

  function updateQuantity(productId: string, delta: number) {
    setValidationError("");
    setCart((prev) => {
      return prev
        .map((item) => {
          if (item.product.id === productId) {
            const isFrac = isFractionalUnit(item.product.unit);
            const step = isFrac ? (delta > 0 ? (delta === 1 ? 0.25 : delta) : (delta === -1 ? -0.25 : delta)) : delta;
            const nextQty = Math.round((item.quantity + step) * 1000) / 1000;
            if (nextQty <= 0) return null;
            if (nextQty > item.product.stockQuantity) {
              setValidationError(
                t("pos.cannotExceedStock", {
                  qty: formatQuantity(item.product.stockQuantity, item.product.unit),
                  name: item.product.name,
                }),
              );
              return item;
            }
            return {
              ...item,
              quantity: nextQty,
              customTotal: undefined,
              isCustomPrice: differsFromListPrice(item.unitPrice, item.product),
            };
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  }

  function removeFromCart(productId: string) {
    setValidationError("");
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }

  function clearCart() {
    setCart([]);
    setDiscountVal(0);
    setIsDelivery(false);
    setDeliveryFeeVal(0);
    setAmountPaidInput("");
    setPaymentReference("");
    setValidationError("");
  }

  function handleCheckoutClick() {
    setValidationError("");

    if (cart.length === 0) {
      setValidationError(t("pos.cartEmptyError"));
      return;
    }

    for (const it of cart) {
      if (it.quantity > it.product.stockQuantity) {
        setValidationError(
          t("pos.insufficientStock", { name: it.product.name, available: it.product.stockQuantity, inCart: it.quantity }),
        );
        return;
      }
    }

    if (debtAdditionAmount > 0 && !selectedCustomer) {
      setValidationError(
        t("pos.selectCustomerForCredit", { amount: t("pos.money", { amount: debtAdditionAmount.toLocaleString() }) }),
      );
      return;
    }

    setIsConfirmOrderModalOpen(true);
  }

  const processOfflineSale = async () => {
    if (debtAdditionAmount > 0) {
      setValidationError(t("pos.creditNeedsOnline"));
      return;
    }

    const clientSaleId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : "off-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
    const offlineReference = "OFF-" + Date.now().toString(36).toUpperCase() + "-" + Math.floor(100 + Math.random() * 900);

    const offlineSale: OfflineSale = {
      clientSaleId,
      shopId: activeShopId,
      customerId: selectedCustomer?.id || null,
      customerName: selectedCustomer?.name || null,
      items: cart.map((it) => {
        const lineTotal = calculateLineTotal(it.quantity, it.unitPrice, it.customTotal);
        const effectiveUnitPrice = it.quantity > 0 ? Math.round((lineTotal / it.quantity) * 100) / 100 : it.unitPrice;
        return {
          productId: it.product.id,
          quantity: it.quantity,
          unitPrice: effectiveUnitPrice,
          name: it.product.name,
          unit: it.product.unit,
          customTotal: it.customTotal,
          isCustomPrice: it.isCustomPrice,
        };
      }),
      subtotal,
      taxAmount: 0,
      discountAmount: discountVal,
      isDelivery,
      deliveryFee: isDelivery ? deliveryFeeVal : 0,
      totalAmount: total,
      paymentMethod,
      bankName: paymentMethod === "CASH" ? undefined : bankName,
      paymentReference: offlineReference,
      createdAt: new Date().toISOString(),
      status: "PENDING",
    };

    await queueOfflineSale(offlineSale);

    setProducts((prev) =>
      prev.map((p) => {
        const inCart = cart.find((it) => it.product.id === p.id);
        if (inCart) {
          return {
            ...p,
            stockQuantity: Math.max(0, Math.round((p.stockQuantity - inCart.quantity) * 1000) / 1000),
          };
        }
        return p;
      })
    );

    const syntheticSale: Sale = {
      id: clientSaleId,
      shopId: activeShopId,
      customerId: selectedCustomer?.id || null,
      totalAmount: total.toFixed(2),
      amountPaid: effectivePaid.toFixed(2),
      debtAmount: "0.00",
      subtotal: subtotal.toFixed(2),
      discountAmount: discountVal.toFixed(2),
      isDelivery,
      deliveryFee: (isDelivery ? deliveryFeeVal : 0).toFixed(2),
      paymentMethod,
      bankName,
      paymentReference: offlineReference + " (Offline - Pending Sync)",
      status: "COMPLETED",
      createdAt: offlineSale.createdAt,
      items: cart.map((it) => {
        const lineTotal = calculateLineTotal(it.quantity, it.unitPrice, it.customTotal);
        const effectiveUnitPrice = it.quantity > 0 ? Math.round((lineTotal / it.quantity) * 100) / 100 : it.unitPrice;
        return {
          productId: it.product.id,
          name: it.product.name,
          quantity: it.quantity,
          unitPrice: effectiveUnitPrice,
          subtotal: lineTotal.toFixed(2),
          unit: it.product.unit,
          customTotal: it.customTotal,
          isCustomPrice: it.isCustomPrice,
          product: {
            ...it.product,
            unit: it.product.unit,
          },
        };
      }),
      customer: selectedCustomer,
    };

    refreshStats();
    setCompletedSale(syntheticSale);
    setIsConfirmOrderModalOpen(false);
    setIsCartDrawerOpen(false);
    clearCart();
  };

  async function executeSale() {
    setIsProcessing(true);
    setValidationError("");

    // Offline Execution Path
    if (!isOnline) {
      try {
        await processOfflineSale();
      } catch (err: unknown) {
        const errorMsg =
          err && typeof err === "object" && "message" in err
            ? String((err as any).message)
            : t("pos.offlineSaveFailed");
        setValidationError(errorMsg);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    try {
      const sale = await createSale(activeShopId, {
        customerId: selectedCustomer?.id,
        items: cart.map((it) => {
          const lineTotal = calculateLineTotal(it.quantity, it.unitPrice, it.customTotal);
          const effectiveUnitPrice = it.quantity > 0 ? Math.round((lineTotal / it.quantity) * 100) / 100 : it.unitPrice;
          return {
            productId: it.product.id,
            quantity: it.quantity,
            unitPrice: effectiveUnitPrice,
            customTotal: lineTotal,
            name: it.product.name,
          };
        }),
        discountAmount: discountVal,
        isDelivery,
        deliveryFee: isDelivery ? deliveryFeeVal : 0,
        totalAmount: total,
        amountPaid: effectivePaid,
        paymentMethod,
        bankName: paymentMethod === "CASH" ? undefined : bankName,
        paymentReference: paymentMethod === "CASH" ? undefined : (paymentReference.trim() || undefined),
        notes: debtAdditionAmount > 0
          ? `Sale with ${paymentMethod} paid (${effectivePaid} ETB) + Remaining Debt (${debtAdditionAmount} ETB)`
          : `Full payment via ${paymentMethod}`,
      });

      if (debtAdditionAmount > 0 && selectedCustomer) {
        const debtItems = cart.map((it) => {
          const lineTotal = calculateLineTotal(it.quantity, it.unitPrice, it.customTotal);
          const effectiveUnitPrice = it.quantity > 0 ? Math.round((lineTotal / it.quantity) * 100) / 100 : it.unitPrice;
          return {
            productId: it.product.id,
            quantity: it.quantity,
            unitPrice: effectiveUnitPrice,
            totalPrice: lineTotal,
            name: it.product.name,
          };
        });
        if (sale && sale.id) {
          saveCreditSaleItems(sale.id, debtItems);
        }
        if (selectedCustomer.id) {
          saveCreditSaleItems(selectedCustomer.id, debtItems);
        }
      }

      await loadData();
      setCompletedSale(sale);
      setIsConfirmOrderModalOpen(false);
      setIsCartDrawerOpen(false);
      clearCart();
    } catch (err: unknown) {
      const isNetworkErr =
        (err && typeof err === "object" && "status" in err && (err as any).status === 0) ||
        (err && typeof err === "object" && "message" in err && /connect|fetch|network/i.test(String((err as any).message)));

      // Auto-fallback: If network connection failed and this isn't a debt sale, save to offline queue seamlessly!
      if (isNetworkErr && debtAdditionAmount === 0) {
        try {
          await processOfflineSale();
          checkConnectivity().catch(() => {});
          return;
        } catch (offlineErr: unknown) {
          const offlineMsg =
            offlineErr && typeof offlineErr === "object" && "message" in offlineErr
              ? String((offlineErr as any).message)
              : t("pos.offlineQueueFailed");
          setValidationError(t("pos.networkOfflineFailed", { message: offlineMsg }));
          return;
        }
      }

      if (isNetworkErr && debtAdditionAmount > 0) {
        setValidationError(t("pos.backendUnreachableCredit"));
        return;
      }

      const errorMsg =
        err && typeof err === "object" && "message" in err
          ? String((err as any).message)
          : t("pos.saleFailed");
      setValidationError(errorMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  if (loading) return <PosSkeleton />;

  const renderOrderPanel = (isDrawer: boolean) => (
    <>
      <div className="space-y-3">
        {/* Cart Header with Accidental Clear Protection */}
        <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-md bg-indigo-50 text-[#5B4FE9] ring-1 ring-[#5B4FE9]/20">
              <ShoppingCart className="size-3.5" />
            </div>
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-950">{t("pos.currentOrder")}</h2>
              <span className="text-[10px] text-zinc-400 font-mono">{t.n("pos.itemsInCart", cart.length)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {cart.length > 0 && (
              confirmClearCart ? (
                <div className="flex items-center gap-1.5 animate-in fade-in duration-150">
                  <span className="text-[10px] font-semibold text-rose-600">{t("pos.clearAllConfirm")}</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearCart();
                      setConfirmClearCart(false);
                    }}
                    className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-rose-700 transition-colors"
                  >
                    {t("pos.yes")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearCart(false)}
                    className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-50 transition-colors"
                  >
                    {t("pos.no")}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearCart(true);
                    setTimeout(() => setConfirmClearCart(false), 4000);
                  }}
                  className="text-[11px] font-medium text-zinc-400 hover:text-rose-600 transition-colors"
                >
                  {t("pos.clearAll")}
                </button>
              )
            )}
            {isDrawer && (
              <button
                type="button"
                onClick={() => setIsCartDrawerOpen(false)}
                className="flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                title={t("pos.closeDrawer")}
              >
                <X className="size-3.5" />
                <span>{t("pos.close")}</span>
              </button>
            )}
          </div>
        </div>

        {/* Validation Message */}
        {validationError && (
          <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 p-2 text-xs font-medium text-rose-700">
            <AlertCircle className="size-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Customer Account Selector */}
        <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{t("pos.customerAccount")}</label>
            <button
              type="button"
              onClick={() => setIsAddCustModalOpen(true)}
              className="flex items-center gap-1 text-[11px] font-semibold text-zinc-900 hover:text-[#5B4FE9] transition-colors"
            >
              <UserPlus className="size-3 text-zinc-500" />
              {t("pos.newCustomer")}
            </button>
          </div>

          <CustomerCombobox
            customers={customers}
            selectedCustomerId={selectedCustomerId}
            onSelect={setSelectedCustomerId}
            onAddNew={() => setIsAddCustModalOpen(true)}
          />

          {selectedCustomer && (
            <div className="flex items-center justify-between rounded-md bg-white p-2 text-[11px] border border-zinc-200/80">
              <div>
                <span className="font-semibold text-zinc-900">{selectedCustomer.name}</span>
                <span className="block text-zinc-400 font-mono text-[10px]">{selectedCustomer.phone || t("pos.noPhone")}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-zinc-400">{t("pos.currentDebt")}</span>
                <div className="font-mono font-bold text-rose-600 tabular-nums">
                  {t("pos.money", { amount: currentCustomerDebt.toLocaleString() })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Cart Items List with Generous Breathing Room */}
        <div className="max-h-64 sm:max-h-72 overflow-y-auto space-y-1.5 pr-1">
          {cart.length > 0 ? (
            cart.map((item) => {
              const lineTotal = calculateLineTotal(item.quantity, item.unitPrice, item.customTotal);
              const isFrac = isFractionalUnit(item.product.unit);

              return (
                <div
                  key={item.product.id}
                  className="group rounded-lg border border-zinc-200/80 bg-white p-2 space-y-1.5 transition-colors hover:border-zinc-300 shadow-2xs"
                >
                  {/* Top Line: Name, Unit Price, and Remove */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-zinc-900" title={item.product.name}>
                        {item.product.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500 mt-0.5">
                        {canAdjustPrice ? (
                          <button
                            type="button"
                            onClick={() => setPriceEditItem(item)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] pointer-coarse:py-1.5 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
                            title={t("pos.adjustPriceTip")}
                          >
                            <span className="font-mono text-zinc-700">
                              {t("pos.priceUnit", { price: item.unitPrice.toLocaleString(), unit: item.product.unit || "pcs" })}
                            </span>
                            <span className="inline-flex items-center gap-1 border-l border-zinc-200 pl-1.5 font-semibold text-[#5B4FE9]">
                              <Pencil className="size-3" />
                              {t("pos.changePrice")}
                            </span>
                          </button>
                        ) : (
                          <span className="font-mono">
                            {t("pos.priceUnit", { price: item.unitPrice.toLocaleString(), unit: item.product.unit || "pcs" })}
                          </span>
                        )}
                        {item.isCustomPrice && (
                          <span className="rounded bg-amber-100 px-1 py-0.2 text-[9px] font-bold text-amber-900 border border-amber-200">
                            {t("pos.dealOverride")}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Isolated Trash Button */}
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.product.id)}
                      className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                      title={t("pos.removeItem")}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>

                  {/* Bottom Line: Adjust Control & Line Total */}
                  <div className="flex items-center justify-between border-t border-zinc-100 pt-1.5">
                    {isFrac ? (
                      /* Measured / Scale Item: Single generous tap target without tiny -/+ buttons */
                      <button
                        type="button"
                        onClick={() => setMeasuringItem(item)}
                        className="flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 text-xs font-semibold text-indigo-950 hover:bg-indigo-100 hover:border-indigo-300 transition-all active:scale-98"
                        title={t("pos.scaleTip")}
                      >
                        <Scale className="size-3 text-[#5B4FE9]" />
                        <span className="font-mono font-bold tabular-nums">
                          {formatQuantity(item.quantity)} {item.product.unit || "kg"}
                        </span>
                        <span className="text-[10px] font-medium text-[#5B4FE9]">
                          {t("pos.scaleDeal")}
                        </span>
                      </button>
                    ) : (
                      /* Piece Item: Generous, distinct - [Qty] + stepper */
                      <div className="flex items-center rounded-md border border-zinc-200 bg-zinc-50">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.product.id, -1)}
                          className="flex size-6 pointer-coarse:size-9 items-center justify-center text-zinc-600 hover:bg-white hover:text-zinc-950 rounded-l transition-colors"
                          title={t("pos.subtract1")}
                        >
                          <Minus className="size-3" />
                        </button>
                        <QuantityInput
                          value={item.quantity}
                          onCommit={(qty) => {
                            const stock = item.product.stockQuantity;
                            updateCartItem(item.product.id, Math.min(qty, stock));
                            if (qty > stock) {
                              setValidationError(
                                t("pos.onlyInStock", { qty: formatQuantity(stock, item.product.unit), name: item.product.name }),
                              );
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.product.id, 1)}
                          className="flex size-6 pointer-coarse:size-9 items-center justify-center text-zinc-600 hover:bg-white hover:text-zinc-950 rounded-r transition-colors"
                          title={t("pos.add1")}
                        >
                          <Plus className="size-3" />
                        </button>
                      </div>
                    )}

                    {/* Line Total */}
                    <div className="text-right">
                      <span className="font-mono text-xs font-bold text-zinc-950 tabular-nums">
                        {t("pos.money", { amount: lineTotal.toLocaleString() })}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-8 text-center text-xs text-zinc-400">
              {t("pos.cartEmptyHint")}
            </div>
          )}
        </div>

        {/* Payment Method Selector */}
        <div className="space-y-2 border-t border-zinc-100 pt-2.5 text-xs">
          <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{t("pos.tenderChannel")}</label>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: "CASH", label: t("pos.cash"), icon: Banknote },
              { id: "BANK", label: t("pos.bankTransfer"), icon: Landmark },
              { id: "TELEBIRR", label: t("pos.telebirr"), icon: Smartphone },
            ].map((m) => {
              const isSelected = paymentMethod === m.id;
              const IconComponent = m.icon;

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    const nextMethod = m.id as PaymentMethodType;
                    setPaymentMethod(nextMethod);
                    if (nextMethod === "TELEBIRR") {
                      setBankName("Telebirr");
                    } else if (nextMethod === "BANK" && bankName === "Telebirr") {
                      setBankName("Commercial Bank of Ethiopia (CBE)");
                    }
                  }}
                  className={`flex flex-col items-center justify-center rounded-md border py-1.5 px-1 text-center transition-all ${
                    isSelected
                      ? "border-slate-900 bg-slate-900 text-white shadow-2xs font-semibold"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50"
                  }`}
                >
                  <IconComponent className="size-3.5" />
                  <span className="mt-1 text-[11px]">{m.label}</span>
                </button>
              );
            })}
          </div>

          {/* CASH ONLY: Amount Paid & Quick Ethiopian Birr Tender Chips */}
          {paymentMethod === "CASH" && (
            <div className="rounded-md border border-zinc-200/80 bg-zinc-50/70 p-2 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{t("pos.cashReceived")}</label>
                <span className="font-mono text-[11px] font-semibold text-zinc-600">
                  {t("pos.totalColon", { amount: t("pos.money", { amount: total.toLocaleString() }) })}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  value={amountPaidInput}
                  onChange={(e) => setAmountPaidInput(e.target.value)}
                  placeholder={String(total)}
                  className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2.5 font-mono text-xs font-bold text-zinc-900 focus:border-[#5B4FE9] focus:outline-none"
                />
                <span className="text-xs font-semibold text-zinc-500">{t("pos.etb")}</span>
              </div>

              {/* Quick Cash Tender Chips */}
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => setAmountPaidInput(String(total))}
                  className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-800 hover:bg-zinc-100"
                >
                  {t("pos.exact", { amount: t("pos.money", { amount: total }) })}
                </button>
                <button
                  type="button"
                  onClick={() => setAmountPaidInput(String(total + 50))}
                  className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-mono text-zinc-700 hover:bg-zinc-100"
                >
                  +50
                </button>
                <button
                  type="button"
                  onClick={() => setAmountPaidInput(String(total + 100))}
                  className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-mono text-zinc-700 hover:bg-zinc-100"
                >
                  +100
                </button>
                <button
                  type="button"
                  onClick={() => setAmountPaidInput(String(total + 500))}
                  className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-mono text-zinc-700 hover:bg-zinc-100"
                >
                  +500
                </button>
                <button
                  type="button"
                  onClick={() => setAmountPaidInput(String(Math.round(total / 2)))}
                  className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-mono text-zinc-700 hover:bg-zinc-100"
                >
                  {t("pos.half")}
                </button>
                {selectedCustomerId && (
                  <button
                    type="button"
                    onClick={() => setAmountPaidInput("0")}
                    className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                    title={t("pos.creditZeroTip")}
                  >
                    {t("pos.creditZero")}
                  </button>
                )}
              </div>

              {/* Cash Change Due */}
              {changeAmount > 0 && (
                <div className="flex items-center justify-between rounded-md bg-emerald-50 border border-emerald-200 px-2 py-1 text-xs font-bold text-emerald-800">
                  <span>{t("pos.changeDue")}</span>
                  <span className="font-mono text-emerald-900 tabular-nums">{t("pos.money", { amount: changeAmount.toLocaleString() })}</span>
                </div>
              )}
            </div>
          )}

          {/* TELEBIRR ONLY: Clean wallet banner + reference */}
          {paymentMethod === "TELEBIRR" && (
            <div className="rounded-md border border-zinc-200/80 bg-zinc-50/70 p-2.5 space-y-2 text-xs">
              <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
                <Smartphone className="size-3.5 text-emerald-600" />
                <span>{t("pos.telebirrInstant", { amount: t("pos.money", { amount: total.toLocaleString() }) })}</span>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block mb-1">
                  {t("pos.txIdOptional")}
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder={t("pos.txIdPh")}
                  className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#5B4FE9] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* BANK ONLY: Bank selector + reference */}
          {paymentMethod === "BANK" && (
            <div className="rounded-md border border-zinc-200/80 bg-zinc-50/70 p-2.5 space-y-2 text-xs">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block mb-1">
                  {t("pos.bankNameLabel")}
                </label>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-900 focus:border-[#5B4FE9] focus:outline-none"
                >
                  {POPULAR_BANKS.filter((b) => b !== "Telebirr").map((b) => (
                    <option key={b} value={b}>
                      {b === "Other Bank / Custom" ? t("pos.otherBank") : b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block mb-1">
                  {t("pos.slipOptional")}
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder={t("pos.bankRefPh")}
                  className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#5B4FE9] focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Credit Notice Banner */}
        {debtAdditionAmount > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50/80 p-2.5 space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-900">
              <HandCoins className="size-3.5 text-amber-700" />
              <span>{t("pos.creditNotice")}</span>
            </div>
            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-zinc-600">{t("pos.targetAccount")}</span>
                <span className={`font-semibold ${selectedCustomer ? "text-zinc-900" : "text-rose-600 font-bold"}`}>
                  {selectedCustomer ? selectedCustomer.name : t("pos.selectCustomerRequired")}
                </span>
              </div>
              <div className="flex justify-between font-semibold">
                <span className="text-amber-800">{t("pos.addedToDebt")}</span>
                <span className="font-mono text-rose-600 tabular-nums">+{t("pos.money", { amount: debtAdditionAmount.toLocaleString() })}</span>
              </div>
              {selectedCustomer && (
                <div className="flex justify-between border-t border-amber-200 pt-1 text-xs font-bold text-rose-700">
                  <span>{t("pos.projectedDebt")}</span>
                  <span className="font-mono tabular-nums">{t("pos.money", { amount: newProjectedDebt.toLocaleString() })}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Cart Subtotal, Discount & Checkout Button */}
      <div className="mt-3 space-y-2 border-t border-zinc-100 pt-2.5 text-xs">
        <div className="space-y-1">
          <div className="flex justify-between text-zinc-500">
            <span>{t("pos.subtotal")}</span>
            <span className="font-mono font-medium text-zinc-900 tabular-nums">{t("pos.money", { amount: subtotal.toLocaleString() })}</span>
          </div>
          <div className="flex justify-between text-zinc-500">
            <span>{t("pos.discount")}</span>
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={discountVal || ""}
                onChange={(e) => setDiscountVal(Math.max(0, parseFloat(e.target.value) || 0))}
                placeholder="0"
                className="h-6 w-16 rounded border border-zinc-200 bg-white px-1.5 text-right font-mono text-xs focus:border-[#5B4FE9] focus:outline-none"
              />
              <span>{t("pos.etb")}</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-zinc-500 min-h-6">
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isDelivery}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsDelivery(checked);
                  if (!checked) setDeliveryFeeVal(0);
                }}
                className="size-3.5 rounded border-zinc-300 text-[#5B4FE9] focus:ring-[#5B4FE9]"
              />
              <span className={isDelivery ? "font-medium text-zinc-800" : ""}>{t("pos.delivery")}</span>
            </label>
            {isDelivery && (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="0"
                  value={deliveryFeeVal || ""}
                  onChange={(e) => setDeliveryFeeVal(Math.max(0, parseFloat(e.target.value) || 0))}
                  placeholder="0"
                  aria-label={t("pos.deliveryFee")}
                  className="h-6 w-16 rounded border border-zinc-200 bg-white px-1.5 text-right font-mono text-xs focus:border-[#5B4FE9] focus:outline-none"
                />
                <span>{t("pos.etb")}</span>
              </div>
            )}
          </div>
          <div className="flex items-baseline justify-between border-t border-zinc-100 pt-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">{t("pos.totalPayable")}</span>
            <span className="font-mono text-lg font-bold text-zinc-950 tabular-nums">
              {total.toLocaleString()} <span className="font-sans text-xs font-semibold text-zinc-500">{t("pos.etb")}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={isProcessing || cart.length === 0}
          onClick={handleCheckoutClick}
          className={`flex h-11 w-full items-center justify-center gap-2 rounded-md text-xs font-bold tracking-tight shadow-2xs transition-all active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 ${
            debtAdditionAmount > 0
              ? "bg-amber-500 text-white hover:bg-amber-600"
              : "bg-[#5B4FE9] text-white hover:bg-[#4D40D9]"
          }`}
        >
          {isProcessing ? (
            <span className="font-medium">{t("pos.processing")}</span>
          ) : debtAdditionAmount > 0 ? (
            <>
              <HandCoins className="size-4" />
              <span>{t("pos.completeSaleDebt", { amount: t("pos.money", { amount: debtAdditionAmount.toLocaleString() }) })}</span>
            </>
          ) : (
            <>
              <Check className="size-4 stroke-[3]" />
              <span>{t("pos.charge", { amount: t("pos.money", { amount: total.toLocaleString() }) })}</span>
            </>
          )}
        </button>
      </div>
    </>
  );

  return (
    <div className="space-y-4 lg:h-[calc(100dvh-7rem)] lg:space-y-0 lg:overflow-hidden">
      <div className="grid grid-cols-1 gap-5 lg:h-full lg:min-h-0 lg:grid-cols-[1fr_340px] lg:grid-rows-[minmax(0,1fr)] xl:grid-cols-[1fr_380px] 2xl:grid-cols-[1fr_400px]">
        {/* ================================================================= */}
        {/* Left Column: Product Catalog & Category Filters                   */}
        {/* ================================================================= */}
        <div className="@container min-w-0 space-y-3.5 lg:flex lg:min-h-0 lg:flex-col lg:gap-3.5 lg:space-y-0">
          {/* Below lg the page scrolls, so the search and category bar stick under the app header.
              From lg this wrapper disappears (contents) and its children are flex items of the column. */}
          <div className="sticky top-16 z-10 -mx-3.5 space-y-3 bg-[#f3f4f6] px-3.5 pb-2 pt-1 sm:-mx-5 sm:px-5 lg:contents lg:space-y-0">
          {/* Header & Quick Search Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:shrink-0">
            <div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h1 className="text-lg font-bold tracking-tight text-zinc-950">{t("pos.title")}</h1>
                {isOnline ? (
                  <button
                    type="button"
                    onClick={toggleForceOffline}
                    title={t("pos.onlineTip")}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-all hover:opacity-80 cursor-pointer ${
                      pendingCount > 0
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${
                        pendingCount > 0 ? "bg-indigo-500" : "bg-emerald-500 animate-pulse"
                      }`}
                    />
                    <Wifi className="size-3 text-emerald-600" />
                    <span>{pendingCount > 0 ? t("pos.onlineQueued", { count: pendingCount }) : t("shared.online")}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={toggleForceOffline}
                    title={isForcedOffline ? t("pos.offlineManualTip") : t("pos.offlineBackendTip")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-300 hover:bg-amber-100 transition-all cursor-pointer"
                  >
                    <WifiOff className="size-3 text-amber-600" />
                    <span>{isForcedOffline ? t("pos.offlineManual") : t("pos.offlineMode")} {pendingCount > 0 ? t("pos.queued", { count: pendingCount }) : ""}</span>
                  </button>
                )}
                {isOnline && pendingCount > 0 && (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={() => triggerSync()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-all disabled:opacity-50 cursor-pointer"
                    title={t("pos.syncTip")}
                  >
                    <RefreshCw className={`size-3 text-indigo-600 ${isSyncing ? "animate-spin" : ""}`} />
                    <span>{isSyncing ? t("pos.syncing") : t("pos.syncNow")}</span>
                  </button>
                )}
              </div>
              <p className="hidden text-xs text-zinc-500 sm:block">{t("pos.subtitle")}</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1 sm:w-80 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("pos.search")}
                  className="h-9 w-full rounded-md border border-zinc-200 bg-white pl-9 pr-10 text-xs font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-[#5B4FE9] focus:outline-none focus:ring-1 focus:ring-[#5B4FE9]/30"
                />
                <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2">
                  <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 font-mono text-[9px] text-zinc-400">
                    /
                  </kbd>
                </div>
              </div>

              {/* Cart Drawer Trigger for phones and portrait tablets (< lg) */}
              <button
                type="button"
                onClick={() => setIsCartDrawerOpen(true)}
                className="flex lg:hidden h-9 items-center gap-2 rounded-md bg-slate-900 px-3.5 text-xs font-semibold text-white shadow-2xs transition-all hover:bg-[#5B4FE9] active:scale-95 shrink-0"
                title={t("pos.openCheckout")}
              >
                <ShoppingCart className="size-3.5 text-indigo-400" />
                <span>{t("pos.orderBtn", { count: cart.reduce((s, i) => s + i.quantity, 0) })}</span>
                {cart.length > 0 && (
                  <span className="hidden border-l border-slate-700 pl-2 font-mono font-bold text-indigo-300 sm:inline">
                    {t("pos.money", { amount: total.toLocaleString() })}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Sync Success Notification */}
          {syncToastMessage && (
            <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 animate-in fade-in duration-200 lg:shrink-0">
              <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
              <span>{syncToastMessage}</span>
            </div>
          )}

          {/* Category Filter Pills */}
          <div ref={categoryPillsRef} className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none lg:shrink-0">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                  selectedCategory === cat
                    ? "bg-slate-900 text-white shadow-2xs font-semibold"
                    : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50"
                }`}
              >
                {cat === "ALL" ? t("pos.allCategories") : cat}
              </button>
            ))}
          </div>
          </div>

          {/* Products grid: columns follow the space the grid actually gets (sidebar and cart panel included):
              2 up to 512px, 3 up to 768px, 4 beyond. */}
          <div className="grid grid-cols-2 gap-2.5 @lg:grid-cols-3 @3xl:grid-cols-4 lg:min-h-0 lg:flex-1 lg:content-start lg:overflow-y-auto lg:pr-1">
            {filteredProducts.map((product) => {
              const inCart = cart.find((it) => it.product.id === product.id);
              const isOutOfStock = product.stockQuantity <= 0;

              return (
                <div
                  key={product.id}
                  className={`group flex flex-col justify-between rounded-lg border bg-white p-3 shadow-2xs transition-all hover:border-zinc-300 ${
                    inCart ? "border-[#5B4FE9] ring-1 ring-[#5B4FE9]/30" : "border-zinc-200/90"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-zinc-600">
                        {product.sku}
                      </span>
                      <span
                        className={`text-[9px] font-bold uppercase tracking-wider rounded px-1.5 py-0.5 ${
                          isOutOfStock
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : product.stockQuantity < 10
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        }`}
                      >
                        {isOutOfStock ? t("pos.outShort") : t("pos.leftQty", { qty: product.stockQuantity })}
                      </span>
                    </div>

                    <h3 className="mt-2 line-clamp-1 text-xs font-bold text-zinc-900">{product.name}</h3>
                    <p className="text-[10px] text-zinc-400">{product.category?.name || t("pos.general")}</p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
                    <div className="whitespace-nowrap font-mono text-sm font-bold text-zinc-950 tabular-nums">
                      {parseFloat(product.price || "0").toLocaleString()}{" "}
                      <span className="font-sans text-[10px] font-semibold text-zinc-400">
                        {t("pos.etbPerUnit", { unit: product.unit || "pcs" })}
                      </span>
                    </div>

                    <div className="ml-auto flex items-center gap-1">
                      {isFractionalUnit(product.unit) && (
                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => {
                            const existing = cart.find((it) => it.product.id === product.id);
                            if (existing) {
                              setMeasuringItem(existing);
                            } else {
                              const newItem: CartItem = {
                                product,
                                quantity: 1,
                                unitPrice: parseFloat(product.price || "0"),
                              };
                              setCart((prev) => [...prev, newItem]);
                              setMeasuringItem(newItem);
                            }
                          }}
                          className="flex h-7 pointer-coarse:h-10 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[10px] font-bold text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
                          title={t("pos.measureTip")}
                        >
                          <Scale className="size-3 text-[#5B4FE9]" />
                          <span>{t("pos.measure")}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => addToCart(product)}
                        className="flex size-7 pointer-coarse:size-10 items-center justify-center rounded-md bg-slate-900 text-white transition-all hover:bg-[#5B4FE9] active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
                        title={t("pos.addToCartTip")}
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ================================================================= */}
        {/* Right Column: checkout panel beside the products from lg (1024px)  */}
        {/* ================================================================= */}
        <div className="hidden lg:flex lg:min-h-0 lg:overflow-y-auto flex-col justify-between rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-2xs min-w-0">
          {renderOrderPanel(false)}
        </div>
      </div>

      {/* ================================================================= */}
      {/* Slide-Over Checkout Drawer for phones and portrait tablets (< lg)  */}
      {/* ================================================================= */}
      {isCartDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setIsCartDrawerOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md sm:w-[440px] flex-col justify-between overflow-y-auto bg-white p-4 sm:p-5 shadow-2xl animate-in slide-in-from-right duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {renderOrderPanel(true)}
          </div>
        </div>
      )}

      {/* Floating Bottom Cart Bar for phones and portrait tablets (< lg) */}
      {cart.length > 0 && !isCartDrawerOpen && (
        <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900 p-3 text-white shadow-xl animate-in slide-in-from-bottom-2 lg:hidden">
          <div>
            <span className="text-[10px] text-slate-400">
              {t.n("pos.itemsInCart", cart.reduce((s, i) => s + i.quantity, 0))}
            </span>
            <div className="font-mono text-sm font-bold text-indigo-300">
              {t("pos.money", { amount: total.toLocaleString() })}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(true)}
            className="flex items-center gap-1.5 rounded-md bg-[#5B4FE9] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-[#4D40D9] active:scale-95"
          >
            <span>{t("pos.reviewPay")}</span>
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      )}

      {/* Modals Container */}
      {isAddCustModalOpen && (
        <QuickAddCustomerModal
          onClose={() => setIsAddCustModalOpen(false)}
          onCreated={(cust) => {
            setCustomers((prev) => [cust, ...prev]);
            setSelectedCustomerId(cust.id);
            setIsAddCustModalOpen(false);
          }}
        />
      )}

      {isConfirmOrderModalOpen && (
        <OrderConfirmationModal
          cart={cart}
          subtotal={subtotal}
          discountVal={discountVal}
          isDelivery={isDelivery}
          deliveryFeeVal={deliveryFeeVal}
          total={total}
          effectivePaid={effectivePaid}
          changeAmount={changeAmount}
          debtAdditionAmount={debtAdditionAmount}
          paymentMethod={paymentMethod}
          bankName={bankName}
          paymentReference={paymentReference}
          customer={selectedCustomer}
          currentCustomerDebt={currentCustomerDebt}
          newProjectedDebt={newProjectedDebt}
          onClose={() => setIsConfirmOrderModalOpen(false)}
          onConfirm={executeSale}
          isSubmitting={isProcessing}
        />
      )}

      {completedSale && (
        <SaleReceiptModal
          sale={completedSale}
          onClose={() => setCompletedSale(null)}
          onNewSale={() => {
            setCompletedSale(null);
            clearCart();
          }}
        />
      )}

      {measuringItem && (
        <MeasureItemModal
          item={measuringItem}
          canAdjustPrice={canAdjustPrice}
          onClose={() => setMeasuringItem(null)}
          onSave={(qty, customTotal) => {
            updateCartItem(measuringItem.product.id, qty, customTotal);
            setMeasuringItem(null);
          }}
        />
      )}

      {priceEditItem && (
        <PriceOverrideModal
          item={priceEditItem}
          isOwnerOrAdmin={isOwnerOrAdmin}
          onClose={() => setPriceEditItem(null)}
          onSave={async (newUnitPrice, alsoUpdateDefault) => {
            if (alsoUpdateDefault && isOwnerOrAdmin) {
              await updateProduct(activeShopId, priceEditItem.product.id, { price: newUnitPrice });
              setProducts((prev) =>
                prev.map((p) =>
                  p.id === priceEditItem.product.id ? { ...p, price: String(newUnitPrice) } : p,
                ),
              );
              setCart((prev) =>
                prev.map((item) =>
                  item.product.id === priceEditItem.product.id
                    ? { ...item, product: { ...item.product, price: String(newUnitPrice) } }
                    : item,
                ),
              );
            }
            updateCartItemPrice(priceEditItem.product.id, newUnitPrice);
            setPriceEditItem(null);
          }}
        />
      )}
    </div>
  );
}
