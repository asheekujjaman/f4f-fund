import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AppProvider, useApp } from './context/AppContext';
import { isConfigured } from './firebase-config';
import { BackupPage } from './pages/BackupPage';
import { BankPage } from './pages/BankPage';
import { DashboardPage } from './pages/DashboardPage';
import { DuesPage } from './pages/DuesPage';
import { InvestmentsPage } from './pages/InvestmentsPage';
import { LedgerPage } from './pages/LedgerPage';
import { LoginPage } from './pages/LoginPage';
import { LogsPage } from './pages/LogsPage';
import { MembersPage } from './pages/MembersPage';
import { RevenuePage } from './pages/RevenuePage';
import { RulesPage } from './pages/RulesPage';
import { SavingsPage } from './pages/SavingsPage';
import { SettingsPage } from './pages/SettingsPage';

function Gate() {
  const { user, authReady, dataReady, needsInit, denied } = useApp();

  if (!isConfigured) return <LoginPage />;

  if (!authReady || (user && !dataReady)) {
    return (
      <div className="center-screen">
        <div className="stack" style={{ alignItems: 'center', gap: 12 }}>
          <div className="spinner" />
          <div className="muted small">Loading F4F Group Portal…</div>
        </div>
      </div>
    );
  }

  if (!user || needsInit || denied) {
    return <LoginPage />;
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/savings" element={<SavingsPage />} />
        <Route path="/dues" element={<DuesPage />} />
        <Route path="/revenue" element={<RevenuePage />} />
        <Route path="/investments" element={<InvestmentsPage />} />
        <Route path="/bank" element={<BankPage />} />
        <Route path="/ledger" element={<LedgerPage />} />
        <Route path="/members" element={<MembersPage />} />
        <Route path="/rules" element={<RulesPage />} />
        <Route path="/logs" element={<LogsPage />} />
        <Route path="/backup" element={<BackupPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Gate />
      </HashRouter>
    </AppProvider>
  );
}
