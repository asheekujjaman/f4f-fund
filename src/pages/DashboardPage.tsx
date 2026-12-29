import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Building2,
  Coins,
  FileSpreadsheet,
  HandCoins,
  Landmark,
  PiggyBank,
  Plus,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { TxModal } from '../components/TxModal';
import { useApp } from '../context/AppContext';
import { computeSummary, memberStats, TX_META } from '../lib/calc';
import { fmtDate, money } from '../lib/format';
import type { Tx } from '../types';

export function DashboardPage() {
  const { members, txs, settings, roles, myMember, role, canEdit, isSuper, memberName } = useApp();
  const [editTx, setEditTx] = useState<Partial<Tx> | null>(null);

  const sum = computeSummary(txs);
  const stats = memberStats(members, txs, settings);
  const activeStats = stats.filter((s) => s.member.status === 'active');
  const myStat = myMember ? stats.find((s) => s.member.id === myMember.id) : null;
  const perHeadProfit = activeStats.length > 0 ? sum.revenue / activeStats.length : 0;

  const holderSum = (settings.cashHolders || []).reduce((acc, h) => acc + (Number(h.amount) || 0), 0);
  const accMember = roles.accountant ? members.find((m) => m.id === roles.accountant) : null;

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>{settings.groupName || 'F4F'} Overview</h1>
          <p>
            {activeStats.length} active members
            {accMember ? ` • Current Accountant: ${accMember.name} (since ${fmtDate(roles.accountantSince)})` : ''}
          </p>
        </div>
        <div className="topbar-actions">
          {isSuper && txs.length === 0 && (
            <Link to="/backup" className="btn primary">
              <FileSpreadsheet size={16} /> Import Existing Excel
            </Link>
          )}
          {canEdit && (
            <button type="button" className="btn primary" onClick={() => setEditTx({})}>
              <Plus size={16} /> Add Transaction
            </button>
          )}
        </div>
      </div>

      {myStat && (
        <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
          <div className="row between wrap" style={{ gap: 16 }}>
            <div className="row" style={{ gap: 12 }}>
              <div className="avatar" style={{ width: 44, height: 44, fontSize: 16 }}>
                {myStat.member.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="row" style={{ gap: 8 }}>
                  <b>{myStat.member.name}</b>
                  <span className="badge primary">
                    <ShieldCheck size={12} />
                    {role === 'super' ? 'Super Admin' : role === 'accountant' ? 'Accountant' : 'Member'}
                  </span>
                </div>
                <div className="muted small">
                  Saved {money(myStat.balance)} of {money(myStat.expected)} expected • Equal profit share est.{' '}
                  <b>{money(perHeadProfit)}</b>
                </div>
              </div>
            </div>
            <div className="row" style={{ gap: 12 }}>
              {myStat.due > 0 ? (
                <span className="badge out" style={{ fontSize: 13, padding: '5px 12px' }}>
                  Due: {money(myStat.due)}
                </span>
              ) : (
                <span className="badge in" style={{ fontSize: 13, padding: '5px 12px' }}>
                  <UserCheck size={14} /> No Dues
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid stats">
        <div className="card stat hero">
          <div className="icon">
            <Landmark size={20} />
          </div>
          <div className="label">Total Capital</div>
          <div className="value">{money(sum.capital)}</div>
          <div className="hint">Savings + Net Revenue</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <PiggyBank size={20} />
          </div>
          <div className="label">Savings Amount</div>
          <div className="value">{money(sum.savings)}</div>
          <div className="hint">{activeStats.length} active members</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <TrendingUp size={20} />
          </div>
          <div className="label">Total Net Revenue</div>
          <div className="value">{money(sum.revenue)}</div>
          <div className="hint">{money(perHeadProfit)} / active member</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <Building2 size={20} />
          </div>
          <div className="label">Bank Balance</div>
          <div className="value">{money(sum.bank)}</div>
          <div className="hint">Deposited in group bank</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <Briefcase size={20} />
          </div>
          <div className="label">Active Invested</div>
          <div className="value">{money(sum.invested)}</div>
          <div className="hint">Currently out in projects</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <Wallet size={20} />
          </div>
          <div className="label">Cash In Hand</div>
          <div className="value">{money(sum.cashInHand)}</div>
          <div className="hint">Separate Late Fee Fund: {money(sum.lateFee)}</div>
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <div className="card-head">
            <h3>
              <Coins size={18} /> Member Savings & Standing
            </h3>
            <Link to="/savings" className="btn sm ghost">
              Full Grid <ArrowRight size={14} />
            </Link>
          </div>

          {activeStats.length === 0 ? (
            <div className="empty">No active members yet. Add members or import your Excel sheet.</div>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              {activeStats.map((s) => {
                const pct = s.expected > 0 ? Math.min(100, Math.round((s.paid / s.expected) * 100)) : 100;
                return (
                  <div key={s.member.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="row between">
                      <div className="row" style={{ gap: 8 }}>
                        <span style={{ fontWeight: 700 }}>{s.member.name}</span>
                        {s.due > 0 ? (
                          <span className="badge warn">Due {money(s.due)}</span>
                        ) : (
                          <span className="badge in">Paid up</span>
                        )}
                      </div>
                      <span style={{ fontWeight: 700 }}>{money(s.balance)}</span>
                    </div>
                    <div className="progress">
                      <span style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head">
              <h3>
                <HandCoins size={18} /> In-Hand Cash Details
              </h3>
              <Link to="/bank" className="btn sm ghost">
                Manage <ArrowRight size={14} />
              </Link>
            </div>
            {(settings.cashHolders || []).length === 0 ? (
              <div className="muted small">
                Calculated Cash In Hand is <b>{money(sum.cashInHand)}</b>. Assign who holds physical cash on the Bank & Cash page.
              </div>
            ) : (
              <div>
                {settings.cashHolders.map((h, idx) => (
                  <div key={idx} className="list-item between">
                    <span style={{ fontWeight: 600 }}>{h.name}</span>
                    <b>{money(h.amount)}</b>
                  </div>
                ))}
                <div className="list-item between" style={{ borderTop: '1px solid var(--border)', marginTop: 4, paddingTop: 10 }}>
                  <span className="muted">Holder Total vs Calculated ({money(sum.cashInHand)})</span>
                  <span className={Math.round(holderSum - sum.cashInHand) === 0 ? 'badge in' : 'badge warn'}>
                    {Math.round(holderSum - sum.cashInHand) === 0
                      ? `Matched (${money(holderSum)})`
                      : `Diff: ${money(holderSum - sum.cashInHand)}`}
                  </span>
                </div>
              </div>
            )}

            <div
              className="row between"
              style={{
                marginTop: 12,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="row" style={{ gap: 8 }}>
                <AlertCircle size={16} color="var(--warn)" />
                <span className="small" style={{ fontWeight: 600 }}>
                  Separate Late Fee Fund (Not in Capital)
                </span>
              </div>
              <b>{money(sum.lateFee)}</b>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <h3>Recent Transactions</h3>
              <Link to="/ledger" className="btn sm ghost">
                View All <ArrowRight size={14} />
              </Link>
            </div>
            {txs.length === 0 ? (
              <div className="empty">No transactions recorded yet.</div>
            ) : (
              <div>
                {txs.slice(0, 6).map((t) => {
                  const meta = TX_META[t.type];
                  return (
                    <div
                      key={t.id}
                      className="list-item between"
                      style={{ cursor: canEdit ? 'pointer' : 'default' }}
                      onClick={() => canEdit && setEditTx(t)}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="row" style={{ gap: 6 }}>
                          <span className={`badge ${meta.tone === 'in' ? 'in' : meta.tone === 'out' ? 'out' : ''}`}>
                            {meta.short}
                          </span>
                          {t.memberId && <b style={{ fontSize: 14 }}>{memberName(t.memberId)}</b>}
                        </div>
                        <div className="muted small bn" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {fmtDate(t.date)} {t.note ? `• ${t.note}` : ''}
                        </div>
                      </div>
                      <span className={meta.tone === 'out' ? 'amount-out' : meta.tone === 'in' ? 'amount-in' : ''}>
                        {meta.sign < 0 ? '−' : '+'}
                        {money(t.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {editTx && <TxModal initial={editTx} onClose={() => setEditTx(null)} />}
    </div>
  );
}
