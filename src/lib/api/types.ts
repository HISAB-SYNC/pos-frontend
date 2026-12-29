import type { Role } from "@/lib/permissions/roles";

export type ApiError = {
  /** Shown to the user; known backend messages are translated to the interface language. */
  message: string;
  /** The message exactly as the backend sent it (English), for code that needs to inspect it. */
  rawMessage?: string;
  status: number;
  /** Machine-readable reason from the backend, e.g. PRICE_BELOW_COST. */
  code?: string;
  details?: Record<string, unknown>;
};

export type ApiSuccessResponse<T> = {
  success: true;
  data: T;
};

export type ApiFailureResponse = {
  success: false;
  error: string;
};

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiFailureResponse;

export type PaginatedResponse<T> = {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

export type User = {
  id: string;
  email: string;
  name: string;
  role: Role;
  shopId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Shop = {
  id: string;
  name: string;
  address?: string;
  businessType?: string;
  taxRate?: string;
  currency?: string;
  language?: string;
  allowPriceOverride?: boolean;
  ownerId?: string;
  createdAt?: string;
};

export type Category = {
  id: string;
  shopId: string;
  name: string;
};

export type Supplier = {
  id: string;
  shopId: string;
  name: string;
  contactInfo?: string;
  product?: string;
  email?: string;
  type?: "Taking Return" | "Not Taking Return";
  onTheWay?: string | number;
};

export type Product = {
  id: string;
  shopId: string;
  sku: string;
  name: string;
  description?: string;
  price: string;
  buyingPrice?: number | string | null;
  stockQuantity: number;
  unit: string;
  lowStockThreshold: number;
  expiryDate?: string | null;
  categoryId?: string;
  supplierId?: string;
  attributes?: Record<string, unknown> | null;
  category?: Pick<Category, "id" | "name">;
  supplier?: Pick<Supplier, "id" | "name" | "contactInfo">;
};

export type ProductPurchase = {
  id: string;
  productId: string;
  purchaseId: string;
  supplier: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  date: string;
  status: "completed" | "pending";
};

/** Account the money sits in. Card and bank-transfer sales both land in BANK. */
export type FundAccount = "CASH_DRAWER" | "BANK" | "TELEBIRR";
export type PurchaseFunding = FundAccount | "SUPPLIER_CREDIT";
export type MoneyAddedReason = "OWNER_MONEY" | "ALREADY_IN_ACCOUNT";

/** Lines of the Money Left card. sales/repayments/added are money in; the rest money out. */
export type FundsLine =
  | "sales"
  | "repayments"
  | "added"
  | "restocks"
  | "expenses"
  | "refunds"
  | "supplierPayments"
  /** Moves between the shop's own accounts; they cancel out in shop-wide totals. */
  | "transferIn"
  | "transferOut";

export type FundsLines = Record<FundsLine, number>;

export type FundsAccountSummary = {
  account: FundAccount;
  label: string;
  lines: FundsLines;
  moneyIn: number;
  moneyOut: number;
  balance: number;
};

export type FundsSummary = {
  lines: FundsLines;
  moneyIn: number;
  moneyOut: number;
  moneyLeft: number;
  accounts: FundsAccountSummary[];
  owedToSuppliers: number;
  since: string | null;
  generatedAt: string;
};

export type FundsEntry = {
  id: string;
  line: FundsLine;
  direction: "IN" | "OUT";
  account: FundAccount;
  amount: number;
  date: string;
  label: string;
  notes?: string;
};

export type FundsEntries = {
  line: FundsLine | null;
  account: FundAccount | null;
  total: number;
  count: number;
  items: FundsEntry[];
};

/** What the shop still owes one supplier for pay-later restocks. */
export type SupplierPayable = {
  /** null for suppliers typed in by name without a supplier record */
  supplierId: string | null;
  supplierName: string | null;
  owed: number;
  purchases: Array<{
    id: string;
    productName: string;
    quantity: number;
    totalCost: number;
    amountPaid: number;
    remaining: number;
    purchasedAt: string;
  }>;
};

export type SupplierPayables = {
  totalOwed: number;
  suppliers: SupplierPayable[];
};

export type SupplierPayment = {
  id: string;
  supplierId: string | null;
  supplierName: string | null;
  amount: number;
  account: FundAccount;
  notes: string | null;
  paidAt: string;
};

/** One product's line in the product report for a period. */
export type ProductReportItem = {
  productId: string | null;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  sold: { units: number; salesCount: number; revenue: number; cogs: number; profit: number; marginPct: number | null };
  restocked: { units: number; count: number; cost: number; paidNow: number; onCredit: number };
  /** null for deleted products */
  stock: { onHand: number; valueAtCost: number } | null;
};

export type ProductReport = {
  period: { from: string | null; to: string; timeZone: string };
  totals: {
    products: number;
    soldUnits: number;
    revenue: number;
    cogs: number;
    profit: number;
    restockedUnits: number;
    restockCost: number;
    restockPaidNow: number;
    restockOnCredit: number;
  };
  items: ProductReportItem[];
};

/** Why stock changed outside a sale or a paid restock. */
export type StockAdjustmentReason =
  | "DAMAGED"
  | "EXPIRED"
  | "LOST"
  | "OWN_USE"
  | "COUNT_CORRECTION"
  | "CUSTOMER_RETURN"
  | "FOUND"
  | "TRANSFER_IN"
  | "TRANSFER_OUT"
  | "OTHER";

export type StockAdjustmentRecord = {
  id: string;
  productId: string | null;
  productName: string;
  type: "ADD" | "REMOVE" | "SET";
  quantityBefore: number;
  quantityAfter: number;
  change: number;
  reason: StockAdjustmentReason;
  notes: string | null;
  location: string | null;
  unitCost: number;
  /** change × buying price; negative means stock value lost */
  valueChange: number;
  createdAt: string;
};

export type StockAdjustmentList = {
  count: number;
  valueLost: number;
  valueAdded: number;
  items: StockAdjustmentRecord[];
};

export type ProductAdjustment = {
  id: string;
  productId: string;
  adjustmentId: string;
  quantityChange: number;
  reason: string;
  store: string;
  date: string;
};

export type ProductHistory = {
  id: string;
  productId: string;
  transactionId: string;
  type: "Purchase" | "Sale" | "Adjustment";
  quantity: number;
  store: string;
  value: number;
  date: string;
  person: string;
};

export type DebtTransaction = {
  id: string;
  customerId: string;
  customerName?: string;
  saleId?: string;
  type: "Debt Sale" | "Debt Payment" | "DEBT_SALE" | "DEBT_PAYMENT";
  reference: string;
  amount: number;
  remainingBalance: number;
  date: string;
  paymentMethod?: string;
  notes?: string;
  items?: Array<{ productId?: string; name: string; quantity: number; unitPrice?: number; totalPrice?: number }>;
};

export type DebtSummary = {
  totalOutstandingDebt: number;
  totalDebtors: number;
  collectedThisMonth: number;
  overdueCount: number;
};

export type Customer = {
  id: string;
  shopId?: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  debtBalance?: string;
  creditLimit?: number | string;
  daysOverdue?: number | string;
  status?: "Active" | "Overdue" | "Inactive";
  date?: string;
  createdAt?: string;
  updatedAt?: string;
  customerId?: string;
  isRecurring?: boolean;
  loyaltyPoints?: number;
  totalCreditPurchases?: number | string;
  totalPaid?: number | string;
  lastTransactionDate?: string;
  sales?: Sale[];
  debts?: Debt[];
  debtHistory?: DebtTransaction[];
  recentTransactions?: Array<{
    type: string;
    date: string;
    amount: number | string;
    status: "Unpaid" | "Paid" | "Partial";
  }>;
};

export type SaleItem = {
  id?: string;
  productId: string;
  name?: string;
  quantity: number;
  returnedQuantity?: number;
  unitPrice?: string | number;
  originalPrice?: string | number | null;
  subtotal?: string | number;
  unit?: string;
  customTotal?: number;
  isCustomPrice?: boolean;
  product?: {
    id: string;
    name: string;
    sku: string;
    price?: string;
    buyingPrice?: string | number | null;
    unit?: string;
  };
};

export type PaymentMethodType = "CASH" | "BANK" | "TELEBIRR";

export type Sale = {
  id: string;
  shopId: string;
  userId?: string;
  customerId?: string | null;
  subtotal?: string;
  taxAmount?: string;
  discountAmount?: string;
  isDelivery?: boolean;
  deliveryFee?: string;
  totalAmount: string;
  refundedAmount?: string | number;
  amountPaid?: string | number;
  debtAmount?: string | number;
  paymentMethod: "CASH" | "BANK" | "TELEBIRR" | string;
  splitDetails?: {
    cashAmount?: number;
    debtAmount?: number;
    paymentMethod?: string;
  };
  status: "COMPLETED" | "CANCELLED" | "VOIDED" | "REFUNDED" | "RETURNED" | "PARTIAL_RETURN" | "PARTIALLY_REFUNDED" | "PENDING" | string;
  createdAt: string;
  items?: SaleItem[];
  customer?: Customer | null;
  bankName?: string;
  paymentReference?: string;
  notes?: string;
};

export type ReturnItemInput = {
  productId: string;
  quantity: number;
  refundAmount?: number;
  reason?: string;
};

export type ProcessSaleReturnInput = {
  items: ReturnItemInput[];
  refundMethod?: "CASH" | "BANK" | "TELEBIRR" | string;
  notes?: string;
};

export type DebtPayment = {
  id: string;
  debtId?: string;
  customerId?: string;
  amount: string | number;
  paymentMethod?: "Cash" | "Bank" | "Telebirr" | string;
  reference?: string;
  notes?: string;
  paidAt: string;
};

export type Debt = {
  id: string;
  shopId?: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  customer?: {
    id?: string;
    name?: string;
    phone?: string;
    email?: string;
    debtBalance?: string | number;
  };
  saleId?: string;
  sale?: {
    id?: string;
    totalAmount?: number | string;
    createdAt?: string;
    items?: Array<{
      productId?: string;
      quantity: number;
      unitPrice?: number | string;
      subtotal?: number | string;
      product?: { id?: string; name: string; sku?: string };
    }>;
  };
  amount: string;
  paidAmount?: string;
  remainingAmount?: string;
  dueDate?: string;
  status: "PENDING" | "PARTIAL" | "PAID" | "pending" | "partial" | "paid" | "OVERDUE" | "overdue";
  notes?: string;
  items?: Array<{ productId?: string; name: string; quantity: number; unitPrice?: number; totalPrice?: number }>;
  payments?: DebtPayment[];
  transactions?: DebtTransaction[];
  createdAt?: string;
};

/** Revenue, sales, cost of goods and expenses between two instants. */
export type DashboardPeriodTotals = {
  from: string;
  to: string;
  salesCount: number;
  revenue: number;
  cogs: number;
  expenses: number;
};

export type DashboardPeriod = DashboardPeriodTotals & {
  /** The period it is compared with (null when none was requested). */
  previous: DashboardPeriodTotals | null;
};

/** Server-side dashboard totals (database sums; no full sales download). */
export type BackendDashboardOverview = {
  timeZone: string;
  salesCount: number;
  revenue: number;
  cogs: number;
  expensesTotal: number;
  today: { count: number; revenue: number };
  /** Money taken at the till per backend method: CASH, CARD (bank), MOBILE (Telebirr). */
  paymentBreakdown: Partial<Record<"CASH" | "CARD" | "MOBILE", number>>;
  /** period = "YYYY-MM" in the requested time zone */
  monthly: Array<{ period: string; sales: number; purchase: number; expenses?: number; netProfit?: number }>;
  /** period = "YYYY-MM-DD" in the requested time zone */
  daily: Array<{ period: string; sales: number; purchase: number; expenses?: number; netProfit?: number }>;
  topSelling: Array<{
    productId: string;
    name: string;
    soldQuantity: number;
    remainingQuantity: number;
    unit: string;
    price: number;
  }>;
  recentSales: Array<{
    id: string;
    customerName: string | null;
    totalAmount: number;
    paymentMethod: string;
    status: string;
    createdAt: string;
  }>;
};

export type BackendDashboardMetrics = {
  todaysSales: {
    count: number;
    totalAmount: number;
  };
  lowStockCount: number;
  outstandingDebts: {
    count: number;
    totalAmount: number;
  };
  /** Present on backends that compute dashboard totals server-side. */
  overview?: BackendDashboardOverview;
};

export type OrderRecord = {
  id: string;
  shopId?: string;
  product: string;
  price: number | string;
  quantity: string;
  orderId: string;
  expectedDelivery: string;
  status: "Delayed" | "Confirmed" | "Returned" | "Out for delivery";
};

export type OverallOrdersSummary = {
  totalOrders: {
    count: number;
    subtext: string;
  };
  totalReceived: {
    count: number;
    subtext: string;
    revenue: number;
    revenueLabel: string;
  };
  totalReturned: {
    count: number;
    subtext: string;
    cost: number;
    costLabel: string;
  };
  onTheWay: {
    orderedCount: number;
    orderedLabel: string;
    cost: number;
    costLabel: string;
  };
};

export type Expense = {
  id: string;
  shopId?: string;
  date: string;
  description: string;
  category: string;
  amount: number | string;
  paymentMethod: "Bank Transfer" | "Credit Card" | "Digital Pyment" | "Cash" | string;
  status: "Paid" | "Pending" | "Overdue" | string;
  notes?: string;
  isRecurring?: boolean;
};

export type ExpensesSummary = {
  totalExpenses: {
    amount?: number;
    changeText?: string;
    count?: number;
    subtext?: string;
    cost?: number;
    costLabel?: string;
  };
  thisWeek?: {
    amount: number;
  };
  pendingPayment?: {
    amount: number;
  };
  totalPaid?: {
    count: number;
    subtext: string;
    cost: number;
    costLabel: string;
  };
  totalPending?: {
    count: number;
    subtext: string;
    cost: number;
    costLabel: string;
  };
  totalOverdue?: {
    count: number;
    subtext: string;
    cost: number;
    costLabel: string;
  };
};


export type TeamMember = {
  id: string;
  shopId?: string;
  name: string;
  email: string;
  role: "Shop Admin" | "Shop Sale" | "Owner" | "ADMIN" | "SALES" | "OWNER" | string;
  status?: "Active" | "Suspended" | "Inactive";
  joinedDate: string;
  lastLogin: string;
  phone?: string;
  permissions?: string[];
};

export type TeamSummary = {
  totalTeamMembers: number;
  shopAdminCount: number;
  shopSalesCount: number;
};

export type AuditLogRecord = {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  resource: string;
  resourceId?: string;
  timestamp: string;
  details?: string;
  previousValue?: string;
  newValue?: string;
  ipAddress?: string;
};

/* ------------------------------------------------------------------ */
/* SuperAdmin Types                                                    */
/* ------------------------------------------------------------------ */
export interface PlatformSectorShare {
  sector: string;
  storesCount: number;
  volumeShare: number;
}

export interface PlatformGrowthPoint {
  period: string;
  volumeGmv: number;
  transactions: number;
}

export interface PlatformTractionStats {
  totalVolumeGmv: number;
  monthlyVolumeGmv: number;
  volumeGrowthMom: number;
  totalTransactionsCount: number;
  monthlyTransactionsCount: number;
  avgTicketSize: number;
  activeStoresCount: number;
  totalStoresCount: number;
  totalOperatorsCount: number;
  monthlyPortalVisits: number;
  peakConcurrentRegisters: number;
  platformUptimeSla: number;
  sectorBreakdown: PlatformSectorShare[];
  growthTrend: PlatformGrowthPoint[];
}

export type AdminStats = {
  totalShops: number;
  totalActiveShops: number;
  suspendedShops: number;
  suspendedUsers: number;
  totalSuspendedAccounts: number;
  totalUsersByRole: {
    SUPER_ADMIN: number;
    OWNER: number;
    ADMIN: number;
    SALES: number;
  };
  platformTraction?: PlatformTractionStats;
};


export type AdminShop = {
  id: string;
  name: string;
  businessType: string;
  ownerId: string;
  ownerName?: string;
  ownerEmail?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  memberCount?: number;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  shopId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  phone?: string;
  shopName?: string;
};

export type AdminUsersResponse = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  users: AdminUser[];
};

export type RegisterOwnerInput = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  shopName: string;
  businessType?: string;
  address?: string;
  currency?: string;
};

/* ------------------------------------------------------------------ */
/* Shop Analytics & Reports Types                                      */
/* ------------------------------------------------------------------ */
export type AnalyticsPeriod = "daily" | "weekly" | "monthly" | "custom";

export type SalesTrendPoint = {
  date: string;
  salesCount: number;
  totalRevenue: number;
};

export type PaymentMethodStat = {
  count: number;
  totalAmount: number;
};

export type TopSellingProductStat = {
  productId: string;
  name: string;
  sku: string;
  totalQuantitySold: number;
  totalRevenue: number;
  buyingPrice?: number | string | null;
  sellingPrice?: number | string | null;
  costPrice?: number | string | null;
  price?: number | string | null;
};

export type TopCustomerStat = {
  customerId: string;
  name: string;
  email?: string;
  phone?: string;
  salesCount: number;
  totalSpent: number;
};

export type ShopAnalyticsReport = {
  period: AnalyticsPeriod;
  dateRange: {
    startDate: string;
    endDate: string;
  };
  salesAnalytics: {
    totalSalesCount: number;
    totalRevenue: number;
    totalTaxCollected: number;
    totalDiscountsGiven: number;
    averageOrderValue: number;
    paymentMethodBreakdown: {
      CASH?: PaymentMethodStat;
      CARD?: PaymentMethodStat;
      MOBILE?: PaymentMethodStat;
      BANK_TRANSFER?: PaymentMethodStat;
      DEBT?: PaymentMethodStat;
      [key: string]: PaymentMethodStat | undefined;
    };
    salesTrend: SalesTrendPoint[];
  };
  productAnalytics: {
    topSellingProducts: TopSellingProductStat[];
    lowStockCount: number;
    totalProductsCount: number;
  };
  customerAnalytics: {
    totalCustomers: number;
    newCustomersInPeriod: number;
    topCustomers: TopCustomerStat[];
    outstandingDebt: {
      count: number;
      totalAmount: number;
    };
  };
};

/* ------------------------------------------------------------------ */
/* User Profile Types                                                  */
/* ------------------------------------------------------------------ */
export type UserProfile = {
  id: string;
  email: string;
  name: string;
  role: Role;
  shopId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  ownedShops?: Array<{
    id: string;
    name: string;
    address?: string;
    businessType?: string;
    currency?: string;
    taxRate?: string;
    allowPriceOverride?: boolean;
    isActive: boolean;
  }>;
  shop?: {
    id: string;
    name: string;
    address?: string;
    businessType?: string;
    currency?: string;
    allowPriceOverride?: boolean;
    isActive: boolean;
  } | null;
};

export type UpdateProfileInput = {
  name?: string;
  email?: string;
  currentPassword?: string;
  newPassword?: string;
};

/* ------------------------------------------------------------------ */
/* Notification Types                                                 */
/* ------------------------------------------------------------------ */
export type NotificationType =
  | "LOW_STOCK"
  | "PRODUCT_EXPIRED"
  | "PRODUCT_EXPIRING_SOON"
  | "OVERDUE_DEBT"
  | "SYSTEM"
  | "PENDING_OWNER_APPROVAL"
  | "PRICE_BELOW_COST";

export type NotificationSeverity = "INFO" | "WARNING" | "CRITICAL";

export type AppNotification = {
  id: string;
  shopId?: string | null;
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  message: string;
  entityId?: string | null;
  metadata?: Record<string, any> | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
};

export type NotificationFeedResponse = {
  notifications: AppNotification[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  unreadCount: number;
};
