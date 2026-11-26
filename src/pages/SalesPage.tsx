import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Printer,
  FileDown,
  ShoppingCart,
  Trash2,
  CreditCard,
  RotateCcw,
  ArrowUpDown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PaymentMethod, Sale, SaleItem, SaleStatus } from '../types/bizpilot';
import {
  cancelOrRefundSale,
  createTransactionalSale,
  recordSaleBalancePayment,
  saveCustomer,
} from '../lib/firestoreService';
import {
  downloadCsv,
  downloadReceiptPdf,
  formatDateLocal,
  formatMoney,
  formatPaymentMethod,
  todayIsoDate,
} from '../lib/formatters';
import { EmptyState, Modal, StatusIndicator, useToast } from '../components/ui/Primitives';

interface DraftLineItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  availableStock: number;
}

export function SalesPage({
  globalSearch,
  externalNewSaleOpen,
  onCloseExternalNewSale,
}: {
  globalSearch: string;
  externalNewSaleOpen?: boolean;
  onCloseExternalNewSale?: () => void;
}) {
  const { firebaseUser, activeBusiness, permissions, products, customers, sales, getAuthToken } = useAuth();
  const { notify } = useToast();

  const currency = activeBusiness?.currency || 'KES';
  const timezone = activeBusiness?.timezone || 'Africa/Nairobi';

  const [newSaleOpen, setNewSaleOpen] = useState(false);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [payBalanceSale, setPayBalanceSale] = useState<Sale | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SaleStatus>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [sortDesc, setSortDesc] = useState(true);

  const isSaleModalOpen = newSaleOpen || Boolean(externalNewSaleOpen);
  const closeSaleModal = () => {
    setNewSaleOpen(false);
    onCloseExternalNewSale?.();
  };

  // New Sale Form State
  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'active'),
    [products]
  );

  const [draftItems, setDraftItems] = useState<DraftLineItem[]>([]);
  const [pickedProductId, setPickedProductId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [walkInName, setWalkInName] = useState('Walk-in Customer');
  const [quickAddCustomer, setQuickAddCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  const [discountAmount, setDiscountAmount] = useState(0);
  const [applyTax, setApplyTax] = useState(Boolean(activeBusiness?.taxEnabled));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mpesa');
  const [mpesaRef, setMpesaRef] = useState('');
  const [partialPaymentMode, setPartialPaymentMode] = useState(false);
  const [customAmountPaid, setCustomAmountPaid] = useState(0);
  const [notes, setNotes] = useState('');
  const [saleDate, setSaleDate] = useState(todayIsoDate(timezone));
  const [submitting, setSubmitting] = useState(false);

  // Collect Balance Form State
  const [balancePayAmount, setBalancePayAmount] = useState(0);
  const [balancePayMethod, setBalancePayMethod] = useState<PaymentMethod>('mpesa');
  const [balancePayRef, setBalancePayRef] = useState('');

  const effectiveQuery = (search || globalSearch).trim().toLowerCase();

  const filteredSales = useMemo(() => {
    const list = sales.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (methodFilter !== 'all' && s.paymentMethod !== methodFilter) return false;
      if (effectiveQuery) {
        const hay = `${s.receiptNumber} ${s.customerName} ${s.mpesaRef || ''} ${s.items.map((i) => i.productName).join(' ')}`.toLowerCase();
        if (!hay.includes(effectiveQuery)) return false;
      }
      return true;
    });
    return list.sort((a, b) =>
      sortDesc ? b.saleDate.localeCompare(a.saleDate) : a.saleDate.localeCompare(b.saleDate)
    );
  }, [sales, statusFilter, methodFilter, effectiveQuery, sortDesc]);

  const subtotal = draftItems.reduce((acc, item) => acc + item.quantity * item.unitPrice, 0);
  const cogsTotal = draftItems.reduce((acc, item) => acc + item.quantity * item.costPrice, 0);
  const safeDiscount = Math.min(Math.max(0, discountAmount), subtotal);
  const taxable = Math.max(0, subtotal - safeDiscount);
  const taxRate = activeBusiness?.taxRate || 0;
  const taxAmount = applyTax ? Number(((taxable * taxRate) / 100).toFixed(2)) : 0;
  const finalTotal = Number((taxable + taxAmount).toFixed(2));
  const resolvedAmountPaid = partialPaymentMode ? Math.min(Math.max(0, customAmountPaid), finalTotal) : finalTotal;
  const resolvedBalance = Number(Math.max(0, finalTotal - resolvedAmountPaid).toFixed(2));

  const addDraftProduct = (prodId: string) => {
    const prod = activeProducts.find((p) => p.id === prodId);
    if (!prod) return;
    if (prod.quantity <= 0) {
      notify('warning', 'Out of stock', `${prod.name} has 0 units in stock.`);
      return;
    }
    setDraftItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        if (existing.quantity + 1 > prod.quantity) {
          notify('warning', 'Stock limit reached', `Only ${prod.quantity} units available.`);
          return prev;
        }
        return prev.map((i) => (i.productId === prod.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          quantity: 1,
          unitPrice: prod.sellingPrice,
          costPrice: prod.purchasePrice,
          availableStock: prod.quantity,
        },
      ];
    });
    setPickedProductId('');
  };

  const updateItemQty = (productId: string, qty: number) => {
    setDraftItems((prev) =>
      prev.map((i) => {
        if (i.productId !== productId) return i;
        const clamped = Math.max(1, Math.min(qty, i.availableStock));
        if (qty > i.availableStock) {
          notify('warning', 'Stock limit', `Maximum available for ${i.productName} is ${i.availableStock}.`);
        }
        return { ...i, quantity: clamped };
      })
    );
  };

  const resetSaleForm = () => {
    setDraftItems([]);
    setCustomerId('');
    setWalkInName('Walk-in Customer');
    setQuickAddCustomer(false);
    setNewCustName('');
    setNewCustPhone('');
    setDiscountAmount(0);
    setPaymentMethod('mpesa');
    setMpesaRef('');
    setPartialPaymentMode(false);
    setCustomAmountPaid(0);
    setNotes('');
    setSaleDate(todayIsoDate(timezone));
  };

  const handleCreateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !firebaseUser) return;
    if (draftItems.length === 0) {
      notify('warning', 'Add items', 'Select at least one product to record a sale.');
      return;
    }
    if (submitting) return;
    setSubmitting(true);

    try {
      let finalCustomerId = customerId || undefined;
      let finalCustomerName = walkInName.trim() || 'Walk-in Customer';

      if (quickAddCustomer && newCustName.trim()) {
        finalCustomerId = await saveCustomer({
          business: activeBusiness,
          data: {
            fullName: newCustName.trim(),
            phone: newCustPhone.trim(),
            customerType: 'regular',
            whatsappOptIn: true,
          },
        });
        finalCustomerName = newCustName.trim();
      } else if (finalCustomerId) {
        const found = customers.find((c) => c.id === finalCustomerId);
        if (found) finalCustomerName = found.fullName;
      }

      // Server-side recalculation & validation
      const token = await getAuthToken();
      const valRes = await fetch('/api/sales/validate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: draftItems.map((i) => ({
            productId: i.productId,
            name: i.productName,
            sku: i.sku,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            costPrice: i.costPrice,
          })),
          discountAmount: safeDiscount,
          taxEnabled: applyTax,
          taxRate,
          amountPaid: resolvedAmountPaid,
        }),
      });
      if (!valRes.ok) {
        const errBody = await valRes.json().catch(() => ({}));
        throw new Error(errBody.error || 'Server validation failed.');
      }
      const verified = await valRes.json();

      const saleItems: SaleItem[] = draftItems.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        sku: i.sku,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        costPrice: i.costPrice,
        lineTotal: Number((i.quantity * i.unitPrice).toFixed(2)),
      }));

      const created = await createTransactionalSale({
        business: activeBusiness,
        items: saleItems,
        subtotal: verified.subtotal,
        discountAmount: verified.discountAmount,
        taxAmount: verified.taxAmount,
        totalAmount: verified.totalAmount,
        cogsTotal: verified.cogsTotal,
        amountPaid: verified.amountPaid,
        balanceDue: verified.balanceDue,
        status: verified.status,
        paymentMethod,
        mpesaRef: mpesaRef.trim() || undefined,
        customerId: finalCustomerId,
        customerName: finalCustomerName,
        notes,
        saleDate,
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Staff',
      });

      notify('success', 'Sale recorded', `Receipt ${created.receiptNumber} saved and stock updated.`);
      resetSaleForm();
      closeSaleModal();
      setSelectedSale(created);
    } catch (err: unknown) {
      notify('error', 'Could not complete sale', err instanceof Error ? err.message : 'Transaction failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCollectBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !firebaseUser || !payBalanceSale) return;
    setSubmitting(true);
    try {
      await recordSaleBalancePayment({
        business: activeBusiness,
        sale: payBalanceSale,
        amount: balancePayAmount,
        method: balancePayMethod,
        reference: balancePayRef.trim() || undefined,
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Staff',
      });
      notify('success', 'Payment recorded', `Updated balance on ${payBalanceSale.receiptNumber}.`);
      setPayBalanceSale(null);
      setBalancePayRef('');
    } catch (err: unknown) {
      notify('error', 'Payment failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReverseSale = async (sale: Sale, newStatus: 'cancelled' | 'refunded') => {
    if (!activeBusiness || !firebaseUser) return;
    try {
      await cancelOrRefundSale({
        business: activeBusiness,
        sale,
        newStatus,
        reason: `Authorized ${newStatus} by ${firebaseUser.displayName || 'Manager'}`,
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Manager',
      });
      notify('success', `Sale ${newStatus}`, `Inventory quantities for ${sale.receiptNumber} restored.`);
      setSelectedSale(null);
    } catch (err: unknown) {
      notify('error', 'Action failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const exportCsv = () => {
    downloadCsv(
      `sales_${todayIsoDate(timezone)}.csv`,
      ['Receipt', 'Date', 'Customer', 'Items', 'Total', 'Paid', 'Balance', 'Method', 'Status'],
      filteredSales.map((s) => [
        s.receiptNumber,
        s.saleDate,
        s.customerName,
        s.items.map((i) => `${i.productName} x${i.quantity}`).join('; '),
        s.totalAmount,
        s.amountPaid,
        s.balanceDue,
        formatPaymentMethod(s.paymentMethod),
        s.status,
      ])
    );
  };

  const totalBilled = filteredSales.filter((s) => s.status !== 'cancelled' && s.status !== 'refunded').reduce((a, b) => a + b.totalAmount, 0);
  const totalCollected = filteredSales.filter((s) => s.status !== 'cancelled' && s.status !== 'refunded').reduce((a, b) => a + b.amountPaid, 0);
  const totalOutstanding = filteredSales.filter((s) => s.status !== 'cancelled' && s.status !== 'refunded').reduce((a, b) => a + b.balanceDue, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#182230]">Sales &amp; Point of Sale</h1>
          <p className="text-xs text-[#667085] mt-0.5">
            Record transactions, track M-Pesa &amp; cash collections, and issue PDF receipts.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          {permissions.canManageSales && (
            <button
              onClick={() => setNewSaleOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record New Sale</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Filtered Billed Sales</p>
          <p className="text-xl font-bold text-[#182230] font-mono tabular-nums mt-1">
            {formatMoney(totalBilled, currency)}
          </p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Cash / M-Pesa Collected</p>
          <p className="text-xl font-bold text-[#16A36A] font-mono tabular-nums mt-1">
            {formatMoney(totalCollected, currency)}
          </p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Outstanding Receivables</p>
          <p className="text-xl font-bold text-[#B57514] font-mono tabular-nums mt-1">
            {formatMoney(totalOutstanding, currency)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-white border border-[#E7EAF0] rounded-xl p-3.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search receipt #, customer, product, M-Pesa ref..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-[#F6F8FC] border border-[#E7EAF0] rounded-lg focus:outline-none focus:bg-white focus:border-[#635BFF]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | SaleStatus)}
          className="px-3 py-2 text-xs bg-white border border-[#E7EAF0] rounded-lg"
        >
          <option value="all">All Statuses</option>
          <option value="paid">Paid</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="pending">Pending</option>
          <option value="cancelled">Cancelled</option>
          <option value="refunded">Refunded</option>
        </select>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
          className="px-3 py-2 text-xs bg-white border border-[#E7EAF0] rounded-lg"
        >
          <option value="all">All Payment Methods</option>
          <option value="mpesa">M-Pesa</option>
          <option value="cash">Cash</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="card">Card</option>
        </select>
        <button
          onClick={() => setSortDesc((v) => !v)}
          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#182230] border border-[#E7EAF0] rounded-lg hover:bg-[#F6F8FC] cursor-pointer"
        >
          <ArrowUpDown className="w-3.5 h-3.5" />
          <span>{sortDesc ? 'Newest first' : 'Oldest first'}</span>
        </button>
      </div>

      {/* Sales Table */}
      {filteredSales.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="w-5 h-5" />}
          title="No sales recorded for this filter"
          description="Record a new M-Pesa, cash, or card sale to automatically deduct inventory and update profit analytics."
          actionLabel={permissions.canManageSales ? 'Record First Sale' : undefined}
          onAction={permissions.canManageSales ? () => setNewSaleOpen(true) : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                <tr>
                  <th className="py-3 px-4 font-medium">Sale ID</th>
                  <th className="py-3 px-3 font-medium">Date</th>
                  <th className="py-3 px-3 font-medium">Customer</th>
                  <th className="py-3 px-3 font-medium">Items</th>
                  <th className="py-3 px-3 font-medium text-right">Total</th>
                  <th className="py-3 px-3 font-medium text-right">Paid</th>
                  <th className="py-3 px-3 font-medium text-right">Balance</th>
                  <th className="py-3 px-3 font-medium">Method</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EAF0]">
                {filteredSales.map((sale) => (
                  <tr
                    key={sale.id}
                    onClick={() => setSelectedSale(sale)}
                    className="hover:bg-[#F6F8FC] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-[#182230] whitespace-nowrap">
                      {sale.receiptNumber}
                    </td>
                    <td className="py-3 px-3 text-[#667085] whitespace-nowrap">
                      {formatDateLocal(sale.saleDate, timezone)}
                    </td>
                    <td className="py-3 px-3 font-medium text-[#182230]">{sale.customerName}</td>
                    <td className="py-3 px-3 text-[#667085] max-w-[200px] truncate">
                      {sale.items.map((i) => `${i.productName} (${i.quantity})`).join(', ')}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#182230] whitespace-nowrap">
                      {formatMoney(sale.totalAmount, currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#16A36A] whitespace-nowrap">
                      {formatMoney(sale.amountPaid, currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B57514] whitespace-nowrap">
                      {sale.balanceDue > 0 ? formatMoney(sale.balanceDue, currency) : '—'}
                    </td>
                    <td className="py-3 px-3 text-[#667085] whitespace-nowrap">
                      {formatPaymentMethod(sale.paymentMethod)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusIndicator
                        tone={
                          sale.status === 'paid'
                            ? 'success'
                            : sale.status === 'partially_paid' || sale.status === 'pending'
                            ? 'warning'
                            : 'error'
                        }
                        label={sale.status.replace('_', ' ')}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Sale Modal */}
      <Modal
        open={isSaleModalOpen}
        onClose={closeSaleModal}
        title="Record New Sale"
        subtitle="Transactional checkout — validates stock and recalculates totals server-side"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateSale} className="space-y-5">
          {/* Product Picker */}
          <div>
            <label className="block text-xs font-medium text-[#182230] mb-1.5">Add Product to Cart</label>
            <div className="flex gap-2">
              <select
                value={pickedProductId}
                onChange={(e) => addDraftProduct(e.target.value)}
                className="flex-1 px-3 py-2 text-xs bg-white border border-[#E7EAF0] rounded-lg focus:outline-none focus:border-[#635BFF]"
              >
                <option value="">Select a product from inventory...</option>
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id} disabled={p.quantity <= 0}>
                    {p.name} ({p.sku}) — {formatMoney(p.sellingPrice, currency)} · Stock: {p.quantity}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Line Items */}
          {draftItems.length > 0 && (
            <div className="border border-[#E7EAF0] rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                  <tr>
                    <th className="py-2 px-3 text-left font-medium">Product</th>
                    <th className="py-2 px-2 text-right font-medium">Qty</th>
                    <th className="py-2 px-2 text-right font-medium">Price</th>
                    <th className="py-2 px-3 text-right font-medium">Subtotal</th>
                    <th className="py-2 px-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7EAF0]">
                  {draftItems.map((item) => (
                    <tr key={item.productId}>
                      <td className="py-2 px-3 font-medium text-[#182230]">
                        {item.productName}
                        <span className="block text-[11px] text-[#98A2B3]">Avail: {item.availableStock}</span>
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          min={1}
                          max={item.availableStock}
                          value={item.quantity}
                          onChange={(e) => updateItemQty(item.productId, Number(e.target.value))}
                          className="w-16 px-2 py-1 text-right border border-[#E7EAF0] rounded font-mono tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[#667085]">
                        {item.unitPrice.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#182230]">
                        {formatMoney(item.quantity * item.unitPrice, currency)}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => setDraftItems((p) => p.filter((x) => x.productId !== item.productId))}
                          className="text-[#98A2B3] hover:text-[#DC5353] p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Customer Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[#182230]">Customer</label>
                <button
                  type="button"
                  onClick={() => setQuickAddCustomer((v) => !v)}
                  className="text-[11px] font-medium text-[#635BFF] hover:underline cursor-pointer"
                >
                  {quickAddCustomer ? 'Choose existing' : '+ Quick add customer'}
                </button>
              </div>

              {quickAddCustomer ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder="Customer full name"
                    className="w-full px-3 py-2 text-xs border border-[#E7EAF0] rounded-lg"
                  />
                  <input
                    type="tel"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder="Phone (+254...)"
                    className="w-full px-3 py-2 text-xs border border-[#E7EAF0] rounded-lg"
                  />
                </div>
              ) : (
                <select
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    if (!e.target.value) setWalkInName('Walk-in Customer');
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E7EAF0] rounded-lg"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#182230] mb-1.5">Sale Date</label>
              <input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E7EAF0] rounded-lg"
              />
            </div>
          </div>

          {/* Discounts, Tax & Payment */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#182230] mb-1.5">
                Discount ({currency})
              </label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-[#E7EAF0] rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#182230] mb-1.5">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E7EAF0] rounded-lg"
              >
                <option value="mpesa">M-Pesa</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#182230] mb-1.5">
                {paymentMethod === 'mpesa' ? 'M-Pesa Ref Code' : 'Payment Reference'}
              </label>
              <input
                type="text"
                value={mpesaRef}
                onChange={(e) => setMpesaRef(e.target.value.toUpperCase())}
                placeholder={paymentMethod === 'mpesa' ? 'e.g. SLK89A12PQ' : 'Optional ref'}
                className="w-full px-3 py-2 text-xs border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
          </div>

          {/* Partial Payment & Totals Box */}
          <div className="p-4 rounded-xl bg-[#F6F8FC] border border-[#E7EAF0] space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyTax}
                  onChange={(e) => setApplyTax(e.target.checked)}
                  className="accent-[#635BFF]"
                />
                <span className="text-[#182230]">Apply Tax / VAT ({taxRate}%)</span>
              </label>
              <span className="font-mono tabular-nums text-[#667085]">{formatMoney(taxAmount, currency)}</span>
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={partialPaymentMode}
                  onChange={(e) => {
                    setPartialPaymentMode(e.target.checked);
                    if (e.target.checked) setCustomAmountPaid(0);
                  }}
                  className="accent-[#635BFF]"
                />
                <span className="text-[#182230]">Record partial / credit payment</span>
              </label>
              {partialPaymentMode && (
                <input
                  type="number"
                  min={0}
                  max={finalTotal}
                  value={customAmountPaid}
                  onChange={(e) => setCustomAmountPaid(Number(e.target.value))}
                  placeholder="Paid now"
                  className="w-28 px-2.5 py-1 bg-white border border-[#E7EAF0] rounded font-mono text-right"
                />
              )}
            </div>

            <div className="pt-2 border-t border-[#E7EAF0] flex items-center justify-between text-sm font-bold text-[#182230]">
              <span>Final Total (Est. COGS: {formatMoney(cogsTotal, currency)})</span>
              <span className="font-mono tabular-nums">{formatMoney(finalTotal, currency)}</span>
            </div>
            {partialPaymentMode && (
              <div className="flex items-center justify-between text-xs font-medium text-[#B57514]">
                <span>Balance Due</span>
                <span className="font-mono tabular-nums">{formatMoney(resolvedBalance, currency)}</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#182230] mb-1">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery instructions or invoice notes"
              className="w-full px-3 py-2 text-xs border border-[#E7EAF0] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={closeSaleModal}
              className="px-4 py-2 text-xs font-medium text-[#667085] hover:text-[#182230] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || draftItems.length === 0}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Processing Sale...' : `Complete Sale · ${formatMoney(finalTotal, currency)}`}
            </button>
          </div>
        </form>
      </Modal>

      {/* Sale Details & Receipt Modal */}
      <Modal
        open={Boolean(selectedSale)}
        onClose={() => setSelectedSale(null)}
        title={`Receipt ${selectedSale?.receiptNumber || ''}`}
        subtitle={selectedSale ? `${selectedSale.customerName} · ${formatDateLocal(selectedSale.saleDate, timezone)}` : ''}
      >
        {selectedSale && activeBusiness && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-3 rounded-lg bg-[#F6F8FC] border border-[#E7EAF0]">
              <div>
                <p className="text-[#667085]">Status</p>
                <p className="font-semibold text-[#182230] capitalize mt-0.5">{selectedSale.status.replace('_', ' ')}</p>
              </div>
              <div>
                <p className="text-[#667085]">Method</p>
                <p className="font-semibold text-[#182230] mt-0.5">
                  {formatPaymentMethod(selectedSale.paymentMethod)} {selectedSale.mpesaRef ? `(${selectedSale.mpesaRef})` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[#667085]">Balance Due</p>
                <p className="font-mono font-bold text-[#182230] mt-0.5">
                  {formatMoney(selectedSale.balanceDue, currency)}
                </p>
              </div>
            </div>

            <div className="border border-[#E7EAF0] rounded-lg divide-y divide-[#E7EAF0]">
              {selectedSale.items.map((item, idx) => (
                <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-[#182230]">{item.productName}</p>
                    <p className="text-[11px] text-[#667085] tabular-nums">
                      {item.quantity} × {formatMoney(item.unitPrice, currency)}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-[#182230] tabular-nums">
                    {formatMoney(item.lineTotal, currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-right">
              <p className="text-[#667085]">
                Subtotal: <span className="font-mono text-[#182230]">{formatMoney(selectedSale.subtotal, currency)}</span>
              </p>
              {selectedSale.discountAmount > 0 && (
                <p className="text-[#667085]">
                  Discount: <span className="font-mono text-[#182230]">-{formatMoney(selectedSale.discountAmount, currency)}</span>
                </p>
              )}
              {selectedSale.taxAmount > 0 && (
                <p className="text-[#667085]">
                  Tax: <span className="font-mono text-[#182230]">{formatMoney(selectedSale.taxAmount, currency)}</span>
                </p>
              )}
              <p className="text-sm font-bold text-[#182230]">
                Total: <span className="font-mono">{formatMoney(selectedSale.totalAmount, currency)}</span>
              </p>
              <p className="text-[#16A36A] font-medium">
                Paid: <span className="font-mono">{formatMoney(selectedSale.amountPaid, currency)}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E7EAF0]">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => downloadReceiptPdf(selectedSale, activeBusiness)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#101828] text-white rounded-lg hover:bg-[#16243A] cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>PDF Receipt</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E7EAF0] text-[#182230] rounded-lg hover:bg-[#F6F8FC] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {selectedSale.balanceDue > 0 &&
                  selectedSale.status !== 'cancelled' &&
                  selectedSale.status !== 'refunded' &&
                  permissions.canManageSales && (
                    <button
                      onClick={() => {
                        setBalancePayAmount(selectedSale.balanceDue);
                        setPayBalanceSale(selectedSale);
                        setSelectedSale(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#635BFF] text-white rounded-lg hover:bg-[#5249F5] cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Collect Balance</span>
                    </button>
                  )}

                {permissions.canRefundSales &&
                  selectedSale.status !== 'cancelled' &&
                  selectedSale.status !== 'refunded' && (
                    <button
                      onClick={() => handleReverseSale(selectedSale, 'refunded')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#FDECEC] text-[#DC5353] rounded-lg hover:bg-[#fbdada] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Refund &amp; Restock</span>
                    </button>
                  )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Collect Balance Modal */}
      <Modal
        open={Boolean(payBalanceSale)}
        onClose={() => setPayBalanceSale(null)}
        title={`Collect Balance — ${payBalanceSale?.receiptNumber || ''}`}
        subtitle={payBalanceSale ? `Remaining due: ${formatMoney(payBalanceSale.balanceDue, currency)}` : ''}
      >
        <form onSubmit={handleCollectBalance} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#182230] mb-1">Payment Amount ({currency})</label>
            <input
              type="number"
              min={1}
              max={payBalanceSale?.balanceDue}
              step="0.01"
              value={balancePayAmount}
              onChange={(e) => setBalancePayAmount(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#182230] mb-1">Method</label>
            <select
              value={balancePayMethod}
              onChange={(e) => setBalancePayMethod(e.target.value as PaymentMethod)}
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white"
            >
              <option value="mpesa">M-Pesa</option>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="card">Card</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#182230] mb-1">Reference Code (Optional)</label>
            <input
              type="text"
              value={balancePayRef}
              onChange={(e) => setBalancePayRef(e.target.value.toUpperCase())}
              placeholder="e.g. SLM90K12PQ"
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayBalanceSale(null)}
              className="px-4 py-2 font-medium text-[#667085]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 font-semibold text-white bg-[#16A36A] hover:bg-[#148f5d] rounded-lg cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
