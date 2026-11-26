import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Search, Download, Receipt, Edit3, Ban } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Expense, PaymentMethod } from '../types/bizpilot';
import { saveExpense, voidExpense } from '../lib/firestoreService';
import { downloadCsv, formatDateLocal, formatMoney, formatPaymentMethod, todayIsoDate } from '../lib/formatters';
import { EmptyState, Modal, StatusIndicator, useToast } from '../components/ui/Primitives';

const EXPENSE_CATEGORIES = [
  'Rent',
  'Salaries',
  'Electricity',
  'Internet',
  'Transport',
  'Marketing',
  'Stock purchases',
  'Maintenance',
  'Insurance',
  'Taxes',
  'Other',
];

export function ExpensesPage({
  globalSearch,
  externalNewExpenseOpen,
  onCloseExternalNewExpense,
}: {
  globalSearch: string;
  externalNewExpenseOpen?: boolean;
  onCloseExternalNewExpense?: () => void;
}) {
  const { firebaseUser, activeBusiness, permissions, expenses, suppliers } = useAuth();
  const { notify } = useToast();

  const currency = activeBusiness?.currency || 'KES';
  const timezone = activeBusiness?.timezone || 'Africa/Nairobi';

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');

  const isModalOpen = modalOpen || Boolean(externalNewExpenseOpen);
  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
    onCloseExternalNewExpense?.();
  };

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Rent');
  const [amount, setAmount] = useState(0);
  const [isInventoryPurchase, setIsInventoryPurchase] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mpesa');
  const [expenseDate, setExpenseDate] = useState(todayIsoDate(timezone));
  const [supplierId, setSupplierId] = useState('');
  const [receiptRef, setReceiptRef] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const effectiveQuery = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return expenses.filter((e) => {
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      if (methodFilter !== 'all' && e.paymentMethod !== methodFilter) return false;
      if (effectiveQuery) {
        const hay = `${e.title} ${e.category} ${e.supplierName || ''} ${e.receiptRef || ''}`.toLowerCase();
        if (!hay.includes(effectiveQuery)) return false;
      }
      return true;
    });
  }, [expenses, catFilter, methodFilter, effectiveQuery]);

  const activeExpenses = filtered.filter((e) => e.status !== 'voided');
  const operatingTotal = activeExpenses.filter((e) => !e.isInventoryPurchase).reduce((a, b) => a + b.amount, 0);
  const stockOutlayTotal = activeExpenses.filter((e) => e.isInventoryPurchase).reduce((a, b) => a + b.amount, 0);

  const categoryChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of activeExpenses.filter((x) => !x.isInventoryPurchase)) {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    }
    return Array.from(map.entries())
      .map(([categoryName, total]) => ({ category: categoryName, total }))
      .sort((a, b) => b.total - a.total);
  }, [activeExpenses]);

  const openAdd = () => {
    setEditing(null);
    setTitle('');
    setCategory('Rent');
    setAmount(0);
    setIsInventoryPurchase(false);
    setPaymentMethod('mpesa');
    setExpenseDate(todayIsoDate(timezone));
    setSupplierId('');
    setReceiptRef('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditing(e);
    setTitle(e.title);
    setCategory(e.category);
    setAmount(e.amount);
    setIsInventoryPurchase(e.isInventoryPurchase);
    setPaymentMethod(e.paymentMethod);
    setExpenseDate(e.expenseDate);
    setSupplierId(e.supplierId || '');
    setReceiptRef(e.receiptRef || '');
    setNotes(e.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!activeBusiness || !firebaseUser) return;
    if (!title.trim() || amount <= 0) {
      notify('warning', 'Invalid expense', 'Enter a description and amount greater than zero.');
      return;
    }
    setSaving(true);
    try {
      const sup = suppliers.find((s) => s.id === supplierId);
      await saveExpense({
        business: activeBusiness,
        expenseId: editing?.id,
        data: {
          title,
          category,
          amount,
          isInventoryPurchase,
          paymentMethod,
          expenseDate,
          supplierId: sup?.id,
          supplierName: sup?.businessName,
          receiptRef,
          notes,
        },
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Staff',
      });
      notify('success', editing ? 'Expense updated' : 'Expense recorded', `${title} saved.`);
      closeModal();
    } catch (err: unknown) {
      notify('error', 'Save failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (expense: Expense) => {
    if (!activeBusiness || !firebaseUser) return;
    try {
      await voidExpense({
        business: activeBusiness,
        expense,
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Staff',
      });
      notify('success', 'Expense voided', `${expense.title} marked as voided in the audit log.`);
    } catch (err: unknown) {
      notify('error', 'Could not void expense', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleExport = () => {
    downloadCsv(
      `expenses_${todayIsoDate(timezone)}.csv`,
      ['Date', 'Title', 'Category', 'Type', 'Amount', 'Method', 'Supplier', 'Status'],
      filtered.map((e) => [
        e.expenseDate,
        e.title,
        e.category,
        e.isInventoryPurchase ? 'Inventory Purchase' : 'Operating Expense',
        e.amount,
        formatPaymentMethod(e.paymentMethod),
        e.supplierName || '',
        e.status,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#182230]">Expense Management</h1>
          <p className="text-xs text-[#667085] mt-0.5">
            Track operating costs separately from inventory restock purchases to prevent double-counting.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          {permissions.canManageExpenses && (
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Expense</span>
            </button>
          )}
        </div>
      </div>

      {/* Expense KPIs + Category Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#E7EAF0] rounded-xl p-5">
            <p className="text-xs text-[#667085]">Operating Expenses (P&amp;L)</p>
            <p className="text-2xl font-bold text-[#182230] font-mono tabular-nums mt-1">
              {formatMoney(operatingTotal, currency)}
            </p>
            <p className="text-[11px] text-[#667085] mt-1">
              Deducted from gross profit to determine net profit
            </p>
          </div>
          <div className="bg-white border border-[#E7EAF0] rounded-xl p-5">
            <p className="text-xs text-[#667085]">Inventory Purchases (Cash Outlay)</p>
            <p className="text-2xl font-bold text-[#4D9DE0] font-mono tabular-nums mt-1">
              {formatMoney(stockOutlayTotal, currency)}
            </p>
            <p className="text-[11px] text-[#667085] mt-1">
              Tracked separately from P&amp;L expenses (expensed via COGS when sold)
            </p>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-[#E7EAF0] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#182230] mb-3">Operating Expenses by Category</h2>
          {categoryChartData.length === 0 ? (
            <div className="h-[180px] flex items-center justify-center text-xs text-[#667085]">
              No operating expenses in the current filter.
            </div>
          ) : (
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7EAF0" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} width={55} />
                  <Tooltip formatter={(val: unknown) => formatMoney(Number(val), currency)} />
                  <Bar dataKey="total" fill="#635BFF" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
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
            placeholder="Search expense title, supplier, receipt ref..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-[#F6F8FC] border border-[#E7EAF0] rounded-lg"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-[#E7EAF0] rounded-lg"
        >
          <option value="all">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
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
      </div>

      {/* Expenses Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Receipt className="w-5 h-5" />}
          title="No expenses recorded"
          description="Log rent, utilities, salaries, transport, or supplier stock purchases to monitor cashflow."
          actionLabel={permissions.canManageExpenses ? 'Record First Expense' : undefined}
          onAction={permissions.canManageExpenses ? openAdd : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                <tr>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-3 font-medium">Expense</th>
                  <th className="py-3 px-3 font-medium">Category</th>
                  <th className="py-3 px-3 font-medium">Accounting Class</th>
                  <th className="py-3 px-3 font-medium">Method</th>
                  <th className="py-3 px-3 font-medium text-right">Amount</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  {permissions.canManageExpenses && <th className="py-3 px-4 text-right font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EAF0]">
                {filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-[#F6F8FC]/60">
                    <td className="py-3 px-4 text-[#667085] whitespace-nowrap">
                      {formatDateLocal(e.expenseDate, timezone)}
                    </td>
                    <td className="py-3 px-3 font-medium text-[#182230]">
                      {e.title}
                      {e.supplierName && <span className="block text-[11px] text-[#98A2B3]">{e.supplierName}</span>}
                    </td>
                    <td className="py-3 px-3 text-[#667085]">{e.category}</td>
                    <td className="py-3 px-3 text-[#667085]">
                      {e.isInventoryPurchase ? 'Stock Purchase' : 'Operating Expense'}
                    </td>
                    <td className="py-3 px-3 text-[#667085] whitespace-nowrap">
                      {formatPaymentMethod(e.paymentMethod)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#182230] whitespace-nowrap">
                      {formatMoney(e.amount, currency)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <StatusIndicator
                        tone={e.status === 'recorded' ? 'success' : 'error'}
                        label={e.status === 'recorded' ? 'Recorded' : 'Voided'}
                      />
                    </td>
                    {permissions.canManageExpenses && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {e.status === 'recorded' && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => openEdit(e)}
                              className="p-1.5 text-[#667085] hover:text-[#182230] rounded hover:bg-[#F6F8FC] cursor-pointer"
                              title="Edit expense"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleVoid(e)}
                              className="p-1.5 text-[#667085] hover:text-[#DC5353] rounded hover:bg-[#FDECEC] cursor-pointer"
                              title="Void expense"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Expense Modal */}
      <Modal
        open={isModalOpen}
        onClose={closeModal}
        title={editing ? 'Edit Expense' : 'Record Expense'}
        subtitle="Categorize operating overhead or supplier stock procurement"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#182230] mb-1">Expense Description *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Monthly shop rent or KPLC token"
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  if (e.target.value === 'Stock purchases') setIsInventoryPurchase(true);
                }}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Amount ({currency}) *</label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F6F8FC] border border-[#E7EAF0] cursor-pointer">
            <input
              type="checkbox"
              checked={isInventoryPurchase}
              onChange={(e) => setIsInventoryPurchase(e.target.checked)}
              className="mt-0.5 accent-[#635BFF]"
            />
            <div>
              <span className="font-medium text-[#182230]">This is an inventory / stock purchase</span>
              <p className="text-[11px] text-[#667085] mt-0.5">
                Check this for goods bought for resale so they are excluded from P&amp;L operating overhead and not double-counted against COGS.
              </p>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Date</label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white"
              >
                <option value="mpesa">M-Pesa</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Supplier (Optional)</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white"
              >
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.businessName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Receipt / Reference</label>
              <input
                type="text"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={closeModal} className="px-4 py-2 font-medium text-[#667085]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : editing ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
