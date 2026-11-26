import { jsPDF } from 'jspdf';
import type { Business, Sale } from '../types/bizpilot';

export const CURRENCY_CONFIG: Record<string, { symbol: string; locale: string; label: string }> = {
  KES: { symbol: 'KSh', locale: 'en-KE', label: 'Kenyan Shilling (KSh)' },
  USD: { symbol: '$', locale: 'en-US', label: 'US Dollar ($)' },
  UGX: { symbol: 'USh', locale: 'en-UG', label: 'Ugandan Shilling (USh)' },
  TZS: { symbol: 'TSh', locale: 'en-TZ', label: 'Tanzanian Shilling (TSh)' },
  NGN: { symbol: '₦', locale: 'en-NG', label: 'Nigerian Naira (₦)' },
  ZAR: { symbol: 'R', locale: 'en-ZA', label: 'South African Rand (R)' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'British Pound (£)' },
  EUR: { symbol: '€', locale: 'en-IE', label: 'Euro (€)' },
};

export function formatMoney(amount: number, currency = 'KES', compact = false): string {
  const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.KES;
  const safe = Number.isFinite(amount) ? amount : 0;
  if (compact && Math.abs(safe) >= 1_000_000) {
    return `${cfg.symbol} ${(safe / 1_000_000).toFixed(2)}M`;
  }
  if (compact && Math.abs(safe) >= 100_000) {
    return `${cfg.symbol} ${(safe / 1_000).toFixed(1)}K`;
  }
  const formatted = new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${cfg.symbol} ${formatted}`;
}

export function formatDateLocal(isoDate: string, timezone = 'Africa/Nairobi'): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-KE', {
    timeZone: timezone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function todayIsoDate(timezone = 'Africa/Nairobi'): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

export function getGreeting(timezone = 'Africa/Nairobi'): string {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    hour12: false,
  }).format(new Date());
  const hour = Number(hourStr);
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatPaymentMethod(method: string): string {
  const map: Record<string, string> = {
    mpesa: 'M-Pesa',
    cash: 'Cash',
    bank_transfer: 'Bank Transfer',
    card: 'Card',
    other: 'Other',
  };
  return map[method] || method;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadReceiptPdf(sale: Sale, business: Business) {
  const doc = new jsPDF({ unit: 'pt', format: 'a5' });
  let y = 40;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(business.name, 36, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (business.address || business.location) {
    doc.text(`${business.address || ''} ${business.location || ''}`.trim(), 36, y);
    y += 13;
  }
  if (business.phone) {
    doc.text(`Tel: ${business.phone}`, 36, y);
    y += 13;
  }

  y += 8;
  doc.setDrawColor(231, 234, 240);
  doc.line(36, y, 384, y);
  y += 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`RECEIPT ${sale.receiptNumber}`, 36, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Date: ${formatDateLocal(sale.saleDate, business.timezone)}`, 260, y);
  y += 15;
  doc.text(`Customer: ${sale.customerName}`, 36, y);
  doc.text(`Method: ${formatPaymentMethod(sale.paymentMethod)}`, 260, y);
  y += 15;
  if (sale.mpesaRef) {
    doc.text(`M-Pesa Ref: ${sale.mpesaRef}`, 36, y);
    y += 15;
  }

  y += 8;
  doc.line(36, y, 384, y);
  y += 16;

  doc.setFont('helvetica', 'bold');
  doc.text('Item', 36, y);
  doc.text('Qty', 235, y, { align: 'right' });
  doc.text('Price', 305, y, { align: 'right' });
  doc.text('Total', 384, y, { align: 'right' });
  y += 12;
  doc.line(36, y, 384, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  for (const item of sale.items) {
    doc.text(item.productName.slice(0, 32), 36, y);
    doc.text(String(item.quantity), 235, y, { align: 'right' });
    doc.text(item.unitPrice.toFixed(2), 305, y, { align: 'right' });
    doc.text(item.lineTotal.toFixed(2), 384, y, { align: 'right' });
    y += 16;
  }

  y += 6;
  doc.line(36, y, 384, y);
  y += 18;

  const summaryRow = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(label, 230, y);
    doc.text(val, 384, y, { align: 'right' });
    y += 16;
  };

  summaryRow('Subtotal', formatMoney(sale.subtotal, business.currency));
  if (sale.discountAmount > 0) {
    summaryRow('Discount', `-${formatMoney(sale.discountAmount, business.currency)}`);
  }
  if (sale.taxAmount > 0) {
    summaryRow('Tax / VAT', formatMoney(sale.taxAmount, business.currency));
  }
  summaryRow('Total', formatMoney(sale.totalAmount, business.currency), true);
  summaryRow('Amount Paid', formatMoney(sale.amountPaid, business.currency));
  if (sale.balanceDue > 0) {
    summaryRow('Balance Due', formatMoney(sale.balanceDue, business.currency), true);
  }

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(business.receiptFooter || 'Thank you for your business — Powered by BizPilot AI', 210, y, {
    align: 'center',
  });

  doc.save(`${sale.receiptNumber}.pdf`);
}

export function downloadFinancialReportPdf(params: {
  business: Business;
  periodLabel: string;
  revenue: number;
  cashCollected: number;
  cogs: number;
  grossProfit: number;
  operatingExpenses: number;
  inventoryPurchases: number;
  netProfit: number;
  profitMargin: number;
  expensesByCategory: Array<{ category: string; amount: number }>;
}) {
  const { business } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 52;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(`${business.name} — Financial Statement`, 48, y);
  y += 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Period: ${params.periodLabel}  |  Currency: ${business.currency}  |  Generated by BizPilot AI`, 48, y);
  y += 18;
  doc.setDrawColor(220, 224, 232);
  doc.line(48, y, 547, y);
  y += 26;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Profit & Loss Summary', 48, y);
  y += 20;

  const row = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(10.5);
    doc.text(label, 56, y);
    doc.text(value, 540, y, { align: 'right' });
    y += 20;
  };

  row('Total Billed Revenue (excl. cancelled/refunded)', formatMoney(params.revenue, business.currency));
  row('Cash Collected (Actual Payments Received)', formatMoney(params.cashCollected, business.currency));
  row('Cost of Goods Sold (COGS)', `-${formatMoney(params.cogs, business.currency)}`);
  row('Gross Profit', formatMoney(params.grossProfit, business.currency), true);
  row('Operating Expenses (excl. stock procurement)', `-${formatMoney(params.operatingExpenses, business.currency)}`);
  row('Net Profit', formatMoney(params.netProfit, business.currency), true);
  row('Net Profit Margin', `${params.profitMargin.toFixed(1)}%`, true);

  y += 14;
  doc.line(48, y, 547, y);
  y += 24;

  row('Stock / Inventory Procurement Outlay (Balance Sheet)', formatMoney(params.inventoryPurchases, business.currency));

  if (params.expensesByCategory.length > 0) {
    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Operating Expenses by Category', 48, y);
    y += 20;
    for (const cat of params.expensesByCategory) {
      row(cat.category, formatMoney(cat.amount, business.currency));
    }
  }

  doc.save(`${business.name.replace(/\s+/g, '_')}_PL_Report.pdf`);
}
