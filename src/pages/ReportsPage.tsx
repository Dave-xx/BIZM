import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Printer,
  TrendingUp,
  Package,
  Users,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  computePeriodKpis,
  computeTopProducts,
  DateRangePreset,
  resolveDateWindow,
} from '../lib/analytics';
import {
  downloadCsv,
  downloadFinancialReportPdf,
  formatDateLocal,
  formatMoney,
  formatPaymentMethod,
} from '../lib/formatters';
import { EmptyState, StatusIndicator, useToast } from '../components/ui/Primitives';

type ReportTab = 'financial' | 'sales' | 'inventory' | 'customers' | 'employees';

const CHART_COLORS = ['#635BFF', '#12B8A6', '#4D9DE0', '#E9A23B', '#16A36A', '#667085'];

export function ReportsPage() {
  const { activeBusiness, permissions, sales, expenses, products, customers, inventoryMovements, members } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<ReportTab>('financial');
  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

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

  const periodSales = useMemo(
    () =>
      sales.filter((s) => {
        const d = s.saleDate.slice(0, 10);
        return s.status !== 'cancelled' && s.status !== 'refunded' && d >= dateWindow.start && d <= dateWindow.end;
      }),
    [sales, dateWindow]
  );

  const periodOperatingExpenses = useMemo(
    () =>
      expenses.filter((e) => {
        const d = e.expenseDate.slice(0, 10);
        return e.status !== 'voided' && !e.isInventoryPurchase && d >= dateWindow.start && d <= dateWindow.end;
      }),
    [expenses, dateWindow]
  );

  const expensesByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of periodOperatingExpenses) {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    }
    return Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount: Number(amount.toFixed(2)) }))
      .sort((a, b) => b.amount - a.amount);
  }, [periodOperatingExpenses]);

  const paymentMethodStats = useMemo(() => {
    const map = new Map<string, { method: string; label: string; count: number; billed: number; collected: number }>();
    for (const s of periodSales) {
      const key = s.paymentMethod;
      const cur = map.get(key) || {
        method: key,
        label: formatPaymentMethod(key),
        count: 0,
        billed: 0,
        collected: 0,
      };
      cur.count += 1;
      cur.billed += s.totalAmount;
      cur.collected += s.amountPaid;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.collected - a.collected);
  }, [periodSales]);

  const topProducts = useMemo(() => computeTopProducts(sales, dateWindow, 10), [sales, dateWindow]);

  const inventorySummary = useMemo(() => {
    const active = products.filter((p) => p.status === 'active');
    const totalUnits = active.reduce((acc, p) => acc + p.quantity, 0);
    const costValue = active.reduce((acc, p) => acc + p.quantity * p.purchasePrice, 0);
    const retailValue = active.reduce((acc, p) => acc + p.quantity * p.sellingPrice, 0);
    const lowOrOut = active
      .filter((p) => p.quantity <= p.minStockLevel)
      .sort((a, b) => a.quantity - b.quantity);
    return {
      activeCount: active.length,
      totalUnits,
      costValue,
      retailValue,
      potentialProfit: retailValue - costValue,
      lowOrOut,
    };
  }, [products]);

  const employeeStats = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; role: string; count: number; billed: number; collected: number }
    >();
    for (const m of members) {
      map.set(m.uid, {
        uid: m.uid,
        name: m.fullName,
        role: m.role,
        count: 0,
        billed: 0,
        collected: 0,
      });
    }
    for (const s of periodSales) {
      const cur = map.get(s.cashierUid) || {
        uid: s.cashierUid,
        name: s.cashierName || 'Staff Member',
        role: 'staff',
        count: 0,
        billed: 0,
        collected: 0,
      };
      cur.count += 1;
      cur.billed += s.totalAmount;
      cur.collected += s.amountPaid;
      map.set(s.cashierUid, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.billed - a.billed);
  }, [members, periodSales]);

  const plChartData = useMemo(
    () => [
      { name: 'Revenue', amount: Number(kpis.revenue.toFixed(2)), fill: '#635BFF' },
      { name: 'COGS', amount: Number(kpis.cogs.toFixed(2)), fill: '#4D9DE0' },
      { name: 'Gross Profit', amount: Number(kpis.grossProfit.toFixed(2)), fill: '#12B8A6' },
      { name: 'Op. Expenses', amount: Number(kpis.operatingExpenses.toFixed(2)), fill: '#E9A23B' },
      { name: 'Net Profit', amount: Number(kpis.netProfit.toFixed(2)), fill: kpis.netProfit >= 0 ? '#16A36A' : '#DC5353' },
    ],
    [kpis]
  );

  const handleDownloadPdf = () => {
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
      expensesByCategory,
    });
    notify('success', 'PDF downloaded', 'Financial P&L statement saved.');
  };

  const handleExportCsv = () => {
    if (tab === 'financial') {
      downloadCsv(
        `bizpilot_pl_${dateWindow.start}_${dateWindow.end}.csv`,
        ['Metric', 'Amount', 'Currency', 'Period'],
        [
          ['Total Billed Revenue', kpis.revenue.toFixed(2), currency, dateWindow.label],
          ['Cash Collected', kpis.cashCollected.toFixed(2), currency, dateWindow.label],
          ['Unpaid Receivables', kpis.unpaidReceivables.toFixed(2), currency, dateWindow.label],
          ['Cost of Goods Sold (COGS)', kpis.cogs.toFixed(2), currency, dateWindow.label],
          ['Gross Profit', kpis.grossProfit.toFixed(2), currency, dateWindow.label],
          ['Operating Expenses', kpis.operatingExpenses.toFixed(2), currency, dateWindow.label],
          ['Net Profit', kpis.netProfit.toFixed(2), currency, dateWindow.label],
          ['Net Profit Margin (%)', `${kpis.profitMargin.toFixed(1)}%`, '%', dateWindow.label],
          ['Inventory Purchases Outlay', kpis.inventoryPurchases.toFixed(2), currency, dateWindow.label],
        ]
      );
    } else if (tab === 'sales') {
      downloadCsv(
        `bizpilot_sales_analytics_${dateWindow.start}_${dateWindow.end}.csv`,
        ['Product', 'Units Sold', 'Revenue', 'Share (%)'],
        topProducts.map((tp) => [tp.productName, tp.unitsSold, tp.revenue.toFixed(2), tp.revenueSharePct])
      );
    } else if (tab === 'inventory') {
      downloadCsv(
        `bizpilot_inventory_valuation_${dateWindow.end}.csv`,
        ['SKU', 'Product', 'Category', 'Qty', 'Cost Price', 'Selling Price', 'Cost Valuation', 'Retail Valuation'],
        products
          .filter((p) => p.status === 'active')
          .map((p) => [
            p.sku,
            p.name,
            p.category,
            p.quantity,
            p.purchasePrice.toFixed(2),
            p.sellingPrice.toFixed(2),
            (p.quantity * p.purchasePrice).toFixed(2),
            (p.quantity * p.sellingPrice).toFixed(2),
          ])
      );
    } else if (tab === 'customers') {
      downloadCsv(
        `bizpilot_customer_analytics_${dateWindow.end}.csv`,
        ['Customer', 'Type', 'Transactions', 'Total Spent', 'Outstanding Balance'],
        customers.map((c) => [
          c.fullName,
          c.customerType,
          c.transactionCount,
          c.totalSpent.toFixed(2),
          c.outstandingBalance.toFixed(2),
        ])
      );
    } else {
      downloadCsv(
        `bizpilot_employee_performance_${dateWindow.start}_${dateWindow.end}.csv`,
        ['Staff Member', 'Role', 'Transactions', 'Total Billed', 'Cash Collected'],
        employeeStats.map((e) => [e.name, e.role, e.count, e.billed.toFixed(2), e.collected.toFixed(2)])
      );
    }
    notify('success', 'CSV exported', 'Report table exported to CSV.');
  };

  if (!permissions.canViewReports) {
    return (
      <EmptyState
        icon={<BarChart3 className="w-5 h-5" />}
        title="Reports restricted for your role"
        description="Contact your Business Owner or Manager if you need access to financial and operational analytics."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#182230]">Reports &amp; Analytics</h1>
          <p className="text-xs text-[#667085] mt-0.5">
            Auditable profit &amp; loss, sales performance, stock valuation, and staff productivity
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          {permissions.canViewFinancials && (
            <button
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export P&amp;L PDF</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs + Date Range */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E7EAF0] rounded-lg overflow-x-auto max-w-full">
          {(
            [
              ['financial', 'Financial (P&L)'],
              ['sales', 'Sales Analytics'],
              ['inventory', 'Inventory Valuation'],
              ['customers', 'Customer Insights'],
              ['employees', 'Staff Performance'],
            ] as Array<[ReportTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id ? 'bg-[#101828] text-white' : 'text-[#667085] hover:text-[#182230]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E7EAF0] rounded-lg overflow-x-auto">
            {(
              [
                ['today', 'Today'],
                ['7d', '7d'],
                ['30d', '30d'],
                ['90d', '90d'],
                ['year', 'Year'],
                ['custom', 'Custom'],
              ] as Array<[DateRangePreset, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setPreset(id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  preset === id ? 'bg-[#635BFF] text-white' : 'text-[#667085] hover:text-[#182230]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {preset === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2 py-1.5 bg-white border border-[#E7EAF0] rounded-lg"
              />
              <span className="text-[#667085]">–</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2 py-1.5 bg-white border border-[#E7EAF0] rounded-lg"
              />
            </div>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b border-[#E7EAF0] pb-4 mb-4">
        <h2 className="text-lg font-bold text-[#182230]">{activeBusiness?.name} — Business Report</h2>
        <p className="text-xs text-[#667085]">
          Period: {dateWindow.label} · Currency: {currency}
        </p>
      </div>

      {/* TAB 1: FINANCIAL P&L */}
      {tab === 'financial' && (
        !permissions.canViewFinancials ? (
          <EmptyState
            icon={<TrendingUp className="w-5 h-5" />}
            title="Financial statements require Owner, Manager, or Accountant access"
            description="Switch to Inventory Valuation or ask your business owner for financial reporting permissions."
          />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
                <p className="text-xs text-[#667085]">Billed Revenue</p>
                <p className="text-xl font-bold font-mono tabular-nums text-[#182230] mt-1">
                  {formatMoney(kpis.revenue, currency)}
                </p>
                <p className="text-[11px] text-[#667085] mt-1">
                  Cash collected: {formatMoney(kpis.cashCollected, currency)}
                </p>
              </div>
              <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
                <p className="text-xs text-[#667085]">Gross Profit (after COGS)</p>
                <p className="text-xl font-bold font-mono tabular-nums text-[#12B8A6] mt-1">
                  {formatMoney(kpis.grossProfit, currency)}
                </p>
                <p className="text-[11px] text-[#667085] mt-1">
                  COGS: {formatMoney(kpis.cogs, currency)}
                </p>
              </div>
              <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
                <p className="text-xs text-[#667085]">Operating Expenses</p>
                <p className="text-xl font-bold font-mono tabular-nums text-[#182230] mt-1">
                  {formatMoney(kpis.operatingExpenses, currency)}
                </p>
                <p className="text-[11px] text-[#667085] mt-1">
                  Excl. {formatMoney(kpis.inventoryPurchases, currency)} stock outlay
                </p>
              </div>
              <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
                <p className="text-xs text-[#667085]">Net Profit &amp; Margin</p>
                <p
                  className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                    kpis.netProfit >= 0 ? 'text-[#16A36A]' : 'text-[#DC5353]'
                  }`}
                >
                  {formatMoney(kpis.netProfit, currency)}
                </p>
                <p className="text-[11px] text-[#667085] mt-1">
                  Margin: {kpis.profitMargin.toFixed(1)}%
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Structured P&L Table */}
              <div className="lg:col-span-6 bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E7EAF0]">
                  <h2 className="text-sm font-semibold text-[#182230]">Profit &amp; Loss Statement</h2>
                  <p className="text-xs text-[#667085] mt-0.5">
                    {dateWindow.label} · Excludes cancelled/refunded sales &amp; voided expenses
                  </p>
                </div>
                <div className="divide-y divide-[#E7EAF0] text-xs">
                  <PlRow label="Total Billed Sales Revenue" value={formatMoney(kpis.revenue, currency)} bold />
                  <PlRow label="Less: Cost of Goods Sold (COGS)" value={`(${formatMoney(kpis.cogs, currency)})`} muted />
                  <PlRow label="Gross Profit" value={formatMoney(kpis.grossProfit, currency)} bold accent="text-[#12B8A6]" />
                  <PlRow label="Less: Operating Overhead Expenses" value={`(${formatMoney(kpis.operatingExpenses, currency)})`} muted />
                  {expensesByCategory.map((cat) => (
                    <div key={cat.category} className="px-5 py-2.5 pl-9 flex items-center justify-between text-[#667085] bg-[#F6F8FC]/50">
                      <span>{cat.category}</span>
                      <span className="font-mono tabular-nums">{formatMoney(cat.amount, currency)}</span>
                    </div>
                  ))}
                  <PlRow
                    label="Net Profit"
                    value={formatMoney(kpis.netProfit, currency)}
                    bold
                    accent={kpis.netProfit >= 0 ? 'text-[#16A36A]' : 'text-[#DC5353]'}
                  />
                  <div className="px-5 py-3 bg-[#F6F8FC] space-y-1.5">
                    <div className="flex items-center justify-between text-[#667085]">
                      <span>Actual Cash Collected in Period</span>
                      <span className="font-mono tabular-nums font-medium text-[#182230]">
                        {formatMoney(kpis.cashCollected, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#667085]">
                      <span>Unpaid Customer Receivables</span>
                      <span className="font-mono tabular-nums font-medium text-[#B57514]">
                        {formatMoney(kpis.unpaidReceivables, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#667085]">
                      <span>Stock Procurement Outlay (Asset Purchase)</span>
                      <span className="font-mono tabular-nums font-medium text-[#182230]">
                        {formatMoney(kpis.inventoryPurchases, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* P&L Waterfall Chart */}
              <div className="lg:col-span-6 bg-white border border-[#E7EAF0] rounded-xl p-5 flex flex-col">
                <h2 className="text-sm font-semibold text-[#182230]">Financial Composition</h2>
                <p className="text-xs text-[#667085] mb-4">Revenue, cost structure, and net profit ({dateWindow.label})</p>
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={plChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7EAF0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#667085' }}
                        axisLine={false}
                        tickLine={false}
                        width={60}
                        tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                      />
                      <Tooltip
                        formatter={(value: unknown) => [formatMoney(Number(value), currency), 'Amount']}
                        contentStyle={{ borderRadius: '10px', border: '1px solid #E7EAF0', fontSize: '12px' }}
                      />
                      <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={48}>
                        {plChartData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {/* TAB 2: SALES ANALYTICS */}
      {tab === 'sales' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white border border-[#E7EAF0] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[#182230]">Collections by Payment Method</h2>
            <p className="text-xs text-[#667085] mb-4">Actual cash/M-Pesa/bank amounts settled during {dateWindow.label}</p>
            {paymentMethodStats.length === 0 ? (
              <p className="text-xs text-[#667085] py-12 text-center">No sales recorded in this date range.</p>
            ) : (
              <>
                <div className="h-[230px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={paymentMethodStats} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7EAF0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#667085' }}
                        axisLine={false}
                        tickLine={false}
                        width={56}
                        tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                      />
                      <Tooltip
                        formatter={(value: unknown) => [formatMoney(Number(value), currency), 'Collected']}
                        contentStyle={{ borderRadius: '10px', border: '1px solid #E7EAF0', fontSize: '12px' }}
                      />
                      <Bar dataKey="collected" radius={[6, 6, 0, 0]} maxBarSize={48}>
                        {paymentMethodStats.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-4 divide-y divide-[#E7EAF0] border-t border-[#E7EAF0] text-xs">
                  {paymentMethodStats.map((pm) => (
                    <div key={pm.method} className="py-2.5 flex items-center justify-between">
                      <span className="font-medium text-[#182230]">
                        {pm.label} <span className="text-[#667085] font-normal">({pm.count} sales)</span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#182230]">
                        {formatMoney(pm.collected, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7EAF0]">
              <h2 className="text-sm font-semibold text-[#182230]">Top-Performing Products</h2>
              <p className="text-xs text-[#667085] mt-0.5">Ranked by billed revenue in {dateWindow.label}</p>
            </div>
            {topProducts.length === 0 ? (
              <p className="text-xs text-[#667085] py-12 text-center">No product sales in this period.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Product</th>
                    <th className="py-2.5 px-3 font-medium text-right">Units</th>
                    <th className="py-2.5 px-3 font-medium text-right">Share</th>
                    <th className="py-2.5 px-4 font-medium text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7EAF0]">
                  {topProducts.map((tp) => (
                    <tr key={tp.productId} className="hover:bg-[#F6F8FC]/60">
                      <td className="py-3 px-4 font-medium text-[#182230]">{tp.productName}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#667085]">{tp.unitsSold}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#667085]">{tp.revenueSharePct}%</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#182230]">
                        {formatMoney(tp.revenue, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: INVENTORY VALUATION */}
      {tab === 'inventory' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
              <p className="text-xs text-[#667085]">Active SKUs &amp; Units</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#182230] mt-1">
                {inventorySummary.activeCount} <span className="text-xs font-normal text-[#667085]">({inventorySummary.totalUnits} units)</span>
              </p>
            </div>
            <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
              <p className="text-xs text-[#667085]">Stock Cost Value</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#182230] mt-1">
                {formatMoney(inventorySummary.costValue, currency)}
              </p>
            </div>
            <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
              <p className="text-xs text-[#667085]">Potential Retail Value</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#635BFF] mt-1">
                {formatMoney(inventorySummary.retailValue, currency)}
              </p>
            </div>
            <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
              <p className="text-xs text-[#667085]">Unrealized Margin</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#16A36A] mt-1">
                {formatMoney(inventorySummary.potentialProfit, currency)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E7EAF0]">
                <h2 className="text-sm font-semibold text-[#182230]">Reorder &amp; Stockout Watchlist</h2>
              </div>
              {inventorySummary.lowOrOut.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#667085]">
                  <Package className="w-5 h-5 text-[#16A36A] mx-auto mb-2" />
                  All active products are stocked above reorder thresholds.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Product</th>
                      <th className="py-2.5 px-3 font-medium text-right">Stock</th>
                      <th className="py-2.5 px-3 font-medium text-right">Min</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7EAF0]">
                    {inventorySummary.lowOrOut.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-medium text-[#182230]">{p.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#667085]">{p.minStockLevel}</td>
                        <td className="py-2.5 px-4">
                          <StatusIndicator
                            tone={p.quantity === 0 ? 'error' : 'warning'}
                            label={p.quantity === 0 ? 'Out of stock' : 'Low stock'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="lg:col-span-6 bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E7EAF0]">
                <h2 className="text-sm font-semibold text-[#182230]">Recent Stock Movements</h2>
              </div>
              {inventoryMovements.length === 0 ? (
                <p className="text-xs text-[#667085] py-10 text-center">No inventory movements logged yet.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Product</th>
                      <th className="py-2.5 px-3 font-medium">Type</th>
                      <th className="py-2.5 px-3 font-medium text-right">Delta</th>
                      <th className="py-2.5 px-4 font-medium text-right">New Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7EAF0]">
                    {inventoryMovements.slice(0, 12).map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 px-4 font-medium text-[#182230] truncate max-w-[160px]">{m.productName}</td>
                        <td className="py-2.5 px-3 capitalize text-[#667085]">{m.type}</td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                            m.quantityDelta >= 0 ? 'text-[#16A36A]' : 'text-[#DC5353]'
                          }`}
                        >
                          {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{m.newQty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CUSTOMER ANALYTICS */}
      {tab === 'customers' && (
        <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E7EAF0] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#182230]">Customer Lifetime Spend &amp; Balances</h2>
              <p className="text-xs text-[#667085] mt-0.5">
                {customers.length} customers · Returning rate: {kpis.returningCustomerRate}%
              </p>
            </div>
          </div>
          {customers.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#667085]">
              <Users className="w-5 h-5 mx-auto mb-2 text-[#667085]" />
              No customer records yet.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                <tr>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-3 font-medium">Segment</th>
                  <th className="py-3 px-3 font-medium text-right">Orders</th>
                  <th className="py-3 px-3 font-medium text-right">Total Spent</th>
                  <th className="py-3 px-3 font-medium text-right">Balance Due</th>
                  <th className="py-3 px-4 font-medium">Last Purchase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EAF0]">
                {[...customers]
                  .sort((a, b) => b.totalSpent - a.totalSpent)
                  .map((c) => (
                    <tr key={c.id} className="hover:bg-[#F6F8FC]/60">
                      <td className="py-3 px-4 font-medium text-[#182230]">{c.fullName}</td>
                      <td className="py-3 px-3 capitalize text-[#667085]">{c.customerType.replace('_', ' ')}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{c.transactionCount}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#182230]">
                        {formatMoney(c.totalSpent, currency)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                          c.outstandingBalance > 0 ? 'text-[#B57514]' : 'text-[#667085]'
                        }`}
                      >
                        {formatMoney(c.outstandingBalance, currency)}
                      </td>
                      <td className="py-3 px-4 text-[#667085]">
                        {c.lastPurchaseAt ? formatDateLocal(c.lastPurchaseAt, timezone) : '—'}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 5: EMPLOYEE PERFORMANCE */}
      {tab === 'employees' && (
        <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E7EAF0]">
            <h2 className="text-sm font-semibold text-[#182230]">Staff Sales Activity ({dateWindow.label})</h2>
            <p className="text-xs text-[#667085] mt-0.5">Attributed by cashier account on each completed transaction</p>
          </div>
          {employeeStats.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#667085]">
              <UserCheck className="w-5 h-5 mx-auto mb-2 text-[#667085]" />
              No staff activity found for this period.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                <tr>
                  <th className="py-3 px-4 font-medium">Team Member</th>
                  <th className="py-3 px-3 font-medium">Role</th>
                  <th className="py-3 px-3 font-medium text-right">Sales Count</th>
                  <th className="py-3 px-3 font-medium text-right">Total Billed</th>
                  <th className="py-3 px-4 font-medium text-right">Cash Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EAF0]">
                {employeeStats.map((emp) => (
                  <tr key={emp.uid} className="hover:bg-[#F6F8FC]/60">
                    <td className="py-3 px-4 font-medium text-[#182230]">{emp.name}</td>
                    <td className="py-3 px-3 capitalize text-[#667085]">{emp.role.replace('_', ' ')}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{emp.count}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#182230]">
                      {formatMoney(emp.billed, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#16A36A]">
                      {formatMoney(emp.collected, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

function PlRow({
  label,
  value,
  bold,
  muted,
  accent,
}: {
  label: string;
  value: string;
  bold?: boolean;
  muted?: boolean;
  accent?: string;
}) {
  return (
    <div className="px-5 py-3 flex items-center justify-between">
      <span className={`${bold ? 'font-semibold text-[#182230]' : muted ? 'text-[#667085]' : 'text-[#182230]'}`}>
        {label}
      </span>
      <span className={`font-mono tabular-nums ${bold ? 'font-semibold' : ''} ${accent || 'text-[#182230]'}`}>
        {value}
      </span>
    </div>
  );
}
