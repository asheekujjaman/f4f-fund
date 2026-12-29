import { useState } from 'react';
import { AlertCircle, CheckCircle2, Coins, MinusCircle, Plus } from 'lucide-react';
import { TxModal } from '../components/TxModal';
import { useApp } from '../context/AppContext';
import { computeSummary, lateFeeSuggestions, memberStats } from '../lib/calc';
import { currentMonth, fmtDate, fmtMonth, money, todayISO } from '../lib/format';
import type { Tx } from '../types';

export function DuesPage() {
  const { members, txs, settings, canEdit, memberName } = useApp();
  const [modalTx, setModalTx] = useState<Partial<Tx> | null>(null);

  const sum = computeSummary(txs);
  const stats = memberStats(members, txs, settings).filter((s) => s.member.status === 'active');
  const totalDues = stats.reduce((a, s) => a + s.due, 0);
  const suggestions = lateFeeSuggestions(members, txs, settings);
  const lateTxs = txs.filter((t) => t.type === 'late_fee' || t.type === 'late_fee_expense');
  const collected = lateTxs.filter((t) => t.type === 'late_fee').reduce((a, t) => a + t.amount, 0);
  const spent = lateTxs.filter((t) => t.type === 'late_fee_expense').reduce((a, t) => a + t.amount, 0);

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>Dues & Separate Late-Fee Fund</h1>
          <p>
            Rule 5: Deposit due by {settings.dueDay}th • {money(settings.fineAmount)} fine applies after {settings.fineDay}th • Late fees stay
            in a separate fund
          </p>
        </div>
        {canEdit && (
          <div className="topbar-actions">
            <button type="button" className="btn" onClick={() => setModalTx({ type: 'late_fee_expense' })}>
              <MinusCircle size={16} /> Late-Fee Expense
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => setModalTx({ type: 'late_fee', amount: settings.fineAmount })}
            >
              <Plus size={16} /> Record Late Fee
            </button>
          </div>
        )}
      </div>

      <div className="grid stats">
        <div className="card stat">
          <div className="icon">
            <AlertCircle size={20} />
          </div>
          <div className="label">Total Outstanding Dues</div>
          <div className="value">{money(totalDues)}</div>
          <div className="hint">Up to {fmtMonth(currentMonth())}</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <Coins size={20} />
          </div>
          <div className="label">Late-Fee In Hand</div>
          <div className="value">{money(sum.lateFee)}</div>
          <div className="hint">Separate from Total Capital</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <CheckCircle2 size={20} />
          </div>
          <div className="label">Total Fines Collected</div>
          <div className="value">{money(collected)}</div>
          <div className="hint">Spent from fund: {money(spent)}</div>
        </div>
      </div>

      {canEdit && suggestions.length > 0 && (
        <div className="card" style={{ borderLeft: '4px solid var(--warn)' }}>
          <div className="card-head">
            <h3>
              <AlertCircle size={18} color="var(--warn)" /> Auto Late-Fee Suggestions ({fmtMonth(suggestions[0].month)})
            </h3>
          </div>
          <div className="row wrap" style={{ gap: 10 }}>
            {suggestions.map(({ member, month }) => (
              <button
                key={member.id}
                type="button"
                className="btn sm"
                onClick={() =>
                  setModalTx({
                    type: 'late_fee',
                    memberId: member.id,
                    month,
                    date: todayISO(),
                    amount: settings.fineAmount,
                    note: `Late fee for ${fmtMonth(month)}`,
                  })
                }
              >
                <Plus size={14} /> {member.name} ({money(settings.fineAmount)})
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid two">
        <div className="card">
          <div className="card-head">
            <h3>Member Dues Breakdown</h3>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th className="num">Expected</th>
                  <th className="num">Paid</th>
                  <th className="num">Due</th>
                  <th className="num">Fines Paid</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={s.member.id}>
                    <td style={{ fontWeight: 700 }}>{s.member.name}</td>
                    <td className="num">{money(s.expected)}</td>
                    <td className="num">{money(s.paid)}</td>
                    <td className="num">
                      {s.due > 0 ? <span className="badge out">{money(s.due)}</span> : <span className="badge in">৳0</span>}
                    </td>
                    <td className="num">{money(s.lateFees)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Late-Fee Ledger</h3>
          </div>
          {lateTxs.length === 0 ? (
            <div className="empty">No late-fee entries yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Person / Type</th>
                    <th className="num">Amount</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {lateTxs.map((t) => (
                    <tr
                      key={t.id}
                      style={{ cursor: canEdit ? 'pointer' : 'default' }}
                      onClick={() => canEdit && setModalTx(t)}
                    >
                      <td>{fmtDate(t.date)}</td>
                      <td style={{ fontWeight: 600 }}>
                        {t.type === 'late_fee' ? memberName(t.memberId) : <span className="badge out">Fund Cost</span>}
                      </td>
                      <td className={`num ${t.type === 'late_fee' ? 'amount-in' : 'amount-out'}`}>
                        {t.type === 'late_fee' ? '+' : '−'}
                        {money(t.amount)}
                      </td>
                      <td className="bn">{t.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {modalTx && (
        <TxModal
          initial={modalTx}
          allowedTypes={['late_fee', 'late_fee_expense']}
          title={modalTx.id ? 'Edit Late-Fee Entry' : 'Record Late-Fee Entry'}
          onClose={() => setModalTx(null)}
        />
      )}
    </div>
  );
}
