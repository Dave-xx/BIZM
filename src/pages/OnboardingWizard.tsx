import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Building2, MailCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { createBusinessWithOnboarding } from '../lib/firestoreService';
import { CURRENCY_CONFIG } from '../lib/formatters';
import { useToast } from '../components/ui/Primitives';

const BUSINESS_TYPES = [
  'Retail Shop',
  'Supermarket / Mini-mart',
  'Restaurant / Cafe',
  'Salon & Barbershop',
  'Clothing Boutique',
  'Electronics Shop',
  'Wholesaler / Distributor',
  'Beauty & Cosmetics',
  'Online Seller',
  'General Service Business',
];

const GOALS_LIST = [
  'Increase sales',
  'Reduce operating expenses',
  'Improve inventory control',
  'Understand true profitability',
  'Improve customer retention',
];

export function OnboardingWizard() {
  const { firebaseUser, pendingInvites, acceptInvite, signOut } = useAuth();
  const { notify } = useToast();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Step 1: Personal
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [phone, setPhone] = useState('');

  // Step 2: Business
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('Retail Shop');
  const [industry, setIndustry] = useState('Retail & Consumer Goods');
  const [location, setLocation] = useState('Nairobi, Kenya');
  const [address, setAddress] = useState('');

  // Step 3: Configuration
  const [currency, setCurrency] = useState('KES');
  const [timezone, setTimezone] = useState('Africa/Nairobi');
  const [taxEnabled, setTaxEnabled] = useState(true);
  const [taxRate, setTaxRate] = useState(16);

  // Step 4: Size
  const [employeeCountRange, setEmployeeCountRange] = useState('1-5');
  const [productCountRange, setProductCountRange] = useState('1-50');
  const [monthlySalesRange, setMonthlySalesRange] = useState('KSh 100,000 – 500,000');

  // Step 5: Goals
  const [goals, setGoals] = useState<string[]>(['Understand true profitability', 'Improve inventory control']);

  // Step 6: Workspace initialization mode
  const [loadSampleData, setLoadSampleData] = useState(false);

  const toggleGoal = (goal: string) => {
    setGoals((prev) => (prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]));
  };

  const handleComplete = async () => {
    if (!firebaseUser) return;
    if (!businessName.trim()) {
      notify('warning', 'Business name required', 'Please enter your business name in Step 2.');
      setStep(2);
      return;
    }
    setSubmitting(true);
    try {
      await createBusinessWithOnboarding({
        ownerUid: firebaseUser.uid,
        ownerEmail: firebaseUser.email || '',
        ownerName: fullName.trim() || firebaseUser.displayName || 'Business Owner',
        ownerPhone: phone.trim(),
        businessName: businessName.trim(),
        businessType,
        industry,
        location,
        address,
        currency,
        timezone,
        taxEnabled,
        taxRate: taxEnabled ? Number(taxRate) : 0,
        employeeCountRange,
        productCountRange,
        monthlySalesRange,
        goals,
        loadSampleData,
      });
      notify('success', 'Workspace ready', `${businessName} is configured and active.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not complete onboarding.';
      notify('error', 'Setup error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async (inviteId: string) => {
    const invite = pendingInvites.find((i) => i.id === inviteId);
    if (!invite) return;
    setSubmitting(true);
    try {
      await acceptInvite(invite);
      notify('success', 'Invitation accepted', `Joined ${invite.businessName} as ${invite.role}.`);
    } catch (err: unknown) {
      notify('error', 'Could not accept invite', err instanceof Error ? err.message : 'Permission denied');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] flex flex-col">
      <header className="bg-white border-b border-[#E7EAF0] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#101828] flex items-center justify-center text-white font-bold text-xs">
            BP
          </div>
          <span className="text-base font-bold text-[#101828]">BizPilot AI</span>
        </div>
        <div className="flex items-center gap-4 text-xs text-[#667085]">
          <span>{firebaseUser?.email}</span>
          <button
            onClick={signOut}
            className="font-medium text-[#182230] hover:text-[#635BFF] transition-colors cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-8 sm:py-12">
        {pendingInvites.length > 0 && (
          <div className="mb-6 bg-[#EEF0FF] border border-[#635BFF]/25 rounded-xl p-5">
            <div className="flex items-start gap-3">
              <MailCheck className="w-5 h-5 text-[#635BFF] shrink-0 mt-0.5" />
              <div className="flex-1">
                <h2 className="text-sm font-semibold text-[#182230]">Pending Team Invitations</h2>
                <p className="text-xs text-[#667085] mt-0.5">
                  You have been invited to join an existing BizPilot AI workspace.
                </p>
                <div className="mt-3 space-y-2">
                  {pendingInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between bg-white border border-[#E7EAF0] rounded-lg px-4 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#182230]">{inv.businessName}</p>
                        <p className="text-xs text-[#667085]">Role: {inv.role}</p>
                      </div>
                      <button
                        onClick={() => handleAcceptInvite(inv.id)}
                        disabled={submitting}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg transition-colors cursor-pointer"
                      >
                        Accept &amp; Join
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white border border-[#E7EAF0] rounded-2xl overflow-hidden">
          {/* Progress header */}
          <div className="px-6 py-5 border-b border-[#E7EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#635BFF]">STEP {step} OF 6</p>
              <h1 className="text-xl font-semibold text-[#182230] mt-0.5">
                {step === 1 && 'Personal Information'}
                {step === 2 && 'Tell us about your business'}
                {step === 3 && 'Regional & Tax Configuration'}
                {step === 4 && 'Business Scale'}
                {step === 5 && 'Primary Business Goals'}
                {step === 6 && 'Ready to launch your workspace'}
              </h1>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className={`h-1.5 w-7 rounded-full transition-colors ${
                    n <= step ? 'bg-[#635BFF]' : 'bg-[#E7EAF0]'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {step === 1 && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#182230] mb-1.5">Full Name</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Wanjiru Kamau"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg focus:outline-none focus:border-[#635BFF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#182230] mb-1.5">Email Address</label>
                    <input
                      type="email"
                      value={firebaseUser?.email || ''}
                      disabled
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg bg-[#F6F8FC] text-[#667085]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#182230] mb-1.5">
                    Phone Number (Optional — M-Pesa / WhatsApp)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+254 712 345 678"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg focus:outline-none focus:border-[#635BFF]"
                  />
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#182230] mb-1.5">Business Name *</label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Kilimani Artisans Ltd"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg focus:outline-none focus:border-[#635BFF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#182230] mb-1.5">Business Type</label>
                    <select
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg bg-white focus:outline-none focus:border-[#635BFF]"
                    >
                      {BUSINESS_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#182230] mb-1.5">Industry</label>
                    <input
                      type="text"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg focus:outline-none focus:border-[#635BFF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#182230] mb-1.5">City / Location</label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Nairobi, Kenya"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg focus:outline-none focus:border-[#635BFF]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#182230] mb-1.5">Street Address (Optional)</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. Ngong Road, Suite 4B"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg focus:outline-none focus:border-[#635BFF]"
                  />
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#182230] mb-1.5">Primary Currency</label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg bg-white focus:outline-none focus:border-[#635BFF]"
                    >
                      {Object.entries(CURRENCY_CONFIG).map(([code, cfg]) => (
                        <option key={code} value={code}>
                          {cfg.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#182230] mb-1.5">Timezone</label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg bg-white focus:outline-none focus:border-[#635BFF]"
                    >
                      <option value="Africa/Nairobi">Africa/Nairobi (EAT, UTC+3)</option>
                      <option value="Africa/Kampala">Africa/Kampala (EAT, UTC+3)</option>
                      <option value="Africa/Dar_es_Salaam">Africa/Dar es Salaam (EAT, UTC+3)</option>
                      <option value="Africa/Lagos">Africa/Lagos (WAT, UTC+1)</option>
                      <option value="Africa/Johannesburg">Africa/Johannesburg (SAST, UTC+2)</option>
                      <option value="UTC">UTC</option>
                    </select>
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-[#E7EAF0] bg-[#F6F8FC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-[#182230]">Enable VAT / Sales Tax Calculation</p>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Automatically calculate tax on POS sales (standard Kenya VAT is 16%).
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#182230] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={taxEnabled}
                        onChange={(e) => setTaxEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#635BFF]"
                      />
                      <span>Enabled</span>
                    </label>
                    {taxEnabled && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          value={taxRate}
                          onChange={(e) => setTaxRate(Number(e.target.value))}
                          className="w-20 px-2.5 py-1.5 text-sm border border-[#E7EAF0] rounded-lg bg-white tabular-nums"
                        />
                        <span className="text-xs text-[#667085]">%</span>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {step === 4 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#182230] mb-1.5">Team Size</label>
                  <select
                    value={employeeCountRange}
                    onChange={(e) => setEmployeeCountRange(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg bg-white"
                  >
                    <option value="1">Just me</option>
                    <option value="1-5">1 – 5 employees</option>
                    <option value="6-20">6 – 20 employees</option>
                    <option value="21+">21+ employees</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#182230] mb-1.5">Active SKUs / Products</label>
                  <select
                    value={productCountRange}
                    onChange={(e) => setProductCountRange(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg bg-white"
                  >
                    <option value="1-50">1 – 50 products</option>
                    <option value="51-250">51 – 250 products</option>
                    <option value="251-1000">251 – 1,000 products</option>
                    <option value="1000+">1,000+ products</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#182230] mb-1.5">Monthly Turnover</label>
                  <select
                    value={monthlySalesRange}
                    onChange={(e) => setMonthlySalesRange(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E7EAF0] rounded-lg bg-white"
                  >
                    <option value="Under KSh 100,000">Under 100,000</option>
                    <option value="KSh 100,000 – 500,000">100,000 – 500,000</option>
                    <option value="KSh 500,000 – 2M">500,000 – 2M</option>
                    <option value="Over KSh 2M">Over 2M</option>
                  </select>
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-2.5">
                <p className="text-xs text-[#667085]">
                  Select what matters most right now so BizPilot Intelligence prioritizes relevant insights.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {GOALS_LIST.map((goal) => {
                    const active = goals.includes(goal);
                    return (
                      <button
                        type="button"
                        key={goal}
                        onClick={() => toggleGoal(goal)}
                        className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left text-sm transition-colors cursor-pointer ${
                          active
                            ? 'border-[#635BFF] bg-[#EEF0FF] text-[#182230] font-medium'
                            : 'border-[#E7EAF0] bg-white text-[#667085] hover:border-[#98A2B3]'
                        }`}
                      >
                        <span>{goal}</span>
                        {active && <Check className="w-4 h-4 text-[#635BFF]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 6 && (
              <div className="space-y-5">
                <div className="p-5 rounded-xl bg-[#F6F8FC] border border-[#E7EAF0] flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#101828] text-white flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1 text-xs">
                    <div>
                      <span className="text-[#667085]">Business</span>
                      <p className="font-semibold text-[#182230] mt-0.5">{businessName || 'Not named'}</p>
                    </div>
                    <div>
                      <span className="text-[#667085]">Type</span>
                      <p className="font-semibold text-[#182230] mt-0.5">{businessType}</p>
                    </div>
                    <div>
                      <span className="text-[#667085]">Currency</span>
                      <p className="font-semibold text-[#182230] mt-0.5">{currency}</p>
                    </div>
                    <div>
                      <span className="text-[#667085]">Tax</span>
                      <p className="font-semibold text-[#182230] mt-0.5">
                        {taxEnabled ? `${taxRate}% VAT` : 'Disabled'}
                      </p>
                    </div>
                  </div>
                </div>

                <label className="flex items-start gap-3 p-4 rounded-xl border border-[#E7EAF0] hover:border-[#635BFF]/50 cursor-pointer transition-colors">
                  <input
                    type="checkbox"
                    checked={loadSampleData}
                    onChange={(e) => setLoadSampleData(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#635BFF]"
                  />
                  <div>
                    <p className="text-sm font-medium text-[#182230]">
                      Populate workspace with sample Kenyan retail store records (optional)
                    </p>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Adds 5 sample products, 2 suppliers, 2 customers, 7 sales, and 5 expenses in Firestore so you can explore dashboards and BizPilot Intelligence immediately. Leave unchecked to start with a clean empty ledger.
                    </p>
                  </div>
                </label>
              </div>
            )}
          </div>

          {/* Footer Controls */}
          <div className="px-6 py-4 bg-[#F6F8FC] border-t border-[#E7EAF0] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1 || submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] rounded-lg hover:bg-[#F6F8FC] disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2.5">
              {step >= 4 && step < 6 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => s + 1)}
                  className="px-3.5 py-2 text-xs font-medium text-[#667085] hover:text-[#182230] cursor-pointer"
                >
                  Skip optional
                </button>
              )}

              {step < 6 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 2 && !businessName.trim()) {
                      notify('warning', 'Business name required', 'Enter your business name to continue.');
                      return;
                    }
                    setStep((s) => s + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg transition-colors cursor-pointer"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleComplete}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#101828] hover:bg-[#16243A] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <span>{submitting ? 'Creating workspace...' : 'Launch BizPilot AI'}</span>
                  <Check className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
