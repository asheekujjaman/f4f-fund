export type Role = 'super' | 'accountant' | 'member';

export type ThemeId = 'emerald' | 'midnight' | 'sunset';

export interface Member {
  id: string; // slug / short username (lowercase, e.g. "noman")
  name: string;
  loginEmail?: string; // optional override if using real Gmail; defaults to `${id}@f4f.app`
  status: 'active' | 'left';
  joinMonth: string; // YYYY-MM – first month this member owes savings
  leftDate?: string | null;
  loginEnabled: boolean;
  phone?: string;
  order: number;
}

export type TxType =
  | 'savings'
  | 'savings_refund'
  | 'revenue'
  | 'profit_payout'
  | 'expense'
  | 'late_fee'
  | 'late_fee_expense'
  | 'invest_out'
  | 'invest_return'
  | 'bank_deposit'
  | 'bank_withdraw';

export interface Tx {
  id: string;
  date: string; // YYYY-MM-DD
  type: TxType;
  amount: number; // always positive
  memberId?: string | null;
  month?: string | null; // YYYY-MM – which savings month this payment is for
  investmentId?: string | null;
  note?: string;
  createdBy?: string;
  createdAt?: number;
  updatedBy?: string;
  updatedAt?: number;
}

export interface Investment {
  id: string;
  title: string;
  responsible: string;
  startDate: string;
  endDate?: string | null;
  status: 'running' | 'closed';
  note?: string;
}

export interface EventNote {
  id: string;
  date: string;
  title: string;
  note: string;
  createdBy?: string;
}

export interface CashHolder {
  name: string;
  amount: number;
}

export interface Settings {
  groupName: string;
  startMonth: string; // YYYY-MM
  initialAmount: number;
  monthlyAmount: number;
  dueDay: number;
  fineDay: number;
  fineAmount: number;
  rules: string;
  cashHolders: CashHolder[];
}

export interface AccountantTerm {
  username: string;
  name?: string;
  start: string;
  end: string | null;
}

export interface Roles {
  superUid: string | null;
  superEmail: string | null;
  allowedEmails: string[];
  accountant: string | null; // member.id
  accountantEmail: string | null;
  accountantSince: string | null;
  history: AccountantTerm[];
}

export interface LogEntry {
  id: string;
  at: number;
  by: string;
  action: 'create' | 'update' | 'delete' | 'import' | 'settings';
  target: string;
  summary: string;
}

export interface GitHubSyncConfig {
  enabled: boolean;
  repo: string; // e.g. "asheekujjaman/f4f-fund"
  branch: string; // e.g. "main"
  filePath: string; // e.g. "F4F-Backup.xlsx"
  token: string;
  lastSyncedHash?: string;
  lastSyncedAt?: number;
  lastSyncedBy?: string;
  lastError?: string | null;
}

export const DEFAULT_GITHUB_SYNC: GitHubSyncConfig = {
  enabled: false,
  repo: 'asheekujjaman/f4f-fund',
  branch: 'main',
  filePath: 'F4F-Backup.xlsx',
  token: '',
};

export const DEFAULT_SETTINGS: Settings = {
  groupName: 'F4F Funding Group',
  startMonth: '2024-07',
  initialAmount: 6000,
  monthlyAmount: 1000,
  dueDay: 15,
  fineDay: 20,
  fineAmount: 50,
  rules: '',
  cashHolders: [],
};

export const DEFAULT_ROLES: Roles = {
  superUid: null,
  superEmail: null,
  allowedEmails: [],
  accountant: null,
  accountantEmail: null,
  accountantSince: null,
  history: [],
};
