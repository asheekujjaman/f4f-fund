import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  RefreshCw,
  Save,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { computeSummary } from '../lib/calc';
import { replaceAllData, saveGitHubSyncConfig, type FullData } from '../lib/db';
import { downloadExcelBackup, parseExcelBuffer } from '../lib/excel';
import { fmtDateTime, money } from '../lib/format';
import { getGitHubExcelLinks, verifyGitHubRepoAccess } from '../lib/githubSync';
import type { GitHubSyncConfig, Tx } from '../types';

export function BackupPage() {
  const { members, txs, investments, events, settings, roles, isSuper, canEdit, username, ghSync, ghSyncState, syncGitHubNow } =
    useApp();

  const [preview, setPreview] = useState<(FullData & { mode: 'backup' | 'legacy'; fileName: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [doneMsg, setDoneMsg] = useState('');
  const [err, setErr] = useState('');

  const [repo, setRepo] = useState(ghSync.repo || 'asheekujjaman/f4f-fund');
  const [branch, setBranch] = useState(ghSync.branch || 'main');
  const [filePath, setFilePath] = useState(ghSync.filePath || 'F4F-Backup.xlsx');
  const [token, setToken] = useState(ghSync.token || '');
  const [enabled, setEnabled] = useState(ghSync.enabled);
  const [ghBusy, setGhBusy] = useState(false);
  const [ghMsg, setGhMsg] = useState('');
  const [ghErr, setGhErr] = useState('');

  useEffect(() => {
    setRepo(ghSync.repo || 'asheekujjaman/f4f-fund');
    setBranch(ghSync.branch || 'main');
    setFilePath(ghSync.filePath || 'F4F-Backup.xlsx');
    setToken(ghSync.token || '');
    setEnabled(ghSync.enabled);
  }, [ghSync.repo, ghSync.branch, ghSync.filePath, ghSync.token, ghSync.enabled]);

  const links = getGitHubExcelLinks(repo, branch, filePath);

  const handleSaveGitHub = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuper) return;
    setGhErr('');
    setGhMsg('');
    const cleanToken = token.trim();
    const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
    const cleanFile = filePath.trim().replace(/^\/+/, '') || 'F4F-Backup.xlsx';
    const cleanBranch = branch.trim() || 'main';

    if (enabled && !cleanToken) {
      setGhErr('Paste your GitHub Personal Access Token to enable automatic Excel upload.');
      return;
    }

    setGhBusy(true);
    try {
      if (enabled) {
        await verifyGitHubRepoAccess(cleanRepo, cleanToken);
      }
      const nextCfg: GitHubSyncConfig = {
        ...ghSync,
        enabled,
        repo: cleanRepo,
        branch: cleanBranch,
        filePath: cleanFile,
        token: cleanToken,
      };
      await saveGitHubSyncConfig(nextCfg, username);
      if (enabled && (members.length > 0 || txs.length > 0)) {
        await syncGitHubNow(nextCfg);
        setGhMsg(`Auto-Sync activated & ${cleanFile} uploaded to GitHub!`);
      } else {
        setGhMsg(enabled ? 'Auto-Sync activated! Excel will upload as soon as records exist.' : 'Auto-Sync turned off.');
      }
    } catch (ex: unknown) {
      setGhErr(ex instanceof Error ? ex.message : 'Failed to connect GitHub Auto-Sync.');
    } finally {
      setGhBusy(false);
    }
  };

  const handleManualSync = async () => {
    setGhErr('');
    setGhMsg('');
    setGhBusy(true);
    try {
      await syncGitHubNow();
      setGhMsg(`Latest ${filePath} uploaded to GitHub!`);
    } catch (ex: unknown) {
      setGhErr(ex instanceof Error ? ex.message : 'Manual sync failed.');
    } finally {
      setGhBusy(false);
    }
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr('');
    setDoneMsg('');
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseExcelBuffer(buf, settings);
      if (parsed.members.length === 0 && parsed.transactions.length === 0) {
        setErr('No recognizable F4F sheets or transactions found in this Excel file.');
        return;
      }
      setPreview({ ...parsed, fileName: file.name });
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Could not read Excel file.');
    }
  };

  const handleImportConfirm = async () => {
    if (!preview || !isSuper) return;
    if (
      !window.confirm(
        `Replace current database records with ${preview.transactions.length} transactions and ${preview.members.length} members from "${preview.fileName}"?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await replaceAllData(preview, roles, username, setProgress);
      setDoneMsg(`Successfully imported ${preview.transactions.length} transactions and ${preview.members.length} members!`);
      setPreview(null);
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Import failed.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const previewSum = preview ? computeSummary(preview.transactions as Tx[]) : null;

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>Excel Backup, Auto GitHub Sync & Import</h1>
          <p>Keep an always-updated Excel (.xlsx) file directly inside your GitHub repository & download anytime</p>
        </div>
      </div>

      {/* Card 1: Always-Updated GitHub Excel File */}
      <div className="card stack" style={{ borderLeft: '4px solid var(--primary)' }}>
        <div className="row between wrap" style={{ gap: 12 }}>
          <div>
            <div className="row" style={{ gap: 8 }}>
              <CloudUpload size={20} color="var(--primary)" />
              <h3>Always-Updated Excel in GitHub ({filePath})</h3>
              {canEdit && ghSync.enabled && (
                <span className={`badge ${ghSyncState === 'error' ? 'out' : 'in'}`}>
                  {ghSyncState === 'syncing' ? 'Uploading…' : ghSyncState === 'error' ? 'Sync Error' : 'Auto-Sync Active'}
                </span>
              )}
            </div>
            <p className="muted small" style={{ margin: '4px 0 0' }}>
              Whenever Super Admin or Accountant adds, edits, or imports any record, <code>{filePath}</code> is automatically updated in{' '}
              <b>{repo}</b>.
              {ghSync.lastSyncedAt ? ` • Last synced: ${fmtDateTime(ghSync.lastSyncedAt)} by ${ghSync.lastSyncedBy || 'admin'}` : ''}
            </p>
          </div>

          <div className="row wrap" style={{ gap: 8 }}>
            <a href={links.downloadUrl} target="_blank" rel="noreferrer" className="btn primary">
              <Download size={16} /> Download from GitHub (.xlsx)
            </a>
            <a href={links.viewUrl} target="_blank" rel="noreferrer" className="btn">
              <ExternalLink size={16} /> View in Repo
            </a>
            {canEdit && ghSync.enabled && ghSync.token && (
              <button type="button" className="btn" onClick={handleManualSync} disabled={ghBusy || ghSyncState === 'syncing'}>
                <RefreshCw size={15} /> {ghBusy || ghSyncState === 'syncing' ? 'Syncing…' : 'Sync Now'}
              </button>
            )}
          </div>
        </div>

        {(ghErr || ghSync.lastError) && (
          <div className="alert error">
            <AlertTriangle size={18} />
            <div>{ghErr || ghSync.lastError}</div>
          </div>
        )}

        {ghMsg && (
          <div className="alert">
            <CheckCircle2 size={18} color="var(--in)" />
            <div>{ghMsg}</div>
          </div>
        )}

        {isSuper && (
          <form
            onSubmit={handleSaveGitHub}
            className="stack"
            style={{
              marginTop: 4,
              padding: 14,
              borderRadius: 12,
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="row between wrap" style={{ gap: 8 }}>
              <label className="check" style={{ background: 'var(--surface)' }}>
                <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
                <span>
                  <b>Enable Automatic GitHub Excel Upload</b>
                </span>
              </label>

              <a
                href="https://github.com/settings/tokens/new?scopes=public_repo&description=F4F%20Excel%20Auto%20Backup"
                target="_blank"
                rel="noreferrer"
                className="btn sm"
              >
                <KeyRound size={14} /> Get GitHub Key in 1 Click (Pre-filled) ↗
              </a>
            </div>

            <div className="form-grid">
              <label className="field">
                <span>GitHub Repository</span>
                <input
                  className="input"
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  placeholder="asheekujjaman/f4f-fund"
                  required
                />
              </label>
              <label className="field">
                <span>Branch</span>
                <input className="input" value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="main" required />
              </label>
              <label className="field">
                <span>Excel Filename in Repo</span>
                <input
                  className="input"
                  value={filePath}
                  onChange={(e) => setFilePath(e.target.value)}
                  placeholder="F4F-Backup.xlsx"
                  required
                />
              </label>
              <label className="field">
                <span>GitHub Token (stored privately in Firestore, never in code)</span>
                <input
                  type="password"
                  className="input"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                />
              </label>
            </div>

            <div>
              <button type="submit" className="btn primary" disabled={ghBusy}>
                <Save size={16} /> {ghBusy ? 'Verifying & Syncing…' : 'Save & Activate Auto-Sync'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Card 2 & 3: Direct Browser Export + Excel Import */}
      <div className="grid two">
        <div className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <h3>
              <Download size={18} /> Instant Local Download
            </h3>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Generates and downloads the full <code>.xlsx</code> workbook directly in your browser (Summary, Savings Matrix, Revenue, Bank
            Deposit, Late Fee, Logs, Rules & lossless restore sheets).
          </p>
          <div>
            <button
              type="button"
              className="btn"
              onClick={() => downloadExcelBackup(members, txs, investments, events, settings)}
            >
              <FileSpreadsheet size={17} /> Download Direct Copy (.xlsx)
            </button>
          </div>
        </div>

        <div className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <h3>
              <Upload size={18} /> Import from Excel (.xlsx)
            </h3>
          </div>
          {isSuper ? (
            <>
              <p className="muted small" style={{ margin: 0 }}>
                Supports <b>both</b> your original F4F Excel sheet and any <code>F4F-Backup.xlsx</code> downloaded from GitHub. Shows a full
                preview before saving (and auto-updates GitHub once saved!).
              </p>
              <div>
                <label className="btn primary" style={{ cursor: busy ? 'not-allowed' : 'pointer' }}>
                  <Upload size={16} /> Choose .xlsx File to Preview
                  <input type="file" accept=".xlsx,.xls" onChange={handleFile} disabled={busy} style={{ display: 'none' }} />
                </label>
              </div>
            </>
          ) : (
            <div className="alert">
              <div>Only the Super Admin can import or restore an Excel workbook. All members can download the Excel file anytime.</div>
            </div>
          )}
        </div>
      </div>

      {err && (
        <div className="alert error">
          <AlertTriangle size={18} />
          <div>{err}</div>
        </div>
      )}

      {doneMsg && (
        <div className="alert">
          <CheckCircle2 size={18} color="var(--in)" />
          <div>{doneMsg}</div>
        </div>
      )}

      {preview && previewSum && (
        <div className="card stack" style={{ border: '2px solid var(--primary)' }}>
          <div className="row between wrap">
            <div>
              <h3>Import Preview: {preview.fileName}</h3>
              <div className="muted small">
                Detected format:{' '}
                <b>{preview.mode === 'legacy' ? 'Original F4F Excel Workbook' : 'Website Full Backup Workbook'}</b> •{' '}
                {preview.members.filter((m) => m.status === 'active').length} active members,{' '}
                {preview.members.filter((m) => m.status === 'left').length} former members (dummy "AA" column automatically excluded)
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn" onClick={() => setPreview(null)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="btn primary" onClick={handleImportConfirm} disabled={busy}>
                <CheckCircle2 size={16} /> {busy ? progress || 'Importing…' : 'Confirm & Save to Database'}
              </button>
            </div>
          </div>

          <div className="grid stats">
            <div className="card stat">
              <div className="label">Total Capital</div>
              <div className="value">{money(previewSum.capital)}</div>
            </div>
            <div className="card stat">
              <div className="label">Savings Amount</div>
              <div className="value">{money(previewSum.savings)}</div>
            </div>
            <div className="card stat">
              <div className="label">Net Revenue</div>
              <div className="value">{money(previewSum.revenue)}</div>
            </div>
            <div className="card stat">
              <div className="label">Bank Balance</div>
              <div className="value">{money(previewSum.bank)}</div>
            </div>
            <div className="card stat">
              <div className="label">Cash In Hand</div>
              <div className="value">{money(previewSum.cashInHand)}</div>
            </div>
            <div className="card stat">
              <div className="label">Separate Late Fee</div>
              <div className="value">{money(previewSum.lateFee)}</div>
            </div>
          </div>

          <div className="muted small">
            Parsed <b>{preview.transactions.length}</b> transactions, <b>{preview.investments.length}</b> investment projects,{' '}
            <b>{preview.events.length}</b> timeline milestones, and <b>{preview.settings.cashHolders.length}</b> cash-in-hand holders.
          </div>
        </div>
      )}
    </div>
  );
}
