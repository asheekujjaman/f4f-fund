import * as XLSX from 'xlsx';
import {
  DEFAULT_SETTINGS,
  type CashHolder,
  type EventNote,
  type Investment,
  type Member,
  type Settings,
  type Tx,
  type TxType,
} from '../types';
import { computeSummary, memberStats, savingsGrid, TX_META } from './calc';
import type { FullData } from './db';
import { currentMonth, excelDateToISO, fmtMonth, monthRange, slug, todayISO } from './format';

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

function expandYear(y: string): string {
  return y.length === 2 ? `20${y}` : y;
}

export function parseMoney(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v === null || v === undefined) return 0;
  const cleaned = String(v).replace(/[^0-9.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function parseAnyDate(v: unknown): string | null {
  const iso = excelDateToISO(v);
  if (iso) return iso;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  // e.g. "15-Dec-2024", "15-Dec-24", "6-Dec-25"
  const dmy = s.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[A-Za-z]*[-/\s](\d{2}|\d{4})$/);
  if (dmy) {
    const mm = MONTH_MAP[dmy[2].toLowerCase()];
    if (mm) return `${expandYear(dmy[3])}-${mm}-${dmy[1].padStart(2, '0')}`;
  }
  // e.g. "Jul-2024", "Jul-24"
  const my = s.match(/^([A-Za-z]{3})[A-Za-z]*[-/\s](\d{2}|\d{4})$/);
  if (my) {
    const mm = MONTH_MAP[my[1].toLowerCase()];
    if (mm) return `${expandYear(my[2])}-${mm}-01`;
  }
  return null;
}

const CANONICAL_GROUPS: string[][] = [
  ['ashik', 'asheek', 'ashikb', 'asheekujjaman', 'asheekujjjaman', 'mdasheekujjaman', 'mdasheekujjjaman'],
  ['asraful', 'ashraful', 'mdasraful', 'mdashraful'],
  ['palash', 'polash', 'polah', 'mdpalash'],
  ['forid', 'froid', 'mdforid'],
  ['azharul', 'azhrul'],
  ['jahangir', 'chonchol'],
  ['noman'],
  ['tushar'],
  ['sohel'],
];

function canonicalGroup(rawSlug: string): string[] {
  for (const grp of CANONICAL_GROUPS) {
    if (grp.includes(rawSlug)) return grp;
  }
  return [rawSlug];
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

export function resolveMemberId(raw: string, members: Member[]): string | null {
  const key = slug(raw);
  if (!key) return null;
  const candidates = canonicalGroup(key);

  for (const c of candidates) {
    const exact = members.find((m) => {
      const mSlug = slug(m.name);
      const tokens = m.name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t && t !== 'md');
      return m.id === c || mSlug === c || tokens.includes(c);
    });
    if (exact) return exact.id;
  }

  let best: Member | null = null;
  let bestDist = 3;
  for (const m of members) {
    const targets = [m.id, slug(m.name)];
    for (const t of targets) {
      for (const c of candidates) {
        const d = editDistance(c, t);
        if (d < bestDist) {
          bestDist = d;
          best = m;
        }
      }
    }
  }
  return best ? best.id : null;
}

/** Export complete group data into a multi-sheet .xlsx workbook (human-friendly + lossless restore sheets). */
export function buildBackupWorkbook(
  members: Member[],
  txs: Tx[],
  investments: Investment[],
  events: EventNote[],
  settings: Settings,
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const sum = computeSummary(txs);
  const stats = memberStats(members, txs, settings);

  // 1. Summary Sheet
  const summaryRows: unknown[][] = [
    ['Total Capital', sum.capital, 'Cash In Hand', sum.cashInHand, '', 'In Hand Amount Details', 'Amount'],
    ['Savings Amount', sum.savings, 'Separate Late-Fee Fund', sum.lateFee],
    ['Total Revenue', sum.revenue],
    ['Active Invested', sum.invested],
    ['Bank Balance', sum.bank],
    [],
    ['Member Standing', 'Status', 'Saved Balance', 'Expected', 'Due', 'Late Fees Paid', 'Exit Profit Paid'],
    ...stats.map((s) => [s.member.name, s.member.status, s.balance, s.expected, s.due, s.lateFees, s.profitReceived]),
  ];
  (settings.cashHolders || []).forEach((h, idx) => {
    while (summaryRows.length <= idx + 1) summaryRows.push([]);
    summaryRows[idx + 1][5] = h.name;
    summaryRows[idx + 1][6] = h.amount;
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Summary');

  // 2. Savings Grid Sheet (mirrors original Excel format)
  const grid = savingsGrid(txs);
  const refunds = new Map<string, Map<string, number>>();
  let latest = currentMonth();
  for (const t of txs) {
    if (t.type === 'savings' || t.type === 'savings_refund') {
      const m = t.month || t.date.slice(0, 7);
      if (m > latest) latest = m;
    }
    if (t.type === 'savings_refund' && t.memberId) {
      const m = t.month || t.date.slice(0, 7);
      if (!refunds.has(m)) refunds.set(m, new Map());
      const r = refunds.get(m)!;
      r.set(t.memberId, (r.get(t.memberId) || 0) + t.amount);
    }
  }
  const months = monthRange(settings.startMonth <= latest ? settings.startMonth : latest, latest);
  const memberBalances = members.map((m) => stats.find((s) => s.member.id === m.id)?.balance || 0);
  const savingsRows: unknown[][] = [
    [sum.savings, 'P.P.T', ...memberBalances],
    ['P.M.T', 'Name/D', ...members.map((m) => m.name)],
  ];
  for (const ym of months) {
    const row = grid.get(ym);
    const ref = refunds.get(ym);
    const vals = members.map((m) => {
      const p = row?.get(m.id) || 0;
      const r = ref?.get(m.id) || 0;
      return p - r;
    });
    const rowSum = vals.reduce((a, b) => a + b, 0);
    savingsRows.push([rowSum, fmtMonth(ym).replace(' ', '-'), ...vals]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(savingsRows), 'Savings');

  // 3. Revenue Sheet
  const revTxs = [...txs]
    .filter((t) => t.type === 'revenue' || t.type === 'profit_payout' || t.type === 'expense')
    .sort((a, b) => a.date.localeCompare(b.date));
  const revRows: unknown[][] = [
    ['Total R.', sum.revenue],
    ['Date', 'Amount', 'Category', 'Comment'],
    ...revTxs.map((t) => [t.date, TX_META[t.type].sign * t.amount, TX_META[t.type].label, t.note || '']),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(revRows), 'Revenue');

  // 4. Bank Diposit Sheet
  const bankTxs = [...txs]
    .filter((t) => t.type === 'bank_deposit' || t.type === 'bank_withdraw')
    .sort((a, b) => a.date.localeCompare(b.date));
  const bankRows: unknown[][] = [
    ['Date', 'Amount', 'Note', 'Type', 'Balance', sum.bank],
    ...bankTxs.map((t) => [t.date, TX_META[t.type].sign * t.amount, t.note || '', TX_META[t.type].short]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bankRows), 'Bank Diposit');

  // 5. Late Fee Sheet
  const lfTxs = [...txs]
    .filter((t) => t.type === 'late_fee' || t.type === 'late_fee_expense')
    .sort((a, b) => a.date.localeCompare(b.date));
  const nameMap = new Map(members.map((m) => [m.id, m.name]));
  const lfTotal = lfTxs.filter((t) => t.type === 'late_fee').reduce((a, t) => a + t.amount, 0);
  const lfCost = lfTxs.filter((t) => t.type === 'late_fee_expense').reduce((a, t) => a + t.amount, 0);
  const lfRows: unknown[][] = [
    ['Total/In-H.', lfTotal, sum.lateFee, 'T. Cost'],
    ['Person', 'Amount', 'Date', lfCost, 'Note'],
    ...lfTxs.map((t) => [
      t.type === 'late_fee' ? nameMap.get(t.memberId || '') || t.memberId || '' : 'Fund Expense',
      t.type === 'late_fee' ? t.amount : 0,
      t.date,
      t.type === 'late_fee_expense' ? t.amount : 0,
      t.note || '',
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lfRows), 'Late Fee');

  // 6. Logs Sheet (Investments + Milestones)
  const maxLen = Math.max(investments.length, events.length);
  const logRows: unknown[][] = [
    ['', '', 'Invest', '', '', '', '', 'Other'],
    ['Purpose', 'Amount', 'P. Name', 'S. Date', 'E. Date', '', 'Date', 'Purpose', 'Comment'],
  ];
  for (let i = 0; i < maxLen; i++) {
    const inv = investments[i];
    const ev = events[i];
    const invOut = inv ? txs.filter((t) => t.investmentId === inv.id && t.type === 'invest_out').reduce((a, t) => a + t.amount, 0) : '';
    logRows.push([
      inv ? inv.title : '',
      inv ? invOut : '',
      inv ? inv.responsible : '',
      inv ? inv.startDate : '',
      inv ? inv.endDate || '' : '',
      '',
      ev ? ev.date : '',
      ev ? ev.title : '',
      ev ? ev.note : '',
    ]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(logRows), 'Logs');

  // 7. Rules Sheet
  const ruleLines = [`${settings.groupName} - Rules & Regulations`, ...(settings.rules || '').split(/\n\n+/).filter(Boolean)];
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(ruleLines.map((line) => [line])),
    'Rules',
  );

  // 8–10. Lossless machine-restore sheets
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      [...txs]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((t) => ({
          id: t.id,
          date: t.date,
          type: t.type,
          amount: t.amount,
          memberId: t.memberId || '',
          month: t.month || '',
          investmentId: t.investmentId || '',
          note: t.note || '',
        })),
    ),
    'F4F_Ledger',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      members.map((m) => ({
        id: m.id,
        name: m.name,
        loginEmail: m.loginEmail || '',
        status: m.status,
        joinMonth: m.joinMonth,
        leftDate: m.leftDate || '',
        loginEnabled: m.loginEnabled,
        phone: m.phone || '',
        order: m.order,
      })),
    ),
    'F4F_Members',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['settings', JSON.stringify(settings)],
      ['investments', JSON.stringify(investments)],
      ['events', JSON.stringify(events)],
    ]),
    'F4F_Meta',
  );

  return wb;
}

export function downloadExcelBackup(
  members: Member[],
  txs: Tx[],
  investments: Investment[],
  events: EventNote[],
  settings: Settings,
) {
  const wb = buildBackupWorkbook(members, txs, investments, events, settings);
  const filename = `${slug(settings.groupName || 'f4f')}-backup-${todayISO()}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/** Parse either a Website Backup .xlsx OR a human-edited / legacy F4F Excel workbook. */
export function parseExcelBuffer(buf: ArrayBuffer, baseSettings: Settings = DEFAULT_SETTINGS): FullData & { mode: 'backup' | 'legacy' } {
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });

  let preloadedMembers: Member[] = [];
  let settings: Settings = { ...DEFAULT_SETTINGS, ...baseSettings };
  let metaInvestments: Investment[] = [];
  let metaEvents: Partial<EventNote>[] = [];

  if (wb.Sheets['F4F_Meta']) {
    const metaRows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets['F4F_Meta'], { header: 1 });
    for (const r of metaRows) {
      if (r[0] === 'settings' && typeof r[1] === 'string') {
        const parsedSet = JSON.parse(r[1]) as Partial<Settings>;
        settings = {
          ...settings,
          ...parsedSet,
          rules: parsedSet.rules || settings.rules,
          cashHolders: parsedSet.cashHolders?.length ? parsedSet.cashHolders : settings.cashHolders,
        };
      }
      if (r[0] === 'investments' && typeof r[1] === 'string') metaInvestments = JSON.parse(r[1]);
      if (r[0] === 'events' && typeof r[1] === 'string') metaEvents = JSON.parse(r[1]);
    }
  }

  if (wb.Sheets['F4F_Members']) {
    const rawMembers = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['F4F_Members']);
    preloadedMembers = rawMembers.map((m, idx) => ({
      id: slug(String(m.id || m.name || `m${idx}`)),
      name: String(m.name || m.id).trim(),
      loginEmail: String(m.loginEmail || '').trim().toLowerCase(),
      status: m.status === 'left' ? 'left' : 'active',
      joinMonth: String(m.joinMonth || settings.startMonth),
      leftDate: m.leftDate ? String(m.leftDate) : null,
      loginEnabled: m.status === 'left' ? false : Boolean(m.loginEnabled ?? true),
      phone: String(m.phone || '').trim(),
      order: Number(m.order) || idx + 1,
    }));
  }

  // Mode A: Lossless Website Backup ONLY when F4F_Ledger actually contains rows!
  // If F4F_Ledger is empty (e.g. user downloaded template and pasted data into Savings/Revenue/Bank/Logs),
  // fall through to Mode B while preserving preloadedMembers (including their loginEmail & phone)!
  if (wb.Sheets['F4F_Ledger'] && preloadedMembers.length > 0) {
    const rawTxs = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['F4F_Ledger']);
    const transactions: Partial<Tx>[] = rawTxs
      .filter((t) => parseMoney(t.amount) > 0 && t.type && t.date)
      .map((t) => ({
        ...(t.id ? { id: String(t.id) } : {}),
        date: String(t.date),
        type: String(t.type) as TxType,
        amount: parseMoney(t.amount),
        memberId: t.memberId ? String(t.memberId) : null,
        month: t.month ? String(t.month) : null,
        investmentId: t.investmentId ? String(t.investmentId) : null,
        note: t.note ? String(t.note) : '',
      }));

    if (transactions.length > 0) {
      return {
        mode: 'backup',
        members: preloadedMembers,
        transactions,
        investments: metaInvestments,
        events: metaEvents,
        settings,
      };
    }
  }

  // Mode B: Parse from human-readable sheets (Savings, Revenue, Bank Diposit, Late Fee, Logs, Rules, Summary)
  const members: Member[] = [...preloadedMembers];
  const transactions: Partial<Tx>[] = [];
  const investments: Investment[] = [];
  const events: Partial<EventNote>[] = [];

  const getAoA = (name: string): unknown[][] => {
    const found = wb.SheetNames.find((n) => n.trim().toLowerCase() === name.toLowerCase());
    if (!found) return [];
    return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[found], { header: 1, raw: true, defval: null });
  };

  // 1. Parse Savings matrix + match or discover members
  const savRows = getAoA('Savings');
  if (savRows.length >= 3) {
    const header = savRows[1] || [];
    const colToMember = new Map<number, Member>();
    const SKIP_COLS = new Set(['pmt', 'named', 'aa', 'sa', 'total']);

    for (let c = 2; c < header.length; c++) {
      const rawName = String(header[c] ?? '').trim();
      if (!rawName) continue;
      const cleanId = slug(rawName);
      if (!cleanId || SKIP_COLS.has(cleanId)) continue;

      const existingId = resolveMemberId(rawName, members);
      let m = existingId ? members.find((x) => x.id === existingId) : undefined;
      if (!m) {
        m = {
          id: cleanId,
          name: rawName.replace(/\s+/g, ' '),
          status: 'active',
          joinMonth: settings.startMonth,
          leftDate: null,
          loginEnabled: true,
          order: members.length + 1,
        };
        members.push(m);
      }
      colToMember.set(c, m);
    }

    let firstMonth: string | null = null;
    for (let r = 2; r < savRows.length; r++) {
      const row = savRows[r];
      if (!row) continue;
      const iso = parseAnyDate(row[1]);
      if (!iso) continue;
      const ym = iso.slice(0, 7);
      if (!firstMonth || ym < firstMonth) firstMonth = ym;

      for (const [col, mem] of colToMember.entries()) {
        const val = parseMoney(row[col]);
        if (val === 0) continue;
        if (val > 0) {
          transactions.push({
            type: 'savings',
            date: iso,
            month: ym,
            memberId: mem.id,
            amount: val,
            note: `Savings (${fmtMonth(ym)})`,
          });
        } else {
          transactions.push({
            type: 'savings_refund',
            date: iso,
            month: ym,
            memberId: mem.id,
            amount: Math.abs(val),
            note: `${mem.name} exit savings refund`,
          });
          mem.status = 'left';
          mem.leftDate = iso;
          mem.loginEnabled = false;
        }
      }
    }
    if (firstMonth) settings.startMonth = firstMonth;
  }

  // 2. Parse Summary (Active investment check + Cash In Hand Holders)
  const summaryRows = getAoA('Summary');
  let activeSummaryInvest = 0;
  if (summaryRows.length > 0) {
    // Support both original Summary layout (row 6 "For Land lease") and exported Summary layout (row 4 "Active Invested")
    for (let r = 0; r < Math.min(summaryRows.length, 8); r++) {
      const label = String(summaryRows[r]?.[0] ?? '').trim().toLowerCase();
      if (label.includes('active invested') || label.includes('for land lease')) {
        activeSummaryInvest = parseMoney(summaryRows[r]?.[1]);
      }
    }
    const holders: CashHolder[] = [];
    for (let r = 1; r < Math.min(summaryRows.length, 12); r++) {
      const hName = String(summaryRows[r]?.[5] ?? '').trim();
      const hAmt = parseMoney(summaryRows[r]?.[6]);
      if (!hName || /^total$/i.test(hName) || /in hand/i.test(hName) || /expected|late fee/i.test(hName)) continue;
      if (hAmt > 0) {
        holders.push({ name: hName, amount: Math.round(hAmt * 100) / 100 });
      }
    }
    if (holders.length > 0) settings.cashHolders = holders;
  }

  // 3. Parse Logs (Investments table A..E + Milestones table G..I / F..H)
  const logRows = getAoA('Logs');
  // Detect whether Other Events start at column 5 (F) or column 6 (G)
  let evStartCol = 6;
  for (let r = 0; r < Math.min(logRows.length, 4); r++) {
    if (String(logRows[r]?.[5] ?? '').trim().toLowerCase() === 'date') evStartCol = 5;
    if (String(logRows[r]?.[6] ?? '').trim().toLowerCase() === 'date') evStartCol = 6;
  }

  for (let r = 2; r < logRows.length; r++) {
    const row = logRows[r];
    if (!row) continue;

    // Left table: Invest (Purpose, Amount, P. Name, S. Date, E. Date)
    const invTitle = String(row[0] ?? '').trim();
    const invAmt = parseMoney(row[1]);
    const invResp = String(row[2] ?? '').trim();
    const invStart = parseAnyDate(row[3]);
    const invEnd = parseAnyDate(row[4]);

    if (invTitle && invTitle.toLowerCase() !== 'purpose' && invAmt > 0 && invStart) {
      const isClosed = Boolean(invEnd) && activeSummaryInvest === 0;
      const invId = `inv_${investments.length + 1}`;
      investments.push({
        id: invId,
        title: invTitle,
        responsible: invResp || 'Group',
        startDate: invStart,
        endDate: invEnd,
        status: isClosed ? 'closed' : 'running',
      });
      transactions.push({
        type: 'invest_out',
        date: invStart,
        amount: invAmt,
        investmentId: invId,
        note: `${invTitle} — ${invResp}`,
      });
      if (isClosed && invEnd) {
        transactions.push({
          type: 'invest_return',
          date: invEnd,
          amount: invAmt,
          investmentId: invId,
          note: `${invTitle} returned — ${invResp}`,
        });
      }
    }

    // Right table: Other events (Date, Purpose, Comment)
    const evDate = parseAnyDate(row[evStartCol]);
    const evTitle = String(row[evStartCol + 1] ?? '').trim();
    const evComment = String(row[evStartCol + 2] ?? '').trim();
    if (evDate && (evTitle || evComment)) {
      events.push({
        date: evDate,
        title: evTitle || 'Notice',
        note: evComment,
      });
    }
  }

  // 4. Parse Revenue sheet
  const revRows = getAoA('Revenue');
  for (let r = 2; r < revRows.length; r++) {
    const row = revRows[r];
    if (!row) continue;
    const date = parseAnyDate(row[0]);
    const amt = parseMoney(row[1]);
    if (!date || amt === 0) continue;
    const purpose = String(row[2] ?? '').trim();
    const comment = String(row[3] ?? '').trim();
    const isGenericLabel = /^revenue \/ profit received$|^profit paid to leaving member$|^expense/i.test(purpose);
    const note = isGenericLabel ? comment : [purpose, comment].filter(Boolean).join(' — ');

    if (amt > 0) {
      transactions.push({
        type: 'revenue',
        date,
        amount: amt,
        note: note || 'Revenue',
      });
    } else {
      const checkText = `${purpose} ${comment}`;
      const firstWord = (isGenericLabel ? comment : purpose).split(/\s+/)[0] || '';
      const matchedMember = resolveMemberId(firstWord, members);
      if (/left|profit/i.test(checkText)) {
        transactions.push({
          type: 'profit_payout',
          date,
          memberId: matchedMember,
          amount: Math.abs(amt),
          note: note || `${firstWord} profit payout`,
        });
      } else {
        transactions.push({
          type: 'expense',
          date,
          amount: Math.abs(amt),
          note: note || 'Expense',
        });
      }
    }
  }

  // 5. Parse Bank Diposit / Bank Deposit sheet
  let bankRows = getAoA('Bank Diposit');
  if (bankRows.length === 0) bankRows = getAoA('Bank Deposit');
  for (let r = 1; r < bankRows.length; r++) {
    const row = bankRows[r];
    if (!row) continue;
    const date = parseAnyDate(row[0]);
    const amt = parseMoney(row[1]);
    if (!date || amt === 0) continue;
    const col2 = String(row[2] ?? '').trim();
    const col3 = String(row[3] ?? '').trim();
    const isTypeCol = /^bank in$|^bank out$|^deposit$|^withdraw/i.test(col3);
    const note = isTypeCol ? col2 : [col2 ? (col2.startsWith('By ') ? col2 : `By ${col2}`) : '', col3].filter(Boolean).join(' — ');
    transactions.push({
      type: amt > 0 ? 'bank_deposit' : 'bank_withdraw',
      date,
      amount: Math.abs(amt),
      note: note || 'Bank deposit',
    });
  }

  // 6. Parse Late Fee sheet
  const lfRows = getAoA('Late Fee');
  for (let r = 2; r < lfRows.length; r++) {
    const row = lfRows[r];
    if (!row) continue;
    const person = String(row[0] ?? '').trim();
    const amt = parseMoney(row[1]);
    const date = parseAnyDate(row[2]) || todayISO();
    const cost = parseMoney(row[3]);
    const extraNote = String(row[4] ?? '').trim();

    if (person && !/^fund expense$/i.test(person) && amt > 0) {
      const mId = resolveMemberId(person, members);
      transactions.push({
        type: 'late_fee',
        date,
        month: date.slice(0, 7),
        memberId: mId,
        amount: amt,
        note: extraNote || (mId ? 'Late fee' : `Late fee (${person})`),
      });
    }
    if (cost > 0) {
      transactions.push({
        type: 'late_fee_expense',
        date,
        amount: cost,
        note: extraNote || 'Late-fee fund expense',
      });
    }
  }

  // 7. Parse Rules sheet
  const ruleRows = getAoA('Rules');
  const ruleParas: string[] = [];
  for (let r = 0; r < ruleRows.length; r++) {
    const line = String(ruleRows[r]?.[0] ?? '').trim();
    if (!line) continue;
    if (r === 0 && /rules\s*&\s*regulations/i.test(line)) {
      const prefix = line.split('-')[0]?.trim();
      if (prefix) settings.groupName = prefix;
      continue;
    }
    ruleParas.push(line);
  }
  if (ruleParas.length > 0) settings.rules = ruleParas.join('\n\n');

  return { mode: 'legacy', members, transactions, investments, events, settings };
}
