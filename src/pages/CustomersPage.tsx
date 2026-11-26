import React, { useMemo, useState } from 'react';
import { Plus, Search, Download, Users, MessageCircle, Edit3 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Customer, CustomerType } from '../types/bizpilot';
import { saveCustomer } from '../lib/firestoreService';
import { downloadCsv, formatDateLocal, formatMoney, todayIsoDate } from '../lib/formatters';
import { EmptyState, Modal, useToast } from '../components/ui/Primitives';

export function CustomersPage({ globalSearch }: { globalSearch: string }) {
  const { activeBusiness, permissions, customers, sales } = useAuth();
  const { notify } = useToast();

  const currency = activeBusiness?.currency || 'KES';
  const timezone = activeBusiness?.timezone || 'Africa/Nairobi';

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | CustomerType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [profileCustomer, setProfileCustomer] = useState<Customer | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [customerType, setCustomerType] = useState<CustomerType>('regular');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const effectiveQuery = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return customers.filter((c) => {
      if (typeFilter !== 'all' && c.customerType !== typeFilter) return false;
      if (effectiveQuery) {
        const hay = `${c.fullName} ${c.phone || ''} ${c.email || ''} ${c.address || ''}`.toLowerCase();
        if (!hay.includes(effectiveQuery)) return false;
      }
      return true;
    });
  }, [customers, typeFilter, effectiveQuery]);

  const returningCount = customers.filter((c) => c.transactionCount > 1).length;
  const totalSpent = customers.reduce((a, b) => a + b.totalSpent, 0);
  const totalBalance = customers.reduce((a, b) => a + b.outstandingBalance, 0);

  const openAdd = () => {
    setEditing(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setCustomerType('regular');
    setWhatsappOptIn(true);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setFullName(c.fullName);
    setPhone(c.phone || '');
    setEmail(c.email || '');
    setAddress(c.address || '');
    setCustomerType(c.customerType);
    setWhatsappOptIn(c.whatsappOptIn);
    setNotes(c.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !fullName.trim()) return;
    setSaving(true);
    try {
      await saveCustomer({
        business: activeBusiness,
        customerId: editing?.id,
        data: { fullName, phone, email, address, customerType, notes, whatsappOptIn },
      });
      notify('success', editing ? 'Customer updated' : 'Customer added', `${fullName} saved.`);
      setModalOpen(false);
    } catch (err: unknown) {
      notify('error', 'Save failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const customerHistory = useMemo(() => {
    if (!profileCustomer) return [];
    return sales.filter((s) => s.customerId === profileCustomer.id);
  }, [profileCustomer, sales]);

  const handleExport = () => {
    downloadCsv(
      `customers_${todayIsoDate(timezone)}.csv`,
      ['Name', 'Phone', 'Email', 'Type', 'Transactions', 'TotalSpent', 'OutstandingBalance'],
      filtered.map((c) => [
        c.fullName,
        c.phone || '',
        c.email || '',
        c.customerType,
        c.transactionCount,
        c.totalSpent,
        c.outstandingBalance,
      ])
    );
  };

  const buildWhatsappHref = (phoneStr: string) => {
    const clean = phoneStr.replace(/[^0-9]/g, '');
    return `https://wa.me/${clean}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#182230]">Customer Management (CRM)</h1>
          <p className="text-xs text-[#667085] mt-0.5">
            Track purchase history, returning buyers, balances, and WhatsApp communication preferences.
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
          {permissions.canManageCustomers && (
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Customer</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Total Customers</p>
          <p className="text-xl font-bold text-[#182230] font-mono tabular-nums mt-1">{customers.length}</p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Returning Customers</p>
          <p className="text-xl font-bold text-[#12B8A6] font-mono tabular-nums mt-1">{returningCount}</p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Cumulative Customer Spend</p>
          <p className="text-xl font-bold text-[#182230] font-mono tabular-nums mt-1">
            {formatMoney(totalSpent, currency)}
          </p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Customer Receivables</p>
          <p className="text-xl font-bold text-[#B57514] font-mono tabular-nums mt-1">
            {formatMoney(totalBalance, currency)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 bg-white border border-[#E7EAF0] rounded-xl p-3.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name, phone, email..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-[#F6F8FC] border border-[#E7EAF0] rounded-lg"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | CustomerType)}
          className="px-3 py-2 text-xs bg-white border border-[#E7EAF0] rounded-lg"
        >
          <option value="all">All Customer Types</option>
          <option value="regular">Regular</option>
          <option value="vip">VIP</option>
          <option value="wholesale">Wholesale</option>
          <option value="walk_in">Walk-in</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="Your customer list is empty"
          description="Add your first customer to track repeat purchases, credit balances, and outreach."
          actionLabel={permissions.canManageCustomers ? 'Add First Customer' : undefined}
          onAction={permissions.canManageCustomers ? openAdd : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                <tr>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-3 font-medium">Contact</th>
                  <th className="py-3 px-3 font-medium">Type</th>
                  <th className="py-3 px-3 font-medium text-right">Orders</th>
                  <th className="py-3 px-3 font-medium text-right">Total Spent</th>
                  <th className="py-3 px-3 font-medium text-right">Balance</th>
                  <th className="py-3 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EAF0]">
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setProfileCustomer(c)}
                    className="hover:bg-[#F6F8FC]/60 cursor-pointer"
                  >
                    <td className="py-3 px-4 font-semibold text-[#182230]">
                      {c.fullName}
                      {c.address && <span className="block text-[11px] font-normal text-[#98A2B3]">{c.address}</span>}
                    </td>
                    <td className="py-3 px-3 text-[#667085]">
                      {c.phone || '—'}
                      {c.email && <span className="block text-[11px] text-[#98A2B3]">{c.email}</span>}
                    </td>
                    <td className="py-3 px-3 capitalize text-[#667085]">{c.customerType.replace('_', ' ')}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#182230]">
                      {c.transactionCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#182230]">
                      {formatMoney(c.totalSpent, currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B57514]">
                      {c.outstandingBalance > 0 ? formatMoney(c.outstandingBalance, currency) : '—'}
                    </td>
                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        {c.whatsappOptIn && c.phone && (
                          <a
                            href={buildWhatsappHref(c.phone)}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 text-[#16A36A] hover:bg-[#EAF7F0] rounded"
                            title="Message on WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {permissions.canManageCustomers && (
                          <button
                            onClick={() => openEdit(c)}
                            className="p-1.5 text-[#667085] hover:text-[#182230] rounded hover:bg-[#F6F8FC] cursor-pointer"
                            title="Edit customer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.fullName}` : 'Add New Customer'}
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#182230] mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+254 712 345 678"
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
              <label className="block font-medium text-[#182230] mb-1">Customer Type</label>
              <select
                value={customerType}
                onChange={(e) => setCustomerType(e.target.value as CustomerType)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white"
              >
                <option value="regular">Regular</option>
                <option value="vip">VIP</option>
                <option value="wholesale">Wholesale</option>
                <option value="walk_in">Walk-in</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Address / Location</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={whatsappOptIn}
              onChange={(e) => setWhatsappOptIn(e.target.checked)}
              className="accent-[#635BFF]"
            />
            <span className="text-[#182230]">Customer consented to WhatsApp receipts &amp; reminders</span>
          </label>
          <div>
            <label className="block font-medium text-[#182230] mb-1">Internal Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
            />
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
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Profile Drawer Modal */}
      <Modal
        open={Boolean(profileCustomer)}
        onClose={() => setProfileCustomer(null)}
        title={profileCustomer?.fullName || 'Customer Profile'}
        subtitle={`${profileCustomer?.customerType.replace('_', ' ') || ''} · ${profileCustomer?.phone || 'No phone'}`}
        maxWidth="max-w-xl"
      >
        {profileCustomer && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#F6F8FC] border border-[#E7EAF0]">
              <div>
                <p className="text-[#667085]">Total Spent</p>
                <p className="text-sm font-bold font-mono text-[#182230] mt-0.5">
                  {formatMoney(profileCustomer.totalSpent, currency)}
                </p>
              </div>
              <div>
                <p className="text-[#667085]">Transactions</p>
                <p className="text-sm font-bold font-mono text-[#182230] mt-0.5">
                  {profileCustomer.transactionCount}
                </p>
              </div>
              <div>
                <p className="text-[#667085]">Outstanding</p>
                <p className="text-sm font-bold font-mono text-[#B57514] mt-0.5">
                  {formatMoney(profileCustomer.outstandingBalance, currency)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-[#182230] mb-2">Purchase History</h3>
              {customerHistory.length === 0 ? (
                <p className="text-[#667085] py-4">No linked transactions yet.</p>
              ) : (
                <div className="border border-[#E7EAF0] rounded-lg divide-y divide-[#E7EAF0]">
                  {customerHistory.map((s) => (
                    <div key={s.id} className="px-3.5 py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-mono font-semibold text-[#182230]">{s.receiptNumber}</p>
                        <p className="text-[11px] text-[#667085]">{formatDateLocal(s.saleDate, timezone)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono font-semibold text-[#182230]">{formatMoney(s.totalAmount, currency)}</p>
                        <p className="text-[11px] text-[#667085] capitalize">{s.status.replace('_', ' ')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
