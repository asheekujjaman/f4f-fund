import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  CloudUpload,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ThemeSwitcher } from './ThemeSwitcher';
import { TxModal } from './TxModal';

const NAV = [
  { to: '/', label: 'Dashboard', Icon: LayoutDashboard, section: 'Overview' },
  { to: '/savings', label: 'Monthly Savings', Icon: CalendarCheck2, section: 'Overview' },
  { to: '/dues', label: 'Dues & Late Fee', Icon: AlertCircle, section: 'Overview' },
  { to: '/revenue', label: 'Revenue & Expense', Icon: TrendingUp, section: 'Funds' },
  { to: '/investments', label: 'Investments', Icon: Briefcase, section: 'Funds' },
  { to: '/bank', label: 'Bank & Cash', Icon: Building2, section: 'Funds' },
  { to: '/ledger', label: 'All Transactions', Icon: ReceiptText, section: 'Funds' },
  { to: '/members', label: 'Members', Icon: Users, section: 'Group' },
  { to: '/rules', label: 'Rules & Notices', Icon: BookOpen, section: 'Group' },
  { to: '/logs', label: 'Activity Log', Icon: History, section: 'Group' },
  { to: '/backup', label: 'Excel Backup', Icon: FileSpreadsheet, section: 'Admin' },
  { to: '/settings', label: 'Admin & Roles', Icon: Settings, section: 'Admin' },
];

export function Layout({ children }: { children: ReactNode }) {
  const { settings, username, role, canEdit, ghSync, ghSyncState, logout } = useApp();
  const [drawer, setDrawer] = useState(false);
  const [quickTx, setQuickTx] = useState(false);

  const roleLabel = role === 'super' ? 'Super Admin' : role === 'accountant' ? 'Accountant' : 'Member (View)';

  let lastSection = '';

  return (
    <>
      <header className="mobile-header">
        <div className="row">
          <button type="button" className="btn ghost icon-only" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Menu size={22} />
          </button>
          <div className="brand">
            <div className="brand-logo">F4F</div>
            <div>
              <b style={{ fontSize: 15 }}>{settings.groupName || 'F4F'}</b>
            </div>
          </div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <ThemeSwitcher compact />
          {canEdit && (
            <button type="button" className="btn primary sm" onClick={() => setQuickTx(true)}>
              <Plus size={16} /> Entry
            </button>
          )}
        </div>
      </header>

      {drawer && <div className="sidebar-scrim show-sm" onClick={() => setDrawer(false)} />}

      <div className="app">
        <aside className={`sidebar${drawer ? ' open' : ''}`}>
          <div className="row between" style={{ paddingRight: 4 }}>
            <div className="brand">
              <div className="brand-logo">F4F</div>
              <div>
                <b>{settings.groupName || 'F4F'}</b>
                <small>Funding Group Portal</small>
              </div>
            </div>
            <button
              type="button"
              className="btn ghost icon-only show-sm"
              style={{ color: '#fff' }}
              onClick={() => setDrawer(false)}
              aria-label="Close menu"
            >
              <X size={20} />
            </button>
          </div>

          {canEdit && (
            <button
              type="button"
              className="btn primary"
              style={{ margin: '0 6px 10px' }}
              onClick={() => {
                setDrawer(false);
                setQuickTx(true);
              }}
            >
              <Plus size={17} /> Quick Entry
            </button>
          )}

          {NAV.map(({ to, label, Icon, section }) => {
            const showHead = section !== lastSection;
            lastSection = section;
            return (
              <div key={to}>
                {showHead && <div className="nav-section">{section}</div>}
                <NavLink
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                  onClick={() => setDrawer(false)}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </NavLink>
              </div>
            );
          })}

          <div className="sidebar-foot stack" style={{ gap: 10, padding: '14px 8px 4px' }}>
            {canEdit && ghSync.enabled && (
              <NavLink
                to="/backup"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '7px 10px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 600,
                }}
                onClick={() => setDrawer(false)}
              >
                {ghSyncState === 'syncing' ? (
                  <>
                    <CloudUpload size={14} />
                    <span>Syncing Excel to GitHub…</span>
                  </>
                ) : ghSyncState === 'error' ? (
                  <>
                    <AlertCircle size={14} color="#ff8a9a" />
                    <span>GitHub Excel Sync Error</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} color="#4be3a4" />
                    <span>GitHub Excel Auto-Sync ON</span>
                  </>
                )}
              </NavLink>
            )}

            <div>
              <div style={{ fontSize: 11, opacity: 0.65, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Color Theme
              </div>
              <ThemeSwitcher />
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.07)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, color: '#fff', fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {username}
                </div>
                <div className="row" style={{ gap: 4, fontSize: 12, opacity: 0.8 }}>
                  <ShieldCheck size={13} />
                  <span>{roleLabel}</span>
                </div>
              </div>
              <button
                type="button"
                className="btn ghost icon-only"
                style={{ color: '#fff' }}
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>
        </aside>

        <main className="main">{children}</main>
      </div>

      <nav className="bottom-nav">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
          <LayoutDashboard size={20} />
          <span>Home</span>
        </NavLink>
        <NavLink to="/savings" className={({ isActive }) => (isActive ? 'active' : '')}>
          <CalendarCheck2 size={20} />
          <span>Savings</span>
        </NavLink>
        <NavLink to="/dues" className={({ isActive }) => (isActive ? 'active' : '')}>
          <AlertCircle size={20} />
          <span>Dues</span>
        </NavLink>
        <NavLink to="/bank" className={({ isActive }) => (isActive ? 'active' : '')}>
          <Building2 size={20} />
          <span>Bank</span>
        </NavLink>
        <button type="button" onClick={() => setDrawer(true)}>
          <Menu size={20} />
          <span>More</span>
        </button>
      </nav>

      {quickTx && <TxModal onClose={() => setQuickTx(false)} />}
    </>
  );
}
