import { useState, type FormEvent } from 'react';
import { BookOpen, Edit3, Milestone, Plus, Save, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { canWriteTx } from '../lib/calc';
import { deleteEvent, saveEvent, saveSettings } from '../lib/db';
import { fmtDate, todayISO } from '../lib/format';
import type { EventNote } from '../types';

export function RulesPage() {
  const { settings, events, role, roles, canEdit, isSuper, username } = useApp();
  const [editRules, setEditRules] = useState(false);
  const [rulesText, setRulesText] = useState(settings.rules || '');
  const [savingRules, setSavingRules] = useState(false);
  const [editEvent, setEditEvent] = useState<Partial<EventNote> | null>(null);

  const handleSaveRules = async (e: FormEvent) => {
    e.preventDefault();
    setSavingRules(true);
    try {
      await saveSettings({ ...settings, rules: rulesText }, username, 'Updated group rules');
      setEditRules(false);
    } finally {
      setSavingRules(false);
    }
  };

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>Rules, Regulations & Group Milestones</h1>
          <p>Official constitution of {settings.groupName || 'F4F'} and historical group notices</p>
        </div>
        <div className="topbar-actions">
          {isSuper && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setRulesText(settings.rules || '');
                setEditRules(true);
              }}
            >
              <Edit3 size={16} /> Edit Rules
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              className="btn primary"
              onClick={() => setEditEvent({ date: todayISO(), title: '', note: '' })}
            >
              <Plus size={16} /> Add Milestone / Notice
            </button>
          )}
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <div className="card-head">
            <h3>
              <BookOpen size={18} /> {settings.groupName || 'F4F'} — Rules & Regulations
            </h3>
          </div>
          {settings.rules ? (
            <div className="rules bn">{settings.rules}</div>
          ) : (
            <div className="empty">No rules added yet. Import your Excel file or click Edit Rules.</div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>
              <Milestone size={18} /> Historical Milestones & Notices ({events.length})
            </h3>
          </div>
          {events.length === 0 ? (
            <div className="empty">No milestones or notices yet.</div>
          ) : (
            <div className="timeline">
              {events.map((ev) => {
                const editable = canEdit && canWriteTx(role, roles, ev.date, ev.date);
                return (
                  <div
                    key={ev.id}
                    className="timeline-item"
                    style={{ cursor: editable ? 'pointer' : 'default' }}
                    onClick={() => editable && setEditEvent(ev)}
                  >
                    <div className="row" style={{ gap: 8 }}>
                      <span className="badge">{fmtDate(ev.date)}</span>
                      <b>{ev.title}</b>
                    </div>
                    <div className="muted small bn" style={{ marginTop: 4 }}>
                      {ev.note}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {editRules && (
        <Modal
          title="Edit Group Rules & Regulations"
          wide
          onClose={() => setEditRules(false)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setEditRules(false)} disabled={savingRules}>
                Cancel
              </button>
              <button type="submit" form="rules-form" className="btn primary" disabled={savingRules}>
                <Save size={16} /> {savingRules ? 'Saving…' : 'Save Rules'}
              </button>
            </>
          }
        >
          <form id="rules-form" onSubmit={handleSaveRules}>
            <textarea
              className="input bn"
              style={{ minHeight: 320, lineHeight: 1.8 }}
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
              placeholder="Write group rules in Bangla or English…"
            />
          </form>
        </Modal>
      )}

      {editEvent && (
        <EventModal
          initial={editEvent}
          username={username}
          onClose={() => setEditEvent(null)}
        />
      )}
    </div>
  );
}

function EventModal({
  initial,
  username,
  onClose,
}: {
  initial: Partial<EventNote>;
  username: string;
  onClose: () => void;
}) {
  const [date, setDate] = useState(initial.date || todayISO());
  const [title, setTitle] = useState(initial.title || '');
  const [note, setNote] = useState(initial.note || '');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveEvent({ ...(initial.id ? { id: initial.id } : {}), date, title: title.trim(), note: note.trim() }, username);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!initial.id || !window.confirm('Delete this milestone?')) return;
    setBusy(true);
    try {
      await deleteEvent(initial as EventNote, username);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={initial.id ? 'Edit Milestone / Notice' : 'Add Milestone / Notice'}
      onClose={onClose}
      footer={
        <>
          {initial.id && (
            <button type="button" className="btn danger" onClick={handleDelete} disabled={busy} style={{ marginRight: 'auto' }}>
              <Trash2 size={16} /> Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="ev-form" className="btn primary" disabled={busy}>
            <Save size={16} /> {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <form id="ev-form" onSubmit={handleSubmit} className="stack">
        <div className="form-grid">
          <label className="field">
            <span>Date</span>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="field">
            <span>Subject / Member</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Bank Acc / Land Lease" required />
          </label>
        </div>
        <label className="field">
          <span>Details</span>
          <textarea className="input bn" value={note} onChange={(e) => setNote(e.target.value)} required />
        </label>
      </form>
    </Modal>
  );
}
