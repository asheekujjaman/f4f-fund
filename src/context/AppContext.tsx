import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { toLoginEmail } from '../firebase-config';
import { claimSuperAdmin, memberEmail } from '../lib/db';
import {
  DEFAULT_ROLES,
  DEFAULT_SETTINGS,
  type EventNote,
  type Investment,
  type LogEntry,
  type Member,
  type Role,
  type Roles,
  type Settings,
  type ThemeId,
  type Tx,
} from '../types';

interface AppState {
  user: User | null;
  username: string;
  userEmail: string;
  myMember: Member | null;
  authReady: boolean;
  dataReady: boolean;
  portalInitialized: boolean | null;
  needsInit: boolean;
  denied: boolean;
  role: Role;
  canEdit: boolean;
  isSuper: boolean;
  theme: ThemeId;
  setTheme: (t: ThemeId) => void;
  members: Member[];
  txs: Tx[];
  investments: Investment[];
  events: EventNote[];
  logs: LogEntry[];
  settings: Settings;
  roles: Roles;
  memberName: (id?: string | null) => string;
  login: (username: string, password: string) => Promise<void>;
  setupFirstAdmin: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

const THEME_KEY = 'f4f_theme';

export function AppProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'midnight' || saved === 'sunset' || saved === 'emerald' ? saved : 'emerald';
  });
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [portalInitialized, setPortalInitialized] = useState<boolean | null>(null);
  const [rolesLoaded, setRolesLoaded] = useState(false);
  const [needsInit, setNeedsInit] = useState(false);
  const [denied, setDenied] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [events, setEvents] = useState<EventNote[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [roles, setRoles] = useState<Roles>(DEFAULT_ROLES);
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (!db) {
      setPortalInitialized(true);
      return;
    }
    return onSnapshot(
      doc(db, 'config', 'init'),
      (s) => setPortalInitialized(s.exists()),
      () => setPortalInitialized(null),
    );
  }, []);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  // Step 1: Subscribe to config/roles first so we know if DB needs first-time claim or if user is allowed
  useEffect(() => {
    if (!user || !db) {
      setRolesLoaded(false);
      setNeedsInit(false);
      setDenied(false);
      return;
    }
    setRolesLoaded(false);
    setDenied(false);
    return onSnapshot(
      doc(db, 'config', 'roles'),
      (s) => {
        if (!s.exists()) {
          setRoles(DEFAULT_ROLES);
          setNeedsInit(true);
          setDenied(false);
        } else {
          const r = { ...DEFAULT_ROLES, ...(s.data() as Partial<Roles>) };
          setRoles(r);
          setNeedsInit(false);
          const lower = (user.email || '').toLowerCase();
          const ok = user.uid === r.superUid || r.allowedEmails.includes(lower);
          setDenied(!ok);
        }
        setRolesLoaded(true);
      },
      (e: { code?: string }) => {
        if (e.code === 'permission-denied') {
          setDenied(true);
          setNeedsInit(false);
          setRolesLoaded(true);
        }
        console.error(e);
      },
    );
  }, [user]);

  // Step 2: Subscribe to collections only once config/roles confirms user is allowed
  useEffect(() => {
    if (!user || !db || !rolesLoaded || needsInit || denied) {
      setLoaded({});
      return;
    }
    setLoaded({});
    const mark = (k: string) => setLoaded((p) => (p[k] ? p : { ...p, [k]: true }));
    const onErr = (e: { code?: string }) => {
      if (e.code === 'permission-denied') setDenied(true);
      console.error(e);
    };
    const withId = <T,>(d: { id: string; data: () => unknown }) => ({ id: d.id, ...(d.data() as object) }) as T;
    const unsubs = [
      onSnapshot(
        collection(db, 'members'),
        (s) => {
          setMembers(
            s.docs
              .map((d) => withId<Member>(d))
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name)),
          );
          mark('members');
        },
        onErr,
      ),
      onSnapshot(
        collection(db, 'transactions'),
        (s) => {
          setTxs(
            s.docs
              .map((d) => withId<Tx>(d))
              .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? 0) - (a.createdAt ?? 0)),
          );
          mark('txs');
        },
        onErr,
      ),
      onSnapshot(
        collection(db, 'investments'),
        (s) => {
          setInvestments(
            s.docs.map((d) => withId<Investment>(d)).sort((a, b) => b.startDate.localeCompare(a.startDate)),
          );
          mark('inv');
        },
        onErr,
      ),
      onSnapshot(
        collection(db, 'events'),
        (s) => {
          setEvents(s.docs.map((d) => withId<EventNote>(d)).sort((a, b) => b.date.localeCompare(a.date)));
        },
        onErr,
      ),
      onSnapshot(
        query(collection(db, 'logs'), orderBy('at', 'desc'), limit(300)),
        (s) => {
          setLogs(s.docs.map((d) => withId<LogEntry>(d)));
        },
        onErr,
      ),
      onSnapshot(
        doc(db, 'config', 'settings'),
        (s) => {
          setSettings({ ...DEFAULT_SETTINGS, ...(s.data() as Partial<Settings> | undefined) });
          mark('settings');
        },
        onErr,
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user, rolesLoaded, needsInit, denied]);

  const userEmail = (user?.email || '').toLowerCase();
  const username = userEmail.split('@')[0];
  const isSuper = Boolean(user && roles.superUid && user.uid === roles.superUid);
  const isAccountant = Boolean(
    !isSuper && userEmail && roles.accountantEmail && userEmail === roles.accountantEmail.toLowerCase(),
  );
  const role: Role = isSuper ? 'super' : isAccountant ? 'accountant' : 'member';

  const value = useMemo<AppState>(() => {
    const names = new Map(members.map((m) => [m.id, m.name]));
    const myMember =
      members.find((m) => memberEmail(m) === userEmail) || members.find((m) => m.id === username) || null;
    return {
      user,
      username: myMember ? myMember.name : username,
      userEmail,
      myMember,
      authReady,
      dataReady: rolesLoaded && (needsInit || denied || ['members', 'txs', 'inv', 'settings'].every((k) => loaded[k])),
      portalInitialized,
      needsInit,
      denied,
      role,
      canEdit: role !== 'member',
      isSuper,
      theme,
      setTheme: setThemeState,
      members,
      txs,
      investments,
      events,
      logs,
      settings,
      roles,
      memberName: (id) => (id ? names.get(id) || id : '—'),
      login: async (u, p) => {
        if (!auth) throw new Error('Firebase not configured');
        await signInWithEmailAndPassword(auth, toLoginEmail(u), p);
      },
      setupFirstAdmin: async (u, p) => {
        if (!auth) throw new Error('Firebase not configured');
        const email = toLoginEmail(u);
        let cred;
        try {
          cred = await createUserWithEmailAndPassword(auth, email, p);
        } catch (ex: unknown) {
          const code = (ex as { code?: string })?.code || '';
          if (code.includes('email-already-in-use')) {
            cred = await signInWithEmailAndPassword(auth, email, p);
          } else {
            throw ex;
          }
        }
        await claimSuperAdmin(cred.user.uid, cred.user.email || email);
      },
      logout: async () => {
        if (auth) await signOut(auth);
      },
    };
  }, [
    user,
    userEmail,
    username,
    authReady,
    portalInitialized,
    rolesLoaded,
    needsInit,
    denied,
    loaded,
    role,
    isSuper,
    theme,
    members,
    txs,
    investments,
    events,
    logs,
    settings,
    roles,
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
