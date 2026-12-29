import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Plus, TrendingUp } from 'lucide-react';
import { TxModal } from '../components/TxModal';
import { useApp } from '../context/AppContext';
import { computeSummary, TX_META } from '../lib/calc';
import { fmtDate, money } from '../lib/format';
import type { Tx } from '../types';

export function RevenuePage() {
  const { txs, members, canEdit, memberName } = useApp();
  const [modalTx, setModalTx] = useState<Partial<Tx> | null>(null);

  const sum = computeSummary(txs);
  const revTxs = txs.filter((t) => t.type === 'revenue' || t.type === 'profit_payout' || t.type === 'expense');
  const payouts = revTxs.filter((t) => t.type === 'profit_payout').reduce((a, t) => a + t.amount, 0);
  const expenses = revTxs.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const activeCount = members.filter((m) => m.status === 'active').length;

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>Revenue & Profit Distribution</h1>
          <p>Land lease returns, seasonal paddy profits, member exit profit settlements & expenses</p>
        </div>
        {canEdit && (
          <div className="topbar-actions">
            <button type="button" className="btn" onClick={() => setModalTx({ type: 'expense' })}>
              <ArrowDownRight size={16} /> Record Expense
            </button>
            <button type="button" className="btn primary" onClick={() => setModalTx({ type: 'revenue' })}>
              <Plus size={16} /> Add Revenue
            </button>
          </div>
        )}
      </div>

      <div className="grid stats">
        <div className="card stat hero">
          <div className="icon">
            <TrendingUp size={20} />
          </div>
          <div className="label">Net Revenue Balance</div>
          <div className="value">{money(sum.revenue)}</div>
          <div className="hint">{activeCount > 0 ? `${money(sum.revenue / activeCount)} equal share / member` : 'Added to Total Capital'}</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <ArrowUpRight size={20} />
          </div>
          <div className="label">Gross Revenue Earned</div>
          <div className="value">{money(sum.grossRevenue)}</div>
          <div className="hint">Total earnings before payouts</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <ArrowDownRight size={20} />
          </div>
          <div className="label">Exit Profit Paid Out</div>
          <div className="value">{money(payouts)}</div>
          <div className="hint">General expenses: {money(expenses)}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Revenue & Expense Entries ({revTxs.length})</h3>
        </div>
        {revTxs.length === 0 ? (
          <div className="empty">No revenue or expense entries yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th className="num">Amount</th>
                  <th>Purpose / Comment</th>
                </tr>
              </thead>
              <tbody>
                {revTxs.map((t) => {
                  const meta = TX_META[t.type];
                  return (
                    <tr
                      key={t.id}
                      style={{ cursor: canEdit ? 'pointer' : 'default' }}
                      onClick={() => canEdit && setModalTx(t)}
                    >
                      <td>{fmtDate(t.date)}</td>
                      <td>
                        <span className={`badge ${meta.sign > 0 ? 'in' : 'out'}`}>{meta.short}</span>
                        {t.memberId ? ` • ${memberName(t.memberId)}` : ''}
                      </td>
                      <td className={`num ${meta.sign > 0 ? 'amount-in' : 'amount-out'}`}>
                        {meta.sign > 0 ? '+' : '−'}
                        {money(t.amount)}
                      </td>
                      <td className="wrap-text bn">{t.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalTx && (
        <TxModal
          initial={modalTx}
          allowedTypes={['revenue', 'profit_payout', 'expense']}
          title={modalTx.id ? 'Edit Revenue / Expense' : 'Add Revenue / Expense'}
          onClose={() => setModalTx(null)}
        />
      )}
    </div>
  );
}
