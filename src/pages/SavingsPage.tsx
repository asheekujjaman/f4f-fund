import { useMemo, useState, type FormEvent } from 'react';
import { CalendarCheck2, CheckSquare, Eye, EyeOff, Plus, Save } from 'lucide-react';
import { Modal } from '../components/Modal';
import { TxModal } from '../components/TxModal';
import { useApp } from '../context/AppContext';
import { canWriteTx, expectedForMonth, savingsGrid } from '../lib/calc';
import { saveTxMany } from '../lib/db';
import { currentMonth, fmtMonth, money, monthRange, num, todayISO } from '../lib/format';
import type { Member, Tx } from '../types';

export function SavingsPage() {
  const { members, txs, settings, role, roles, canEdit, username } = useApp();
  const [showLeft, setShowLeft] = useState(false);
  const [editTx, setEditTx] = useState<Partial<Tx> | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  const visibleMembers = useMemo(
    () => members.filter((m) => (showLeft ? true : m.status === 'active')),
    [members, showLeft],
  );

  const grid = useMemo(() => savingsGrid(txs), [txs]);

  // Also track refunds per month so negative exit months show clearly when viewing left members
  const refundGrid = useMemo(() => {
    const g = new Map<string, Map<string, number>>();
    for (const t of txs) {
      if (t.type !== 'savings_refund' || !t.memberId) continue;
      const m = t.month || t.date.slice(0, 7);
      if (!g.has(m)) g.set(m, new Map());
      const row = g.get(m)!;
      row.set(t.memberId, (row.get(t.memberId) || 0) + t.amount);
    }
    return g;
  }, [txs]);

  const months = useMemo(() => {
    let latest = currentMonth();
    for (const t of txs) {
      if (t.type === 'savings' || t.type === 'savings_refund') {
        const m = t.month || t.date.slice(0, 7);
        if (m > latest) latest = m;
      }
    }
    const start = settings.startMonth <= latest ? settings.startMonth : latest;
    return monthRange(start, latest);
  }, [txs, settings.startMonth]);

  const memberTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of members) map.set(m.id, 0);
    for (const t of txs) {
      if (!t.memberId) continue;
      if (t.type === 'savings') map.set(t.memberId, (map.get(t.memberId) || 0) + t.amount);
      if (t.type === 'savings_refund') map.set(t.memberId, (map.get(t.memberId) || 0) - t.amount);
    }
    return map;
  }, [members, txs]);

  const grandTotal = visibleMembers.reduce((s, m) => s + (memberTotals.get(m.id) || 0), 0);

  const handleCellClick = (m: Member, month: string) => {
    if (!canEdit) return;
    const existing = txs.find((t) => t.type === 'savings' && t.memberId === m.id && (t.month || t.date.slice(0, 7)) === month);
    if (existing) {
      setEditTx(existing);
    } else {
      const exp = expectedForMonth(month, m, settings) || settings.monthlyAmount;
      setEditTx({
        type: 'savings',
        memberId: m.id,
        month,
        date: todayISO(),
        amount: exp,
      });
    }
  };

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>Monthly Savings Grid</h1>
          <p>
            Initial {money(settings.initialAmount)} ({fmtMonth(settings.startMonth)}) • Monthly {money(settings.monthlyAmount)} • Due by{' '}
            {settings.dueDay}th
          </p>
        </div>
        <div className="topbar-actions">
          {members.some((m) => m.status === 'left') && (
            <button type="button" className="btn" onClick={() => setShowLeft((s) => !s)}>
              {showLeft ? <EyeOff size={16} /> : <Eye size={16} />}
              {showLeft ? 'Hide Left Members' : 'Show Left Members'}
            </button>
          )}
          {canEdit && (
            <>
              <button type="button" className="btn" onClick={() => setBulkOpen(true)}>
                <CheckSquare size={16} /> Bulk Month Entry
              </button>
              <button type="button" className="btn primary" onClick={() => setEditTx({ type: 'savings' })}>
                <Plus size={16} /> Add Deposit
              </button>
            </>
          )}
        </div>
      </div>

      {visibleMembers.length === 0 ? (
        <div className="card empty">
          <CalendarCheck2 size={32} />
          <div>No members found. Add members or import your Excel workbook first.</div>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="grid-table">
            <thead>
              <tr>
                <th>Month</th>
                <th className="num">P.M.T (Total)</th>
                {visibleMembers.map((m) => (
                  <th key={m.id} className="num">
                    {m.name}
                    {m.status === 'left' ? ' (Left)' : ''}
                  </th>
                ))}
              </tr>
              <tr style={{ background: 'var(--primary-soft)' }}>
                <td style={{ background: 'var(--primary-soft)', fontWeight: 800 }}>P.P.T (Net)</td>
                <td className="num" style={{ fontWeight: 800 }}>
                  {money(grandTotal)}
                </td>
                {visibleMembers.map((m) => (
                  <td key={m.id} className="num" style={{ fontWeight: 800 }}>
                    {money(memberTotals.get(m.id) || 0)}
                  </td>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...months].reverse().map((ym) => {
                const row = grid.get(ym);
                const refRow = refundGrid.get(ym);
                const rowTotal = visibleMembers.reduce(
                  (s, m) => s + (row?.get(m.id) || 0) - (refRow?.get(m.id) || 0),
                  0,
                );
                return (
                  <tr key={ym}>
                    <td>{fmtMonth(ym)}</td>
                    <td className="num" style={{ fontWeight: 700 }}>
                      {num(rowTotal)}
                    </td>
                    {visibleMembers.map((m) => {
                      const paid = row?.get(m.id) || 0;
                      const refunded = refRow?.get(m.id) || 0;
                      const net = paid - refunded;
                      const exp = expectedForMonth(ym, m, settings);
                      let cls = 'na';
                      let text = '—';
                      if (refunded > 0) {
                        cls = 'neg';
                        text = num(net);
                      } else if (paid > 0 && paid >= exp) {
                        cls = 'paid';
                        text = num(paid);
                      } else if (paid > 0) {
                        cls = 'partial';
                        text = num(paid);
                      } else if (exp > 0) {
                        cls = 'unpaid';
                        text = '0';
                      }
                      return (
                        <td
                          key={m.id}
                          className="num"
                          style={{ cursor: canEdit ? 'pointer' : 'default' }}
                          onClick={() => handleCellClick(m, ym)}
                          title={canEdit ? `Click to record/edit ${m.name} (${fmtMonth(ym)})` : undefined}
                        >
                          <span className={`cell ${cls}`}>{text}</span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editTx && (
        <TxModal
          initial={editTx}
          allowedTypes={['savings', 'savings_refund']}
          title={editTx.id ? 'Edit Savings Entry' : 'Record Savings Deposit'}
          onClose={() => setEditTx(null)}
        />
      )}

      {bulkOpen && (
        <BulkMonthModal
          onClose={() => setBulkOpen(false)}
          role={role}
          accountantSince={roles.accountantSince}
          canWrite={(d) => canWriteTx(role, roles, d)}
          username={username}
        />
      )}
    </div>
  );
}

function BulkMonthModal({
  onClose,
  accountantSince,
  canWrite,
  username,
}: {
  onClose: () => void;
  role: string;
  accountantSince: string | null;
  canWrite: (d: string) => boolean;
  username: string;
}) {
  const { members, txs, settings } = useApp();
  const [month, setMonth] = useState(currentMonth());
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState(String(settings.monthlyAmount));
  const grid = useMemo(() => savingsGrid(txs), [txs]);

  const active = members.filter((m) => m.status === 'active');
  const [selected, setSelected] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const m of active) {
      const paid = grid.get(currentMonth())?.get(m.id) || 0;
      init[m.id] = paid === 0;
    }
    return init;
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleMonthChange = (ym: string) => {
    setMonth(ym);
    const amt = ym === settings.startMonth ? settings.initialAmount : settings.monthlyAmount;
    setAmount(String(amt));
    const next: Record<string, boolean> = {};
    for (const m of active) next[m.id] = (grid.get(ym)?.get(m.id) || 0) === 0;
    setSelected(next);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!canWrite(date)) {
      setErr(`Entry date must be on or after ${accountantSince}.`);
      return;
    }
    const amt = Number(amount);
    const chosen = active.filter((m) => selected[m.id]);
    if (!amt || amt <= 0 || chosen.length === 0) {
      setErr('Select at least one member and enter a valid amount.');
      return;
    }
    setBusy(true);
    try {
      await saveTxMany(
        chosen.map((m) => ({
          type: 'savings',
          date,
          month,
          memberId: m.id,
          amount: amt,
          note: `Monthly savings (${fmtMonth(month)})`,
        })),
        username,
        `Bulk savings (${fmtMonth(month)}) for ${chosen.length} members`,
      );
      onClose();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to save bulk entries.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Bulk Monthly Savings Collection"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="bulk-form" className="btn primary" disabled={busy}>
            <Save size={16} /> {busy ? 'Saving…' : 'Record Selected'}
          </button>
        </>
      }
    >
      <form id="bulk-form" onSubmit={handleSubmit} className="stack">
        {err && <div className="alert error">{err}</div>}
        <div className="form-grid">
          <label className="field">
            <span>Savings Month</span>
            <input type="month" className="input" value={month} onChange={(e) => handleMonthChange(e.target.value)} required />
          </label>
          <label className="field">
            <span>Collection Date</span>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="field">
            <span>Amount per Member (৳)</span>
            <input type="number" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </label>
        </div>

        <div>
          <div className="muted small" style={{ marginBottom: 8, fontWeight: 600 }}>
            Members (unpaid for {fmtMonth(month)} are pre-checked):
          </div>
          <div className="checkbox-list">
            {active.map((m) => {
              const already = grid.get(month)?.get(m.id) || 0;
              return (
                <label key={m.id} className="check">
                  <input
                    type="checkbox"
                    checked={Boolean(selected[m.id])}
                    onChange={(e) => setSelected((p) => ({ ...p, [m.id]: e.target.checked }))}
                  />
                  <span>
                    {m.name} {already > 0 ? <small className="muted">(paid {num(already)})</small> : null}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </form>
    </Modal>
  );
}
