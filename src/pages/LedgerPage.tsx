import { useMemo, useState } from 'react';
import { Lock, Plus, Search } from 'lucide-react';
import { TxModal } from '../components/TxModal';
import { useApp } from '../context/AppContext';
import { canWriteTx, TX_META, TX_TYPES } from '../lib/calc';
import { fmtDate, fmtMonth, money } from '../lib/format';
import type { Tx, TxType } from '../types';

export function LedgerPage() {
  const { txs, members, role, roles, canEdit, memberName } = useApp();
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [modalTx, setModalTx] = useState<Partial<Tx> | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txs.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (memberFilter !== 'all' && t.memberId !== memberFilter) return false;
      if (q) {
        const hay = `${t.date} ${t.month || ''} ${memberName(t.memberId)} ${t.note || ''} ${TX_META[t.type].label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [txs, typeFilter, memberFilter, search, memberName]);

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>All Transactions Ledger</h1>
          <p>Showing {filtered.length} of {txs.length} recorded entries</p>
        </div>
        {canEdit && (
          <div className="topbar-actions">
            <button type="button" className="btn primary" onClick={() => setModalTx({})}>
              <Plus size={16} /> New Entry
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <div className="filters">
          <div style={{ position: 'relative', flex: '1 1 200px' }}>
            <Search
              size={16}
              style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
            />
            <input
              className="input"
              style={{ width: '100%', paddingLeft: 34 }}
              placeholder="Search note, member, date…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select className="input" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">All Types</option>
            {TX_TYPES.map((t: TxType) => (
              <option key={t} value={t}>
                {TX_META[t].label}
              </option>
            ))}
          </select>

          <select className="input" value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)}>
            <option value="all">All Members</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="empty">No matching transactions.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Member</th>
                  <th>For Month</th>
                  <th className="num">Amount</th>
                  <th>Note</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => {
                  const meta = TX_META[t.type];
                  const editable = canEdit && canWriteTx(role, roles, t.date, t.date);
                  return (
                    <tr
                      key={t.id}
                      style={{ cursor: editable ? 'pointer' : 'default' }}
                      onClick={() => editable && setModalTx(t)}
                    >
                      <td>
                        {fmtDate(t.date)}{' '}
                        {canEdit && !editable && (
                          <span title="Locked (prior term)">
                            <Lock size={12} color="var(--muted)" />
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${meta.tone === 'in' ? 'in' : meta.tone === 'out' ? 'out' : ''}`}>
                          {meta.short}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>{t.memberId ? memberName(t.memberId) : '—'}</td>
                      <td>{t.month ? fmtMonth(t.month) : '—'}</td>
                      <td className={`num ${meta.tone === 'out' ? 'amount-out' : meta.tone === 'in' ? 'amount-in' : ''}`}>
                        {meta.sign < 0 ? '−' : '+'}
                        {money(t.amount)}
                      </td>
                      <td className="wrap-text bn">{t.note || '—'}</td>
                      <td className="muted small">{t.updatedBy || t.createdBy || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalTx && <TxModal initial={modalTx} onClose={() => setModalTx(null)} />}
    </div>
  );
}
