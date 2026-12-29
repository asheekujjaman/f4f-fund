import { useState, type FormEvent } from 'react';
import { CalendarClock, CheckCircle2, Save, Settings as SettingsIcon, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { assignAccountant, saveSettings, setAccountantSince } from '../lib/db';
import { fmtDate, todayISO } from '../lib/format';

export function SettingsPage() {
  const { members, roles, settings, isSuper, username } = useApp();

  const activeMembers = members.filter((m) => m.status === 'active' && m.loginEnabled);
  const currentAcc = roles.accountant ? members.find((m) => m.id === roles.accountant) : null;

  const [selectedAcc, setSelectedAcc] = useState(roles.accountant || '');
  const [sinceDate, setSinceDate] = useState(roles.accountantSince || todayISO());
  const [accBusy, setAccBusy] = useState(false);
  const [accMsg, setAccMsg] = useState('');

  const [groupName, setGroupName] = useState(settings.groupName);
  const [startMonth, setStartMonth] = useState(settings.startMonth);
  const [initialAmount, setInitialAmount] = useState(String(settings.initialAmount));
  const [monthlyAmount, setMonthlyAmount] = useState(String(settings.monthlyAmount));
  const [dueDay, setDueDay] = useState(String(settings.dueDay));
  const [fineDay, setFineDay] = useState(String(settings.fineDay));
  const [fineAmount, setFineAmount] = useState(String(settings.fineAmount));
  const [setBusy, setSetBusy] = useState(false);
  const [setMsg, setSetMsg] = useState('');

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuper) return;
    setAccBusy(true);
    setAccMsg('');
    try {
      const m = activeMembers.find((x) => x.id === selectedAcc) || null;
      if (m && roles.accountant === m.id && sinceDate !== roles.accountantSince) {
        await setAccountantSince(roles, sinceDate, username);
      } else {
        await assignAccountant(roles, m, username, sinceDate);
      }
      setAccMsg(m ? `${m.name} is now active Accountant (edit window from ${fmtDate(sinceDate)}).` : 'Accountant removed.');
    } finally {
      setAccBusy(false);
    }
  };

  const handleRemoveAcc = async () => {
    if (!isSuper) return;
    setAccBusy(true);
    setAccMsg('');
    try {
      await assignAccountant(roles, null, username);
      setSelectedAcc('');
      setAccMsg('Accountant removed. Only Super Admin can edit now.');
    } finally {
      setAccBusy(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuper) return;
    setSetBusy(true);
    setSetMsg('');
    try {
      await saveSettings(
        {
          ...settings,
          groupName: groupName.trim() || 'F4F',
          startMonth,
          initialAmount: Number(initialAmount) || 6000,
          monthlyAmount: Number(monthlyAmount) || 1000,
          dueDay: Number(dueDay) || 15,
          fineDay: Number(fineDay) || 20,
          fineAmount: Number(fineAmount) || 50,
        },
        username,
        'Updated group financial settings',
      );
      setSetMsg('Settings saved.');
    } finally {
      setSetBusy(false);
    }
  };

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>Admin Roles & Group Settings</h1>
          <p>Assign or rotate the yearly Accountant and configure monthly contribution rules</p>
        </div>
      </div>

      <div className="grid two">
        <div className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <h3>
              <ShieldCheck size={18} /> Accountant Assignment (Yearly / Anytime)
            </h3>
          </div>

          <p className="muted small" style={{ margin: 0 }}>
            You are permanent <b>Super Admin</b>. You can assign one member as <b>Accountant</b> to enter transactions. Entries dated{' '}
            <b>before their Start Date</b> stay locked so past periods cannot be altered.
          </p>

          <div
            style={{
              padding: 12,
              borderRadius: 12,
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="muted small">Current Assigned Accountant</div>
            {currentAcc ? (
              <div className="row between wrap" style={{ marginTop: 4 }}>
                <div>
                  <b>{currentAcc.name}</b> <span className="badge primary">Active since {fmtDate(roles.accountantSince)}</span>
                </div>
                {isSuper && (
                  <button type="button" className="btn sm danger" onClick={handleRemoveAcc} disabled={accBusy}>
                    <UserX size={14} /> Remove Access
                  </button>
                )}
              </div>
            ) : (
              <div style={{ fontWeight: 700, marginTop: 4 }}>None assigned (Only Super Admin can edit)</div>
            )}
          </div>

          {accMsg && (
            <div className="alert">
              <CheckCircle2 size={18} color="var(--in)" />
              <div>{accMsg}</div>
            </div>
          )}

          {isSuper && (
            <form onSubmit={handleAssign} className="stack" style={{ gap: 12 }}>
              <div className="form-grid">
                <label className="field">
                  <span>Select Member as Accountant</span>
                  <select
                    className="input"
                    value={selectedAcc}
                    onChange={(e) => {
                      setSelectedAcc(e.target.value);
                      if (e.target.value !== roles.accountant) setSinceDate(todayISO());
                    }}
                  >
                    <option value="">— No Accountant —</option>
                    {activeMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.id})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Edit Window Start Date</span>
                  <input type="date" className="input" value={sinceDate} onChange={(e) => setSinceDate(e.target.value)} required />
                </label>
              </div>

              <button type="submit" className="btn primary" disabled={accBusy}>
                <UserCheck size={16} /> {accBusy ? 'Updating…' : 'Save Accountant Assignment'}
              </button>
            </form>
          )}

          {roles.history.length > 0 && (
            <div>
              <div className="row" style={{ gap: 6, marginBottom: 8, fontWeight: 700, fontSize: 13 }}>
                <CalendarClock size={15} /> Past & Current Terms
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Accountant</th>
                      <th>From</th>
                      <th>To</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...roles.history].reverse().map((h, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 600 }}>{h.name || h.username}</td>
                        <td>{fmtDate(h.start)}</td>
                        <td>{h.end ? fmtDate(h.end) : <span className="badge in">Active</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <h3>
              <SettingsIcon size={18} /> Contribution & Fine Parameters
            </h3>
          </div>

          {setMsg && (
            <div className="alert">
              <CheckCircle2 size={18} color="var(--in)" />
              <div>{setMsg}</div>
            </div>
          )}

          <form onSubmit={handleSaveSettings} className="stack" style={{ gap: 12 }}>
            <div className="form-grid">
              <label className="field">
                <span>Group Name</span>
                <input className="input" value={groupName} onChange={(e) => setGroupName(e.target.value)} disabled={!isSuper} />
              </label>
              <label className="field">
                <span>Group Start Month</span>
                <input type="month" className="input" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} disabled={!isSuper} />
              </label>
              <label className="field">
                <span>First Month Deposit (৳)</span>
                <input
                  type="number"
                  className="input"
                  value={initialAmount}
                  onChange={(e) => setInitialAmount(e.target.value)}
                  disabled={!isSuper}
                />
              </label>
              <label className="field">
                <span>Monthly Savings (৳)</span>
                <input
                  type="number"
                  className="input"
                  value={monthlyAmount}
                  onChange={(e) => setMonthlyAmount(e.target.value)}
                  disabled={!isSuper}
                />
              </label>
              <label className="field">
                <span>Monthly Due Day</span>
                <input type="number" className="input" value={dueDay} onChange={(e) => setDueDay(e.target.value)} disabled={!isSuper} />
              </label>
              <label className="field">
                <span>Late Fine Applies After Day</span>
                <input type="number" className="input" value={fineDay} onChange={(e) => setFineDay(e.target.value)} disabled={!isSuper} />
              </label>
              <label className="field">
                <span>Late Fine Amount (৳)</span>
                <input
                  type="number"
                  className="input"
                  value={fineAmount}
                  onChange={(e) => setFineAmount(e.target.value)}
                  disabled={!isSuper}
                />
              </label>
            </div>

            {isSuper && (
              <button type="submit" className="btn primary" disabled={setBusy}>
                <Save size={16} /> {setBusy ? 'Saving…' : 'Save Settings'}
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
