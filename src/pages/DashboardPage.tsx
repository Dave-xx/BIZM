import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  LineChart,
  Line,
} from 'recharts';
import {
  Plus,
  Download,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Sparkles,
  ArrowUpRight,
  Package,
  Database,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AppRoute } from '../types/bizpilot';
import {
  buildTimeSeries,
  computePeriodKpis,
  computeTopProducts,
  DateRangePreset,
  generateDataDrivenInsights,
  resolveDateWindow,
} from '../lib/analytics';
import { formatDateLocal, formatMoney, formatPaymentMethod, getGreeting, downloadFinancialReportPdf } from '../lib/formatters';
import { seedSampleKenyanShopData } from '../lib/firestoreService';
import { StatusIndicator, useToast } from '../components/ui/Primitives';

export function DashboardPage({
  onNavigate,
  onOpenNewSale,
  onOpenNewExpense,
}: {
  onNavigate: (r: AppRoute) => void;
  onOpenNewSale: () => void;
  onOpenNewExpense: () => void;
}) {
  const { firebaseUser, activeBusiness, permissions, products, sales, expenses, customers, workspaceLoading } = useAuth();
  const { notify } = useToast();

  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [seeding, setSeeding] = useState(false);

  const currency = activeBusiness?.currency || 'KES';
  const timezone = activeBusiness?.timezone || 'Africa/Nairobi';

  const dateWindow = useMemo(
    () => resolveDateWindow(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const kpis = useMemo(
    () => computePeriodKpis(sales, expenses, customers, dateWindow),
    [sales, expenses, customers, dateWindow]
  );

  const timeSeries = useMemo(
    () => buildTimeSeries(sales, expenses, dateWindow),
    [sales, expenses, dateWindow]
  );

  const topProducts = useMemo(
    () => computeTopProducts(sales, dateWindow, 5),
    [sales, dateWindow]
  );

  const insights = useMemo(
    () => generateDataDrivenInsights(kpis, products, topProducts, dateWindow.label),
    [kpis, products, topProducts, dateWindow.label]
  );

  const lowStockProducts = useMemo(
    () =>
      products
        .filter((p) => p.status === 'active' && p.quantity <= p.minStockLevel)
        .sort((a, b) => a.quantity - b.quantity)
        .slice(0, 6),
    [products]
  );

  const recentSales = useMemo(() => sales.slice(0, 6), [sales]);

  const handleExportSummary = () => {
    if (!activeBusiness) return;
    downloadFinancialReportPdf({
      business: activeBusiness,
      periodLabel: dateWindow.label,
      revenue: kpis.revenue,
      cashCollected: kpis.cashCollected,
      cogs: kpis.cogs,
      grossProfit: kpis.grossProfit,
      operatingExpenses: kpis.operatingExpenses,
      inventoryPurchases: kpis.inventoryPurchases,
      netProfit: kpis.netProfit,
      profitMargin: kpis.profitMargin,
      expensesByCategory: [],
    });
    notify('success', 'Report exported', 'Financial summary PDF downloaded.');
  };

  const handleLoadSampleData = async () => {
    if (!activeBusiness || !firebaseUser) return;
    setSeeding(true);
    try {
      await seedSampleKenyanShopData(
        activeBusiness.id,
        activeBusiness.memberUids,
        firebaseUser.uid,
        firebaseUser.displayName || 'Owner'
      );
      notify('success', 'Sample store data loaded', 'Explore live sales, stock alerts, and BizPilot Intelligence.');
    } catch (err: unknown) {
      notify('error', 'Failed to load sample data', err instanceof Error ? err.message : 'Error');
    } finally {
      setSeeding(false);
    }
  };

  const firstName = (firebaseUser?.displayName || 'there').split(' ')[0];
  const isWorkspaceEmpty = products.length === 0 && sales.length === 0 && expenses.length === 0;

  if (workspaceLoading) {
    return (
      <div className="space-y-6">
        <div className="h-16 bg-white border border-[#E7EAF0] rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 bg-white border border-[#E7EAF0] rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#182230]">
            {getGreeting(timezone)}, {firstName}
          </h1>
          <p className="text-sm text-[#667085] mt-0.5">
            Here&rsquo;s what&rsquo;s happening with your business today.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {permissions.canViewFinancials && (
            <button
              onClick={handleExportSummary}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export report</span>
            </button>
          )}
          {permissions.canManageExpenses && (
            <button
              onClick={onOpenNewExpense}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Expense</span>
            </button>
          )}
          {permissions.canManageSales && (
            <button
              onClick={onOpenNewSale}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Sale</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty Workspace Quick-Start Strip (Only shown when brand new & empty) */}
      {isWorkspaceEmpty && (
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EEF0FF] text-[#635BFF] flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#182230]">Your workspace ledger is clean and ready</h2>
              <p className="text-xs text-[#667085] mt-0.5">
                Start by adding your first product in Inventory, recording a sale, or loading sample Kenyan retail store data to test analytics immediately.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => onNavigate('inventory')}
              className="px-3.5 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg whitespace-nowrap cursor-pointer"
            >
              Add First Product
            </button>
            <button
              onClick={handleLoadSampleData}
              disabled={seeding}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#101828] hover:bg-[#16243A] rounded-lg whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              {seeding ? 'Loading sample...' : 'Load Sample Store Data'}
            </button>
          </div>
        </div>
      )}

      {/* Date Range Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E7EAF0] rounded-lg overflow-x-auto max-w-full">
          {(
            [
              ['today', 'Today'],
              ['7d', 'Last 7 days'],
              ['30d', 'Last 30 days'],
              ['90d', 'Last 90 days'],
              ['year', 'This year'],
              ['custom', 'Custom'],
            ] as Array<[DateRangePreset, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setPreset(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                preset === id
                  ? 'bg-[#101828] text-white'
                  : 'text-[#667085] hover:text-[#182230]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-[#E7EAF0] rounded-lg"
            />
            <span className="text-[#667085]">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-[#E7EAF0] rounded-lg"
            />
          </div>
        )}

        <span className="text-xs text-[#667085]">
          Period: <strong className="font-medium text-[#182230]">{dateWindow.label}</strong>
        </span>
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Total Revenue"
          value={formatMoney(kpis.revenue, currency)}
          changePct={kpis.revenueChangePct}
          subtitle={`Cash collected: ${formatMoney(kpis.cashCollected, currency)}`}
          sparkData={timeSeries}
          sparkKey="revenue"
          strokeColor="#12B8A6"
          positiveIsGood
        />
        <KpiCard
          title="Total Expenses"
          value={permissions.canViewFinancials ? formatMoney(kpis.operatingExpenses, currency) : 'Restricted'}
          changePct={permissions.canViewFinancials ? kpis.expenseChangePct : null}
          subtitle={
            permissions.canViewFinancials
              ? `Stock outlays: ${formatMoney(kpis.inventoryPurchases, currency)}`
              : 'Requires Accountant / Owner role'
          }
          sparkData={timeSeries}
          sparkKey="expenses"
          strokeColor="#4D9DE0"
          positiveIsGood={false}
        />
        <KpiCard
          title="Net Profit"
          value={permissions.canViewFinancials ? formatMoney(kpis.netProfit, currency) : 'Restricted'}
          changePct={permissions.canViewFinancials ? kpis.profitChangePct : null}
          subtitle={
            permissions.canViewFinancials
              ? `Gross profit: ${formatMoney(kpis.grossProfit, currency)}`
              : 'Requires Accountant / Owner role'
          }
          sparkData={timeSeries}
          sparkKey="profit"
          strokeColor={kpis.netProfit >= 0 ? '#16A36A' : '#DC5353'}
          positiveIsGood
        />
        <KpiCard
          title="Profit Margin"
          value={permissions.canViewFinancials ? `${kpis.profitMargin.toFixed(1)}%` : 'Restricted'}
          changePct={permissions.canViewFinancials ? kpis.marginDeltaPts : null}
          changeSuffix=" pts"
          subtitle={
            permissions.canViewFinancials
              ? `COGS: ${formatMoney(kpis.cogs, currency)}`
              : 'Requires Accountant / Owner role'
          }
          sparkData={timeSeries}
          sparkKey="profit"
          strokeColor="#635BFF"
          positiveIsGood
        />
      </div>

      {/* Main Analytics Split: Revenue/Expenses/Profit Chart + AI Insights */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 bg-white border border-[#E7EAF0] rounded-xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#182230]">Sales &amp; Profitability Trend</h2>
              <p className="text-xs text-[#667085]">Revenue, operating expenses, and net profit over time</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#667085]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#635BFF]" />
                Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#12B8A6]" />
                Profit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#E9A23B]" />
                Expenses
              </span>
            </div>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeSeries} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#635BFF" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#635BFF" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#12B8A6" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#12B8A6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7EAF0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#667085' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#667085' }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                  tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E7EAF0',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(16,24,40,0.08)',
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    formatMoney(Number(value), currency),
                    String(name).charAt(0).toUpperCase() + String(name).slice(1),
                  ]}
                />
                <Area type="monotone" dataKey="revenue" stroke="#635BFF" strokeWidth={2} fill="url(#revGrad)" />
                {permissions.canViewFinancials && (
                  <>
                    <Area type="monotone" dataKey="profit" stroke="#12B8A6" strokeWidth={2} fill="url(#profGrad)" />
                    <Area type="monotone" dataKey="expenses" stroke="#E9A23B" strokeWidth={1.75} fill="none" />
                  </>
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* AI Business Insights */}
        <div className="xl:col-span-4 bg-white border border-[#E7EAF0] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#EEF0FF] text-[#635BFF] flex items-center justify-center">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <h2 className="text-base font-semibold text-[#182230]">AI Business Insights</h2>
              </div>
              <button
                onClick={() => onNavigate('assistant')}
                className="text-xs font-medium text-[#635BFF] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Ask Assistant</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-3">
              {insights.map((ins) => {
                const bg =
                  ins.type === 'positive'
                    ? 'bg-[#E7F8F5] border-[#12B8A6]/25'
                    : ins.type === 'warning'
                    ? 'bg-[#FFF6E5] border-[#E9A23B]/30'
                    : ins.type === 'critical'
                    ? 'bg-[#FDECEC] border-[#DC5353]/25'
                    : 'bg-[#F6F8FC] border-[#E7EAF0]';
                return (
                  <div key={ins.id} className={`p-3 rounded-lg border ${bg}`}>
                    <p className="text-xs font-semibold text-[#182230]">{ins.title}</p>
                    <p className="text-xs text-[#667085] mt-0.5 leading-relaxed">{ins.description}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            onClick={() => onNavigate('assistant')}
            className="mt-4 w-full py-2.5 px-4 rounded-lg bg-[#101828] hover:bg-[#16243A] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Open BizPilot Intelligence
          </button>
        </div>
      </div>

      {/* Business Performance Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-white border border-[#E7EAF0] rounded-xl p-4 sm:p-5">
        <div>
          <p className="text-xs text-[#667085]">Sales Growth</p>
          <p className="text-lg font-semibold text-[#182230] mt-0.5 tabular-nums font-mono">
            {kpis.salesGrowthPct === null ? '—' : `${kpis.salesGrowthPct > 0 ? '+' : ''}${kpis.salesGrowthPct}%`}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#667085]">Average Order Value</p>
          <p className="text-lg font-semibold text-[#182230] mt-0.5 tabular-nums font-mono">
            {formatMoney(kpis.averageOrderValue, currency)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#667085]">Total Transactions</p>
          <p className="text-lg font-semibold text-[#182230] mt-0.5 tabular-nums font-mono">
            {kpis.transactionCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#667085]">Returning Customers</p>
          <p className="text-lg font-semibold text-[#182230] mt-0.5 tabular-nums font-mono">
            {kpis.returningCustomerRate}%
          </p>
        </div>
      </div>

      {/* Bottom Operational Grid: Recent Transactions, Top Products, Inventory Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Transactions */}
        <div className="lg:col-span-6 bg-white border border-[#E7EAF0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E7EAF0] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#182230]">Recent Transactions</h2>
            <button
              onClick={() => onNavigate('sales')}
              className="text-xs font-medium text-[#635BFF] hover:underline cursor-pointer"
            >
              View all sales
            </button>
          </div>
          {recentSales.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#667085]">
              No transactions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Receipt</th>
                    <th className="py-2.5 px-3 font-medium">Customer</th>
                    <th className="py-2.5 px-3 font-medium">Method</th>
                    <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7EAF0]">
                  {recentSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-[#F6F8FC]/60">
                      <td className="py-2.5 px-4 font-mono font-medium text-[#182230] whitespace-nowrap">
                        {sale.receiptNumber}
                        <span className="block text-[11px] font-sans text-[#98A2B3]">
                          {formatDateLocal(sale.saleDate, timezone)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[#182230] truncate max-w-[130px]">{sale.customerName}</td>
                      <td className="py-2.5 px-3 text-[#667085] whitespace-nowrap">
                        {formatPaymentMethod(sale.paymentMethod)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[#182230] whitespace-nowrap">
                        {formatMoney(sale.totalAmount, currency)}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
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
          )}
        </div>

        {/* Top-Selling Products */}
        <div className="lg:col-span-3 bg-white border border-[#E7EAF0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E7EAF0] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#182230]">Top-Selling Products</h2>
            <button
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-[#635BFF] hover:underline cursor-pointer"
            >
              Details
            </button>
          </div>
          {topProducts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#667085]">No product sales in this period.</div>
          ) : (
            <div className="divide-y divide-[#E7EAF0]">
              {topProducts.map((tp) => (
                <div key={tp.productId} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#182230] truncate">{tp.productName}</p>
                    <p className="text-[11px] text-[#667085] mt-0.5 tabular-nums">
                      {tp.unitsSold} units · {tp.revenueSharePct}% of sales
                    </p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#182230] tabular-nums whitespace-nowrap">
                    {formatMoney(tp.revenue, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Inventory Alerts */}
        <div className="lg:col-span-3 bg-white border border-[#E7EAF0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E7EAF0] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#182230]">Inventory Alerts</h2>
            <button
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-[#635BFF] hover:underline cursor-pointer"
            >
              Restock
            </button>
          </div>
          {lowStockProducts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#667085] flex flex-col items-center gap-2">
              <Package className="w-5 h-5 text-[#16A36A]" />
              <span>All active products are above reorder levels.</span>
            </div>
          ) : (
            <div className="divide-y divide-[#E7EAF0]">
              {lowStockProducts.map((p) => (
                <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#182230] truncate">{p.name}</p>
                    <p className="text-[11px] text-[#667085] mt-0.5 tabular-nums">
                      Stock: {p.quantity} · Reorder: {p.minStockLevel}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap ${
                      p.quantity === 0 ? 'text-[#DC5353]' : 'text-[#B57514]'
                    }`}
                  >
                    <AlertTriangle className="w-3 h-3" />
                    {p.quantity === 0 ? 'Out of stock' : 'Low stock'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  changePct,
  changeSuffix = '%',
  subtitle,
  sparkData,
  sparkKey,
  strokeColor,
  positiveIsGood,
}: {
  title: string;
  value: string;
  changePct: number | null;
  changeSuffix?: string;
  subtitle: string;
  sparkData: Array<{ label: string; revenue: number; expenses: number; profit: number }>;
  sparkKey: 'revenue' | 'expenses' | 'profit';
  strokeColor: string;
  positiveIsGood: boolean;
}) {
  const isPositive = changePct !== null && changePct >= 0;
  const isFavorable = changePct === null ? true : positiveIsGood ? isPositive : !isPositive;

  return (
    <div className="bg-white border border-[#E7EAF0] rounded-xl p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-[#667085]">{title}</p>
        {changePct !== null && (
          <span
            className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${
              isFavorable ? 'text-[#16A36A]' : 'text-[#DC5353]'
            }`}
          >
            {isPositive ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
            {changePct > 0 ? '+' : ''}
            {changePct}
            {changeSuffix}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xl font-bold text-[#182230] tracking-tight tabular-nums font-mono truncate">
            {value}
          </p>
          <p className="text-[11px] text-[#667085] mt-1 truncate">{subtitle}</p>
        </div>

        <div className="w-20 h-10 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={sparkData.slice(-12)}>
              <Line
                type="monotone"
                dataKey={sparkKey}
                stroke={strokeColor}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
