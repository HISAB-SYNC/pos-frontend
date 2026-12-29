import type { Sale, SaleItem } from "@/lib/api/types";

/* What a sale is worth after returns. Mirrors src/utils/netSales.js in the backend. */

export function netQuantity(item: SaleItem): number {
  return Math.round((item.quantity - (item.returnedQuantity || 0)) * 1000) / 1000;
}

/** Price per unit actually paid, including a custom line total. */
export function paidUnitPrice(item: SaleItem): number {
  if (item.subtotal !== undefined && item.quantity > 0) return Number(item.subtotal) / item.quantity;
  return Number(item.unitPrice || 0);
}

export function netSaleTotal(sale: Sale): number {
  const total = Number(sale.totalAmount) || 0;
  const returned = (sale.items || []).reduce(
    (sum, item) => sum + (item.returnedQuantity || 0) * paidUnitPrice(item),
    0,
  );
  // Returns made before quantities were recorded only left the refunded money.
  const off = Math.max(Number(sale.refundedAmount) || 0, Math.round(returned * 100) / 100);
  return Math.round((total - Math.min(total, off)) * 100) / 100;
}
