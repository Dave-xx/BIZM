export type UserRole = 'owner' | 'manager' | 'cashier' | 'inventory_manager' | 'accountant';
export type SubscriptionPlan = 'starter' | 'pro' | 'business';
export type PaymentMethod = 'mpesa' | 'cash' | 'bank_transfer' | 'card' | 'other';
export type SaleStatus = 'paid' | 'partially_paid' | 'pending' | 'cancelled' | 'refunded';
export type CustomerType = 'walk_in' | 'regular' | 'vip' | 'wholesale';

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  photoUrl?: string;
  activeBusinessId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserMembership {
  businessId: string;
  businessName: string;
  role: UserRole;
  status: 'active' | 'suspended' | 'invited';
  joinedAt?: unknown;
}

export interface TeamInvite {
  id: string;
  businessId: string;
  businessName: string;
  email: string;
  fullName: string;
  role: Exclude<UserRole, 'owner'>;
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Business {
  id: string;
  ownerId: string;
  memberUids: string[];
  name: string;
  businessType?: string;
  industry?: string;
  location?: string;
  address?: string;
  phone?: string;
  currency: string;
  timezone: string;
  taxRate: number;
  taxEnabled: boolean;
  invoicePrefix?: string;
  receiptFooter?: string;
  mpesaPaybill?: string;
  mpesaTill?: string;
  employeeCountRange?: string;
  productCountRange?: string;
  monthlySalesRange?: string;
  goals?: string[];
  plan: SubscriptionPlan;
  onboardingComplete: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BusinessMember {
  id: string;
  businessId: string;
  memberUids: string[];
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: 'active' | 'suspended' | 'invited';
  invitedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  businessId: string;
  memberUids: string[];
  name: string;
  sku: string;
  barcode?: string;
  description?: string;
  category: string;
  supplierId?: string;
  supplierName?: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  minStockLevel: number;
  expiryDate?: string;
  status: 'active' | 'archived';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryMovement {
  id: string;
  businessId: string;
  memberUids: string[];
  productId: string;
  productName: string;
  type: 'sale' | 'restock' | 'adjustment' | 'return' | 'initial';
  quantityDelta: number;
  previousQty: number;
  newQty: number;
  reason?: string;
  referenceId?: string;
  createdBy: string;
  createdByName?: string;
  createdAt?: unknown;
}

export interface SaleItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  businessId: string;
  memberUids: string[];
  receiptNumber: string;
  customerId?: string;
  customerName: string;
  items: SaleItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  cogsTotal: number;
  amountPaid: number;
  balanceDue: number;
  paymentMethod: PaymentMethod;
  mpesaRef?: string;
  status: SaleStatus;
  notes?: string;
  cashierUid: string;
  cashierName?: string;
  saleDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  businessId: string;
  memberUids: string[];
  saleId: string;
  receiptNumber: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  receivedBy: string;
  paidAt: string;
  createdAt?: unknown;
}

export interface Expense {
  id: string;
  businessId: string;
  memberUids: string[];
  title: string;
  category: string;
  amount: number;
  isInventoryPurchase: boolean;
  paymentMethod: PaymentMethod;
  expenseDate: string;
  supplierId?: string;
  supplierName?: string;
  receiptRef?: string;
  notes?: string;
  status: 'recorded' | 'voided';
  createdBy: string;
  createdByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  businessId: string;
  memberUids: string[];
  fullName: string;
  phone?: string;
  email?: string;
  address?: string;
  customerType: CustomerType;
  notes?: string;
  whatsappOptIn: boolean;
  totalSpent: number;
  transactionCount: number;
  outstandingBalance: number;
  lastPurchaseAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  businessId: string;
  memberUids: string[];
  businessName: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  location?: string;
  productsSupplied?: string;
  paymentTerms?: string;
  outstandingBalance: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupplierPayment {
  id: string;
  businessId: string;
  memberUids: string[];
  supplierId: string;
  supplierName: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  paidAt: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  businessId: string;
  memberUids: string[];
  category: 'inventory' | 'expense' | 'sales' | 'payment' | 'insight' | 'subscription';
  severity: 'info' | 'warning' | 'critical' | 'success';
  title: string;
  message: string;
  read: boolean;
  dedupKey?: string;
  createdAt?: unknown;
}

export interface AiConversation {
  id: string;
  businessId: string;
  memberUids: string[];
  userId: string;
  title: string;
  lastMessageAt: string;
  createdAt?: unknown;
}

export interface ProposedAiAction {
  actionType: 'draft_expense' | 'stock_adjustment';
  summary: string;
  payload: {
    title?: string;
    category?: string;
    amount?: number;
    productId?: string;
    productName?: string;
    quantityDelta?: number;
    reason?: string;
  };
}

export interface AiMessage {
  id: string;
  businessId: string;
  memberUids: string[];
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: string[];
  proposedAction?: ProposedAiAction | null;
  actionStatus?: 'none' | 'pending' | 'confirmed' | 'dismissed';
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  businessId: string;
  memberUids: string[];
  actorUid: string;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details?: string;
  createdAt?: unknown;
}

export type AppRoute =
  | 'overview'
  | 'sales'
  | 'inventory'
  | 'expenses'
  | 'customers'
  | 'suppliers'
  | 'reports'
  | 'assistant'
  | 'employees'
  | 'settings';

export const ROLE_PERMISSIONS: Record<UserRole, {
  label: string;
  description: string;
  canViewOverview: boolean;
  canManageSales: boolean;
  canRefundSales: boolean;
  canManageInventory: boolean;
  canManageExpenses: boolean;
  canViewFinancials: boolean;
  canManageCustomers: boolean;
  canManageSuppliers: boolean;
  canViewReports: boolean;
  canUseAI: boolean;
  canManageEmployees: boolean;
  canManageSettings: boolean;
}> = {
  owner: {
    label: 'Business Owner',
    description: 'Full access across operations, financials, team, billing, and configuration.',
    canViewOverview: true,
    canManageSales: true,
    canRefundSales: true,
    canManageInventory: true,
    canManageExpenses: true,
    canViewFinancials: true,
    canManageCustomers: true,
    canManageSuppliers: true,
    canViewReports: true,
    canUseAI: true,
    canManageEmployees: true,
    canManageSettings: true,
  },
  manager: {
    label: 'Manager',
    description: 'Manage daily sales, inventory, expenses, customers, suppliers, and operational reports.',
    canViewOverview: true,
    canManageSales: true,
    canRefundSales: true,
    canManageInventory: true,
    canManageExpenses: true,
    canViewFinancials: true,
    canManageCustomers: true,
    canManageSuppliers: true,
    canViewReports: true,
    canUseAI: true,
    canManageEmployees: false,
    canManageSettings: false,
  },
  cashier: {
    label: 'Cashier',
    description: 'Record sales, accept payments, view product stock, and manage customer checkouts.',
    canViewOverview: true,
    canManageSales: true,
    canRefundSales: false,
    canManageInventory: false,
    canManageExpenses: false,
    canViewFinancials: false,
    canManageCustomers: true,
    canManageSuppliers: false,
    canViewReports: false,
    canUseAI: true,
    canManageEmployees: false,
    canManageSettings: false,
  },
  inventory_manager: {
    label: 'Inventory Manager',
    description: 'Manage products, stock adjustments, movement history, and supplier deliveries.',
    canViewOverview: true,
    canManageSales: false,
    canRefundSales: false,
    canManageInventory: true,
    canManageExpenses: false,
    canViewFinancials: false,
    canManageCustomers: false,
    canManageSuppliers: true,
    canViewReports: true,
    canUseAI: true,
    canManageEmployees: false,
    canManageSettings: false,
  },
  accountant: {
    label: 'Accountant',
    description: 'Record & audit expenses, manage supplier payments, and generate P&L reports.',
    canViewOverview: true,
    canManageSales: false,
    canRefundSales: false,
    canManageInventory: false,
    canManageExpenses: true,
    canViewFinancials: true,
    canManageCustomers: false,
    canManageSuppliers: true,
    canViewReports: true,
    canUseAI: true,
    canManageEmployees: false,
    canManageSettings: false,
  },
};
