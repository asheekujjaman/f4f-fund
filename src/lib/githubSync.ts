import * as XLSX from 'xlsx';
import type { EventNote, GitHubSyncConfig, Investment, Member, Settings, Tx } from '../types';
import { buildBackupWorkbook } from './excel';

/** Fast deterministic FNV-1a fingerprint over group records so identical state never re-uploads twice. */
export function computeDataHash(
  members: Member[],
  txs: Tx[],
  investments: Investment[],
  events: EventNote[],
  settings: Settings,
): string {
  const payload = JSON.stringify({
    m: [...members]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((x) => [x.id, x.name, x.status, x.joinMonth, x.leftDate || '', x.loginEnabled, x.order]),
    t: [...txs]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((x) => [x.id, x.date, x.type, x.amount, x.memberId || '', x.month || '', x.investmentId || '', x.note || '']),
    i: [...investments]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((x) => [x.id, x.title, x.responsible, x.startDate, x.endDate || '', x.status, x.note || '']),
    e: [...events]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((x) => [x.id, x.date, x.title, x.note]),
    s: [
      settings.groupName,
      settings.startMonth,
      settings.initialAmount,
      settings.monthlyAmount,
      settings.dueDay,
      settings.fineDay,
      settings.fineAmount,
      settings.rules,
      settings.cashHolders,
    ],
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}_${txs.length}_${members.length}`;
}

export async function verifyGitHubRepoAccess(repo: string, token: string): Promise<void> {
  const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const res = await fetch(`https://api.github.com/repos/${cleanRepo}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token.trim()}`,
    },
  });
  if (!res.ok) {
    throw new Error(`GitHub access check failed (HTTP ${res.status}). Check repo name & token.`);
  }
  const data = (await res.json()) as { permissions?: { push?: boolean } };
  if (data.permissions && data.permissions.push === false) {
    throw new Error('This GitHub token does not have write (push) permission on the repository.');
  }
}

async function fetchExistingSha(repo: string, branch: string, filePath: string, token: string): Promise<string | undefined> {
  const encodedPath = filePath
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
  const res = await fetch(
    `https://api.github.com/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}&_=${Date.now()}`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
      },
    },
  );
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`Could not check existing Excel file on GitHub (HTTP ${res.status}).`);
  const json = (await res.json()) as { sha?: string };
  return json.sha;
}

export async function pushExcelToGitHub(params: {
  config: GitHubSyncConfig;
  members: Member[];
  txs: Tx[];
  investments: Investment[];
  events: EventNote[];
  settings: Settings;
  by: string;
}): Promise<{ hash: string }> {
  const { config, members, txs, investments, events, settings, by } = params;
  const repo = config.repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const branch = config.branch.trim() || 'main';
  const filePath = config.filePath.trim().replace(/^\/+/, '') || 'F4F-Backup.xlsx';
  const token = config.token.trim();

  if (!repo || !token) throw new Error('GitHub repository or token is missing.');

  const wb = buildBackupWorkbook(members, txs, investments, events, settings);
  const contentBase64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) as string;
  const hash = computeDataHash(members, txs, investments, events, settings);

  const encodedPath = filePath
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
  const url = `https://api.github.com/repos/${repo}/contents/${encodedPath}`;
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const attemptPut = async () => {
    const sha = await fetchExistingSha(repo, branch, filePath, token);
    return fetch(url, {
      method: 'PUT',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: `Auto-sync ${filePath} (${stamp} UTC by ${by})`,
        content: contentBase64,
        branch,
        ...(sha ? { sha } : {}),
      }),
    });
  };

  let res = await attemptPut();
  if (res.status === 409) {
    // Retry once with refreshed SHA if concurrent update occurred
    res = await attemptPut();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub upload failed (HTTP ${res.status}): ${errText.slice(0, 140)}`);
  }
  return { hash };
}

export function getGitHubExcelLinks(repo = 'asheekujjaman/f4f-fund', branch = 'main', filePath = 'F4F-Backup.xlsx') {
  const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const cleanPath = filePath.trim().replace(/^\/+/, '') || 'F4F-Backup.xlsx';
  const cleanBranch = branch.trim() || 'main';
  return {
    downloadUrl: `https://github.com/${cleanRepo}/raw/${cleanBranch}/${cleanPath}`,
    viewUrl: `https://github.com/${cleanRepo}/blob/${cleanBranch}/${cleanPath}`,
  };
}
