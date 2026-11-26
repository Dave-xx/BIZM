import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Upload,
  Package,
  History,
  SlidersHorizontal,
  Edit3,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Product } from '../types/bizpilot';
import { adjustProductStock, saveProduct } from '../lib/firestoreService';
import { downloadCsv, formatMoney, todayIsoDate } from '../lib/formatters';
import { EmptyState, Modal, StatusIndicator, useToast } from '../components/ui/Primitives';

export function InventoryPage({ globalSearch }: { globalSearch: string }) {
  const { firebaseUser, activeBusiness, permissions, products, suppliers, inventoryMovements } = useAuth();
  const { notify } = useToast();

  const currency = activeBusiness?.currency || 'KES';
  const timezone = activeBusiness?.timezone || 'Africa/Nairobi';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low' | 'out' | 'archived'>('all');

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Product Form State
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [supplierId, setSupplierId] = useState('');
  const [purchasePrice, setPurchasePrice] = useState(0);
  const [sellingPrice, setSellingPrice] = useState(0);
  const [quantity, setQuantity] = useState(0);
  const [minStockLevel, setMinStockLevel] = useState(5);
  const [expiryDate, setExpiryDate] = useState('');
  const [status, setStatus] = useState<'active' | 'archived'>('active');
  const [saving, setSaving] = useState(false);

  // Stock Adjustment State
  const [adjustDelta, setAdjustDelta] = useState(10);
  const [adjustType, setAdjustType] = useState<'restock' | 'adjustment'>('restock');
  const [adjustReason, setAdjustReason] = useState('');

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort(),
    [products]
  );

  const effectiveQuery = (search || globalSearch).trim().toLowerCase();

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (stockFilter === 'archived' && p.status !== 'archived') return false;
      if (stockFilter !== 'archived' && p.status === 'archived') return false;
      if (stockFilter === 'out' && p.quantity !== 0) return false;
      if (stockFilter === 'low' && !(p.quantity > 0 && p.quantity <= p.minStockLevel)) return false;
      if (stockFilter === 'in_stock' && p.quantity <= p.minStockLevel) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (effectiveQuery) {
        const hay = `${p.name} ${p.sku} ${p.barcode || ''} ${p.category} ${p.supplierName || ''}`.toLowerCase();
        if (!hay.includes(effectiveQuery)) return false;
      }
      return true;
    });
  }, [products, stockFilter, categoryFilter, effectiveQuery]);

  const activeItems = products.filter((p) => p.status === 'active');
  const totalUnits = activeItems.reduce((a, p) => a + p.quantity, 0);
  const costValuation = activeItems.reduce((a, p) => a + p.quantity * p.purchasePrice, 0);
  const lowCount = activeItems.filter((p) => p.quantity > 0 && p.quantity <= p.minStockLevel).length;
  const outCount = activeItems.filter((p) => p.quantity === 0).length;

  const openNewProduct = () => {
    setEditingProduct(null);
    setName('');
    setSku(`SKU-${String(Date.now()).slice(-5)}`);
    setBarcode('');
    setDescription('');
    setCategory('General');
    setSupplierId('');
    setPurchasePrice(0);
    setSellingPrice(0);
    setQuantity(0);
    setMinStockLevel(5);
    setExpiryDate('');
    setStatus('active');
    setProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setSku(p.sku);
    setBarcode(p.barcode || '');
    setDescription(p.description || '');
    setCategory(p.category);
    setSupplierId(p.supplierId || '');
    setPurchasePrice(p.purchasePrice);
    setSellingPrice(p.sellingPrice);
    setQuantity(p.quantity);
    setMinStockLevel(p.minStockLevel);
    setExpiryDate(p.expiryDate || '');
    setStatus(p.status);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !firebaseUser) return;
    if (!name.trim() || !sku.trim()) {
      notify('warning', 'Required fields', 'Product name and SKU are required.');
      return;
    }
    setSaving(true);
    try {
      const sup = suppliers.find((s) => s.id === supplierId);
      await saveProduct({
        business: activeBusiness,
        productId: editingProduct?.id,
        data: {
          name,
          sku,
          barcode,
          description,
          category,
          supplierId: sup?.id,
          supplierName: sup?.businessName,
          purchasePrice,
          sellingPrice,
          quantity,
          minStockLevel,
          expiryDate,
          status,
        },
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Staff',
      });
      notify('success', editingProduct ? 'Product updated' : 'Product added', `${name} saved to inventory.`);
      setProductModalOpen(false);
    } catch (err: unknown) {
      notify('error', 'Save failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !firebaseUser || !adjustTarget) return;
    setSaving(true);
    try {
      await adjustProductStock({
        business: activeBusiness,
        product: adjustTarget,
        delta: adjustDelta,
        type: adjustType,
        reason: adjustReason,
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Staff',
      });
      notify('success', 'Stock updated', `${adjustTarget.name} quantity updated.`);
      setAdjustTarget(null);
      setAdjustReason('');
    } catch (err: unknown) {
      notify('error', 'Adjustment failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeBusiness || !firebaseUser) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) {
      notify('warning', 'CSV empty', 'Include a header row and at least one product row.');
      return;
    }
    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      if (!cols[0]) continue;
      await saveProduct({
        business: activeBusiness,
        data: {
          name: cols[0],
          sku: cols[1] || `IMP-${i}-${Date.now().toString().slice(-4)}`,
          category: cols[2] || 'General',
          purchasePrice: Number(cols[3]) || 0,
          sellingPrice: Number(cols[4]) || 0,
          quantity: Math.max(0, Number(cols[5]) || 0),
          minStockLevel: Math.max(0, Number(cols[6]) || 5),
          status: 'active',
        },
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Staff',
      });
      imported += 1;
    }
    notify('success', 'CSV imported', `Added ${imported} products to inventory.`);
    e.target.value = '';
  };

  const handleExport = () => {
    downloadCsv(
      `inventory_${todayIsoDate(timezone)}.csv`,
      ['Name', 'SKU', 'Category', 'PurchasePrice', 'SellingPrice', 'Quantity', 'MinStockLevel', 'Status'],
      filteredProducts.map((p) => [
        p.name,
        p.sku,
        p.category,
        p.purchasePrice,
        p.sellingPrice,
        p.quantity,
        p.minStockLevel,
        p.status,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#182230]">Inventory Management</h1>
          <p className="text-xs text-[#667085] mt-0.5">
            Track stock quantities, valuation, reorder thresholds, and full movement audit history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>Movements ({inventoryMovements.length})</span>
          </button>

          {permissions.canManageInventory && (
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV</span>
              <input type="file" accept=".csv" onChange={handleCsvImport} className="hidden" />
            </label>
          )}

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#182230] bg-white border border-[#E7EAF0] hover:bg-[#F6F8FC] rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          {permissions.canManageInventory && (
            <button
              onClick={openNewProduct}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {/* Inventory KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Active SKUs</p>
          <p className="text-xl font-bold text-[#182230] font-mono tabular-nums mt-1">{activeItems.length}</p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Total Stock Units</p>
          <p className="text-xl font-bold text-[#182230] font-mono tabular-nums mt-1">{totalUnits}</p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Cost Valuation</p>
          <p className="text-xl font-bold text-[#182230] font-mono tabular-nums mt-1">
            {formatMoney(costValuation, currency)}
          </p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Low-Stock Items</p>
          <p className="text-xl font-bold text-[#B57514] font-mono tabular-nums mt-1">{lowCount}</p>
        </div>
        <div className="bg-white border border-[#E7EAF0] rounded-xl p-4">
          <p className="text-xs text-[#667085]">Out-of-Stock</p>
          <p className="text-xl font-bold text-[#DC5353] font-mono tabular-nums mt-1">{outCount}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-white border border-[#E7EAF0] rounded-xl p-3.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, barcode, supplier..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-[#F6F8FC] border border-[#E7EAF0] rounded-lg focus:outline-none focus:bg-white focus:border-[#635BFF]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-[#E7EAF0] rounded-lg"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as typeof stockFilter)}
          className="px-3 py-2 text-xs bg-white border border-[#E7EAF0] rounded-lg"
        >
          <option value="all">Active Stock</option>
          <option value="in_stock">Healthy Stock</option>
          <option value="low">Low Stock</option>
          <option value="out">Out of Stock</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Product Table */}
      {filteredProducts.length === 0 ? (
        <EmptyState
          icon={<Package className="w-5 h-5" />}
          title="You haven't added any products yet"
          description="Start by adding your first product or importing your catalog via CSV."
          actionLabel={permissions.canManageInventory ? 'Add First Product' : undefined}
          onAction={permissions.canManageInventory ? openNewProduct : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                <tr>
                  <th className="py-3 px-4 font-medium">Product</th>
                  <th className="py-3 px-3 font-medium">SKU</th>
                  <th className="py-3 px-3 font-medium">Category</th>
                  <th className="py-3 px-3 font-medium text-right">Purchase Price</th>
                  <th className="py-3 px-3 font-medium text-right">Selling Price</th>
                  <th className="py-3 px-3 font-medium text-right">Qty</th>
                  <th className="py-3 px-3 font-medium">Stock Status</th>
                  {permissions.canManageInventory && <th className="py-3 px-4 text-right font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EAF0]">
                {filteredProducts.map((p) => {
                  const statusTone =
                    p.status === 'archived'
                      ? 'neutral'
                      : p.quantity === 0
                      ? 'error'
                      : p.quantity <= p.minStockLevel
                      ? 'warning'
                      : 'success';
                  const statusLabel =
                    p.status === 'archived'
                      ? 'Archived'
                      : p.quantity === 0
                      ? 'Out of stock'
                      : p.quantity <= p.minStockLevel
                      ? 'Low stock'
                      : 'In stock';
                  return (
                    <tr key={p.id} className="hover:bg-[#F6F8FC]/60">
                      <td className="py-3 px-4 font-medium text-[#182230]">
                        {p.name}
                        {p.supplierName && (
                          <span className="block text-[11px] text-[#98A2B3]">{p.supplierName}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#667085] whitespace-nowrap">{p.sku}</td>
                      <td className="py-3 px-3 text-[#667085]">{p.category}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#667085] whitespace-nowrap">
                        {formatMoney(p.purchasePrice, currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#182230] whitespace-nowrap">
                        {formatMoney(p.sellingPrice, currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#182230]">
                        {p.quantity}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusIndicator tone={statusTone} label={statusLabel} />
                      </td>
                      {permissions.canManageInventory && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setAdjustTarget(p);
                                setAdjustDelta(10);
                                setAdjustType('restock');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-[#E7EAF0] rounded-md hover:bg-[#F6F8FC] cursor-pointer"
                              title="Adjust stock"
                            >
                              <SlidersHorizontal className="w-3 h-3" />
                              <span>Stock</span>
                            </button>
                            <button
                              onClick={() => openEditProduct(p)}
                              className="p-1.5 text-[#667085] hover:text-[#182230] rounded-md hover:bg-[#F6F8FC] cursor-pointer"
                              title="Edit product"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Edit ${editingProduct.name}` : 'Register New Product'}
        subtitle="Track purchase cost, retail price, and reorder alerts"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Product Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">SKU *</label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Category *</label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Barcode</label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white"
              >
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.businessName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Cost Price ({currency})</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Selling Price ({currency})</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Quantity</label>
              <input
                type="number"
                min={0}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Reorder Level</label>
              <input
                type="number"
                min={0}
                value={minStockLevel}
                onChange={(e) => setMinStockLevel(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#182230] mb-1">Expiry Date (Optional)</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#182230] mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'archived')}
                className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white"
              >
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#182230] mb-1">Description (Optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProductModalOpen(false)}
              className="px-4 py-2 font-medium text-[#667085]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Stock Adjustment — ${adjustTarget?.name || ''}`}
        subtitle={`Current quantity: ${adjustTarget?.quantity ?? 0} units`}
      >
        <form onSubmit={handleAdjustStock} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#182230] mb-1">Movement Type</label>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value as 'restock' | 'adjustment')}
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white"
            >
              <option value="restock">Restock / Delivery Received (+)</option>
              <option value="adjustment">Manual Count Adjustment (+/-)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#182230] mb-1">
              Quantity Change (use negative number e.g. -2 to deduct damaged goods)
            </label>
            <input
              type="number"
              required
              value={adjustDelta}
              onChange={(e) => setAdjustDelta(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#182230] mb-1">Audit Reason *</label>
            <input
              type="text"
              required
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="e.g. Supplier invoice #INV-204 or physical stocktake"
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdjustTarget(null)}
              className="px-4 py-2 font-medium text-[#667085]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 font-semibold text-white bg-[#101828] hover:bg-[#16243A] rounded-lg cursor-pointer"
            >
              {saving ? 'Updating...' : 'Record Movement'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock Movement Audit History Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Inventory Movement Audit Trail"
        subtitle="Immutable log of all sales deductions, restocks, returns, and adjustments"
        maxWidth="max-w-2xl"
      >
        {inventoryMovements.length === 0 ? (
          <p className="text-xs text-[#667085] text-center py-8">No inventory movements recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#E7EAF0] text-xs">
            {inventoryMovements.slice(0, 40).map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-[#182230]">
                    {m.productName} <span className="text-[#667085] font-normal">({m.type})</span>
                  </p>
                  <p className="text-[11px] text-[#667085]">{m.reason || 'Stock event'} · {m.createdByName || 'User'}</p>
                </div>
                <div className="text-right font-mono tabular-nums whitespace-nowrap">
                  <span className={m.quantityDelta >= 0 ? 'text-[#16A36A] font-semibold' : 'text-[#DC5353] font-semibold'}>
                    {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </span>
                  <span className="block text-[11px] text-[#98A2B3]">
                    {m.previousQty} → {m.newQty}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
