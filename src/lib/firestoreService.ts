import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  Business,
  Customer,
  Expense,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  Supplier,
  UserRole,
} from '../types/bizpilot';
import { todayIsoDate } from './formatters';

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function upsertUserProfile(params: {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  photoUrl?: string;
  activeBusinessId?: string;
  isNew?: boolean;
}) {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    if (params.isNew) {
      await setDoc(ref, {
        uid: params.uid,
        email: params.email,
        fullName: params.fullName,
        ...(params.phone ? { phone: params.phone } : {}),
        ...(params.photoUrl ? { photoUrl: params.photoUrl } : {}),
        ...(params.activeBusinessId ? { activeBusinessId: params.activeBusinessId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        fullName: params.fullName,
        ...(params.phone !== undefined ? { phone: params.phone } : {}),
        ...(params.photoUrl !== undefined ? { photoUrl: params.photoUrl } : {}),
        ...(params.activeBusinessId !== undefined ? { activeBusinessId: params.activeBusinessId } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createBusinessWithOnboarding(params: {
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  ownerPhone?: string;
  businessName: string;
  businessType?: string;
  industry?: string;
  location?: string;
  address?: string;
  businessPhone?: string;
  currency: string;
  timezone: string;
  taxEnabled: boolean;
  taxRate: number;
  employeeCountRange?: string;
  productCountRange?: string;
  monthlySalesRange?: string;
  goals?: string[];
  loadSampleData?: boolean;
}): Promise<string> {
  const businessId = genId('biz');
  const batch = writeBatch(db);

  const bizRef = doc(db, 'businesses', businessId);
  batch.set(bizRef, {
    id: businessId,
    ownerId: params.ownerUid,
    memberUids: [params.ownerUid],
    name: params.businessName.trim(),
    businessType: params.businessType || 'Retail Shop',
    industry: params.industry || 'General Retail',
    location: params.location || 'Nairobi, Kenya',
    address: params.address || '',
    phone: params.businessPhone || params.ownerPhone || '',
    currency: params.currency || 'KES',
    timezone: params.timezone || 'Africa/Nairobi',
    taxRate: Number(params.taxRate) || 0,
    taxEnabled: Boolean(params.taxEnabled),
    invoicePrefix: 'BP',
    receiptFooter: 'Thank you for your business. Powered by BizPilot AI.',
    mpesaPaybill: '',
    mpesaTill: '',
    employeeCountRange: params.employeeCountRange || '1-5',
    productCountRange: params.productCountRange || '1-50',
    monthlySalesRange: params.monthlySalesRange || '',
    goals: params.goals || [],
    plan: 'starter',
    onboardingComplete: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const memberRef = doc(db, 'businesses', businessId, 'members', params.ownerUid);
  batch.set(memberRef, {
    businessId,
    memberUids: [params.ownerUid],
    uid: params.ownerUid,
    email: params.ownerEmail,
    fullName: params.ownerName,
    role: 'owner',
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const userMemRef = doc(db, 'userBusinesses', params.ownerUid, 'memberships', businessId);
  batch.set(userMemRef, {
    businessId,
    businessName: params.businessName.trim(),
    role: 'owner',
    status: 'active',
    joinedAt: serverTimestamp(),
  });

  const userRef = doc(db, 'users', params.ownerUid);
  batch.set(
    userRef,
    {
      uid: params.ownerUid,
      email: params.ownerEmail,
      fullName: params.ownerName,
      ...(params.ownerPhone ? { phone: params.ownerPhone } : {}),
      activeBusinessId: businessId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  try {
    await batch.commit();
    if (params.loadSampleData) {
      await seedSampleKenyanShopData(businessId, [params.ownerUid], params.ownerUid, params.ownerName);
    }
    return businessId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${businessId}`);
  }
}

export async function seedSampleKenyanShopData(
  businessId: string,
  memberUids: string[],
  actorUid: string,
  actorName: string
) {
  const batch = writeBatch(db);
  const today = todayIsoDate();
  const daysAgo = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toISOString().slice(0, 10);
  };

  // Sample Suppliers
  const sup1Id = genId('sup');
  const sup2Id = genId('sup');
  batch.set(doc(db, 'businesses', businessId, 'suppliers', sup1Id), {
    businessId,
    memberUids,
    businessName: 'Savannah Highlands Roasters Ltd',
    contactPerson: 'Grace Wanjiku',
    phone: '+254 712 340 890',
    email: 'orders@savannahroasters.co.ke',
    location: 'Industrial Area, Nairobi',
    productsSupplied: 'AA Coffee Beans, Masala Chai, Herbal Teas',
    paymentTerms: 'Net 14 Days',
    outstandingBalance: 18500,
    notes: 'Primary beverage supplier — Monday & Thursday deliveries.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'businesses', businessId, 'suppliers', sup2Id), {
    businessId,
    memberUids,
    businessName: 'Rift Valley Artisanal Goods',
    contactPerson: 'David Kiprop',
    phone: '+254 722 891 410',
    email: 'supply@riftvalleygoods.co.ke',
    location: 'Nakuru / Westlands Hub',
    productsSupplied: 'Cold-Pressed Avocado Oil, Acacia Honey, Sisal Totes',
    paymentTerms: 'Cash / M-Pesa on Delivery',
    outstandingBalance: 0,
    notes: 'High-margin local specialty lines.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample Products
  const products = [
    {
      id: genId('prd'),
      name: 'Nyeri AA Whole Bean Coffee (500g)',
      sku: 'COF-NYR-500',
      category: 'Beverages',
      supplierId: sup1Id,
      supplierName: 'Savannah Highlands Roasters Ltd',
      purchasePrice: 620,
      sellingPrice: 1150,
      quantity: 38,
      minStockLevel: 10,
    },
    {
      id: genId('prd'),
      name: 'Kenyan Raw Acacia Honey (1kg)',
      sku: 'PAN-HNY-1K',
      category: 'Pantry',
      supplierId: sup2Id,
      supplierName: 'Rift Valley Artisanal Goods',
      purchasePrice: 780,
      sellingPrice: 1400,
      quantity: 6,
      minStockLevel: 8,
    },
    {
      id: genId('prd'),
      name: 'Cold-Pressed Avocado Oil (500ml)',
      sku: 'OIL-AVO-500',
      category: 'Pantry',
      supplierId: sup2Id,
      supplierName: 'Rift Valley Artisanal Goods',
      purchasePrice: 540,
      sellingPrice: 950,
      quantity: 24,
      minStockLevel: 6,
    },
    {
      id: genId('prd'),
      name: 'Kericho Spiced Masala Chai Tin',
      sku: 'TEA-MAS-250',
      category: 'Beverages',
      supplierId: sup1Id,
      supplierName: 'Savannah Highlands Roasters Ltd',
      purchasePrice: 280,
      sellingPrice: 550,
      quantity: 0,
      minStockLevel: 12,
    },
    {
      id: genId('prd'),
      name: 'Woven Kiondo Market Tote',
      sku: 'CRF-KND-01',
      category: 'Lifestyle',
      supplierId: sup2Id,
      supplierName: 'Rift Valley Artisanal Goods',
      purchasePrice: 1100,
      sellingPrice: 2200,
      quantity: 14,
      minStockLevel: 4,
    },
  ];

  for (const p of products) {
    batch.set(doc(db, 'businesses', businessId, 'products', p.id), {
      businessId,
      memberUids,
      name: p.name,
      sku: p.sku,
      category: p.category,
      supplierId: p.supplierId,
      supplierName: p.supplierName,
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      quantity: p.quantity,
      minStockLevel: p.minStockLevel,
      status: 'active',
      createdBy: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Sample Customers
  const cust1Id = genId('cus');
  const cust2Id = genId('cus');
  batch.set(doc(db, 'businesses', businessId, 'customers', cust1Id), {
    businessId,
    memberUids,
    fullName: 'Amina Hassan',
    phone: '+254 711 234 567',
    email: 'amina.h@example.co.ke',
    address: 'Kilimani, Nairobi',
    customerType: 'vip',
    whatsappOptIn: true,
    totalSpent: 15800,
    transactionCount: 3,
    outstandingBalance: 0,
    lastPurchaseAt: daysAgo(1),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'businesses', businessId, 'customers', cust2Id), {
    businessId,
    memberUids,
    fullName: 'Java Corner Bistro',
    phone: '+254 733 981 200',
    email: 'procurement@javacorner.co.ke',
    address: 'Westlands Commercial Centre',
    customerType: 'wholesale',
    whatsappOptIn: true,
    totalSpent: 28750,
    transactionCount: 2,
    outstandingBalance: 4750,
    lastPurchaseAt: today,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample Sales across recent days
  const sampleSales: Array<{
    days: number;
    custId?: string;
    custName: string;
    itemIdx: number;
    qty: number;
    method: PaymentMethod;
    paidRatio: number;
    ref?: string;
  }> = [
    { days: 12, custId: cust1Id, custName: 'Amina Hassan', itemIdx: 0, qty: 4, method: 'mpesa', paidRatio: 1, ref: 'SLK89A12PQ' },
    { days: 9, custName: 'Walk-in Customer', itemIdx: 2, qty: 5, method: 'cash', paidRatio: 1 },
    { days: 6, custId: cust2Id, custName: 'Java Corner Bistro', itemIdx: 0, qty: 15, method: 'mpesa', paidRatio: 1, ref: 'SLK94B20RT' },
    { days: 4, custId: cust1Id, custName: 'Amina Hassan', itemIdx: 4, qty: 3, method: 'card', paidRatio: 1 },
    { days: 2, custName: 'Walk-in Customer', itemIdx: 1, qty: 4, method: 'mpesa', paidRatio: 1, ref: 'SLM10X45MN' },
    { days: 1, custId: cust1Id, custName: 'Amina Hassan', itemIdx: 0, qty: 4, method: 'mpesa', paidRatio: 1, ref: 'SLM22P90KL' },
    { days: 0, custId: cust2Id, custName: 'Java Corner Bistro', itemIdx: 2, qty: 10, method: 'bank_transfer', paidRatio: 0.5 },
  ];

  sampleSales.forEach((s, idx) => {
    const prod = products[s.itemIdx];
    const subtotal = prod.sellingPrice * s.qty;
    const cogsTotal = prod.purchasePrice * s.qty;
    const amountPaid = Math.round(subtotal * s.paidRatio);
    const balanceDue = subtotal - amountPaid;
    const saleId = genId('sal');
    const receiptNumber = `BP-${1041 + idx}`;
    const saleDate = daysAgo(s.days);

    batch.set(doc(db, 'businesses', businessId, 'sales', saleId), {
      businessId,
      memberUids,
      receiptNumber,
      ...(s.custId ? { customerId: s.custId } : {}),
      customerName: s.custName,
      items: [
        {
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          quantity: s.qty,
          unitPrice: prod.sellingPrice,
          costPrice: prod.purchasePrice,
          lineTotal: subtotal,
        },
      ],
      subtotal,
      discountAmount: 0,
      taxAmount: 0,
      totalAmount: subtotal,
      cogsTotal,
      amountPaid,
      balanceDue,
      paymentMethod: s.method,
      ...(s.ref ? { mpesaRef: s.ref } : {}),
      status: balanceDue === 0 ? 'paid' : 'partially_paid',
      cashierUid: actorUid,
      cashierName: actorName,
      saleDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // Sample Expenses
  const sampleExpenses = [
    { title: 'Shop Rent — Kilimani Arcade', category: 'Rent', amount: 22000, isInv: false, method: 'bank_transfer' as PaymentMethod, days: 8 },
    { title: 'KPLC Electricity Token', category: 'Electricity', amount: 3400, isInv: false, method: 'mpesa' as PaymentMethod, days: 5 },
    { title: 'Safaricom Business Fiber', category: 'Internet', amount: 4100, isInv: false, method: 'mpesa' as PaymentMethod, days: 3 },
    { title: 'Rider Delivery Dispatch (Nairobi)', category: 'Transport', amount: 1850, isInv: false, method: 'cash' as PaymentMethod, days: 1 },
    { title: 'Coffee & Chai Stock Restock', category: 'Stock purchases', amount: 24500, isInv: true, method: 'mpesa' as PaymentMethod, days: 7 },
  ];

  for (const exp of sampleExpenses) {
    batch.set(doc(db, 'businesses', businessId, 'expenses', genId('exp')), {
      businessId,
      memberUids,
      title: exp.title,
      category: exp.category,
      amount: exp.amount,
      isInventoryPurchase: exp.isInv,
      paymentMethod: exp.method,
      expenseDate: daysAgo(exp.days),
      status: 'recorded',
      createdBy: actorUid,
      createdByName: actorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Initial Stock Notifications
  batch.set(doc(db, 'businesses', businessId, 'notifications', genId('ntf')), {
    businessId,
    memberUids,
    category: 'inventory',
    severity: 'critical',
    title: 'Out of Stock: Kericho Spiced Masala Chai Tin',
    message: 'Current quantity is 0 units (reorder level: 12). Restock from Savannah Highlands Roasters Ltd.',
    read: false,
    dedupKey: 'oos_TEA-MAS-250',
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'businesses', businessId, 'notifications', genId('ntf')), {
    businessId,
    memberUids,
    category: 'inventory',
    severity: 'warning',
    title: 'Low Stock: Kenyan Raw Acacia Honey (1kg)',
    message: 'Only 6 units remaining (minimum stock level: 8).',
    read: false,
    dedupKey: 'low_PAN-HNY-1K',
    createdAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function createTransactionalSale(params: {
  business: Business;
  items: SaleItem[];
  discountAmount: number;
  taxAmount: number;
  subtotal: number;
  totalAmount: number;
  cogsTotal: number;
  amountPaid: number;
  balanceDue: number;
  status: 'paid' | 'partially_paid' | 'pending';
  paymentMethod: PaymentMethod;
  mpesaRef?: string;
  customerId?: string;
  customerName: string;
  notes?: string;
  saleDate: string;
  actorUid: string;
  actorName: string;
  allowNegativeOverride?: boolean;
}): Promise<Sale> {
  const { business } = params;
  const saleId = genId('sal');
  const receiptNumber = `${business.invoicePrefix || 'BP'}-${String(Date.now()).slice(-6)}`;

  try {
    await runTransaction(db, async (tx) => {
      // 1. Verify all product quantities first (never allow negative stock)
      const productSnapshots: Array<{ ref: ReturnType<typeof doc>; currentQty: number; item: SaleItem }> = [];
      for (const item of params.items) {
        const prodRef = doc(db, 'businesses', business.id, 'products', item.productId);
        const snap = await tx.get(prodRef);
        if (!snap.exists()) {
          throw new Error(`Product "${item.productName}" no longer exists.`);
        }
        const currentQty = Number(snap.data().quantity ?? 0);
        if (!params.allowNegativeOverride && currentQty < item.quantity) {
          throw new Error(`Insufficient stock for "${item.productName}". Available: ${currentQty}, Requested: ${item.quantity}.`);
        }
        productSnapshots.push({ ref: prodRef, currentQty, item });
      }

      let customerSnapData: Customer | null = null;
      const customerRef = params.customerId
        ? doc(db, 'businesses', business.id, 'customers', params.customerId)
        : null;
      if (customerRef) {
        const cSnap = await tx.get(customerRef);
        if (cSnap.exists()) {
          customerSnapData = cSnap.data() as Customer;
        }
      }

      // 2. Decrement product quantities & append stock movement audit records
      for (const { ref, currentQty, item } of productSnapshots) {
        const newQty = Math.max(0, currentQty - item.quantity);
        tx.update(ref, {
          quantity: newQty,
          updatedAt: serverTimestamp(),
        });

        const movRef = doc(db, 'businesses', business.id, 'inventoryMovements', genId('mov'));
        tx.set(movRef, {
          businessId: business.id,
          memberUids: business.memberUids,
          productId: item.productId,
          productName: item.productName,
          type: 'sale',
          quantityDelta: -item.quantity,
          previousQty: currentQty,
          newQty,
          reason: `Sale ${receiptNumber}`,
          referenceId: saleId,
          createdBy: params.actorUid,
          createdByName: params.actorName,
          createdAt: serverTimestamp(),
        });
      }

      // 3. Create Sale document
      const saleRef = doc(db, 'businesses', business.id, 'sales', saleId);
      tx.set(saleRef, {
        businessId: business.id,
        memberUids: business.memberUids,
        receiptNumber,
        ...(params.customerId ? { customerId: params.customerId } : {}),
        customerName: params.customerName.trim() || 'Walk-in Customer',
        items: params.items,
        subtotal: params.subtotal,
        discountAmount: params.discountAmount,
        taxAmount: params.taxAmount,
        totalAmount: params.totalAmount,
        cogsTotal: params.cogsTotal,
        amountPaid: params.amountPaid,
        balanceDue: params.balanceDue,
        paymentMethod: params.paymentMethod,
        ...(params.mpesaRef ? { mpesaRef: params.mpesaRef.trim() } : {}),
        status: params.status,
        ...(params.notes ? { notes: params.notes.trim() } : {}),
        cashierUid: params.actorUid,
        cashierName: params.actorName,
        saleDate: params.saleDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 4. Record Payment entry if amountPaid > 0
      if (params.amountPaid > 0) {
        const payRef = doc(db, 'businesses', business.id, 'payments', genId('pay'));
        tx.set(payRef, {
          businessId: business.id,
          memberUids: business.memberUids,
          saleId,
          receiptNumber,
          amount: params.amountPaid,
          method: params.paymentMethod,
          ...(params.mpesaRef ? { reference: params.mpesaRef.trim() } : {}),
          receivedBy: params.actorUid,
          paidAt: params.saleDate,
          createdAt: serverTimestamp(),
        });
      }

      // 5. Update Customer purchase stats
      if (customerRef && customerSnapData) {
        tx.update(customerRef, {
          totalSpent: Number(customerSnapData.totalSpent || 0) + params.totalAmount,
          transactionCount: Number(customerSnapData.transactionCount || 0) + 1,
          outstandingBalance: Number(customerSnapData.outstandingBalance || 0) + params.balanceDue,
          lastPurchaseAt: params.saleDate,
          updatedAt: serverTimestamp(),
        });
      }

      // 6. Audit Log
      const auditRef = doc(db, 'businesses', business.id, 'auditLogs', genId('aud'));
      tx.set(auditRef, {
        businessId: business.id,
        memberUids: business.memberUids,
        actorUid: params.actorUid,
        actorName: params.actorName,
        action: 'SALE_RECORDED',
        resourceType: 'sale',
        resourceId: saleId,
        details: `${receiptNumber} · ${params.customerName} · ${params.totalAmount}`,
        createdAt: serverTimestamp(),
      });
    });

    return {
      id: saleId,
      businessId: business.id,
      memberUids: business.memberUids,
      receiptNumber,
      customerId: params.customerId,
      customerName: params.customerName,
      items: params.items,
      subtotal: params.subtotal,
      discountAmount: params.discountAmount,
      taxAmount: params.taxAmount,
      totalAmount: params.totalAmount,
      cogsTotal: params.cogsTotal,
      amountPaid: params.amountPaid,
      balanceDue: params.balanceDue,
      paymentMethod: params.paymentMethod,
      mpesaRef: params.mpesaRef,
      status: params.status,
      notes: params.notes,
      cashierUid: params.actorUid,
      cashierName: params.actorName,
      saleDate: params.saleDate,
    };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Insufficient stock') || error.message.includes('no longer exists'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `businesses/${business.id}/sales/${saleId}`);
  }
}

export async function recordSaleBalancePayment(params: {
  business: Business;
  sale: Sale;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  actorUid: string;
  actorName: string;
}) {
  const { business, sale } = params;
  const path = `businesses/${business.id}/sales/${sale.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const saleRef = doc(db, 'businesses', business.id, 'sales', sale.id);
      const snap = await tx.get(saleRef);
      if (!snap.exists()) throw new Error('Sale record not found.');
      const cur = snap.data() as Sale;
      if (cur.status === 'cancelled' || cur.status === 'refunded') {
        throw new Error('Cannot collect payment on a cancelled or refunded sale.');
      }

      const applied = Math.min(params.amount, cur.balanceDue);
      if (applied <= 0) throw new Error('Payment amount must be greater than zero.');
      const newPaid = Number((cur.amountPaid + applied).toFixed(2));
      const newBalance = Number(Math.max(0, cur.totalAmount - newPaid).toFixed(2));
      const newStatus = newBalance === 0 ? 'paid' : 'partially_paid';

      let customerSnap: Customer | null = null;
      const custRef = cur.customerId ? doc(db, 'businesses', business.id, 'customers', cur.customerId) : null;
      if (custRef) {
        const cSnap = await tx.get(custRef);
        if (cSnap.exists()) customerSnap = cSnap.data() as Customer;
      }

      tx.update(saleRef, {
        amountPaid: newPaid,
        balanceDue: newBalance,
        status: newStatus,
        ...(params.reference ? { mpesaRef: params.reference } : {}),
        updatedAt: serverTimestamp(),
      });

      const payRef = doc(db, 'businesses', business.id, 'payments', genId('pay'));
      tx.set(payRef, {
        businessId: business.id,
        memberUids: business.memberUids,
        saleId: sale.id,
        receiptNumber: cur.receiptNumber,
        amount: applied,
        method: params.method,
        ...(params.reference ? { reference: params.reference } : {}),
        receivedBy: params.actorUid,
        paidAt: todayIsoDate(business.timezone),
        createdAt: serverTimestamp(),
      });

      if (custRef && customerSnap) {
        tx.update(custRef, {
          outstandingBalance: Math.max(0, Number(customerSnap.outstandingBalance || 0) - applied),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'businesses', business.id, 'auditLogs', genId('aud')), {
        businessId: business.id,
        memberUids: business.memberUids,
        actorUid: params.actorUid,
        actorName: params.actorName,
        action: 'PAYMENT_COLLECTED',
        resourceType: 'sale',
        resourceId: sale.id,
        details: `${cur.receiptNumber} · Collected ${applied}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Cannot collect') || error.message.includes('Payment amount'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelOrRefundSale(params: {
  business: Business;
  sale: Sale;
  newStatus: 'cancelled' | 'refunded';
  reason: string;
  actorUid: string;
  actorName: string;
}) {
  const { business, sale } = params;
  const path = `businesses/${business.id}/sales/${sale.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const saleRef = doc(db, 'businesses', business.id, 'sales', sale.id);
      const snap = await tx.get(saleRef);
      if (!snap.exists()) throw new Error('Sale not found.');
      const cur = snap.data() as Sale;
      if (cur.status === 'cancelled' || cur.status === 'refunded') {
        throw new Error('This transaction is already finalized.');
      }

      // Read products & customer first before writes
      const prodSnaps: Array<{ ref: ReturnType<typeof doc>; currentQty: number; item: SaleItem }> = [];
      for (const item of cur.items) {
        const pRef = doc(db, 'businesses', business.id, 'products', item.productId);
        const pSnap = await tx.get(pRef);
        if (pSnap.exists()) {
          prodSnaps.push({ ref: pRef, currentQty: Number(pSnap.data().quantity ?? 0), item });
        }
      }

      let customerSnap: Customer | null = null;
      const custRef = cur.customerId ? doc(db, 'businesses', business.id, 'customers', cur.customerId) : null;
      if (custRef) {
        const cSnap = await tx.get(custRef);
        if (cSnap.exists()) customerSnap = cSnap.data() as Customer;
      }

      // Restore stock
      for (const { ref, currentQty, item } of prodSnaps) {
        const newQty = currentQty + item.quantity;
        tx.update(ref, { quantity: newQty, updatedAt: serverTimestamp() });
        tx.set(doc(db, 'businesses', business.id, 'inventoryMovements', genId('mov')), {
          businessId: business.id,
          memberUids: business.memberUids,
          productId: item.productId,
          productName: item.productName,
          type: 'return',
          quantityDelta: item.quantity,
          previousQty: currentQty,
          newQty,
          reason: `${params.newStatus.toUpperCase()}: ${params.reason || cur.receiptNumber}`,
          referenceId: sale.id,
          createdBy: params.actorUid,
          createdByName: params.actorName,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(saleRef, {
        status: params.newStatus,
        notes: params.reason ? `${cur.notes ? `${cur.notes} | ` : ''}${params.newStatus}: ${params.reason}` : cur.notes || '',
        updatedAt: serverTimestamp(),
      });

      if (custRef && customerSnap) {
        tx.update(custRef, {
          totalSpent: Math.max(0, Number(customerSnap.totalSpent || 0) - cur.totalAmount),
          outstandingBalance: Math.max(0, Number(customerSnap.outstandingBalance || 0) - cur.balanceDue),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'businesses', business.id, 'auditLogs', genId('aud')), {
        businessId: business.id,
        memberUids: business.memberUids,
        actorUid: params.actorUid,
        actorName: params.actorName,
        action: params.newStatus === 'refunded' ? 'SALE_REFUNDED' : 'SALE_CANCELLED',
        resourceType: 'sale',
        resourceId: sale.id,
        details: `${cur.receiptNumber} · ${params.reason || 'Authorized reversal'}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already finalized')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveProduct(params: {
  business: Business;
  productId?: string;
  data: {
    name: string;
    sku: string;
    barcode?: string;
    description?: string;
    category: string;
    supplierId?: string;
    supplierName?: string;
    purchasePrice: number;
    sellingPrice: number;
    quantity: number;
    minStockLevel: number;
    expiryDate?: string;
    status: 'active' | 'archived';
  };
  actorUid: string;
  actorName: string;
}) {
  const { business } = params;
  const isEdit = Boolean(params.productId);
  const id = params.productId || genId('prd');
  const path = `businesses/${business.id}/products/${id}`;

  try {
    const batch = writeBatch(db);
    const ref = doc(db, 'businesses', business.id, 'products', id);
    if (isEdit) {
      batch.update(ref, {
        name: params.data.name.trim(),
        sku: params.data.sku.trim(),
        ...(params.data.barcode !== undefined ? { barcode: params.data.barcode } : {}),
        ...(params.data.description !== undefined ? { description: params.data.description } : {}),
        category: params.data.category.trim(),
        ...(params.data.supplierId ? { supplierId: params.data.supplierId } : {}),
        ...(params.data.supplierName ? { supplierName: params.data.supplierName } : {}),
        purchasePrice: Number(params.data.purchasePrice),
        sellingPrice: Number(params.data.sellingPrice),
        quantity: Number(params.data.quantity),
        minStockLevel: Number(params.data.minStockLevel),
        ...(params.data.expiryDate !== undefined ? { expiryDate: params.data.expiryDate } : {}),
        status: params.data.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        businessId: business.id,
        memberUids: business.memberUids,
        name: params.data.name.trim(),
        sku: params.data.sku.trim(),
        ...(params.data.barcode ? { barcode: params.data.barcode.trim() } : {}),
        ...(params.data.description ? { description: params.data.description.trim() } : {}),
        category: params.data.category.trim(),
        ...(params.data.supplierId ? { supplierId: params.data.supplierId } : {}),
        ...(params.data.supplierName ? { supplierName: params.data.supplierName } : {}),
        purchasePrice: Number(params.data.purchasePrice),
        sellingPrice: Number(params.data.sellingPrice),
        quantity: Number(params.data.quantity),
        minStockLevel: Number(params.data.minStockLevel),
        ...(params.data.expiryDate ? { expiryDate: params.data.expiryDate } : {}),
        status: params.data.status,
        createdBy: params.actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (params.data.quantity > 0) {
        batch.set(doc(db, 'businesses', business.id, 'inventoryMovements', genId('mov')), {
          businessId: business.id,
          memberUids: business.memberUids,
          productId: id,
          productName: params.data.name.trim(),
          type: 'initial',
          quantityDelta: Number(params.data.quantity),
          previousQty: 0,
          newQty: Number(params.data.quantity),
          reason: 'Initial product registration',
          createdBy: params.actorUid,
          createdByName: params.actorName,
          createdAt: serverTimestamp(),
        });
      }
    }

    batch.set(doc(db, 'businesses', business.id, 'auditLogs', genId('aud')), {
      businessId: business.id,
      memberUids: business.memberUids,
      actorUid: params.actorUid,
      actorName: params.actorName,
      action: isEdit ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED',
      resourceType: 'product',
      resourceId: id,
      details: `${params.data.name} (${params.data.sku})`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function adjustProductStock(params: {
  business: Business;
  product: Product;
  delta: number;
  type: 'restock' | 'adjustment';
  reason: string;
  actorUid: string;
  actorName: string;
}) {
  const { business, product } = params;
  const path = `businesses/${business.id}/products/${product.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'businesses', business.id, 'products', product.id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Product not found.');
      const curQty = Number(snap.data().quantity ?? 0);
      const newQty = curQty + params.delta;
      if (newQty < 0) {
        throw new Error(`Adjustment would bring stock below zero (current: ${curQty}, delta: ${params.delta}).`);
      }

      tx.update(ref, {
        quantity: newQty,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'businesses', business.id, 'inventoryMovements', genId('mov')), {
        businessId: business.id,
        memberUids: business.memberUids,
        productId: product.id,
        productName: product.name,
        type: params.type,
        quantityDelta: params.delta,
        previousQty: curQty,
        newQty,
        reason: params.reason || (params.delta >= 0 ? 'Stock restocked' : 'Stock count correction'),
        createdBy: params.actorUid,
        createdByName: params.actorName,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('below zero')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveExpense(params: {
  business: Business;
  expenseId?: string;
  data: {
    title: string;
    category: string;
    amount: number;
    isInventoryPurchase: boolean;
    paymentMethod: PaymentMethod;
    expenseDate: string;
    supplierId?: string;
    supplierName?: string;
    receiptRef?: string;
    notes?: string;
  };
  actorUid: string;
  actorName: string;
}) {
  const { business } = params;
  const isEdit = Boolean(params.expenseId);
  const id = params.expenseId || genId('exp');
  const path = `businesses/${business.id}/expenses/${id}`;
  try {
    const batch = writeBatch(db);
    const ref = doc(db, 'businesses', business.id, 'expenses', id);
    if (isEdit) {
      batch.update(ref, {
        title: params.data.title.trim(),
        category: params.data.category,
        amount: Number(params.data.amount),
        isInventoryPurchase: Boolean(params.data.isInventoryPurchase),
        paymentMethod: params.data.paymentMethod,
        expenseDate: params.data.expenseDate,
        ...(params.data.supplierId ? { supplierId: params.data.supplierId } : {}),
        ...(params.data.supplierName ? { supplierName: params.data.supplierName } : {}),
        ...(params.data.receiptRef !== undefined ? { receiptRef: params.data.receiptRef } : {}),
        ...(params.data.notes !== undefined ? { notes: params.data.notes } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        businessId: business.id,
        memberUids: business.memberUids,
        title: params.data.title.trim(),
        category: params.data.category,
        amount: Number(params.data.amount),
        isInventoryPurchase: Boolean(params.data.isInventoryPurchase),
        paymentMethod: params.data.paymentMethod,
        expenseDate: params.data.expenseDate,
        ...(params.data.supplierId ? { supplierId: params.data.supplierId } : {}),
        ...(params.data.supplierName ? { supplierName: params.data.supplierName } : {}),
        ...(params.data.receiptRef ? { receiptRef: params.data.receiptRef.trim() } : {}),
        ...(params.data.notes ? { notes: params.data.notes.trim() } : {}),
        status: 'recorded',
        createdBy: params.actorUid,
        createdByName: params.actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'businesses', business.id, 'auditLogs', genId('aud')), {
      businessId: business.id,
      memberUids: business.memberUids,
      actorUid: params.actorUid,
      actorName: params.actorName,
      action: isEdit ? 'EXPENSE_UPDATED' : 'EXPENSE_RECORDED',
      resourceType: 'expense',
      resourceId: id,
      details: `${params.data.title} · ${params.data.amount}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function voidExpense(params: {
  business: Business;
  expense: Expense;
  actorUid: string;
  actorName: string;
}) {
  const path = `businesses/${params.business.id}/expenses/${params.expense.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', params.business.id, 'expenses', params.expense.id), {
      status: 'voided',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', params.business.id, 'auditLogs', genId('aud')), {
      businessId: params.business.id,
      memberUids: params.business.memberUids,
      actorUid: params.actorUid,
      actorName: params.actorName,
      action: 'EXPENSE_VOIDED',
      resourceType: 'expense',
      resourceId: params.expense.id,
      details: `Voided ${params.expense.title} (${params.expense.amount})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCustomer(params: {
  business: Business;
  customerId?: string;
  data: {
    fullName: string;
    phone?: string;
    email?: string;
    address?: string;
    customerType: Customer['customerType'];
    notes?: string;
    whatsappOptIn: boolean;
  };
}): Promise<string> {
  const { business } = params;
  const isEdit = Boolean(params.customerId);
  const id = params.customerId || genId('cus');
  const path = `businesses/${business.id}/customers/${id}`;
  try {
    const ref = doc(db, 'businesses', business.id, 'customers', id);
    if (isEdit) {
      await updateDoc(ref, {
        fullName: params.data.fullName.trim(),
        ...(params.data.phone !== undefined ? { phone: params.data.phone } : {}),
        ...(params.data.email !== undefined ? { email: params.data.email } : {}),
        ...(params.data.address !== undefined ? { address: params.data.address } : {}),
        customerType: params.data.customerType,
        ...(params.data.notes !== undefined ? { notes: params.data.notes } : {}),
        whatsappOptIn: Boolean(params.data.whatsappOptIn),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        businessId: business.id,
        memberUids: business.memberUids,
        fullName: params.data.fullName.trim(),
        ...(params.data.phone ? { phone: params.data.phone.trim() } : {}),
        ...(params.data.email ? { email: params.data.email.trim() } : {}),
        ...(params.data.address ? { address: params.data.address.trim() } : {}),
        customerType: params.data.customerType,
        ...(params.data.notes ? { notes: params.data.notes.trim() } : {}),
        whatsappOptIn: Boolean(params.data.whatsappOptIn),
        totalSpent: 0,
        transactionCount: 0,
        outstandingBalance: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveSupplier(params: {
  business: Business;
  supplierId?: string;
  data: {
    businessName: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    location?: string;
    productsSupplied?: string;
    paymentTerms?: string;
    outstandingBalance: number;
    notes?: string;
  };
}) {
  const { business } = params;
  const isEdit = Boolean(params.supplierId);
  const id = params.supplierId || genId('sup');
  const path = `businesses/${business.id}/suppliers/${id}`;
  try {
    const ref = doc(db, 'businesses', business.id, 'suppliers', id);
    if (isEdit) {
      await updateDoc(ref, {
        businessName: params.data.businessName.trim(),
        ...(params.data.contactPerson !== undefined ? { contactPerson: params.data.contactPerson } : {}),
        ...(params.data.phone !== undefined ? { phone: params.data.phone } : {}),
        ...(params.data.email !== undefined ? { email: params.data.email } : {}),
        ...(params.data.location !== undefined ? { location: params.data.location } : {}),
        ...(params.data.productsSupplied !== undefined ? { productsSupplied: params.data.productsSupplied } : {}),
        ...(params.data.paymentTerms !== undefined ? { paymentTerms: params.data.paymentTerms } : {}),
        outstandingBalance: Number(params.data.outstandingBalance),
        ...(params.data.notes !== undefined ? { notes: params.data.notes } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        businessId: business.id,
        memberUids: business.memberUids,
        businessName: params.data.businessName.trim(),
        ...(params.data.contactPerson ? { contactPerson: params.data.contactPerson.trim() } : {}),
        ...(params.data.phone ? { phone: params.data.phone.trim() } : {}),
        ...(params.data.email ? { email: params.data.email.trim() } : {}),
        ...(params.data.location ? { location: params.data.location.trim() } : {}),
        ...(params.data.productsSupplied ? { productsSupplied: params.data.productsSupplied.trim() } : {}),
        ...(params.data.paymentTerms ? { paymentTerms: params.data.paymentTerms.trim() } : {}),
        outstandingBalance: Number(params.data.outstandingBalance) || 0,
        ...(params.data.notes ? { notes: params.data.notes.trim() } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function recordSupplierPayment(params: {
  business: Business;
  supplier: Supplier;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  paidAt: string;
  actorUid: string;
  actorName: string;
}) {
  const { business, supplier } = params;
  const path = `businesses/${business.id}/suppliers/${supplier.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const supRef = doc(db, 'businesses', business.id, 'suppliers', supplier.id);
      const snap = await tx.get(supRef);
      if (!snap.exists()) throw new Error('Supplier not found.');
      const curBal = Number(snap.data().outstandingBalance || 0);
      const newBal = Math.max(0, Number((curBal - params.amount).toFixed(2)));

      tx.update(supRef, {
        outstandingBalance: newBal,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'businesses', business.id, 'supplierPayments', genId('spay')), {
        businessId: business.id,
        memberUids: business.memberUids,
        supplierId: supplier.id,
        supplierName: supplier.businessName,
        amount: params.amount,
        method: params.method,
        ...(params.reference ? { reference: params.reference } : {}),
        ...(params.notes ? { notes: params.notes } : {}),
        paidAt: params.paidAt,
        createdBy: params.actorUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'businesses', business.id, 'auditLogs', genId('aud')), {
        businessId: business.id,
        memberUids: business.memberUids,
        actorUid: params.actorUid,
        actorName: params.actorName,
        action: 'SUPPLIER_PAYMENT',
        resourceType: 'supplier',
        resourceId: supplier.id,
        details: `${supplier.businessName} · Paid ${params.amount}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function inviteTeamMember(params: {
  business: Business;
  email: string;
  fullName: string;
  role: Exclude<UserRole, 'owner'>;
  actorUid: string;
  actorName: string;
}) {
  const inviteId = genId('inv');
  const path = `invites/${inviteId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'invites', inviteId), {
      businessId: params.business.id,
      businessName: params.business.name,
      email: params.email.trim().toLowerCase(),
      fullName: params.fullName.trim(),
      role: params.role,
      status: 'pending',
      invitedBy: params.actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', params.business.id, 'auditLogs', genId('aud')), {
      businessId: params.business.id,
      memberUids: params.business.memberUids,
      actorUid: params.actorUid,
      actorName: params.actorName,
      action: 'TEAM_INVITE_SENT',
      resourceType: 'invite',
      resourceId: inviteId,
      details: `Invited ${params.email} as ${params.role}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBusinessSettings(params: {
  businessId: string;
  updates: Partial<Business>;
}) {
  const path = `businesses/${params.businessId}`;
  try {
    await updateDoc(doc(db, 'businesses', params.businessId), {
      ...params.updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMemberAccess(params: {
  business: Business;
  memberUid: string;
  role: UserRole;
  status: 'active' | 'suspended';
  actorUid: string;
  actorName: string;
}) {
  const path = `businesses/${params.business.id}/members/${params.memberUid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', params.business.id, 'members', params.memberUid), {
      role: params.role,
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'userBusinesses', params.memberUid, 'memberships', params.business.id), {
      role: params.role,
      status: params.status,
    });
    batch.set(doc(db, 'businesses', params.business.id, 'auditLogs', genId('aud')), {
      businessId: params.business.id,
      memberUids: params.business.memberUids,
      actorUid: params.actorUid,
      actorName: params.actorName,
      action: 'MEMBER_ACCESS_UPDATED',
      resourceType: 'member',
      resourceId: params.memberUid,
      details: `Role: ${params.role} · Status: ${params.status}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markNotificationRead(businessId: string, notificationId: string) {
  const path = `businesses/${businessId}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'businesses', businessId, 'notifications', notificationId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotification(businessId: string, notificationId: string) {
  const path = `businesses/${businessId}/notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'businesses', businessId, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
