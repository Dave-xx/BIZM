import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import dotenv from 'dotenv';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI, FunctionDeclaration, Type } from '@google/genai';
import { z } from 'zod';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

dotenv.config();

// Initialize Firebase Admin for ID token verification only (no IAM required)
if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}
const adminAuth = getAuth();

// Initialize Gemini API client server-side with mandatory User-Agent header
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

// Sliding-window rate limiter per user/IP
const rateBucket = new Map<string, { count: number; resetAt: number }>();
const rateLimit = (maxPerMinute: number) => (req: AuthRequest, res: Response, next: NextFunction) => {
  const key = `${req.user?.uid || req.ip}:${req.path}`;
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(key, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  if (entry.count >= maxPerMinute) {
    return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
  }
  entry.count += 1;
  return next();
};

const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
  }
  const token = authHeader.slice(7).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      return res.status(403).json({ error: 'Email verification is required to access business resources.' });
    }
    req.user = decoded;
    return next();
  } catch (error) {
    console.error('Firebase token verification error:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
  }
};

// ============================================================================
// Server-Side Sale Recalculation & Validation (Never trust client totals)
// ============================================================================
const saleValidationSchema = z.object({
  items: z.array(z.object({
    productId: z.string().min(1),
    name: z.string().min(1),
    sku: z.string().min(1),
    quantity: z.number().positive(),
    unitPrice: z.number().nonnegative(),
    costPrice: z.number().nonnegative(),
  })).min(1).max(50),
  discountAmount: z.number().nonnegative().default(0),
  taxEnabled: z.boolean().default(false),
  taxRate: z.number().min(0).max(100).default(16),
  amountPaid: z.number().nonnegative(),
});

// ============================================================================
// BizPilot Intelligence — Trusted Server-Side Business Analytics Tools
// ============================================================================
interface SnapshotProduct {
  id: string;
  name: string;
  sku: string;
  category: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  minStockLevel: number;
  expiryDate?: string;
  status: string;
}

interface SnapshotSale {
  id: string;
  receiptNumber: string;
  customerName: string;
  items: Array<{ productId: string; productName: string; quantity: number; unitPrice: number; costPrice: number; lineTotal: number }>;
  totalAmount: number;
  cogsTotal: number;
  amountPaid: number;
  balanceDue: number;
  paymentMethod: string;
  status: string;
  saleDate: string;
}

interface SnapshotExpense {
  id: string;
  title: string;
  category: string;
  amount: number;
  isInventoryPurchase: boolean;
  paymentMethod: string;
  expenseDate: string;
  status: string;
}

interface SnapshotCustomer {
  id: string;
  fullName: string;
  customerType: string;
  totalSpent: number;
  transactionCount: number;
  outstandingBalance: number;
  lastPurchaseAt?: string;
}

interface BusinessSnapshot {
  businessName: string;
  currency: string;
  timezone: string;
  userRole: string;
  products: SnapshotProduct[];
  sales: SnapshotSale[];
  expenses: SnapshotExpense[];
  customers: SnapshotCustomer[];
}

const getCutoffDate = (period: string): { start: string; prevStart: string; end: string; label: string } => {
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const end = fmt(now);
  const daysMap: Record<string, number> = {
    today: 0,
    last_7_days: 6,
    last_30_days: 29,
    last_90_days: 89,
    this_month: now.getDate() - 1,
    this_year: Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / 86400000),
  };
  const days = daysMap[period] ?? 29;
  const startDate = new Date(now);
  startDate.setDate(startDate.getDate() - days);
  const prevEndDate = new Date(startDate);
  prevEndDate.setDate(prevEndDate.getDate() - 1);
  const prevStartDate = new Date(prevEndDate);
  prevStartDate.setDate(prevStartDate.getDate() - days);

  return {
    start: fmt(startDate),
    prevStart: fmt(prevStartDate),
    end,
    label: `${fmt(startDate)} to ${end}`,
  };
};

function executeBusinessTool(
  toolName: string,
  args: Record<string, unknown>,
  snapshot: BusinessSnapshot
): Record<string, unknown> {
  const period = typeof args.period === 'string' ? args.period : 'last_30_days';
  const { start, prevStart, end, label } = getCutoffDate(period);
  const role = snapshot.userRole;
  const canViewFinancials = ['owner', 'manager', 'accountant'].includes(role);
  const canViewInventory = ['owner', 'manager', 'inventory_manager', 'cashier'].includes(role);

  const validSales = snapshot.sales.filter((s) => s.status !== 'cancelled' && s.status !== 'refunded');
  const periodSales = validSales.filter((s) => s.saleDate.slice(0, 10) >= start && s.saleDate.slice(0, 10) <= end);
  const prevSales = validSales.filter((s) => s.saleDate.slice(0, 10) >= prevStart && s.saleDate.slice(0, 10) < start);

  const activeExpenses = snapshot.expenses.filter((e) => e.status !== 'voided');
  const periodExpenses = activeExpenses.filter((e) => e.expenseDate.slice(0, 10) >= start && e.expenseDate.slice(0, 10) <= end);
  const prevExpenses = activeExpenses.filter((e) => e.expenseDate.slice(0, 10) >= prevStart && e.expenseDate.slice(0, 10) < start);

  switch (toolName) {
    case 'get_sales_summary': {
      const revenue = periodSales.reduce((acc, s) => acc + s.totalAmount, 0);
      const cashCollected = periodSales.reduce((acc, s) => acc + s.amountPaid, 0);
      const unpaidReceivables = periodSales.reduce((acc, s) => acc + s.balanceDue, 0);
      const prevRevenue = prevSales.reduce((acc, s) => acc + s.totalAmount, 0);
      const growthPct = prevRevenue > 0 ? Number((((revenue - prevRevenue) / prevRevenue) * 100).toFixed(1)) : null;
      const byDay: Record<string, number> = {};
      const byMethod: Record<string, number> = {};
      for (const s of periodSales) {
        const day = s.saleDate.slice(0, 10);
        byDay[day] = (byDay[day] || 0) + s.totalAmount;
        byMethod[s.paymentMethod] = (byMethod[s.paymentMethod] || 0) + s.amountPaid;
      }
      const bestDay = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0] || null;
      return {
        currency: snapshot.currency,
        dateRange: label,
        transactionCount: periodSales.length,
        totalRevenue: Number(revenue.toFixed(2)),
        cashCollected: Number(cashCollected.toFixed(2)),
        unpaidReceivables: Number(unpaidReceivables.toFixed(2)),
        averageOrderValue: periodSales.length > 0 ? Number((revenue / periodSales.length).toFixed(2)) : 0,
        previousPeriodRevenue: Number(prevRevenue.toFixed(2)),
        revenueChangePercent: growthPct,
        bestDay: bestDay ? { date: bestDay[0], revenue: Number(bestDay[1].toFixed(2)) } : null,
        collectionsByMethod: byMethod,
      };
    }

    case 'get_expense_summary': {
      if (!canViewFinancials) {
        return { error: `Access restricted: Role '${role}' does not have permission to view detailed expense ledgers.` };
      }
      const operating = periodExpenses.filter((e) => !e.isInventoryPurchase);
      const stockPurchases = periodExpenses.filter((e) => e.isInventoryPurchase);
      const operatingTotal = operating.reduce((acc, e) => acc + e.amount, 0);
      const stockPurchaseTotal = stockPurchases.reduce((acc, e) => acc + e.amount, 0);
      const prevOperatingTotal = prevExpenses.filter((e) => !e.isInventoryPurchase).reduce((acc, e) => acc + e.amount, 0);
      const byCategory: Record<string, number> = {};
      for (const e of operating) {
        byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
      }
      const sortedCategories = Object.entries(byCategory)
        .sort((a, b) => b[1] - a[1])
        .map(([category, amount]) => ({ category, amount: Number(amount.toFixed(2)) }));

      return {
        currency: snapshot.currency,
        dateRange: label,
        operatingExpensesTotal: Number(operatingTotal.toFixed(2)),
        previousOperatingExpensesTotal: Number(prevOperatingTotal.toFixed(2)),
        inventoryPurchasesOutlay: Number(stockPurchaseTotal.toFixed(2)),
        expenseCount: operating.length,
        topCategories: sortedCategories.slice(0, 6),
        note: 'Inventory purchases are tracked separately from operating expenses so COGS and stock procurement are never double-counted.',
      };
    }

    case 'get_profit_summary': {
      if (!canViewFinancials) {
        return { error: `Access restricted: Role '${role}' cannot view profit and loss statements.` };
      }
      const revenue = periodSales.reduce((acc, s) => acc + s.totalAmount, 0);
      const cogs = periodSales.reduce((acc, s) => acc + (s.cogsTotal || 0), 0);
      const grossProfit = revenue - cogs;
      const operatingExpenses = periodExpenses.filter((e) => !e.isInventoryPurchase).reduce((acc, e) => acc + e.amount, 0);
      const netProfit = grossProfit - operatingExpenses;
      const profitMarginPct = revenue > 0 ? Number(((netProfit / revenue) * 100).toFixed(1)) : 0;
      const grossMarginPct = revenue > 0 ? Number(((grossProfit / revenue) * 100).toFixed(1)) : 0;

      const prevRev = prevSales.reduce((acc, s) => acc + s.totalAmount, 0);
      const prevCogs = prevSales.reduce((acc, s) => acc + (s.cogsTotal || 0), 0);
      const prevOp = prevExpenses.filter((e) => !e.isInventoryPurchase).reduce((acc, e) => acc + e.amount, 0);
      const prevNet = prevRev - prevCogs - prevOp;

      return {
        currency: snapshot.currency,
        dateRange: label,
        revenue: Number(revenue.toFixed(2)),
        costOfGoodsSold: Number(cogs.toFixed(2)),
        grossProfit: Number(grossProfit.toFixed(2)),
        grossMarginPercent: grossMarginPct,
        operatingExpenses: Number(operatingExpenses.toFixed(2)),
        netProfit: Number(netProfit.toFixed(2)),
        netProfitMarginPercent: profitMarginPct,
        previousPeriodNetProfit: Number(prevNet.toFixed(2)),
        hasSufficientData: periodSales.length > 0 || operatingExpenses > 0,
      };
    }

    case 'get_top_products': {
      const limit = typeof args.limit === 'number' ? Math.min(Math.max(args.limit, 1), 20) : 5;
      const agg = new Map<string, { name: string; unitsSold: number; revenue: number; profit: number }>();
      for (const s of periodSales) {
        for (const item of s.items) {
          const existing = agg.get(item.productId) || { name: item.productName, unitsSold: 0, revenue: 0, profit: 0 };
          existing.unitsSold += item.quantity;
          existing.revenue += item.lineTotal;
          existing.profit += (item.unitPrice - item.costPrice) * item.quantity;
          agg.set(item.productId, existing);
        }
      }
      const sorted = Array.from(agg.entries())
        .map(([productId, val]) => ({
          productId,
          productName: val.name,
          unitsSold: val.unitsSold,
          revenue: Number(val.revenue.toFixed(2)),
          grossProfit: Number(val.profit.toFixed(2)),
        }))
        .sort((a, b) => b.revenue - a.revenue);

      const soldIds = new Set(agg.keys());
      const slowMoving = snapshot.products
        .filter((p) => p.status === 'active' && !soldIds.has(p.id) && p.quantity > 0)
        .slice(0, 5)
        .map((p) => ({ productId: p.id, productName: p.name, quantityInStock: p.quantity, sellingPrice: p.sellingPrice }));

      return {
        currency: snapshot.currency,
        dateRange: label,
        topProducts: sorted.slice(0, limit),
        unsoldProductsInPeriod: slowMoving,
      };
    }

    case 'get_low_stock_products': {
      if (!canViewInventory) {
        return { error: `Access restricted: Role '${role}' cannot view inventory alerts.` };
      }
      const active = snapshot.products.filter((p) => p.status === 'active');
      const outOfStock = active.filter((p) => p.quantity === 0).map((p) => ({ id: p.id, name: p.name, sku: p.sku, minStockLevel: p.minStockLevel }));
      const lowStock = active
        .filter((p) => p.quantity > 0 && p.quantity <= p.minStockLevel)
        .map((p) => ({ id: p.id, name: p.name, sku: p.sku, quantity: p.quantity, minStockLevel: p.minStockLevel }));
      return {
        outOfStockCount: outOfStock.length,
        lowStockCount: lowStock.length,
        outOfStockProducts: outOfStock,
        lowStockProducts: lowStock,
      };
    }

    case 'get_inventory_valuation': {
      if (!canViewInventory) {
        return { error: `Access restricted: Role '${role}' cannot view inventory valuation.` };
      }
      const active = snapshot.products.filter((p) => p.status === 'active');
      const totalUnits = active.reduce((acc, p) => acc + p.quantity, 0);
      const costValue = active.reduce((acc, p) => acc + p.quantity * p.purchasePrice, 0);
      const retailValue = active.reduce((acc, p) => acc + p.quantity * p.sellingPrice, 0);
      return {
        currency: snapshot.currency,
        activeSkuCount: active.length,
        totalStockUnits: totalUnits,
        inventoryCostValue: Number(costValue.toFixed(2)),
        potentialRetailValue: Number(retailValue.toFixed(2)),
        potentialGrossProfit: Number((retailValue - costValue).toFixed(2)),
      };
    }

    case 'get_customer_summary': {
      const total = snapshot.customers.length;
      const returning = snapshot.customers.filter((c) => c.transactionCount > 1).length;
      const receivables = snapshot.customers.reduce((acc, c) => acc + c.outstandingBalance, 0);
      const topCustomers = [...snapshot.customers]
        .sort((a, b) => b.totalSpent - a.totalSpent)
        .slice(0, 5)
        .map((c) => ({
          fullName: c.fullName,
          type: c.customerType,
          totalSpent: Number(c.totalSpent.toFixed(2)),
          transactionCount: c.transactionCount,
          outstandingBalance: Number(c.outstandingBalance.toFixed(2)),
        }));
      return {
        currency: snapshot.currency,
        totalCustomers: total,
        returningCustomers: returning,
        totalCustomerReceivables: Number(receivables.toFixed(2)),
        topCustomers,
      };
    }

    case 'propose_business_action': {
      return {
        status: 'confirmation_required',
        actionType: args.actionType,
        summary: args.summary,
        payload: args.payload || {},
      };
    }

    default:
      return { error: `Unknown tool: ${toolName}` };
  }
}

const aiToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'get_sales_summary',
    description: 'Calculates verified sales revenue, cash collected, unpaid balances, average order value, best day, and payment method breakdown for a period.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        period: {
          type: Type.STRING,
          description: 'One of: today, last_7_days, last_30_days, last_90_days, this_month, this_year',
        },
      },
      required: ['period'],
    },
  },
  {
    name: 'get_expense_summary',
    description: 'Calculates operating expenses vs inventory purchases (preventing double-counting) and top expense categories for a period.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        period: {
          type: Type.STRING,
          description: 'One of: today, last_7_days, last_30_days, last_90_days, this_month, this_year',
        },
      },
      required: ['period'],
    },
  },
  {
    name: 'get_profit_summary',
    description: 'Calculates revenue, COGS, gross profit, operating expenses, net profit, and margins compared with the previous equivalent period.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        period: {
          type: Type.STRING,
          description: 'One of: today, last_7_days, last_30_days, last_90_days, this_month, this_year',
        },
      },
      required: ['period'],
    },
  },
  {
    name: 'get_top_products',
    description: 'Returns best-selling products by revenue and units sold, plus slow-moving products with stock on hand that did not sell.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        period: { type: Type.STRING, description: 'Time period such as last_30_days or this_month' },
        limit: { type: Type.NUMBER, description: 'Max number of products to return (default 5)' },
      },
      required: ['period'],
    },
  },
  {
    name: 'get_low_stock_products',
    description: 'Lists active products that are out of stock or at/below their minimum reorder threshold.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'get_inventory_valuation',
    description: 'Returns total active SKUs, stock units, inventory cost value, and potential retail value.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'get_customer_summary',
    description: 'Returns customer totals, returning customer count, total receivables, and top spending customers.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'propose_business_action',
    description: 'Proposes a controlled write action (such as creating a draft expense or stock restock adjustment) that the user must explicitly confirm in the UI before execution.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        actionType: { type: Type.STRING, description: 'One of: draft_expense, stock_adjustment' },
        summary: { type: Type.STRING, description: 'Human-readable summary of the proposed action' },
        payload: {
          type: Type.OBJECT,
          description: 'Action parameters',
          properties: {
            title: { type: Type.STRING },
            category: { type: Type.STRING },
            amount: { type: Type.NUMBER },
            productId: { type: Type.STRING },
            productName: { type: Type.STRING },
            quantityDelta: { type: Type.NUMBER },
            reason: { type: Type.STRING },
          },
        },
      },
      required: ['actionType', 'summary'],
    },
  },
];

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'bizpilot-ai', timestamp: new Date().toISOString() });
  });

  // Server-side sale calculation verification
  app.post('/api/sales/validate', requireAuth, rateLimit(60), (req: AuthRequest, res) => {
    const parsed = saleValidationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid sale payload', details: parsed.error.flatten() });
    }
    const { items, discountAmount, taxEnabled, taxRate, amountPaid } = parsed.data;
    const subtotal = items.reduce((acc, item) => acc + item.quantity * item.unitPrice, 0);
    const cogsTotal = items.reduce((acc, item) => acc + item.quantity * item.costPrice, 0);
    const safeDiscount = Math.min(discountAmount, subtotal);
    const taxableBase = Math.max(0, subtotal - safeDiscount);
    const taxAmount = taxEnabled ? Number(((taxableBase * taxRate) / 100).toFixed(2)) : 0;
    const totalAmount = Number((taxableBase + taxAmount).toFixed(2));
    const safePaid = Math.min(amountPaid, totalAmount);
    const balanceDue = Number(Math.max(0, totalAmount - safePaid).toFixed(2));
    const status = balanceDue === 0 ? 'paid' : safePaid > 0 ? 'partially_paid' : 'pending';

    return res.json({
      subtotal: Number(subtotal.toFixed(2)),
      discountAmount: Number(safeDiscount.toFixed(2)),
      taxAmount,
      totalAmount,
      cogsTotal: Number(cogsTotal.toFixed(2)),
      amountPaid: Number(safePaid.toFixed(2)),
      balanceDue,
      status,
    });
  });

  // M-Pesa Daraja Integration Readiness check (honestly reports env configuration)
  app.get('/api/integrations/mpesa-status', requireAuth, (_req, res) => {
    const missing: string[] = [];
    if (!process.env.MPESA_CONSUMER_KEY) missing.push('MPESA_CONSUMER_KEY');
    if (!process.env.MPESA_CONSUMER_SECRET) missing.push('MPESA_CONSUMER_SECRET');
    if (!process.env.MPESA_PASSKEY) missing.push('MPESA_PASSKEY');
    if (!process.env.MPESA_SHORTCODE) missing.push('MPESA_SHORTCODE');
    return res.json({
      configured: missing.length === 0,
      missingCredentials: missing,
      mode: missing.length === 0 ? 'live_daraja' : 'manual_reference_only',
    });
  });

  // BizPilot Intelligence — Tool-Calling AI Assistant Endpoint
  app.post('/api/ai/chat', requireAuth, rateLimit(25), async (req: AuthRequest, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in environment secrets. Add it in Settings > Secrets to activate BizPilot Intelligence.',
      });
    }

    const { message, history, snapshot } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
      snapshot?: BusinessSnapshot;
    };

    if (!message || typeof message !== 'string' || !snapshot) {
      return res.status(400).json({ error: 'Message and authorized business context are required.' });
    }

    try {
      const systemInstruction = [
        `You are BizPilot Intelligence, the executive AI business analyst, financial assistant, and inventory adviser for "${snapshot.businessName}".`,
        `Current user role: ${snapshot.userRole}. Default currency: ${snapshot.currency}. Timezone: ${snapshot.timezone}.`,
        `Today's date is ${new Date().toISOString().slice(0, 10)}.`,
        'CRITICAL RULES:',
        '1. Always call the provided backend analytical tools before citing any revenue, expense, profit, inventory, or customer figures.',
        '2. NEVER fabricate or guess numbers. If a tool returns 0 transactions or insufficient data, explicitly state that insufficient transaction data exists for that period.',
        '3. Always specify the exact date range and currency when presenting financial figures.',
        '4. Respect user RBAC permissions: if a tool returns an access-restricted error, explain politely without leaking restricted data.',
        '5. Clearly distinguish revenue (total billed) from cash collected, and inventory purchases from operating expenses.',
        '6. When proposing a data modification (draft expense or stock adjustment), call propose_business_action so the user gets an explicit confirmation card.',
        '7. Format responses crisply with direct answers, supporting numbers, short explanations, and actionable recommendations.',
      ].join('\n');

      const formattedHistory = (history || []).slice(-8).map((h) => ({
        role: h.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: h.content }],
      }));

      const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [
        ...formattedHistory,
        { role: 'user', parts: [{ text: message }] },
      ];

      const toolsUsed: string[] = [];
      let proposedAction: Record<string, unknown> | null = null;
      let finalReply = '';

      // Multi-step tool execution loop (max 4 hops)
      for (let step = 0; step < 4; step++) {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: contents as never,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: aiToolDeclarations }],
          },
        });

        const candidateContent = response.candidates?.[0]?.content;
        const calls = response.functionCalls;

        if (!calls || calls.length === 0) {
          finalReply = response.text || 'I could not generate a response from the available business data.';
          break;
        }

        if (candidateContent) {
          contents.push(candidateContent as never);
        }

        const responseParts: Array<Record<string, unknown>> = [];
        for (const call of calls) {
          const toolName = call.name || '';
          toolsUsed.push(toolName);
          const result = executeBusinessTool(toolName, (call.args as Record<string, unknown>) || {}, snapshot);
          if (toolName === 'propose_business_action' && result.status === 'confirmation_required') {
            proposedAction = result;
          }
          responseParts.push({
            functionResponse: {
              id: call.id,
              name: toolName,
              response: result,
            },
          });
        }
        contents.push({ role: 'user', parts: responseParts });
      }

      return res.json({
        reply: finalReply,
        toolsUsed: Array.from(new Set(toolsUsed)),
        proposedAction,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'AI assistant error';
      console.error('BizPilot Intelligence error:', error);
      return res.status(500).json({
        error: `BizPilot Intelligence encountered an error: ${msg}`,
      });
    }
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BizPilot AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
