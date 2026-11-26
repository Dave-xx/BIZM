import React, { useMemo, useState } from 'react';
import { Plus, Search, Truck, CreditCard, Edit3 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PaymentMethod, Supplier } from '../types/bizpilot';
import { recordSupplierPayment, saveSupplier } from '../lib/firestoreService';
import { formatDateLocal, formatMoney, formatPaymentMethod, todayIsoDate } from '../lib/formatters';
import { EmptyState, Modal, useToast } from '../components/ui/Primitives';

export function SuppliersPage({ globalSearch }: { globalSearch: string }) {
  const { firebaseUser, activeBusiness, permissions, suppliers, supplierPayments, products } = useAuth();
  const { notify } = useToast();

  const currency = activeBusiness?.currency || 'KES';
  const timezone = activeBusiness?.timezone || 'Africa/Nairobi';

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [payTarget, setPayTarget] = useState<Supplier | null>(null);

  const [businessName, setBusinessName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('');
  const [productsSupplied, setProductsSupplied] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('Net 14 Days');
  const [outstandingBalance, setOutstandingBalance] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('mpesa');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(todayIsoDate(timezone));

  const effectiveQuery = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return suppliers.filter((s) => {
      if (!effectiveQuery) return true;
      const hay = `${s.businessName} ${s.contactPerson || ''} ${s.productsSupplied || ''} ${s.location || ''}`.toLowerCase();
      return hay.includes(effectiveQuery);
    });
  }, [suppliers, effectiveQuery]);

  const totalPayables = suppliers.reduce((a, b) => a + b.outstandingBalance, 0);

  const openAdd = () => {
    setEditing(null);
    setBusinessName('');
    setContactPerson('');
    setPhone('');
    setEmail('');
    setLocation('');
    setProductsSupplied('');
    setPaymentTerms('Net 14 Days');
    setOutstandingBalance(0);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setBusinessName(s.businessName);
    setContactPerson(s.contactPerson || '');
    setPhone(s.phone || '');
    setEmail(s.email || '');
    setLocation(s.location || '');
    setProductsSupplied(s.productsSupplied || '');
    setPaymentTerms(s.paymentTerms || '');
    setOutstandingBalance(s.outstandingBalance);
    setNotes(s.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !businessName.trim()) return;
    setSaving(true);
    try {
      await saveSupplier({
        business: activeBusiness,
        supplierId: editing?.id,
        data: {
          businessName,
          contactPerson,
          phone,
          email,
          location,
          productsSupplied,
          paymentTerms,
          outstandingBalance,
          notes,
        },
      });
      notify('success', editing ? 'Supplier updated' : 'Supplier registered', `${businessName} saved.`);
      setModalOpen(false);
    } catch (err: unknown) {
      notify('error', 'Save failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !firebaseUser || !payTarget || payAmount <= 0) return;
    setSaving(true);
    try {
      await recordSupplierPayment({
        business: activeBusiness,
        supplier: payTarget,
        amount: payAmount,
        method: payMethod,
        reference: payRef,
        paidAt: payDate,
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Staff',
      });
      notify('success', 'Supplier payment recorded', `${formatMoney(payAmount, currency)} paid to ${payTarget.businessName}.`);
      setPayTarget(null);
      setPayRef('');
    } catch (err: unknown) {
      notify('error', 'Payment failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#182230]">Supplier Management</h1>
          <p className="text-xs text-[#667085] mt-0.5">
            Manage vendors, payment terms, supplied products, and outstanding supplier payables.
          </p>
        </div>
        {permissions.canManageSuppliers && (
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Supplier</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Registered Suppliers</p>
          <p className="text-xl font-bold text-[#182230] font-mono tabular-nums mt-1">{suppliers.length}</p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Outstanding Payables</p>
          <p className="text-xl font-bold text-[#B57514] font-mono tabular-nums mt-1">
            {formatMoney(totalPayables, currency)}
          </p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Recorded Supplier Payments</p>
          <p className="text-xl font-bold text-[#182230] font-mono tabular-nums mt-1">
            {supplierPayments.length}
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#E7EAF0] rounded-xl p-3.5">
        <div className="relative max-w-md">
          <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier, contact person, products supplied..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-[#F6F8FC] border border-[#E7EAF0] rounded-lg"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Truck className="w-5 h-5" />}
          title="No suppliers registered yet"
          description="Register wholesalers and vendors to link inventory SKUs and track supplier payments."
          actionLabel={permissions.canManageSuppliers ? 'Register First Supplier' : undefined}
          onAction={permissions.canManageSuppliers ? openAdd : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                <tr>
                  <th className="py-3 px-4 font-medium">Supplier</th>
                  <th className="py-3 px-3 font-medium">Contact</th>
                  <th className="py-3 px-3 font-medium">Products Supplied</th>
                  <th className="py-3 px-3 font-medium">Terms</th>
                  <th className="py-3 px-3 font-medium text-right">Balance Owed</th>
                  <th className="py-3 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EAF0]">
                {filtered.map((s) => {
                  const linkedCount = products.filter((p) => p.supplierId === s.id).length;
                  return (
                    <tr key={s.id} className="hover:bg-[#F6F8FC]/60">
                      <td className="py-3 px-4 font-semibold text-[#182230]">
                        {s.businessName}
                        <span className="block text-[11px] font-normal text-[#98A2B3]">
                          {s.location || 'Location not set'} · {linkedCount} linked SKUs
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#667085]">
                        {s.contactPerson || '—'}
                        {s.phone && <span className="block text-[11px] text-[#98A2B3]">{s.phone}</span>}
                      </td>
                      <td className="py-3 px-3 text-[#667085] max-w-[200px] truncate">{s.productsSupplied || '—'}</td>
                      <td className="py-3 px-3 text-[#667085] whitespace-nowrap">{s.paymentTerms || '—'}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#B57514] whitespace-nowrap">
                        {formatMoney(s.outstandingBalance, currency)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {permissions.canManageSuppliers && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setPayTarget(s);
                                setPayAmount(s.outstandingBalance > 0 ? s.outstandingBalance : 1000);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-[#E7EAF0] rounded-md hover:bg-[#F6F8FC] cursor-pointer"
                            >
                              <CreditCard className="w-3 h-3" />
                              <span>Pay</span>
                            </button>
                            <button
                              onClick={() => openEdit(s)}
                              className="p-1.5 text-[#667085] hover:text-[#182230] rounded hover:bg-[#F6F8FC] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {supplierPayments.length > 0 && (
        <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7EAF0]">
            <h2 className="text-sm font-semibold text-[#182230]">Recent Supplier Payments</h2>
          </div>
          <div className="divide-y divide-[#E7EAF0] text-xs">
            {supplierPayments.slice(0, 10).map((sp) => (
              <div key={sp.id} className="px-5 py-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-[#182230]">{sp.supplierName}</p>
                  <p className="text-[11px] text-[#667085]">
                    {formatDateLocal(sp.paidAt, timezone)} · {formatPaymentMethod(sp.method)} {sp.reference ? `· ${sp.reference}` : ''}
                  </p>
                </div>
                <span className="font-mono font-semibold text-[#16A36A] tabular-nums">
                  {formatMoney(sp.amount, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add / Edit Supplier Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.businessName}` : 'Register Supplier'}
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Business Name *</label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Contact Person</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Payment Terms</label>
              <input
                type="text"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Products Supplied</label>
              <input
                type="text"
                value={productsSupplied}
                onChange={(e) => setProductsSupplied(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Opening Balance Owed ({currency})</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={outstandingBalance}
                onChange={(e) => setOutstandingBalance(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 font-medium text-[#667085]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Supplier Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Pay ${payTarget?.businessName || ''}`}
        subtitle={payTarget ? `Outstanding balance: ${formatMoney(payTarget.outstandingBalance, currency)}` : ''}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#182230] mb-1">Amount ({currency}) *</label>
            <input
              type="number"
              min={1}
              step="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white"
              >
                <option value="mpesa">M-Pesa</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Payment Date</label>
              <input
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#182230] mb-1">Reference Code</label>
            <input
              type="text"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value.toUpperCase())}
              placeholder="e.g. M-Pesa / Bank ref"
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayTarget(null)} className="px-4 py-2 font-medium text-[#667085]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 font-semibold text-white bg-[#16A36A] hover:bg-[#148f5d] rounded-lg cursor-pointer"
            >
              {saving ? 'Recording...' : 'Record Payment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
