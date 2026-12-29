import type { Investment, Member, Role, Roles, Settings, Tx, TxType } from '../types';
import { addMonths, currentMonth, monthDiff, todayISO } from './format';

export interface TxMeta {
  label: string;
  short: string;
  group: 'savings' | 'revenue' | 'latefee' | 'invest' | 'bank';
  sign: 1 | -1; // effect on its fund
  needsMember?: boolean;
  needsInvestment?: boolean;
  tone: 'in' | 'out' | 'neutral';
}

export const TX_META: Record<TxType, TxMeta> = {
  savings: { label: 'Savings deposit', short: 'Savings', group: 'savings', sign: 1, needsMember: true, tone: 'in' },
  savings_refund: { label: 'Savings refund (member exit)', short: 'Refund', group: 'savings', sign: -1, needsMember: true, tone: 'out' },
  revenue: { label: 'Revenue / profit received', short: 'Revenue', group: 'revenue', sign: 1, tone: 'in' },
  profit_payout: { label: 'Profit paid to leaving member', short: 'Profit paid', group: 'revenue', sign: -1, needsMember: true, tone: 'out' },
  expense: { label: 'Expense (main fund)', short: 'Expense', group: 'revenue', sign: -1, tone: 'out' },
  late_fee: { label: 'Late fee received', short: 'Late fee', group: 'latefee', sign: 1, needsMember: true, tone: 'in' },
  late_fee_expense: { label: 'Expense from late-fee fund', short: 'LF expense', group: 'latefee', sign: -1, tone: 'out' },
  invest_out: { label: 'Money invested', short: 'Invested', group: 'invest', sign: 1, needsInvestment: true, tone: 'neutral' },
  invest_return: { label: 'Investment principal returned', short: 'Returned', group: 'invest', sign: -1, needsInvestment: true, tone: 'neutral' },
  bank_deposit: { label: 'Bank deposit', short: 'Bank in', group: 'bank', sign: 1, tone: 'neutral' },
  bank_withdraw: { label: 'Bank withdrawal', short: 'Bank out', group: 'bank', sign: -1, tone: 'neutral' },
};

export const TX_TYPES = Object.keys(TX_META) as TxType[];

const sumBy = (txs: Tx[], pred: (t: Tx) => boolean) => txs.reduce((s, t) => (pred(t) ? s + t.amount : s), 0);

export interface Summary {
  savings: number;
  revenue: number; // net revenue fund (revenue − profit payouts − expenses)
  grossRevenue: number;
  lateFee: number;
  invested: number;
  bank: number;
  capital: number;
  cashInHand: number;
}

export function computeSummary(txs: Tx[]): Summary {
  const f = (type: TxType) => sumBy(txs, (t) => t.type === type);
  const savings = f('savings') - f('savings_refund');
  const grossRevenue = f('revenue');
  const revenue = grossRevenue - f('profit_payout') - f('expense');
  const lateFee = f('late_fee') - f('late_fee_expense');
  const invested = f('invest_out') - f('invest_return');
  const bank = f('bank_deposit') - f('bank_withdraw');
  const capital = savings + revenue;
  return { savings, revenue, grossRevenue, lateFee, invested, bank, capital, cashInHand: capital - invested - bank };
}

/** Amount a member should have saved up to and including `month`. */
export function expectedSavings(m: Member, s: Settings, month = currentMonth()): number {
  const start = m.joinMonth && m.joinMonth > s.startMonth ? m.joinMonth : s.startMonth;
  const end = m.status === 'left' && m.leftDate ? m.leftDate.slice(0, 7) : month;
  if (end < start) return 0;
  // the group's first month carries the initial amount; later months the monthly amount
  const first = start === s.startMonth ? s.initialAmount : s.monthlyAmount;
  return first + s.monthlyAmount * monthDiff(start, end);
}

export function expectedForMonth(month: string, m: Member, s: Settings): number {
  const start = m.joinMonth && m.joinMonth > s.startMonth ? m.joinMonth : s.startMonth;
  if (month < start) return 0;
  if (m.status === 'left' && m.leftDate && month > m.leftDate.slice(0, 7)) return 0;
  return month === s.startMonth ? s.initialAmount : s.monthlyAmount;
}

export interface MemberStat {
  member: Member;
  paid: number; // savings deposits
  refunded: number;
  balance: number; // paid − refunded
  expected: number;
  due: number;
  lateFees: number;
  profitReceived: number;
}

export function memberStats(members: Member[], txs: Tx[], s: Settings): MemberStat[] {
  return members.map((m) => {
    const mine = txs.filter((t) => t.memberId === m.id);
    const paid = sumBy(mine, (t) => t.type === 'savings');
    const refunded = sumBy(mine, (t) => t.type === 'savings_refund');
    const expected = m.status === 'active' ? expectedSavings(m, s) : paid;
    return {
      member: m,
      paid,
      refunded,
      balance: paid - refunded,
      expected,
      due: m.status === 'active' ? Math.max(0, expected - paid) : 0,
      lateFees: sumBy(mine, (t) => t.type === 'late_fee'),
      profitReceived: sumBy(mine, (t) => t.type === 'profit_payout'),
    };
  });
}

/** month -> memberId -> amount paid for that month */
export function savingsGrid(txs: Tx[]): Map<string, Map<string, number>> {
  const grid = new Map<string, Map<string, number>>();
  for (const t of txs) {
    if (t.type !== 'savings' || !t.memberId) continue;
    const month = t.month || t.date.slice(0, 7);
    if (!grid.has(month)) grid.set(month, new Map());
    const row = grid.get(month)!;
    row.set(t.memberId, (row.get(t.memberId) || 0) + t.amount);
  }
  return grid;
}

/** The latest month whose fine deadline has passed. */
export function fineCheckMonth(s: Settings): string {
  const today = todayISO();
  const cm = currentMonth();
  return Number(today.slice(8, 10)) > s.fineDay ? cm : addMonths(cm, -1);
}

export function lateFeeSuggestions(members: Member[], txs: Tx[], s: Settings) {
  const month = fineCheckMonth(s);
  const grid = savingsGrid(txs);
  return members
    .filter((m) => m.status === 'active')
    .filter((m) => {
      const need = expectedForMonth(month, m, s);
      const paid = grid.get(month)?.get(m.id) || 0;
      const fined = txs.some((t) => t.type === 'late_fee' && t.memberId === m.id && t.month === month);
      return need > 0 && paid < need && !fined;
    })
    .map((m) => ({ member: m, month }));
}

export function investmentBalance(inv: Investment, txs: Tx[]) {
  const mine = txs.filter((t) => t.investmentId === inv.id);
  const out = sumBy(mine, (t) => t.type === 'invest_out');
  const back = sumBy(mine, (t) => t.type === 'invest_return');
  const profit = sumBy(mine, (t) => t.type === 'revenue');
  return { out, back, outstanding: out - back, profit };
}

export function canWriteTx(role: Role, roles: Roles, date: string, existingDate?: string): boolean {
  if (role === 'super') return true;
  if (role !== 'accountant' || !roles.accountantSince) return false;
  if (date < roles.accountantSince) return false;
  if (existingDate && existingDate < roles.accountantSince) return false;
  return true;
}
