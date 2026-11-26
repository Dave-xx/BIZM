import type { Customer, Expense, Product, Sale } from '../types/bizpilot';

export type DateRangePreset = 'today' | '7d' | '30d' | '90d' | 'year' | 'custom';

export interface DateWindow {
  start: string;
  end: string;
  prevStart: string;
  prevEnd: string;
  label: string;
}

export function resolveDateWindow(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): DateWindow {
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const today = fmt(now);

  if (preset === 'custom' && customStart && customEnd) {
    const startMs = new Date(`${customStart}T00:00:00Z`).getTime();
    const endMs = new Date(`${customEnd}T00:00:00Z`).getTime();
    const diffDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    const prevEndDate = new Date(startMs - 86400000);
    const prevStartDate = new Date(startMs - diffDays * 86400000);
    return {
      start: customStart,
      end: customEnd,
      prevStart: fmt(prevStartDate),
      prevEnd: fmt(prevEndDate),
      label: `${customStart} – ${customEnd}`,
    };
  }

  let days = 29;
  let label = 'Last 30 days';
  if (preset === 'today') {
    days = 0;
    label = 'Today';
  } else if (preset === '7d') {
    days = 6;
    label = 'Last 7 days';
  } else if (preset === '90d') {
    days = 89;
    label = 'Last 90 days';
  } else if (preset === 'year') {
    const jan1 = new Date(now.getFullYear(), 0, 1);
    days = Math.max(0, Math.floor((now.getTime() - jan1.getTime()) / 86400000));
    label = 'This year';
  }

  const startDate = new Date(now);
  startDate.setDate(startDate.getDate() - days);
  const prevEndDate = new Date(startDate);
  prevEndDate.setDate(prevEndDate.getDate() - 1);
  const prevStartDate = new Date(prevEndDate);
  prevStartDate.setDate(prevStartDate.getDate() - days);

  return {
    start: fmt(startDate),
    end: today,
    prevStart: fmt(prevStartDate),
    prevEnd: fmt(prevEndDate),
    label,
  };
}

export interface PeriodKpis {
  revenue: number;
  prevRevenue: number;
  revenueChangePct: number | null;
  cashCollected: number;
  unpaidReceivables: number;
  cogs: number;
  grossProfit: number;
  operatingExpenses: number;
  prevOperatingExpenses: number;
  expenseChangePct: number | null;
  inventoryPurchases: number;
  netProfit: number;
  prevNetProfit: number;
  profitChangePct: number | null;
  profitMargin: number;
  prevProfitMargin: number;
  marginDeltaPts: number;
  transactionCount: number;
  averageOrderValue: number;
  returningCustomerRate: number;
  salesGrowthPct: number | null;
}

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }
  return Number((((current - previous) / Math.abs(previous)) * 100).toFixed(1));
}

export function computePeriodKpis(
  sales: Sale[],
  expenses: Expense[],
  customers: Customer[],
  window: DateWindow
): PeriodKpis {
  const validSales = sales.filter((s) => s.status !== 'cancelled' && s.status !== 'refunded');
  const curSales = validSales.filter((s) => {
    const d = s.saleDate.slice(0, 10);
    return d >= window.start && d <= window.end;
  });
  const prevSales = validSales.filter((s) => {
    const d = s.saleDate.slice(0, 10);
    return d >= window.prevStart && d <= window.prevEnd;
  });

  const activeExpenses = expenses.filter((e) => e.status !== 'voided');
  const curExpenses = activeExpenses.filter((e) => {
    const d = e.expenseDate.slice(0, 10);
    return d >= window.start && d <= window.end;
  });
  const prevExpenses = activeExpenses.filter((e) => {
    const d = e.expenseDate.slice(0, 10);
    return d >= window.prevStart && d <= window.prevEnd;
  });

  const revenue = curSales.reduce((acc, s) => acc + s.totalAmount, 0);
  const prevRevenue = prevSales.reduce((acc, s) => acc + s.totalAmount, 0);
  const cashCollected = curSales.reduce((acc, s) => acc + s.amountPaid, 0);
  const unpaidReceivables = curSales.reduce((acc, s) => acc + s.balanceDue, 0);
  const cogs = curSales.reduce((acc, s) => acc + (s.cogsTotal || 0), 0);
  const prevCogs = prevSales.reduce((acc, s) => acc + (s.cogsTotal || 0), 0);

  const operatingExpenses = curExpenses
    .filter((e) => !e.isInventoryPurchase)
    .reduce((acc, e) => acc + e.amount, 0);
  const prevOperatingExpenses = prevExpenses
    .filter((e) => !e.isInventoryPurchase)
    .reduce((acc, e) => acc + e.amount, 0);
  const inventoryPurchases = curExpenses
    .filter((e) => e.isInventoryPurchase)
    .reduce((acc, e) => acc + e.amount, 0);

  const grossProfit = revenue - cogs;
  const netProfit = grossProfit - operatingExpenses;
  const prevNetProfit = prevRevenue - prevCogs - prevOperatingExpenses;

  const profitMargin = revenue > 0 ? Number(((netProfit / revenue) * 100).toFixed(1)) : 0;
  const prevProfitMargin = prevRevenue > 0 ? Number(((prevNetProfit / prevRevenue) * 100).toFixed(1)) : 0;

  const returningCount = customers.filter((c) => c.transactionCount > 1).length;
  const returningCustomerRate = customers.length > 0 ? Number(((returningCount / customers.length) * 100).toFixed(1)) : 0;

  return {
    revenue,
    prevRevenue,
    revenueChangePct: pctChange(revenue, prevRevenue),
    cashCollected,
    unpaidReceivables,
    cogs,
    grossProfit,
    operatingExpenses,
    prevOperatingExpenses,
    expenseChangePct: pctChange(operatingExpenses, prevOperatingExpenses),
    inventoryPurchases,
    netProfit,
    prevNetProfit,
    profitChangePct: pctChange(netProfit, prevNetProfit),
    profitMargin,
    prevProfitMargin,
    marginDeltaPts: Number((profitMargin - prevProfitMargin).toFixed(1)),
    transactionCount: curSales.length,
    averageOrderValue: curSales.length > 0 ? revenue / curSales.length : 0,
    returningCustomerRate,
    salesGrowthPct: pctChange(revenue, prevRevenue),
  };
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  revenue: number;
  expenses: number;
  profit: number;
}

export function buildTimeSeries(
  sales: Sale[],
  expenses: Expense[],
  window: DateWindow
): DailySeriesPoint[] {
  const start = new Date(`${window.start}T00:00:00Z`);
  const end = new Date(`${window.end}T00:00:00Z`);
  const dayMap = new Map<string, DailySeriesPoint>();

  const totalDays = Math.max(1, Math.min(366, Math.round((end.getTime() - start.getTime()) / 86400000) + 1));
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-KE', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    dayMap.set(key, { date: key, label, revenue: 0, expenses: 0, profit: 0 });
  }

  for (const s of sales) {
    if (s.status === 'cancelled' || s.status === 'refunded') continue;
    const key = s.saleDate.slice(0, 10);
    const point = dayMap.get(key);
    if (point) {
      point.revenue += s.totalAmount;
      point.profit += s.totalAmount - (s.cogsTotal || 0);
    }
  }

  for (const e of expenses) {
    if (e.status === 'voided' || e.isInventoryPurchase) continue;
    const key = e.expenseDate.slice(0, 10);
    const point = dayMap.get(key);
    if (point) {
      point.expenses += e.amount;
      point.profit -= e.amount;
    }
  }

  return Array.from(dayMap.values()).map((p) => ({
    ...p,
    revenue: Number(p.revenue.toFixed(2)),
    expenses: Number(p.expenses.toFixed(2)),
    profit: Number(p.profit.toFixed(2)),
  }));
}

export interface TopProductStat {
  productId: string;
  productName: string;
  unitsSold: number;
  revenue: number;
  revenueSharePct: number;
}

export function computeTopProducts(sales: Sale[], window: DateWindow, limit = 5): TopProductStat[] {
  const validSales = sales.filter((s) => {
    const d = s.saleDate.slice(0, 10);
    return s.status !== 'cancelled' && s.status !== 'refunded' && d >= window.start && d <= window.end;
  });
  const totalRevenue = validSales.reduce((acc, s) => acc + s.totalAmount, 0);
  const map = new Map<string, { productName: string; unitsSold: number; revenue: number }>();

  for (const s of validSales) {
    for (const item of s.items) {
      const cur = map.get(item.productId) || { productName: item.productName, unitsSold: 0, revenue: 0 };
      cur.unitsSold += item.quantity;
      cur.revenue += item.lineTotal;
      map.set(item.productId, cur);
    }
  }

  return Array.from(map.entries())
    .map(([productId, val]) => ({
      productId,
      productName: val.productName,
      unitsSold: val.unitsSold,
      revenue: val.revenue,
      revenueSharePct: totalRevenue > 0 ? Number(((val.revenue / totalRevenue) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit);
}

export interface BusinessInsight {
  id: string;
  type: 'positive' | 'warning' | 'info' | 'critical';
  title: string;
  description: string;
}

export function generateDataDrivenInsights(
  kpis: PeriodKpis,
  products: Product[],
  topProducts: TopProductStat[],
  windowLabel: string
): BusinessInsight[] {
  const insights: BusinessInsight[] = [];

  if (kpis.transactionCount === 0 && kpis.operatingExpenses === 0) {
    return [
      {
        id: 'no-data',
        type: 'info',
        title: 'Awaiting operational data',
        description: `Record your first sale or expense during ${windowLabel.toLowerCase()} to unlock live profitability and product insights.`,
      },
    ];
  }

  if (kpis.revenueChangePct !== null && kpis.prevRevenue > 0) {
    const direction = kpis.revenueChangePct >= 0 ? 'increased' : 'decreased';
    insights.push({
      id: 'rev-trend',
      type: kpis.revenueChangePct >= 0 ? 'positive' : 'warning',
      title: `Revenue ${direction} by ${Math.abs(kpis.revenueChangePct)}%`,
      description: `Sales revenue for ${windowLabel.toLowerCase()} ${direction} compared with the previous equivalent period.`,
    });
  }

  if (kpis.expenseChangePct !== null && kpis.prevOperatingExpenses > 0 && Math.abs(kpis.expenseChangePct) >= 5) {
    const dir = kpis.expenseChangePct > 0 ? 'increased' : 'decreased';
    insights.push({
      id: 'exp-trend',
      type: kpis.expenseChangePct > 10 ? 'warning' : 'info',
      title: `Operating expenses ${dir} by ${Math.abs(kpis.expenseChangePct)}%`,
      description: `Excluding inventory purchases, operating overhead shifted compared with the prior period.`,
    });
  }

  if (topProducts.length > 0 && topProducts[0].revenueSharePct >= 15) {
    insights.push({
      id: 'top-sku',
      type: 'positive',
      title: `${topProducts[0].productName} leads sales`,
      description: `Contributed ${topProducts[0].revenueSharePct}% of your billed revenue across ${topProducts[0].unitsSold} units sold.`,
    });
  }

  const outOfStock = products.filter((p) => p.status === 'active' && p.quantity === 0);
  const lowStock = products.filter((p) => p.status === 'active' && p.quantity > 0 && p.quantity <= p.minStockLevel);
  if (outOfStock.length > 0) {
    insights.push({
      id: 'oos-alert',
      type: 'critical',
      title: `${outOfStock.length} product${outOfStock.length > 1 ? 's' : ''} out of stock`,
      description: `${outOfStock.slice(0, 2).map((p) => p.name).join(', ')}${outOfStock.length > 2 ? ' and others' : ''} need immediate restocking.`,
    });
  } else if (lowStock.length > 0) {
    insights.push({
      id: 'low-stock-alert',
      type: 'warning',
      title: `${lowStock.length} item${lowStock.length > 1 ? 's' : ''} approaching reorder level`,
      description: `${lowStock[0].name} has ${lowStock[0].quantity} units left (reorder level: ${lowStock[0].minStockLevel}).`,
    });
  }

  if (kpis.unpaidReceivables > 0) {
    insights.push({
      id: 'receivables',
      type: 'warning',
      title: 'Outstanding customer balances',
      description: `Unpaid invoices and partial sales remain open. Follow up to convert billed revenue into collected cash.`,
    });
  }

  return insights.slice(0, 4);
}
