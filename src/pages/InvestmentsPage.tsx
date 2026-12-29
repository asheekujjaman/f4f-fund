import { useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, Briefcase, Edit3, Plus, Save, Trash2, TrendingUp } from 'lucide-react';
import { Modal } from '../components/Modal';
import { TxModal } from '../components/TxModal';
import { useApp } from '../context/AppContext';
import { computeSummary, investmentBalance } from '../lib/calc';
import { deleteInvestment, saveInvestment } from '../lib/db';
import { fmtDate, money, todayISO } from '../lib/format';
import type { Investment, Tx } from '../types';

export function InvestmentsPage() {
  const { investments, txs, canEdit, isSuper, username } = useApp();
  const [editInv, setEditInv] = useState<Partial<Investment> | null>(null);
  const [modalTx, setModalTx] = useState<Partial<Tx> | null>(null);

  const sum = computeSummary(txs);
  const totalOut = txs.filter((t) => t.type === 'invest_out').reduce((a, t) => a + t.amount, 0);
  const totalBack = txs.filter((t) => t.type === 'invest_return').reduce((a, t) => a + t.amount, 0);

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>Investments & Projects</h1>
          <p>Land leases and capital deployments with responsible member tracking</p>
        </div>
        {canEdit && (
          <div className="topbar-actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => setEditInv({ title: 'For Land lease', status: 'running', startDate: todayISO(), responsible: '' })}
            >
              <Plus size={16} /> New Investment
            </button>
          </div>
        )}
      </div>

      <div className="grid stats">
        <div className="card stat hero">
          <div className="icon">
            <Briefcase size={20} />
          </div>
          <div className="label">Currently Active Principal</div>
          <div className="value">{money(sum.invested)}</div>
          <div className="hint">{investments.filter((i) => i.status === 'running').length} running projects</div>
        </div>
        <div className="card stat">
          <div className="icon">
            <ArrowUpRight size={20} />
          </div>
          <div className="label">Total Capital Deployed</div>
          <div className="value">{money(totalOut)}</div>
          <div className="hint">Cumulative invested</div>
        </div>
        <div className="card stat">
          <div className="icon">
            <ArrowDownLeft size={20} />
          </div>
          <div className="label">Principal Returned</div>
          <div className="value">{money(totalBack)}</div>
          <div className="hint">{investments.filter((i) => i.status === 'closed').length} closed projects</div>
        </div>
      </div>

      {investments.length === 0 ? (
        <div className="card empty">
          <Briefcase size={32} />
          <div>No investment records yet.</div>
        </div>
      ) : (
        <div className="grid two">
          {investments.map((inv) => {
            const bal = investmentBalance(inv, txs);
            return (
              <div key={inv.id} className="card stack" style={{ gap: 12 }}>
                <div className="row between">
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <h3>{inv.title}</h3>
                      <span className={`badge ${inv.status === 'running' ? 'primary' : 'in'}`}>
                        {inv.status === 'running' ? 'Running' : 'Closed'}
                      </span>
                    </div>
                    <div className="muted small">
                      Responsible: <b>{inv.responsible}</b> • {fmtDate(inv.startDate)} → {inv.endDate ? fmtDate(inv.endDate) : 'Ongoing'}
                    </div>
                  </div>
                  {canEdit && (
                    <button type="button" className="btn ghost icon-only" onClick={() => setEditInv(inv)} title="Edit project">
                      <Edit3 size={16} />
                    </button>
                  )}
                </div>

                {inv.note && <div className="muted small bn">{inv.note}</div>}

                <div
                  className="grid"
                  style={{
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 8,
                    padding: 10,
                    borderRadius: 12,
                    background: 'var(--surface-2)',
                  }}
                >
                  <div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      Invested
                    </div>
                    <b>{money(bal.out)}</b>
                  </div>
                  <div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      Returned
                    </div>
                    <b>{money(bal.back)}</b>
                  </div>
                  <div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      Active / Profit
                    </div>
                    <b>
                      {money(bal.outstanding)} <small className="amount-in">(+{money(bal.profit)})</small>
                    </b>
                  </div>
                </div>

                {canEdit && (
                  <div className="row wrap" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => setModalTx({ type: 'invest_out', investmentId: inv.id, date: inv.startDate || todayISO() })}
                    >
                      <ArrowUpRight size={14} /> Money Out
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() =>
                        setModalTx({
                          type: 'invest_return',
                          investmentId: inv.id,
                          amount: bal.outstanding > 0 ? bal.outstanding : undefined,
                          date: todayISO(),
                        })
                      }
                    >
                      <ArrowDownLeft size={14} /> Return Principal
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => setModalTx({ type: 'revenue', investmentId: inv.id, date: todayISO(), note: inv.title })}
                    >
                      <TrendingUp size={14} /> Add Profit
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editInv && (
        <InvestmentModal
          initial={editInv}
          isSuper={isSuper}
          username={username}
          onClose={() => setEditInv(null)}
        />
      )}

      {modalTx && (
        <TxModal
          initial={modalTx}
          allowedTypes={['invest_out', 'invest_return', 'revenue']}
          onClose={() => setModalTx(null)}
        />
      )}
    </div>
  );
}

function InvestmentModal({
  initial,
  isSuper,
  username,
  onClose,
}: {
  initial: Partial<Investment>;
  isSuper: boolean;
  username: string;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initial.title || 'For Land lease');
  const [responsible, setResponsible] = useState(initial.responsible || '');
  const [startDate, setStartDate] = useState(initial.startDate || todayISO());
  const [endDate, setEndDate] = useState(initial.endDate || '');
  const [status, setStatus] = useState<'running' | 'closed'>(initial.status || 'running');
  const [note, setNote] = useState(initial.note || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await saveInvestment(
        {
          ...(initial.id ? { id: initial.id } : {}),
          title: title.trim(),
          responsible: responsible.trim(),
          startDate,
          endDate: endDate || null,
          status,
          note: note.trim(),
        },
        username,
      );
      onClose();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to save investment.');
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!initial.id || !window.confirm('Delete this investment record? ( remember to also check linked transactions )')) return;
    setBusy(true);
    try {
      await deleteInvestment(initial as Investment, username);
      onClose();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to delete investment.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={initial.id ? 'Edit Investment' : 'New Investment Project'}
      onClose={onClose}
      footer={
        <>
          {initial.id && isSuper && (
            <button type="button" className="btn danger" onClick={handleDelete} disabled={busy} style={{ marginRight: 'auto' }}>
              <Trash2 size={16} /> Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="inv-form" className="btn primary" disabled={busy}>
            <Save size={16} /> {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <form id="inv-form" onSubmit={handleSubmit} className="stack">
        {err && <div className="alert error">{err}</div>}
        <div className="form-grid">
          <label className="field">
            <span>Project Title</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </label>
          <label className="field">
            <span>Responsible Person</span>
            <input className="input" value={responsible} onChange={(e) => setResponsible(e.target.value)} placeholder="e.g. Asraful" required />
          </label>
          <label className="field">
            <span>Start Date</span>
            <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </label>
          <label className="field">
            <span>End / Return Date (optional)</span>
            <input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Status</span>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value as 'running' | 'closed')}>
              <option value="running">Running</option>
              <option value="closed">Closed (Returned)</option>
            </select>
          </label>
        </div>
        <label className="field">
          <span>Notes / Terms</span>
          <textarea className="input bn" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional details…" />
        </label>
      </form>
    </Modal>
  );
}
