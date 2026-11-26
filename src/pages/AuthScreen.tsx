import React, { useState } from 'react';
import { ShieldCheck, BarChart3, Sparkles, Layers, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function AuthScreen() {
  const { signInWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Narrative & Auth Column */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white border-r border-[#E7EAF0]">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#101828] flex items-center justify-center text-white font-bold text-base">
              BP
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-[#101828]">BizPilot AI</span>
            </div>
          </div>

          <div className="mt-12 max-w-md">
            <p className="text-xs font-semibold tracking-wide text-[#635BFF]">
              YOUR BUSINESS. UNDER CONTROL.
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#182230] leading-[1.15] [text-wrap:balance]">
              Run sales, inventory, and cashflow from one intelligent ledger.
            </h1>
            <p className="mt-4 text-sm text-[#667085] leading-relaxed">
              Built for Kenyan and African SMEs—track M-Pesa &amp; cash sales, guard stock levels automatically, separate inventory purchases from operating expenses, and ask BizPilot Intelligence for live financial answers.
            </p>

            <div className="mt-8 space-y-3">
              {error && (
                <div className="p-3 rounded-xl bg-[#FDECEC] border border-[#DC5353]/25 text-xs text-[#DC5353]">
                  {error}
                </div>
              )}

              <button
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 px-5 py-3.5 bg-[#101828] hover:bg-[#16243A] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                  />
                </svg>
                <span>{loading ? 'Connecting workspace...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4 ml-auto opacity-75" />
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-8 border-t border-[#E7EAF0]">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#182230]">
                  <BarChart3 className="w-3.5 h-3.5 text-[#12B8A6]" />
                  <span>Live P&amp;L</span>
                </div>
                <p className="text-xs text-[#667085] mt-1">Real-time margins &amp; cash vs billed revenue.</p>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#182230]">
                  <Layers className="w-3.5 h-3.5 text-[#635BFF]" />
                  <span>Stock Audit</span>
                </div>
                <p className="text-xs text-[#667085] mt-1">Atomic stock deductions &amp; reorder alerts.</p>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#182230]">
                  <Sparkles className="w-3.5 h-3.5 text-[#635BFF]" />
                  <span>AI Analyst</span>
                </div>
                <p className="text-xs text-[#667085] mt-1">Tool-grounded business answers &amp; advice.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex items-center gap-2 text-xs text-[#667085]">
          <ShieldCheck className="w-4 h-4 text-[#16A36A] shrink-0" />
          <span>Protected by tenant-isolated security rules &amp; Kenya Data Protection Act safeguards.</span>
        </div>
      </div>

      {/* Right Visual Column */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#101828] overflow-hidden">
        <img
          src="/src/assets/images/bizpilot_auth_backdrop_1795716024920.jpg"
          alt="Modern Nairobi retail store counter and inventory workspace"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#101828] via-[#101828]/35 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10 text-white">
          <p className="text-xs font-medium text-[#12B8A6]">BUILT FOR KENYAN &amp; GLOBAL SMES</p>
          <p className="mt-2 text-2xl font-semibold leading-snug max-w-lg">
            Every sale, stock movement, and expense reconciled automatically in KSh or your local currency.
          </p>
          <p className="mt-3 text-xs text-white/75">
            Retail Shops · Restaurants · Salons · Boutiques · Wholesalers · Service Businesses
          </p>
        </div>
      </div>
    </div>
  );
}
