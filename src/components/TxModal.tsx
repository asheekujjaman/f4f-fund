import { useState, type FormEvent } from 'react';
import { AlertTriangle, Save, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canWriteTx, TX_META, TX_TYPES } from '../lib/calc';
import { deleteTx, saveTx } from '../lib/db';
import { currentMonth, fmtDate, todayISO } from '../lib/format';
import type { Tx, TxType } from '../types';
import { Modal } from './Modal';

interface TxModalProps {
  initial?: Partial<Tx>;
  allowedTypes?: TxType[];
  title?: string;
  onClose: () => void;
}

export function TxModal({ initial, allowedTypes, title, onClose }: TxModalProps) {
  const { members, investments, settings, role, roles, username, memberName } = useApp();
  const types = allowedTypes && allowedTypes.length > 0 ? allowedTypes : TX_TYPES;

  const [type, setType] = useState<TxType>(initial?.type || types[0]);
  const [date, setDate] = useState<string>(initial?.date || todayISO());
  const [month, setMonth] = useState<string>(initial?.month || initial?.date?.slice(0, 7) || currentMonth());
  const [memberId, setMemberId] = useState<string>(
    initial?.memberId || members.find((m) => m.status === 'active')?.id || members[0]?.id || '',
  );
  const [investmentId, setInvestmentId] = useState<string>(initial?.investmentId || investments[0]?.id || '');
  const [amount, setAmount] = useState<string>(
    initial?.amount !== undefined
      ? String(initial.amount)
      : (initial?.type || types[0]) === 'savings'
        ? String(settings.monthlyAmount)
        : (initial?.type || types[0]) === 'late_fee'
          ? String(settings.fineAmount)
          : '',
  );
  const [note, setNote] = useState<string>(initial?.note || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const meta = TX_META[type];
  const writable = canWriteTx(role, roles, date, initial?.id ? initial.date : undefined);

  const handleTypeChange = (next: TxType) => {
    setType(next);
    if (!initial?.id) {
      if (next === 'savings') setAmount(String(settings.monthlyAmount));
      else if (next === 'late_fee') setAmount(String(settings.fineAmount));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    const numAmt = Number(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setErr('Please enter a valid positive amount.');
      return;
    }
    if (meta.needsMember && !memberId) {
      setErr('Please select a member.');
      return;
    }
    if (meta.needsInvestment && !investmentId) {
      setErr('Please create or select an investment first.');
      return;
    }
    if (!writable) {
      setErr('This date is outside your assigned Accountant edit window.');
      return;
    }
    setBusy(true);
    try {
      const payload: Partial<Tx> = {
        ...(initial?.id ? { id: initial.id } : {}),
        type,
        date,
        amount: Math.round(numAmt * 100) / 100,
        memberId: meta.needsMember ? memberId : null,
        month: type === 'savings' || type === 'late_fee' ? month : null,
        investmentId: meta.needsInvestment || (type === 'revenue' && investmentId) ? investmentId || null : null,
        note: note.trim(),
      };
      await saveTx(payload, username, meta.needsMember ? memberName(memberId) : undefined);
      onClose();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to save transaction.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!initial?.id) return;
    if (!window.confirm('Delete this transaction permanently?')) return;
    setBusy(true);
    try {
      await deleteTx(initial as Tx, username, initial.memberId ? memberName(initial.memberId) : undefined);
      onClose();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to delete transaction.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title || (initial?.id ? 'Edit Transaction' : 'New Transaction')}
      onClose={onClose}
      footer={
        <>
          {initial?.id && writable && (
            <button type="button" className="btn danger" onClick={handleDelete} disabled={busy} style={{ marginRight: 'auto' }}>
              <Trash2 size={16} /> Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="tx-form" className="btn primary" disabled={busy || !writable}>
            <Save size={16} /> {busy ? 'Saving…' : 'Save Entry'}
          </button>
        </>
      }
    >
      <form id="tx-form" onSubmit={handleSubmit} className="stack">
        {!writable && (
          <div className="alert warn">
            <AlertTriangle size={18} />
            <div>
              Entries before <b>{fmtDate(roles.accountantSince)}</b> are locked for Accountant role. Only Super Admin can edit older periods.
            </div>
          </div>
        )}
        {err && (
          <div className="alert error">
            <AlertTriangle size={18} />
            <div>{err}</div>
          </div>
        )}

        <div className="form-grid">
          {types.length > 1 && (
            <label className="field">
              <span>Transaction Type</span>
              <select className="input" value={type} onChange={(e) => handleTypeChange(e.target.value as TxType)}>
                {types.map((t) => (
                  <option key={t} value={t}>
                    {TX_META[t].label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="field">
            <span>Entry Date</span>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>

          {(type === 'savings' || type === 'late_fee') && (
            <label className="field">
              <span>For Month</span>
              <input type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} required />
            </label>
          )}

          <label className="field">
            <span>Amount (৳)</span>
            <input
              type="number"
              step="any"
              min="1"
              className="input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 1000"
              required
            />
          </label>

          {meta.needsMember && (
            <label className="field">
              <span>Member</span>
              <select className="input" value={memberId} onChange={(e) => setMemberId(e.target.value)} required>
                <option value="">Select member…</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.status === 'left' ? '(Left)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          {(meta.needsInvestment || (type === 'revenue' && investments.length > 0)) && (
            <label className="field">
              <span>{meta.needsInvestment ? 'Investment Project' : 'Linked Investment (optional)'}</span>
              <select
                className="input"
                value={investmentId}
                onChange={(e) => setInvestmentId(e.target.value)}
                required={Boolean(meta.needsInvestment)}
              >
                <option value="">{meta.needsInvestment ? 'Select investment…' : '— None / General —'}</option>
                {investments.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.title} ({inv.responsible})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <label className="field">
          <span>Note / Purpose / Details</span>
          <input
            type="text"
            className="input bn"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. ৩ মণ ধান / Account deposit by Noman"
          />
        </label>
      </form>
    </Modal>
  );
}
