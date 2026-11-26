import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Receipt,
  Users,
  Truck,
  BarChart3,
  Sparkles,
  UserCog,
  Settings,
  Bell,
  HelpCircle,
  Search,
  Menu,
  X,
  LogOut,
  ChevronRight,
  Check,
  Building2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AppRoute } from '../../types/bizpilot';
import { markNotificationRead } from '../../lib/firestoreService';
import { Modal } from '../ui/Primitives';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
}

export function AppShell({
  route,
  onNavigate,
  globalSearch,
  onGlobalSearch,
  children,
}: {
  route: AppRoute;
  onNavigate: (r: AppRoute) => void;
  globalSearch: string;
  onGlobalSearch: (val: string) => void;
  children: React.ReactNode;
}) {
  const {
    firebaseUser,
    activeBusiness,
    memberships,
    currentRole,
    permissions,
    notifications,
    switchBusiness,
    signOut,
  } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const rawNavItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, visible: permissions.canViewOverview },
    { id: 'sales', label: 'Sales', icon: ShoppingCart, visible: permissions.canManageSales || permissions.canViewFinancials },
    { id: 'inventory', label: 'Inventory', icon: Package, visible: permissions.canManageInventory || permissions.canManageSales },
    { id: 'expenses', label: 'Expenses', icon: Receipt, visible: permissions.canManageExpenses || permissions.canViewFinancials },
    { id: 'customers', label: 'Customers', icon: Users, visible: permissions.canManageCustomers },
    { id: 'suppliers', label: 'Suppliers', icon: Truck, visible: permissions.canManageSuppliers },
    { id: 'reports', label: 'Reports & Analytics', icon: BarChart3, visible: permissions.canViewReports },
    { id: 'assistant', label: 'AI Business Assistant', icon: Sparkles, visible: permissions.canUseAI },
    { id: 'employees', label: 'Employees', icon: UserCog, visible: permissions.canManageEmployees },
    { id: 'settings', label: 'Settings', icon: Settings, visible: permissions.canManageSettings || true },
  ];
  const navItems = rawNavItems.filter((item) => item.visible);

  const activeLabel = navItems.find((n) => n.id === route)?.label || 'Overview';

  const handleMarkRead = async (id: string) => {
    if (!activeBusiness) return;
    await markNotificationRead(activeBusiness.id, id);
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#101828] text-white select-none">
      {/* Brand Header */}
      <div className="px-5 py-5 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#635BFF] flex items-center justify-center text-white font-bold text-xs shrink-0">
            BP
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-white truncate">BizPilot AI</p>
            <p className="text-[11px] text-white/55 truncate">Your Business. Under Control.</p>
          </div>
        </div>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-white/70 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Business Switcher */}
      {memberships.length > 0 && (
        <div className="px-4 py-3 border-b border-white/10">
          <label className="block text-[10px] font-medium text-white/45 mb-1">Active Workspace</label>
          <div className="relative">
            <select
              value={activeBusiness?.id || ''}
              onChange={(e) => switchBusiness(e.target.value)}
              className="w-full bg-[#16243A] text-white text-xs font-medium px-3 py-2 rounded-lg border border-white/10 focus:outline-none focus:border-[#635BFF] cursor-pointer"
              aria-label="Select business workspace"
            >
              {memberships.map((m) => (
                <option key={m.businessId} value={m.businessId}>
                  {m.businessName}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = route === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                isActive
                  ? item.id === 'assistant'
                    ? 'bg-[#635BFF] text-white'
                    : 'bg-[#16243A] text-white border border-white/10'
                  : 'text-white/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : item.id === 'assistant' ? 'text-[#A5A0FF]' : 'text-white/60'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Utilities */}
      <div className="p-3 border-t border-white/10 space-y-1">
        <div className="px-3 py-2 rounded-lg bg-[#16243A] border border-white/10 mb-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-white/65">Plan</span>
            <span className="font-semibold text-[#12B8A6] capitalize">{activeBusiness?.plan || 'starter'}</span>
          </div>
          <p className="text-[11px] text-white/50 mt-0.5 capitalize">Role: {currentRole.replace('_', ' ')}</p>
        </div>

        <button
          onClick={() => setHelpOpen(true)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-white/70 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4 shrink-0" />
          <span>Help &amp; Support</span>
        </button>

        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">
              {firebaseUser?.displayName || 'User'}
            </p>
            <p className="text-[11px] text-white/50 truncate">{firebaseUser?.email}</p>
          </div>
          <button
            onClick={signOut}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FC] flex">
      {/* Desktop Fixed Sidebar (~250px) */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#101828]/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[85vw] h-full z-10">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#E7EAF0] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#182230] hover:bg-[#F6F8FC]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="hidden sm:inline text-[#667085] truncate max-w-[160px]">
                {activeBusiness?.name || 'Workspace'}
              </span>
              <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-[#98A2B3] shrink-0" />
              <span className="font-semibold text-[#182230] whitespace-nowrap truncate">
                {activeLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:flex items-center relative">
              <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearch(e.target.value)}
                placeholder="Search products, sales, customers..."
                className="w-60 lg:w-72 pl-8 pr-3 py-1.5 text-xs bg-[#F6F8FC] border border-[#E7EAF0] rounded-lg focus:outline-none focus:bg-white focus:border-[#635BFF] transition-colors"
              />
            </div>

            <button
              onClick={() => setNotifOpen(true)}
              className="relative p-2 rounded-lg border border-[#E7EAF0] text-[#667085] hover:text-[#182230] hover:bg-[#F6F8FC] transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#DC5353] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setHelpOpen(true)}
              className="hidden sm:inline-flex p-2 rounded-lg border border-[#E7EAF0] text-[#667085] hover:text-[#182230] hover:bg-[#F6F8FC] transition-colors cursor-pointer"
              aria-label="Help"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              onClick={() => onNavigate('settings')}
              className="w-8 h-8 rounded-lg bg-[#101828] text-white text-xs font-semibold flex items-center justify-center shrink-0 cursor-pointer"
              title={firebaseUser?.displayName || 'Account settings'}
            >
              {(firebaseUser?.displayName || 'U').slice(0, 2).toUpperCase()}
            </button>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (compact, <= 15% height) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E7EAF0] grid grid-cols-5 h-15 no-print"
        aria-label="Mobile quick navigation"
      >
        {[
          { id: 'overview' as AppRoute, label: 'Home', icon: LayoutDashboard },
          { id: 'sales' as AppRoute, label: 'Sales', icon: ShoppingCart },
          { id: 'inventory' as AppRoute, label: 'Stock', icon: Package },
          { id: 'expenses' as AppRoute, label: 'Expenses', icon: Receipt },
          { id: 'assistant' as AppRoute, label: 'AI Pilot', icon: Sparkles },
        ].map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? 'text-[#635BFF]' : 'text-[#667085]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Notifications Modal */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifications & Business Alerts"
        subtitle={`${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}`}
      >
        {notifications.length === 0 ? (
          <p className="text-xs text-[#667085] py-6 text-center">
            No notifications yet. Stock warnings and business milestones appear here automatically.
          </p>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 rounded-xl border ${
                  n.read ? 'bg-white border-[#E7EAF0]' : 'bg-[#F6F8FC] border-[#635BFF]/30'
                } flex items-start justify-between gap-3`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] text-[#667085]">
                    <span className="capitalize font-medium text-[#182230]">{n.category}</span>
                    <span>·</span>
                    <span
                      className={
                        n.severity === 'critical'
                          ? 'text-[#DC5353] font-medium'
                          : n.severity === 'warning'
                          ? 'text-[#B57514] font-medium'
                          : 'text-[#12B8A6] font-medium'
                      }
                    >
                      {n.severity}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#182230] mt-0.5">{n.title}</p>
                  <p className="text-xs text-[#667085] mt-0.5 leading-relaxed">{n.message}</p>
                </div>
                {!n.read && (
                  <button
                    onClick={() => handleMarkRead(n.id)}
                    className="p-1.5 rounded-lg border border-[#E7EAF0] bg-white text-[#16A36A] hover:bg-[#EAF7F0] shrink-0 cursor-pointer"
                    title="Mark as read"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Help & Support Modal */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="BizPilot AI Help & Documentation"
        subtitle="Quick operational guide for your team"
      >
        <div className="space-y-4 text-xs text-[#667085] leading-relaxed">
          <div className="p-3.5 rounded-xl bg-[#F6F8FC] border border-[#E7EAF0]">
            <p className="font-semibold text-[#182230] flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#635BFF]" />
              <span>Accounting Accuracy</span>
            </p>
            <p className="mt-1">
              Inventory restock outlays marked as &ldquo;Inventory / Stock Purchase&rdquo; are tracked separately from operating expenses (Rent, Salaries, Electricity) so costs are never double-counted alongside Cost of Goods Sold (COGS).
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F6F8FC] border border-[#E7EAF0]">
            <p className="font-semibold text-[#182230]">M-Pesa &amp; Cash Reconciliation</p>
            <p className="mt-1">
              Record M-Pesa confirmation codes (e.g. SLK89A12PQ) directly on sales. Unpaid or partially paid invoices remain in Receivables and are excluded from Cash Collected until settled.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F6F8FC] border border-[#E7EAF0]">
            <p className="font-semibold text-[#182230]">BizPilot Intelligence</p>
            <p className="mt-1">
              Ask questions in natural language—e.g. &ldquo;What is my net profit this month?&rdquo; or &ldquo;Which items need restocking?&rdquo; All answers are computed by verified server-side tools.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
