import { useState, type ChangeEvent } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { computeSummary } from '../lib/calc';
import { replaceAllData, type FullData } from '../lib/db';
import { downloadExcelBackup, parseExcelBuffer } from '../lib/excel';
import { money } from '../lib/format';
import type { Tx } from '../types';

export function BackupPage() {
  const { members, txs, investments, events, settings, roles, isSuper, username } = useApp();
  const [preview, setPreview] = useState<(FullData & { mode: 'backup' | 'legacy'; fileName: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [doneMsg, setDoneMsg] = useState('');
  const [err, setErr] = useState('');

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
          <h1>Excel Backup & Import</h1>
          <p>Export full calculation to Excel (.xlsx) anytime or import your existing F4F Excel workbook</p>
        </div>
      </div>

      <div className="grid two">
        <div className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <h3>
              <Download size={18} /> Export Full Excel Backup
            </h3>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Downloads a complete <code>.xlsx</code> workbook containing <b>Summary, Savings Matrix, Revenue, Bank Deposit, Late Fee, Logs, and Rules</b>{' '}
            sheets — plus full restore data so you can re-import anytime without losing a single record.
          </p>
          <div>
            <button
              type="button"
              className="btn primary"
              onClick={() => downloadExcelBackup(members, txs, investments, events, settings)}
            >
              <FileSpreadsheet size={17} /> Download Excel Backup (.xlsx)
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
                Supports <b>both</b> your original F4F Excel sheet (auto-converts Savings matrix, Revenue, Bank Deposit, Late Fee, Investments,
                Logs & Bangla Rules) and any Website Backup Excel file. You will see a full preview before saving.
              </p>
              <div>
                <label className="btn" style={{ cursor: busy ? 'not-allowed' : 'pointer' }}>
                  <Upload size={16} /> Choose .xlsx File to Preview
                  <input type="file" accept=".xlsx,.xls" onChange={handleFile} disabled={busy} style={{ display: 'none' }} />
                </label>
              </div>
            </>
          ) : (
            <div className="alert">
              <div>Only the Super Admin can import or restore an Excel workbook. All members can download Excel backups on the left.</div>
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
            <b>{preview.events.length}</b> timeline milestones, and{' '}
            <b>{preview.settings.cashHolders.length}</b> cash-in-hand holders.
          </div>
        </div>
      )}
    </div>
  );
}
