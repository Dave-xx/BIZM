/**
 * BizPilot AI — Firestore Security Rules Adversarial Specification Tests
 * Documents the Dirty Dozen security invariants enforced by firestore.rules.
 * Run against Firebase Rules Unit Testing when emulator is configured.
 */

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Unverified email spoof creating business',
    path: 'businesses/biz_1',
    operation: 'create',
    auth: { uid: 'user_a', token: { email_verified: false } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Shadow field injection on product create',
    path: 'businesses/biz_1/products/prod_1',
    operation: 'create',
    payload: {
      businessId: 'biz_1',
      memberUids: ['user_a'],
      name: 'Coffee',
      sku: 'COF-1',
      category: 'Beverages',
      purchasePrice: 500,
      sellingPrice: 800,
      quantity: 10,
      minStockLevel: 2,
      status: 'active',
      createdBy: 'user_a',
      isAdminOverride: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-tenant read from unrelated business',
    path: 'businesses/biz_other/sales/sale_1',
    operation: 'get',
    auth: { uid: 'user_a', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cashier privilege self-escalation to owner',
    path: 'businesses/biz_1/members/cashier_1',
    operation: 'update',
    payload: { role: 'owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Negative stock manipulation',
    path: 'businesses/biz_1/products/prod_neg',
    operation: 'create',
    payload: { quantity: -5, sellingPrice: -100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Unbounded line-item array > 50 items',
    path: 'businesses/biz_1/sales/sale_big',
    operation: 'create',
    payloadCount: 51,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Backdated timestamp forgery',
    path: 'businesses/biz_1/expenses/exp_1',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Immutable ownerId mutation on business update',
    path: 'businesses/biz_1',
    operation: 'update',
    payload: { ownerId: 'attacker_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Terminal state bypass on cancelled sale',
    path: 'businesses/biz_1/sales/sale_cancelled',
    operation: 'update',
    payload: { status: 'paid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Audit log tampering',
    path: 'businesses/biz_1/auditLogs/log_1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Path ID poisoning > 128 chars',
    path: `businesses/biz_1/products/${'a'.repeat(140)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Cross-user PII scraping on /users',
    path: 'users/user_b',
    operation: 'get',
    auth: { uid: 'user_a', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
];
