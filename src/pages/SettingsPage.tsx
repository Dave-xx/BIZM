import React, { useEffect, useState } from 'react';
import { Building2, Smartphone, ShieldCheck, CreditCard, Download, Check } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { updateBusinessSettings, upsertUserProfile } from '../lib/firestoreService';
import { CURRENCY_CONFIG } from '../lib/formatters';
import { SubscriptionPlan } from '../types/bizpilot';
import { StatusIndicator, useToast } from '../components/ui/Primitives';

type SettingsTab = 'business' | 'mpesa' | 'account' | 'billing';

const PLANS: Array<{
  id: SubscriptionPlan;
  name: string;
  priceKes: string;
  tagline: string;
  limits: string[];
}> = [
  {
    id: 'starter',
    name: 'Starter',
    priceKes: 'Free',
    tagline: 'For solo founders digitizing sales and inventory.',
    limits: ['Up to 3 team members', 'Up to 150 active SKUs', 'M-Pesa reference tracking', 'Core P&L reports'],
  },
  {
    id: 'pro',
    name: 'Pro',
    priceKes: 'KSh 1,900 / mo',
    tagline: 'For growing retail shops, salons, and distributors.',
    limits: ['Up to 10 team members', 'Unlimited SKUs & stock audits', 'BizPilot Intelligence AI analyst', 'PDF receipts & statements'],
  },
  {
    id: 'business',
    name: 'Business',
    priceKes: 'KSh 4,900 / mo',
    tagline: 'For multi-branch SMEs needing full audit control.',
    limits: ['Up to 25 team members', 'Multi-workspace switching', 'Full audit trail & RBAC matrix', 'Priority integration support'],
  },
];

export function SettingsPage() {
  const {
    firebaseUser,
    userProfile,
    activeBusiness,
    permissions,
    products,
    sales,
    expenses,
    customers,
    suppliers,
    members,
    getAuthToken,
  } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<SettingsTab>('business');

  // Business form state
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState('KES');
  const [timezone, setTimezone] = useState('Africa/Nairobi');
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxRate, setTaxRate] = useState(16);
  const [invoicePrefix, setInvoicePrefix] = useState('BP');
  const [receiptFooter, setReceiptFooter] = useState('');
  const [mpesaPaybill, setMpesaPaybill] = useState('');
  const [mpesaTill, setMpesaTill] = useState('');
  const [savingBiz, setSavingBiz] = useState(false);

  // User profile form state
  const [fullName, setFullName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // M-Pesa server status
  const [mpesaStatus, setMpesaStatus] = useState<{
    configured: boolean;
    missingCredentials: string[];
    mode: string;
  } | null>(null);

  useEffect(() => {
    if (activeBusiness) {
      setName(activeBusiness.name || '');
      setBusinessType(activeBusiness.businessType || '');
      setIndustry(activeBusiness.industry || '');
      setLocation(activeBusiness.location || '');
      setAddress(activeBusiness.address || '');
      setPhone(activeBusiness.phone || '');
      setCurrency(activeBusiness.currency || 'KES');
      setTimezone(activeBusiness.timezone || 'Africa/Nairobi');
      setTaxEnabled(Boolean(activeBusiness.taxEnabled));
      setTaxRate(Number(activeBusiness.taxRate ?? 16));
      setInvoicePrefix(activeBusiness.invoicePrefix || 'BP');
      setReceiptFooter(activeBusiness.receiptFooter || '');
      setMpesaPaybill(activeBusiness.mpesaPaybill || '');
      setMpesaTill(activeBusiness.mpesaTill || '');
    }
  }, [activeBusiness]);

  useEffect(() => {
    setFullName(userProfile?.fullName || firebaseUser?.displayName || '');
    setUserPhone(userProfile?.phone || '');
  }, [userProfile, firebaseUser]);

  useEffect(() => {
    let active = true;
    const fetchStatus = async () => {
      try {
        const token = await getAuthToken();
        const res = await fetch('/api/integrations/mpesa-status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && active) {
          setMpesaStatus(await res.json());
        }
      } catch {
        // non-blocking
      }
    };
    if (firebaseUser) fetchStatus();
    return () => {
      active = false;
    };
  }, [firebaseUser, getAuthToken]);

  const isOwner = permissions.canManageSettings;

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !isOwner) return;
    setSavingBiz(true);
    try {
      await updateBusinessSettings({
        businessId: activeBusiness.id,
        updates: {
          name: name.trim(),
          businessType: businessType.trim(),
          industry: industry.trim(),
          location: location.trim(),
          address: address.trim(),
          phone: phone.trim(),
          currency,
          timezone,
          taxEnabled,
          taxRate: Number(taxRate) || 0,
          invoicePrefix: invoicePrefix.trim() || 'BP',
          receiptFooter: receiptFooter.trim(),
          mpesaPaybill: mpesaPaybill.trim(),
          mpesaTill: mpesaTill.trim(),
        },
      });
      notify('success', 'Business settings saved');
    } catch (err: unknown) {
      notify('error', 'Failed to update settings', err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingBiz(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingProfile(true);
    try {
      await upsertUserProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName: fullName.trim() || 'User',
        phone: userPhone.trim(),
        isNew: !userProfile,
      });
      notify('success', 'Account profile updated');
    } catch (err: unknown) {
      notify('error', 'Profile update failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleExportWorkspaceJson = () => {
    if (!activeBusiness) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      compliance: 'Kenya Data Protection Act Portability Export',
      business: activeBusiness,
      products,
      sales,
      expenses,
      customers,
      suppliers,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeBusiness.name.replace(/\s+/g, '_')}_data_export.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('success', 'Workspace data exported', 'JSON archive downloaded.');
  };

  const handleSelectPlan = async (planId: SubscriptionPlan) => {
    if (!activeBusiness || !isOwner) return;
    try {
      await updateBusinessSettings({
        businessId: activeBusiness.id,
        updates: { plan: planId },
      });
      notify('success', `Workspace plan set to ${planId.toUpperCase()}`, 'Live payment gateway settlement is configured separately.');
    } catch (err: unknown) {
      notify('error', 'Plan update failed', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#182230]">Settings &amp; Configuration</h1>
        <p className="text-xs text-[#667085] mt-0.5">
          Business profile, tax, M-Pesa readiness, privacy export, and subscription plan
        </p>
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E7EAF0] rounded-lg overflow-x-auto max-w-full">
        {(
          [
            ['business', 'Business & Tax', Building2],
            ['mpesa', 'M-Pesa & Receipts', Smartphone],
            ['account', 'Account & Privacy', ShieldCheck],
            ['billing', 'Subscription Plan', CreditCard],
          ] as Array<[SettingsTab, string, React.ComponentType<{ className?: string }>]>
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === id ? 'bg-[#101828] text-white' : 'text-[#667085] hover:text-[#182230]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: BUSINESS & TAX */}
      {tab === 'business' && (
        <form onSubmit={handleSaveBusiness} className="bg-white border border-[#E7EAF0] rounded-xl p-6 space-y-5 max-w-3xl">
          {!isOwner && (
            <div className="p-3 rounded-lg bg-[#F6F8FC] border border-[#E7EAF0] text-xs text-[#667085]">
              Viewing workspace configuration in read-only mode. Only the Business Owner can modify business settings.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Business Name</label>
              <input
                type="text"
                required
                disabled={!isOwner}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg disabled:bg-[#F6F8FC]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Business Type</label>
              <input
                type="text"
                disabled={!isOwner}
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg disabled:bg-[#F6F8FC]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Location / City</label>
              <input
                type="text"
                disabled={!isOwner}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg disabled:bg-[#F6F8FC]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Business Phone</label>
              <input
                type="text"
                disabled={!isOwner}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg disabled:bg-[#F6F8FC]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#182230] mb-1">Physical Address</label>
              <input
                type="text"
                disabled={!isOwner}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, building, floor"
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg disabled:bg-[#F6F8FC]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Default Currency</label>
              <select
                disabled={!isOwner}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white disabled:bg-[#F6F8FC]"
              >
                {Object.entries(CURRENCY_CONFIG).map(([code, cfg]) => (
                  <option key={code} value={code}>
                    {cfg.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Timezone</label>
              <select
                disabled={!isOwner}
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white disabled:bg-[#F6F8FC]"
              >
                <option value="Africa/Nairobi">Africa/Nairobi (EAT +03:00)</option>
                <option value="Africa/Kampala">Africa/Kampala (EAT +03:00)</option>
                <option value="Africa/Dar_es_Salaam">Africa/Dar_es_Salaam (EAT +03:00)</option>
                <option value="Africa/Lagos">Africa/Lagos (WAT +01:00)</option>
                <option value="Africa/Johannesburg">Africa/Johannesburg (SAST +02:00)</option>
                <option value="Europe/London">Europe/London (GMT/BST)</option>
                <option value="America/New_York">America/New_York (EST/EDT)</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E7EAF0] space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-[#182230]">VAT / Sales Tax Calculation</p>
                <p className="text-[#667085]">Automatically apply tax on POS sales when enabled</p>
              </div>
              <input
                type="checkbox"
                disabled={!isOwner}
                checked={taxEnabled}
                onChange={(e) => setTaxEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#635BFF]"
              />
            </div>
            {taxEnabled && (
              <div className="max-w-[200px]">
                <label className="block font-medium text-[#182230] mb-1">Tax Rate (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  disabled={!isOwner}
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono tabular-nums"
                />
              </div>
            )}
          </div>

          {isOwner && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingBiz}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {savingBiz ? 'Saving...' : 'Save Business Settings'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 2: M-PESA & RECEIPTS */}
      {tab === 'mpesa' && (
        <form onSubmit={handleSaveBusiness} className="bg-white border border-[#E7EAF0] rounded-xl p-6 space-y-5 max-w-3xl text-xs">
          <div className="p-4 rounded-xl bg-[#F6F8FC] border border-[#E7EAF0] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#182230]">M-Pesa Daraja STK Push Integration Status</p>
              <StatusIndicator
                tone={mpesaStatus?.configured ? 'success' : 'warning'}
                label={mpesaStatus?.configured ? 'Live Daraja Configured' : 'Manual Reference Mode'}
              />
            </div>
            <p className="text-[#667085] leading-relaxed">
              {mpesaStatus?.configured
                ? 'Server-side Daraja API credentials are configured.'
                : `Live Daraja STK Push requires server environment secrets (${
                    mpesaStatus?.missingCredentials?.join(', ') || 'MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_PASSKEY, MPESA_SHORTCODE'
                  }). Manual M-Pesa confirmation code recording is active and ready on all POS sales.`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">M-Pesa Paybill Number</label>
              <input
                type="text"
                disabled={!isOwner}
                value={mpesaPaybill}
                onChange={(e) => setMpesaPaybill(e.target.value)}
                placeholder="e.g. 522522"
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono disabled:bg-[#F6F8FC]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">M-Pesa Buy Goods Till</label>
              <input
                type="text"
                disabled={!isOwner}
                value={mpesaTill}
                onChange={(e) => setMpesaTill(e.target.value)}
                placeholder="e.g. 842910"
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono disabled:bg-[#F6F8FC]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Receipt Prefix</label>
              <input
                type="text"
                maxLength={12}
                disabled={!isOwner}
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono disabled:bg-[#F6F8FC]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#182230] mb-1">Receipt Footer Message</label>
              <input
                type="text"
                disabled={!isOwner}
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                placeholder="Thank you for your business!"
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg disabled:bg-[#F6F8FC]"
              />
            </div>
          </div>

          {isOwner && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingBiz}
                className="px-5 py-2 font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {savingBiz ? 'Saving...' : 'Save Payment & Receipt Config'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 3: ACCOUNT & PRIVACY */}
      {tab === 'account' && (
        <div className="space-y-5 max-w-3xl">
          <form onSubmit={handleSaveProfile} className="bg-white border border-[#E7EAF0] rounded-xl p-6 space-y-4 text-xs">
            <h2 className="text-sm font-semibold text-[#182230]">Your Personal Profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-[#182230] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#182230] mb-1">Phone Number</label>
                <input
                  type="text"
                  value={userPhone}
                  onChange={(e) => setUserPhone(e.target.value)}
                  placeholder="+254 7XX XXX XXX"
                  className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#182230] mb-1">Email Address (Google Verified)</label>
                <input
                  type="email"
                  disabled
                  value={firebaseUser?.email || ''}
                  className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-[#F6F8FC] text-[#667085]"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2 font-semibold text-white bg-[#101828] hover:bg-[#16243A] rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {savingProfile ? 'Saving...' : 'Update Profile'}
              </button>
            </div>
          </form>

          <div className="bg-white border border-[#E7EAF0] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
            <div>
              <h2 className="text-sm font-semibold text-[#182230]">Data Portability &amp; Privacy Export</h2>
              <p className="text-[#667085] mt-1">
                Download a complete machine-readable JSON copy of your business catalog, sales, expenses, customers, and suppliers.
              </p>
            </div>
            <button
              onClick={handleExportWorkspaceJson}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Workspace Archive</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: SUBSCRIPTION PLAN */}
      {tab === 'billing' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-white border border-[#E7EAF0] rounded-xl p-5 text-xs">
            <div>
              <p className="text-[#667085]">Active Team Members</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#182230] mt-0.5">{members.length}</p>
            </div>
            <div>
              <p className="text-[#667085]">Active Products / SKUs</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#182230] mt-0.5">
                {products.filter((p) => p.status === 'active').length}
              </p>
            </div>
            <div>
              <p className="text-[#667085]">Total Recorded Sales</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#182230] mt-0.5">{sales.length}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PLANS.map((plan) => {
              const current = activeBusiness?.plan === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`bg-white rounded-xl p-5 border flex flex-col justify-between ${
                    current ? 'border-[#635BFF] ring-1 ring-[#635BFF]/20' : 'border-[#E7EAF0]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-semibold text-[#182230]">{plan.name}</h3>
                      {current && <span className="text-[11px] font-semibold text-[#635BFF]">Current Plan</span>}
                    </div>
                    <p className="text-xl font-bold font-mono text-[#182230] mt-2">{plan.priceKes}</p>
                    <p className="text-xs text-[#667085] mt-1">{plan.tagline}</p>

                    <ul className="mt-4 space-y-2 text-xs text-[#182230]">
                      {plan.limits.map((lim) => (
                        <li key={lim} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#16A36A] shrink-0 mt-0.5" />
                          <span>{lim}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    disabled={current || !isOwner}
                    onClick={() => handleSelectPlan(plan.id)}
                    className={`mt-6 w-full py-2 px-4 rounded-lg text-xs font-semibold transition-colors ${
                      current
                        ? 'bg-[#F6F8FC] text-[#667085] cursor-default'
                        : isOwner
                        ? 'bg-[#101828] hover:bg-[#16243A] text-white cursor-pointer'
                        : 'bg-[#F6F8FC] text-[#98A2B3] cursor-not-allowed'
                    }`}
                  >
                    {current ? 'Active Plan' : isOwner ? `Switch to ${plan.name}` : 'Owner Required'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
