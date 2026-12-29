import { useState, type FormEvent } from 'react';
import { CheckCircle2, Edit3, KeyRound, LogOut, Save, ShieldCheck, Trash2, UserCheck, UserMinus, UserPlus } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { provisionAuthUser } from '../firebase';
import { LOGIN_DOMAIN } from '../firebase-config';
import { computeSummary, memberStats } from '../lib/calc';
import { deleteMember, memberEmail, saveMember, saveTxMany } from '../lib/db';
import { money, slug, todayISO } from '../lib/format';
import type { Member } from '../types';

export function MembersPage() {
  const { members, txs, settings, roles, isSuper, username } = useApp();
  const [editMem, setEditMem] = useState<{ member: Partial<Member>; isNew: boolean } | null>(null);
  const [provisionFor, setProvisionFor] = useState<Member | null>(null);
  const [settleFor, setSettleFor] = useState<Member | null>(null);

  const sum = computeSummary(txs);
  const stats = memberStats(members, txs, settings);
  const activeStats = stats.filter((s) => s.member.status === 'active');
  const leftStats = stats.filter((s) => s.member.status === 'left');
  const perHeadProfit = activeStats.length > 0 ? sum.revenue / activeStats.length : 0;

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>Group Members & Login Accounts</h1>
          <p>
            {activeStats.length} active • Equal profit share right now: <b>{money(perHeadProfit)}</b> / active member
          </p>
        </div>
        {isSuper && (
          <div className="topbar-actions">
            <button
              type="button"
              className="btn primary"
              onClick={() =>
                setEditMem({
                  isNew: true,
                  member: {
                    status: 'active',
                    joinMonth: settings.startMonth,
                    loginEnabled: true,
                    order: members.length + 1,
                  },
                })
              }
            >
              <UserPlus size={16} /> Add Member
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Active Members ({activeStats.length})</h3>
        </div>
        {activeStats.length === 0 ? (
          <div className="empty">No active members yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Login Username / Email</th>
                  <th>Access</th>
                  <th className="num">Saved</th>
                  <th className="num">Due</th>
                  <th className="num">Est. Profit Share</th>
                  {isSuper && <th>Manage</th>}
                </tr>
              </thead>
              <tbody>
                {activeStats.map((s) => {
                  const m = s.member;
                  const email = memberEmail(m);
                  const isSuperAcc = roles.superEmail && email === roles.superEmail.toLowerCase();
                  const isAcc = roles.accountant === m.id;
                  return (
                    <tr key={m.id}>
                      <td>
                        <div className="row" style={{ gap: 8 }}>
                          <div className="avatar" style={{ width: 30, height: 30, fontSize: 12 }}>
                            {m.name.slice(0, 2).toUpperCase()}
                          </div>
                          <b>{m.name}</b>
                        </div>
                      </td>
                      <td>
                        <code>{m.loginEmail?.trim() ? m.loginEmail : m.id}</code>
                      </td>
                      <td>
                        {isSuperAcc ? (
                          <span className="badge primary">
                            <ShieldCheck size={12} /> Super Admin
                          </span>
                        ) : isAcc ? (
                          <span className="badge primary">Accountant</span>
                        ) : m.loginEnabled ? (
                          <span className="badge in">
                            <UserCheck size={12} /> Read Access
                          </span>
                        ) : (
                          <span className="badge">Disabled</span>
                        )}
                      </td>
                      <td className="num" style={{ fontWeight: 700 }}>
                        {money(s.balance)}
                      </td>
                      <td className="num">
                        {s.due > 0 ? <span className="badge warn">{money(s.due)}</span> : <span className="badge in">৳0</span>}
                      </td>
                      <td className="num amount-in">{money(perHeadProfit)}</td>
                      {isSuper && (
                        <td>
                          <div className="row" style={{ gap: 6 }}>
                            <button
                              type="button"
                              className="btn sm"
                              onClick={() => setProvisionFor(m)}
                              title="Create Firebase login account"
                            >
                              <KeyRound size={14} /> Login Setup
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              onClick={() => setEditMem({ member: m, isNew: false })}
                              title="Edit member"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn sm danger"
                              onClick={() => setSettleFor(m)}
                              title="Settle & mark member left"
                            >
                              <LogOut size={14} /> Exit
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {leftStats.length > 0 && (
        <div className="card">
          <div className="card-head">
            <h3>
              <UserMinus size={18} /> Former / Left Members ({leftStats.length})
            </h3>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th className="num">Total Contributed</th>
                  <th className="num">Savings Refunded</th>
                  <th className="num">Profit Paid</th>
                  <th className="num">Remaining Balance</th>
                  {isSuper && <th>Manage</th>}
                </tr>
              </thead>
              <tbody>
                {leftStats.map((s) => (
                  <tr key={s.member.id}>
                    <td style={{ fontWeight: 700 }}>{s.member.name}</td>
                    <td className="num">{money(s.paid)}</td>
                    <td className="num">{money(s.refunded)}</td>
                    <td className="num">{money(s.profitReceived)}</td>
                    <td className="num">{money(s.balance)}</td>
                    {isSuper && (
                      <td>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => setEditMem({ member: s.member, isNew: false })}
                        >
                          <Edit3 size={14} /> Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editMem && (
        <MemberModal
          initial={editMem.member}
          isNew={editMem.isNew}
          onClose={() => setEditMem(null)}
          username={username}
        />
      )}

      {provisionFor && <ProvisionLoginModal member={provisionFor} onClose={() => setProvisionFor(null)} />}

      {settleFor && (
        <ExitSettlementModal
          member={settleFor}
          savedBalance={stats.find((s) => s.member.id === settleFor.id)?.balance || 0}
          equalProfit={Math.max(0, Math.round(perHeadProfit))}
          username={username}
          onClose={() => setSettleFor(null)}
        />
      )}
    </div>
  );
}

function MemberModal({
  initial,
  isNew,
  username,
  onClose,
}: {
  initial: Partial<Member>;
  isNew: boolean;
  username: string;
  onClose: () => void;
}) {
  const { members, roles, settings } = useApp();
  const [name, setName] = useState(initial.name || '');
  const [id, setId] = useState(initial.id || '');
  const [loginEmail, setLoginEmail] = useState(initial.loginEmail || '');
  const [status, setStatus] = useState<'active' | 'left'>(initial.status || 'active');
  const [joinMonth, setJoinMonth] = useState(initial.joinMonth || settings.startMonth);
  const [leftDate, setLeftDate] = useState(initial.leftDate || '');
  const [loginEnabled, setLoginEnabled] = useState(initial.loginEnabled ?? true);
  const [phone, setPhone] = useState(initial.phone || '');
  const [order, setOrder] = useState(String(initial.order ?? members.length + 1));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleNameChange = (v: string) => {
    setName(v);
    if (isNew && !initial.id) setId(slug(v));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    const cleanId = slug(id || name);
    if (!cleanId) {
      setErr('Username / ID must contain letters or numbers.');
      return;
    }
    if (isNew && members.some((m) => m.id === cleanId)) {
      setErr(`Member ID "${cleanId}" already exists.`);
      return;
    }
    setBusy(true);
    try {
      const m: Member = {
        id: cleanId,
        name: name.trim(),
        loginEmail: loginEmail.trim() ? loginEmail.trim().toLowerCase() : '',
        status,
        joinMonth,
        leftDate: status === 'left' ? leftDate || todayISO() : null,
        loginEnabled: status === 'left' ? false : loginEnabled,
        phone: phone.trim(),
        order: Number(order) || 1,
      };
      await saveMember(m, members, roles, username, isNew);
      onClose();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to save member.');
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (isNew || !initial.id) return;
    if (!window.confirm(`Delete member "${initial.name}"? (Use status "Left" instead if they have historical transactions)`)) return;
    setBusy(true);
    try {
      await deleteMember(initial as Member, members, roles, username);
      onClose();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to delete member.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={isNew ? 'Add Group Member' : `Edit Member — ${initial.name}`}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button type="button" className="btn danger" onClick={handleDelete} disabled={busy} style={{ marginRight: 'auto' }}>
              <Trash2 size={16} /> Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="member-form" className="btn primary" disabled={busy}>
            <Save size={16} /> {busy ? 'Saving…' : 'Save Member'}
          </button>
        </>
      }
    >
      <form id="member-form" onSubmit={handleSubmit} className="stack">
        {err && <div className="alert error">{err}</div>}
        <div className="form-grid">
          <label className="field">
            <span>Display Name</span>
            <input className="input" value={name} onChange={(e) => handleNameChange(e.target.value)} placeholder="e.g. Noman" required />
          </label>
          <label className="field">
            <span>Short Username (ID)</span>
            <input
              className="input"
              value={id}
              onChange={(e) => setId(slug(e.target.value))}
              disabled={!isNew}
              placeholder="e.g. noman"
              required
            />
          </label>
          <label className="field">
            <span>Custom Email (optional)</span>
            <input
              type="email"
              className="input"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder={`Defaults to ${id || 'username'}@${LOGIN_DOMAIN}`}
            />
          </label>
          <label className="field">
            <span>Phone (optional)</span>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </label>
          <label className="field">
            <span>Join Month</span>
            <input type="month" className="input" value={joinMonth} onChange={(e) => setJoinMonth(e.target.value)} required />
          </label>
          <label className="field">
            <span>Status</span>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'left')}>
              <option value="active">Active</option>
              <option value="left">Left Group</option>
            </select>
          </label>
          {status === 'left' && (
            <label className="field">
              <span>Left Date</span>
              <input type="date" className="input" value={leftDate} onChange={(e) => setLeftDate(e.target.value)} />
            </label>
          )}
          <label className="field">
            <span>Display Order</span>
            <input type="number" className="input" value={order} onChange={(e) => setOrder(e.target.value)} />
          </label>
        </div>

        {status === 'active' && (
          <label className="check">
            <input type="checkbox" checked={loginEnabled} onChange={(e) => setLoginEnabled(e.target.checked)} />
            <span>Allow this member to sign in and view group accounts</span>
          </label>
        )}
      </form>
    </Modal>
  );
}

function ProvisionLoginModal({ member, onClose }: { member: Member; onClose: () => void }) {
  const targetLogin = member.loginEmail?.trim() ? member.loginEmail.trim() : member.id;
  const fullEmail = memberEmail(member);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (password.length < 6) {
      setErr('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      await provisionAuthUser(targetLogin, password);
      setDone(true);
    } catch (ex: unknown) {
      const code = (ex as { code?: string })?.code || '';
      if (code.includes('email-already-in-use')) {
        setErr(
          `Login account (${fullEmail}) already exists in Firebase Auth. To reset an existing password, open Firebase Console → Authentication → Users.`,
        );
      } else {
        setErr(ex instanceof Error ? ex.message : 'Could not create user.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Create Login for ${member.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {done ? 'Done' : 'Cancel'}
          </button>
          {!done && (
            <button type="submit" form="prov-form" className="btn primary" disabled={busy}>
              <KeyRound size={16} /> {busy ? 'Creating…' : 'Create Login Account'}
            </button>
          )}
        </>
      }
    >
      {done ? (
        <div className="stack">
          <div className="alert">
            <CheckCircle2 size={20} color="var(--in)" />
            <div>
              Login created! Share these credentials privately with <b>{member.name}</b> (passwords are encrypted in Firebase and never
              stored in code):
              <div style={{ marginTop: 8 }}>
                Username: <code>{targetLogin}</code>
                <br />
                Password: <code>{password}</code>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <form id="prov-form" onSubmit={handleCreate} className="stack">
          <p className="muted small" style={{ margin: 0 }}>
            This creates <code>{fullEmail}</code> directly in Firebase Authentication. Your friend signs in simply by typing username{' '}
            <b>{targetLogin}</b> and the password you set below.
          </p>
          {err && <div className="alert error">{err}</div>}
          <label className="field">
            <span>Initial Password (min 6 characters)</span>
            <input
              type="text"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Set strong password for this member"
              required
            />
          </label>
        </form>
      )}
    </Modal>
  );
}

function ExitSettlementModal({
  member,
  savedBalance,
  equalProfit,
  username,
  onClose,
}: {
  member: Member;
  savedBalance: number;
  equalProfit: number;
  username: string;
  onClose: () => void;
}) {
  const { members, roles } = useApp();
  const [date, setDate] = useState(todayISO());
  const [refund, setRefund] = useState(String(Math.max(0, savedBalance)));
  const [profit, setProfit] = useState(String(equalProfit));
  const [note, setNote] = useState(`${member.name} left with savings & equal profit share`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const totalPayout = (Number(refund) || 0) + (Number(profit) || 0);

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const entries = [];
      if (Number(refund) > 0) {
        entries.push({
          type: 'savings_refund' as const,
          date,
          month: date.slice(0, 7),
          memberId: member.id,
          amount: Number(refund),
          note,
        });
      }
      if (Number(profit) > 0) {
        entries.push({
          type: 'profit_payout' as const,
          date,
          memberId: member.id,
          amount: Number(profit),
          note: `${member.name} left with profit`,
        });
      }
      if (entries.length > 0) {
        await saveTxMany(entries, username, `Exit settlement for ${member.name}: ${money(totalPayout)}`);
      }
      await saveMember({ ...member, status: 'left', leftDate: date, loginEnabled: false }, members, roles, username, false);
      onClose();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Settlement failed.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Member Exit Settlement — ${member.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="exit-form" className="btn primary" disabled={busy}>
            <Save size={16} /> {busy ? 'Processing…' : `Confirm Payout (${money(totalPayout)})`}
          </button>
        </>
      }
    >
      <form id="exit-form" onSubmit={handleConfirm} className="stack">
        <div className="alert warn">
          <div>
            Rule 2 & 3: Marks <b>{member.name}</b> as Left, disables login access, refunds their saved principal, and deducts their equal
            per-head profit share from Revenue.
          </div>
        </div>
        {err && <div className="alert error">{err}</div>}
        <div className="form-grid">
          <label className="field">
            <span>Settlement Date</span>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="field">
            <span>Savings Principal Refund (৳)</span>
            <input type="number" step="any" className="input" value={refund} onChange={(e) => setRefund(e.target.value)} required />
          </label>
          <label className="field">
            <span>Equal Profit Share Payout (৳)</span>
            <input type="number" step="any" className="input" value={profit} onChange={(e) => setProfit(e.target.value)} required />
          </label>
        </div>
        <label className="field">
          <span>Settlement Note</span>
          <input className="input bn" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </form>
    </Modal>
  );
}
