import { useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, Building2, Edit3, HandCoins, Plus, Save, Trash2, Wallet } from 'lucide-react';
import { Modal } from '../components/Modal';
import { TxModal } from '../components/TxModal';
import { useApp } from '../context/AppContext';
import { computeSummary } from '../lib/calc';
import { saveCashHolders } from '../lib/db';
import { fmtDate, money } from '../lib/format';
import type { CashHolder, Tx } from '../types';

export function BankPage() {
  const { txs, settings, canEdit, username } = useApp();
  const [modalTx, setModalTx] = useState<Partial<Tx> | null>(null);
  const [editHolders, setEditHolders] = useState(false);

  const sum = computeSummary(txs);
  const bankTxs = txs.filter((t) => t.type === 'bank_deposit' || t.type === 'bank_withdraw');
  const deposited = bankTxs.filter((t) => t.type === 'bank_deposit').reduce((a, t) => a + t.amount, 0);
  const withdrawn = bankTxs.filter((t) => t.type === 'bank_withdraw').reduce((a, t) => a + t.amount, 0);
  const holderSum = (settings.cashHolders || []).reduce((a, h) => a + (Number(h.amount) || 0), 0);

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>Bank Account & Cash In Hand</h1>
          <p>Bank deposits, withdrawals, and who holds physical cash right now</p>
        </div>
        {canEdit && (
          <div className="topbar-actions">
            <button type="button" className="btn" onClick={() => setModalTx({ type: 'bank_withdraw' })}>
              <ArrowDownLeft size={16} /> Bank Withdraw
            </button>
            <button type="button" className="btn primary" onClick={() => setModalTx({ type: 'bank_deposit' })}>
              <Plus size={16} /> Bank Deposit
            </button>
          </div>
        )}
      </div>

      <div className="grid stats">
        <div className="card stat hero">
          <div className="icon">
            <Building2 size={20} />
          </div>
          <div className="label">Current Bank Balance</div>
          <div className="value">{money(sum.bank)}</div>
          <div className="hint">
            In: {money(deposited)} • Out: {money(withdrawn)}
          </div>
        </div>

        <div className="card stat">
          <div className="icon">
            <Wallet size={20} />
          </div>
          <div className="label">Calculated Cash In Hand</div>
          <div className="value">{money(sum.cashInHand)}</div>
          <div className="hint">Capital − Active Invested − Bank</div>
        </div>

        <div className="card stat">
          <div className="icon">
            <HandCoins size={20} />
          </div>
          <div className="label">Assigned to Holders</div>
          <div className="value">{money(holderSum)}</div>
          <div className="hint">
            {Math.round(holderSum - sum.cashInHand) === 0
              ? 'Matches Cash In Hand'
              : `Difference: ${money(holderSum - sum.cashInHand)}`}
          </div>
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <div className="card-head">
            <h3>
              <Building2 size={18} /> Bank Transactions ({bankTxs.length})
            </h3>
          </div>
          {bankTxs.length === 0 ? (
            <div className="empty">No bank deposits or withdrawals recorded yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th className="num">Amount</th>
                    <th>Deposited By / Slip Note</th>
                  </tr>
                </thead>
                <tbody>
                  {bankTxs.map((t) => (
                    <tr
                      key={t.id}
                      style={{ cursor: canEdit ? 'pointer' : 'default' }}
                      onClick={() => canEdit && setModalTx(t)}
                    >
                      <td>{fmtDate(t.date)}</td>
                      <td>
                        {t.type === 'bank_deposit' ? (
                          <span className="badge in">
                            <ArrowUpRight size={12} /> Deposit
                          </span>
                        ) : (
                          <span className="badge out">
                            <ArrowDownLeft size={12} /> Withdraw
                          </span>
                        )}
                      </td>
                      <td className={`num ${t.type === 'bank_deposit' ? 'amount-in' : 'amount-out'}`}>
                        {t.type === 'bank_deposit' ? '+' : '−'}
                        {money(t.amount)}
                      </td>
                      <td className="wrap-text bn">{t.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>
              <HandCoins size={18} /> In-Hand Amount Details
            </h3>
            {canEdit && (
              <button type="button" className="btn sm" onClick={() => setEditHolders(true)}>
                <Edit3 size={14} /> Edit Holders
              </button>
            )}
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            Replaces Excel hard-coded formulas with a clear breakdown of who is currently holding physical cash ({money(sum.cashInHand)}).
          </p>

          {(settings.cashHolders || []).length === 0 ? (
            <div className="empty">No cash holders listed yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Holder Name</th>
                    <th className="num">In-Hand Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {settings.cashHolders.map((h, i) => (
                    <tr key={i}>
                      <td style={{ fontWeight: 700 }}>{h.name}</td>
                      <td className="num">{money(h.amount)}</td>
                    </tr>
                  ))}
                  <tr style={{ background: 'var(--surface-2)', fontWeight: 800 }}>
                    <td>Total Held</td>
                    <td className="num">{money(holderSum)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {modalTx && (
        <TxModal
          initial={modalTx}
          allowedTypes={['bank_deposit', 'bank_withdraw']}
          title={modalTx.id ? 'Edit Bank Entry' : 'Record Bank Entry'}
          onClose={() => setModalTx(null)}
        />
      )}

      {editHolders && (
        <CashHoldersModal
          initial={settings.cashHolders || []}
          expectedTotal={sum.cashInHand}
          username={username}
          onClose={() => setEditHolders(false)}
        />
      )}
    </div>
  );
}

function CashHoldersModal({
  initial,
  expectedTotal,
  username,
  onClose,
}: {
  initial: CashHolder[];
  expectedTotal: number;
  username: string;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Array<{ name: string; amount: string }>>(
    initial.length > 0 ? initial.map((r) => ({ name: r.name, amount: String(r.amount) })) : [{ name: '', amount: '' }],
  );
  const [busy, setBusy] = useState(false);

  const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const cleaned = rows
        .filter((r) => r.name.trim() !== '')
        .map((r) => ({ name: r.name.trim(), amount: Math.round((Number(r.amount) || 0) * 100) / 100 }));
      await saveCashHolders(cleaned, username);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Edit Cash-In-Hand Holders"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="holders-form" className="btn primary" disabled={busy}>
            <Save size={16} /> {busy ? 'Saving…' : 'Save Breakdown'}
          </button>
        </>
      }
    >
      <form id="holders-form" onSubmit={handleSubmit} className="stack">
        <div className="alert">
          <div>
            Calculated Cash In Hand: <b>{money(expectedTotal)}</b> • Current rows sum: <b>{money(total)}</b> (Diff:{' '}
            <b>{money(total - expectedTotal)}</b>)
          </div>
        </div>

        {rows.map((r, idx) => (
          <div key={idx} className="row" style={{ gap: 8 }}>
            <input
              className="input"
              placeholder="Member / Holder name"
              value={r.name}
              onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
            />
            <input
              type="number"
              step="any"
              className="input"
              style={{ maxWidth: 160 }}
              placeholder="Amount"
              value={r.amount}
              onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))}
            />
            <button
              type="button"
              className="btn ghost icon-only"
              onClick={() => setRows((p) => p.filter((_, i) => i !== idx))}
              aria-label="Remove row"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}

        <button type="button" className="btn sm" onClick={() => setRows((p) => [...p, { name: '', amount: '' }])}>
          <Plus size={14} /> Add Holder Row
        </button>
      </form>
    </Modal>
  );
}
