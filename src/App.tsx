import React, { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary, ToastProvider } from './components/ui/Primitives';
import { AppShell } from './components/layout/AppShell';
import { AuthScreen } from './pages/AuthScreen';
import { OnboardingWizard } from './pages/OnboardingWizard';
import { DashboardPage } from './pages/DashboardPage';
import { SalesPage } from './pages/SalesPage';
import { InventoryPage } from './pages/InventoryPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { CustomersPage } from './pages/CustomersPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { ReportsPage } from './pages/ReportsPage';
import { AssistantPage } from './pages/AssistantPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { SettingsPage } from './pages/SettingsPage';
import { AppRoute } from './types/bizpilot';

function WorkspaceRouter() {
  const { firebaseUser, authLoading, workspaceLoading, memberships, activeBusiness } = useAuth();
  const [route, setRoute] = useState<AppRoute>('overview');
  const [globalSearch, setGlobalSearch] = useState('');
  const [externalNewSaleOpen, setExternalNewSaleOpen] = useState(false);
  const [externalNewExpenseOpen, setExternalNewExpenseOpen] = useState(false);

  if (authLoading || (firebaseUser && workspaceLoading && memberships.length === 0)) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] flex flex-col items-center justify-center p-6">
        <div className="w-10 h-10 rounded-xl bg-[#101828] text-white font-bold text-sm flex items-center justify-center mb-3 animate-pulse">
          BP
        </div>
        <p className="text-xs font-medium text-[#667085]">Loading BizPilot AI workspace...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthScreen />;
  }

  if (memberships.length === 0 || !activeBusiness) {
    return <OnboardingWizard />;
  }

  const handleOpenNewSale = () => {
    setRoute('sales');
    setExternalNewSaleOpen(true);
  };

  const handleOpenNewExpense = () => {
    setRoute('expenses');
    setExternalNewExpenseOpen(true);
  };

  return (
    <AppShell route={route} onNavigate={setRoute} globalSearch={globalSearch} onGlobalSearch={setGlobalSearch}>
      {route === 'overview' && (
        <DashboardPage
          onNavigate={setRoute}
          onOpenNewSale={handleOpenNewSale}
          onOpenNewExpense={handleOpenNewExpense}
        />
      )}
      {route === 'sales' && (
        <SalesPage
          globalSearch={globalSearch}
          externalNewSaleOpen={externalNewSaleOpen}
          onCloseExternalNewSale={() => setExternalNewSaleOpen(false)}
        />
      )}
      {route === 'inventory' && <InventoryPage globalSearch={globalSearch} />}
      {route === 'expenses' && (
        <ExpensesPage
          globalSearch={globalSearch}
          externalNewExpenseOpen={externalNewExpenseOpen}
          onCloseExternalNewExpense={() => setExternalNewExpenseOpen(false)}
        />
      )}
      {route === 'customers' && <CustomersPage globalSearch={globalSearch} />}
      {route === 'suppliers' && <SuppliersPage globalSearch={globalSearch} />}
      {route === 'reports' && <ReportsPage />}
      {route === 'assistant' && <AssistantPage />}
      {route === 'employees' && <EmployeesPage />}
      {route === 'settings' && <SettingsPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <WorkspaceRouter />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
