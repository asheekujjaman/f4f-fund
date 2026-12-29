import {
  collection,
  doc,
  getDocs,
  setDoc,
  writeBatch,
  type DocumentReference,
  type Firestore,
  type WriteBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { toLoginEmail } from '../firebase-config';
import { DEFAULT_SETTINGS, type CashHolder, type EventNote, type Investment, type LogEntry, type Member, type Roles, type Settings, type Tx } from '../types';
import { TX_META } from './calc';
import { money, todayISO } from './format';

function fs(): Firestore {
  if (!db) throw new Error('Firebase is not configured');
  return db;
}

/** Remove undefined values – Firestore rejects them. */
function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export function memberEmail(m: Pick<Member, 'id' | 'loginEmail'>): string {
  return toLoginEmail(m.loginEmail?.trim() ? m.loginEmail : m.id);
}

export function buildAllowedEmails(members: Member[], roles: Roles): string[] {
  const set = new Set<string>();
  if (roles.superEmail) set.add(roles.superEmail.toLowerCase());
  for (const m of members) {
    if (m.loginEnabled) set.add(memberEmail(m));
  }
  return Array.from(set);
}

function addLog(batch: WriteBatch, by: string, action: LogEntry['action'], target: string, summary: string) {
  const ref = doc(collection(fs(), 'logs'));
  batch.set(ref, { at: Date.now(), by, action, target, summary });
}

function upsert<T extends { id?: string }>(batch: WriteBatch, col: string, data: T): DocumentReference {
  const { id, ...rest } = data;
  const ref = id ? doc(fs(), col, id) : doc(collection(fs(), col));
  batch.set(ref, clean(rest), { merge: true });
  return ref;
}

/** First-time initialization: signed-in owner claims Super Admin in Firestore (no username in code). */
export async function claimSuperAdmin(uid: string, email: string) {
  const lower = email.toLowerCase();
  const shortId = lower.split('@')[0];
  const initialRoles: Roles = {
    superUid: uid,
    superEmail: lower,
    allowedEmails: [lower],
    accountant: null,
    accountantEmail: null,
    accountantSince: null,
    history: [],
  };
  // Step 1: Create config/roles first so security rules immediately recognize Super Admin
  await setDoc(doc(fs(), 'config', 'roles'), initialRoles);
  // Step 2: Mark portal initialized + seed initial settings + audit log
  const batch = writeBatch(fs());
  batch.set(doc(fs(), 'config', 'init'), { initialized: true, at: Date.now() });
  batch.set(doc(fs(), 'config', 'settings'), DEFAULT_SETTINGS, { merge: true });
  addLog(batch, shortId, 'settings', 'roles', 'Initialized Super Admin & database');
  await batch.commit();
}

const txSummary = (t: Partial<Tx>, memberName?: string) =>
  `${TX_META[t.type!]?.short ?? t.type} ${money(t.amount || 0)}${memberName ? ` – ${memberName}` : ''} (${t.date})`;

export async function saveTx(t: Partial<Tx>, by: string, memberName?: string) {
  const batch = writeBatch(fs());
  const isNew = !t.id;
  const data = { ...t, ...(isNew ? { createdBy: by, createdAt: Date.now() } : { updatedBy: by, updatedAt: Date.now() }) };
  upsert(batch, 'transactions', data);
  addLog(batch, by, isNew ? 'create' : 'update', 'transaction', txSummary(t, memberName));
  await batch.commit();
}

/** Create many transactions at once (e.g. monthly collection for several members). */
export async function saveTxMany(list: Partial<Tx>[], by: string, summary: string) {
  for (let i = 0; i < list.length; i += 400) {
    const batch = writeBatch(fs());
    for (const t of list.slice(i, i + 400)) upsert(batch, 'transactions', { ...t, createdBy: by, createdAt: Date.now() });
    if (i === 0) addLog(batch, by, 'create', 'transaction', summary);
    await batch.commit();
  }
}

export async function deleteTx(t: Tx, by: string, memberName?: string) {
  const batch = writeBatch(fs());
  batch.delete(doc(fs(), 'transactions', t.id));
  addLog(batch, by, 'delete', 'transaction', txSummary(t, memberName));
  await batch.commit();
}

export async function saveInvestment(inv: Partial<Investment>, by: string) {
  const batch = writeBatch(fs());
  upsert(batch, 'investments', inv);
  addLog(batch, by, inv.id ? 'update' : 'create', 'investment', inv.title || '');
  await batch.commit();
}

export async function deleteInvestment(inv: Investment, by: string) {
  const batch = writeBatch(fs());
  batch.delete(doc(fs(), 'investments', inv.id));
  addLog(batch, by, 'delete', 'investment', inv.title);
  await batch.commit();
}

export async function saveEvent(e: Partial<EventNote>, by: string) {
  const batch = writeBatch(fs());
  upsert(batch, 'events', { ...e, createdBy: e.createdBy || by });
  addLog(batch, by, e.id ? 'update' : 'create', 'notice', e.title || '');
  await batch.commit();
}

export async function deleteEvent(e: EventNote, by: string) {
  const batch = writeBatch(fs());
  batch.delete(doc(fs(), 'events', e.id));
  addLog(batch, by, 'delete', 'notice', e.title);
  await batch.commit();
}

export async function saveMember(m: Member, allMembers: Member[], currentRoles: Roles, by: string, isNew: boolean) {
  const nextMembers = isNew ? [...allMembers, m] : allMembers.map((x) => (x.id === m.id ? m : x));
  const allowedEmails = buildAllowedEmails(nextMembers, currentRoles);
  const nextRoles: Roles = {
    ...currentRoles,
    allowedEmails,
    // Keep accountantEmail in sync if accountant's email/status changed
    accountant:
      currentRoles.accountant === m.id && (!m.loginEnabled || m.status === 'left') ? null : currentRoles.accountant,
    accountantEmail:
      currentRoles.accountant === m.id
        ? !m.loginEnabled || m.status === 'left'
          ? null
          : memberEmail(m)
        : currentRoles.accountantEmail,
  };
  const batch = writeBatch(fs());
  const { id, ...rest } = m;
  batch.set(doc(fs(), 'members', id), clean(rest));
  batch.set(doc(fs(), 'config', 'roles'), clean(nextRoles));
  addLog(batch, by, isNew ? 'create' : 'update', 'member', `${m.name} (${m.status})`);
  await batch.commit();
}

export async function deleteMember(m: Member, allMembers: Member[], currentRoles: Roles, by: string) {
  const nextMembers = allMembers.filter((x) => x.id !== m.id);
  const allowedEmails = buildAllowedEmails(nextMembers, currentRoles);
  const isAcc = currentRoles.accountant === m.id;
  const nextRoles: Roles = {
    ...currentRoles,
    allowedEmails,
    accountant: isAcc ? null : currentRoles.accountant,
    accountantEmail: isAcc ? null : currentRoles.accountantEmail,
    accountantSince: isAcc ? null : currentRoles.accountantSince,
  };
  const batch = writeBatch(fs());
  batch.delete(doc(fs(), 'members', m.id));
  batch.set(doc(fs(), 'config', 'roles'), clean(nextRoles));
  addLog(batch, by, 'delete', 'member', m.name);
  await batch.commit();
}

export async function saveSettings(s: Settings, by: string, summary = 'Settings updated') {
  const batch = writeBatch(fs());
  batch.set(doc(fs(), 'config', 'settings'), s);
  addLog(batch, by, 'settings', 'settings', summary);
  await batch.commit();
}

export async function saveCashHolders(cashHolders: CashHolder[], by: string) {
  const batch = writeBatch(fs());
  batch.set(doc(fs(), 'config', 'settings'), { cashHolders }, { merge: true });
  addLog(batch, by, 'settings', 'cashHolders', 'Updated cash-in-hand holders');
  await batch.commit();
}

export async function saveGitHubSyncConfig(cfg: import('../types').GitHubSyncConfig, by: string) {
  const batch = writeBatch(fs());
  batch.set(doc(fs(), 'config', 'github'), clean(cfg));
  addLog(
    batch,
    by,
    'settings',
    'github',
    cfg.enabled ? `Enabled Auto GitHub Excel Sync (${cfg.repo}/${cfg.filePath})` : 'Disabled Auto GitHub Excel Sync',
  );
  await batch.commit();
}

export async function updateGitHubSyncStatus(status: {
  lastSyncedHash?: string;
  lastSyncedAt: number;
  lastSyncedBy: string;
  lastError: string | null;
}) {
  await setDoc(doc(fs(), 'config', 'github'), clean(status), { merge: true });
}

export async function assignAccountant(
  current: Roles,
  member: Member | null,
  by: string,
  customStartDate?: string,
) {
  const today = todayISO();
  const start = customStartDate || today;
  const history = current.history.map((h) => (h.end === null ? { ...h, end: today } : h));
  if (member) history.push({ username: member.id, name: member.name, start, end: null });
  const roles: Roles = {
    ...current,
    accountant: member ? member.id : null,
    accountantEmail: member ? memberEmail(member) : null,
    accountantSince: member ? start : null,
    history,
  };
  const batch = writeBatch(fs());
  batch.set(doc(fs(), 'config', 'roles'), clean(roles));
  addLog(
    batch,
    by,
    'settings',
    'roles',
    member ? `Accountant assigned: ${member.name} (from ${start})` : 'Accountant removed',
  );
  await batch.commit();
}

export async function setAccountantSince(current: Roles, since: string, by: string) {
  const history = current.history.map((h) => (h.end === null ? { ...h, start: since } : h));
  const batch = writeBatch(fs());
  batch.set(doc(fs(), 'config', 'roles'), clean({ ...current, accountantSince: since, history }));
  addLog(batch, by, 'settings', 'roles', `Accountant edit window starts ${since}`);
  await batch.commit();
}

export interface FullData {
  members: Member[];
  transactions: Partial<Tx>[];
  investments: Investment[];
  events: Partial<EventNote>[];
  settings: Settings;
}

/** Replace ALL data with an imported backup. Super admin only. */
export async function replaceAllData(data: FullData, currentRoles: Roles, by: string, onProgress?: (msg: string) => void) {
  const store = fs();
  for (const col of ['transactions', 'investments', 'events', 'members']) {
    onProgress?.(`Clearing ${col}…`);
    const snap = await getDocs(collection(store, col));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(store);
      snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
  const ops: Array<(b: WriteBatch) => void> = [];
  for (const m of data.members) {
    const { id, ...rest } = m;
    ops.push((b) => b.set(doc(store, 'members', id), clean(rest)));
  }
  for (const inv of data.investments) {
    const { id, ...rest } = inv;
    ops.push((b) => b.set(doc(store, 'investments', id), clean(rest)));
  }
  for (const t of data.transactions) {
    const { id, ...rest } = t;
    const ref = id ? doc(store, 'transactions', id) : doc(collection(store, 'transactions'));
    ops.push((b) =>
      b.set(ref, clean({ ...rest, createdBy: rest.createdBy || by, createdAt: rest.createdAt || Date.now() })),
    );
  }
  for (const e of data.events) {
    const { id, ...rest } = e;
    const ref = id ? doc(store, 'events', id) : doc(collection(store, 'events'));
    ops.push((b) => b.set(ref, clean(rest)));
  }
  ops.push((b) => b.set(doc(store, 'config', 'settings'), data.settings));
  const allowedEmails = buildAllowedEmails(data.members, currentRoles);
  const accMember = currentRoles.accountant ? data.members.find((m) => m.id === currentRoles.accountant) : null;
  ops.push((b) =>
    b.set(
      doc(store, 'config', 'roles'),
      clean({
        ...currentRoles,
        allowedEmails,
        accountant: accMember ? accMember.id : null,
        accountantEmail: accMember ? memberEmail(accMember) : null,
        accountantSince: accMember ? currentRoles.accountantSince : null,
      }),
    ),
  );

  for (let i = 0; i < ops.length; i += 400) {
    onProgress?.(`Writing ${Math.min(i + 400, ops.length)} / ${ops.length}…`);
    const batch = writeBatch(store);
    ops.slice(i, i + 400).forEach((op) => op(batch));
    if (i === 0)
      addLog(
        batch,
        by,
        'import',
        'backup',
        `Imported ${data.transactions.length} transactions, ${data.members.length} members, ${data.investments.length} investments`,
      );
    await batch.commit();
  }
}
