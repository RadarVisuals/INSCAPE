import { useEffect, useRef, useState } from 'react';
import { useWorkspaceStatus } from './workspace/WorkspaceBoundary.jsx';
import WorkspaceRecoveryButton from './workspace/WorkspaceRecoveryButton.jsx';
import { useJsonDownload } from './workspace/useJsonDownload.js';
import { authoredStorage, workspaceSession } from './workspace/profileWorkspace.js';
import { textRecoveries } from '../text/textEditRecovery.js';
import '../studioWindow.css';
import './studioBackup.css';

// Reading and checking backups is a lot of code, so it loads with this window.
const backups = () => import('./studioBackup.js');

// 2026-12-29-2051: files sort by when they were made, in the maker's own time.
const timeInName = () => new Date().toLocaleString('sv').slice(0, 16).replace(' ', '-').replace(':', '');

const NAMES_SHOWN = 8;
const listed = names => names.slice(0, NAMES_SHOWN).join(', ')
  + (names.length > NAMES_SHOWN ? ` and ${names.length - NAMES_SHOWN} more` : '');

export default function StudioBackupControls({ store, storage, getDraft = () => store.getDraft(), onRestored, recoveryPending = false, restoreBlocked = '', disabled = false }) {
  const [pending, setPending] = useState(null), [message, setMessage] = useState(''), [reading, setReading] = useState(false);
  const [mode, setMode] = useState('replace');
  const [writingMissing, setWritingMissing] = useState(false);
  const live = useRef(null), request = useRef(0);
  const profile = store.getProfileAddress();
  const downloadJson = useJsonDownload(store);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  // Already here before the connection can drop.
  useEffect(() => { backups().catch(() => {}); }, []);
  const native = authoredStorage(storage) !== storage;
  const workspaceState = useWorkspaceStatus(profile);
  live.current = { store, getDraft, onRestored, disabled };
  useEffect(() => () => {
    request.current++;
  }, [store]);
  useEffect(() => { if (disabled) { request.current++; setPending(null); setReading(false); } }, [disabled]);
  const hasRecovery = () => recoveryPending || textRecoveries(store, store.getProfileAddress()).length > 0;
  const backupDraft = () => store.getBackupSnapshot?.(live.current.getDraft()) ?? live.current.getDraft();
  const currentBase = () => { try { return JSON.stringify(backupDraft()); } catch { return null; } };
  const collection = store.isCollection?.();
  const downloadFile = (source, coverage) => {
    if (!mounted.current || live.current.store !== store || live.current.disabled) throw Error('The active workspace changed.');
    downloadJson(source, `inscape-${native ? (coverage === 'local-only' ? 'workspace-local-only' : 'workspace') : 'studio'}-${profile.slice(2, 10)}-${timeInName()}.json`);
  };
  const download = async () => {
    if (disabled) return;
    try {
      const { exportWorkspaceBackup, serializeStudioBackup } = await backups();
      if (native) {
        const { status, writingMissing } = await exportWorkspaceBackup(profile, downloadFile);
        setWritingMissing(writingMissing);
        const missing = [
          status === 'local-only' && 'The public Gallery could not be verified and is missing from this file.',
          writingMissing && 'Your Writing could not be read and is missing from this file. Download it separately.',
        ].filter(Boolean);
        if (missing.length) { setMessage(['Local workspace downloaded.', ...missing].join(' ')); return; }
      }
      else downloadFile(serializeStudioBackup(backupDraft()));
      setMessage('Backup download requested. Check your browser’s downloads.');
    } catch (error) { setMessage(error.message || 'The backup could not be created.'); }
  };
  const review = async (source, mode, token) => {
    const plan = await (await backups()).previewWorkspaceRestore(source, profile, mode);
    if (request.current === token && live.current.store === store && !live.current.disabled)
      setPending({ plan, source });
  };
  const read = async file => {
    if (disabled) return;
    const token = ++request.current, profile = store.getProfileAddress(), generation = store.getGeneration();
    const fingerprint = store.getRecordState().fingerprint;
    const base = currentBase();
    setPending(null); setMessage(''); setReading(true);
    try {
      if (native) {
        const source = await file.text();
        if (token === request.current) await review(source, mode, token);
        return;
      }
      const { parseStudioBackup, summarizeStudioBackup, STUDIO_BACKUP_LIMIT } = await backups();
      if (file.size > STUDIO_BACKUP_LIMIT) throw Error('This Studio backup is too large.');
      const backup = parseStudioBackup(await file.text(), profile);
      if (token !== request.current || live.current.store !== store) return;
      if (store.getProfileAddress() !== profile || store.getGeneration() !== generation || currentBase() !== base) throw Error('Your scapes changed. Choose the backup again.');
      if (collection && backup.version !== 2) throw Error('Choose an full Studio backup. A single Studio backup cannot replace this collection.');
      setPending({ backup, summary: summarizeStudioBackup(backup.draft), profile, generation, fingerprint, base });
    } catch (error) { if (token === request.current) setMessage(error.message); }
    finally { if (token === request.current) setReading(false); }
  };
  const restore = async () => {
    if (disabled || !pending) return;
    if (pending.plan) {
      const token = ++request.current;
      const current = () => token === request.current && live.current.store === store && !live.current.disabled
        && store.getProfileAddress() === pending.plan.profile && (store.hasWriteAccess?.() ?? true);
      try {
        setReading(true);
        await (await backups()).applyWorkspaceRestore(pending.plan, current);
        setPending(null);
        setMessage(workspaceSession(profile).state.message);
      } catch (error) { setMessage(error.message); }
      finally { setReading(false); }
      return;
    }
    if (hasRecovery()) { setMessage('Save pending Text edits or download their article backups before restoring this backup.'); return; }
    if (store.getProfileAddress() !== pending.profile || store.getGeneration() !== pending.generation || currentBase() !== pending.base) {
      setPending(null); setMessage('Your scapes changed. Choose the backup again.'); return;
    }
    const { saved, warning, error } = await (await backups()).restoreStudioBackup(store, pending.backup, { expectedGeneration: pending.generation, expectedFingerprint: pending.fingerprint }, storage);
    if (live.current.store !== store) return;
    if (!saved) { setMessage(error || 'The backup was not restored. The saved draft changed or browser storage is unavailable. Your previous work has not been replaced.'); return; }
    setPending(null); setMessage('Backup restored and saved locally. Nothing was published.');
    live.current.onRestored?.(warning);
    if (warning) setMessage(warning);
  };
  const changeMode = async next => {
    setMode(next);
    if (!pending?.source) return;
    const token = ++request.current;
    setReading(true); setMessage('');
    try { await review(pending.source, next, token); }
    catch (error) { if (token === request.current) { setPending(null); setMessage(error.message); } }
    finally { if (token === request.current) setReading(false); }
  };
  const cancelRestore = () => { request.current++; setPending(null); setReading(false); setMessage(''); };
  const fileDisabled = disabled || Boolean(restoreBlocked) || (!native && recoveryPending);
  return <div className="studio-backup" role="group" aria-label="Studio backup">
    <section className="studio-window-section">
      <header>
        <h3>Download a backup</h3>
        <p>{native
          ? 'A file with everything on this device and what you published. Artwork is linked, not copied. Keep the file private.'
          : `A file with ${collection ? 'all your scapes and Keeper settings' : 'your scape'}, including private parts. Artwork is linked, not copied. Keep the file private.`}</p>
      </header>
      {native && <p role="status" className="studio-backup-state">{workspaceState?.status === 'ready'
        ? 'Saved on this device' : workspaceState?.status === 'saving' ? 'Saving…' : 'Saving on this device needs attention'}
        {workspaceState?.lastExportedAt && ` · Last backup ${new Date(workspaceState.lastExportedAt).toLocaleString()}`}
        {workspaceState?.lastExportedRevision !== workspaceState?.authoredRevision
          && (workspaceState?.lastExportedAt ? ' · Changed since then' : ' · No backup yet')}</p>}
      {native && ['memory', 'unsaved'].includes(workspaceState?.status)
        ? <WorkspaceRecoveryButton key={profile} profile={profile} disabled={disabled} className="studio-window-primary" />
        : store.getRecordState().status !== 'corrupt' && <button className="studio-window-primary" type="button"
          disabled={disabled} onClick={download}>Download backup</button>}
      {writingMissing && <WorkspaceRecoveryButton profile={profile} asSaved disabled={disabled} className="studio-window-button" />}
    </section>
    <section className="studio-window-section">
      <header>
        <h3>Restore a backup</h3>
        <p>Open a backup file. You see what changes before anything is replaced. Your published work stays as it is.</p>
      </header>
      {native && <div className="studio-window-segments" role="group" aria-label="Restore mode">
        {[['replace', 'Replace'], ['merge', 'Combine']].map(([value, label]) => <button key={value} type="button"
          aria-pressed={mode === value} disabled={disabled || reading} onClick={() => void changeMode(value)}>{label}</button>)}
      </div>}
      {native && <p className="studio-window-hint">{mode === 'replace'
        ? 'Replace: what is on this device becomes the backup.'
        : 'Combine: the backup is added to what is on this device. Scapes that clash are kept as copies.'}</p>}
      <label className="studio-window-button studio-backup-file" data-disabled={fileDisabled || undefined}>
        Choose backup file
        <input type="file" accept=".json,application/json" aria-label="Open Studio backup" disabled={fileDisabled}
          onChange={event => { const file = event.target.files[0]; event.target.value = ''; if (file) void read(file); }} />
      </label>
      {restoreBlocked && <p role="status">{restoreBlocked}</p>}
      {reading && <p role="status">Opening backup…</p>}
      {pending?.plan && <div className="studio-backup-review">
        <strong>{pending.plan.legacy ? 'Backup of one scape' : 'Backup of this profile'}, made {new Date(pending.plan.madeAt).toLocaleString()}</strong>
        {!pending.plan.legacy && <p>{pending.plan.publicationStatus === 'verified'
          ? 'Published work comes back as drafts. Where the backup and your Gallery differ, both are kept.'
          : pending.plan.publicationStatus === 'unpublished' ? 'Nothing was published yet when this backup was made.'
            : 'This backup only has what was on the device.'}</p>}
        <p>On this device: {pending.plan.localCounts}. In the backup: {pending.plan.incomingCounts}.</p>
        {pending.plan.mode === 'replace'
          ? <p>{pending.plan.legacy ? 'Replaces your scapes and their articles on this device.'
            : 'Replaces your Library, all scapes, articles and unsaved text on this device.'}</p>
          : <>{Object.entries(pending.plan.stats).map(([kind, items]) => <details key={kind}>
            <summary>{kind} ({items.length})</summary><p>{items.join(', ') || 'None'}</p></details>)}
            <p>Scapes that clash are kept as copies under a new name. Your settings on this device stay.</p></>}
        {pending.plan.lost.length > 0 && <p role="alert">Missing or different in this backup: {listed(pending.plan.lost)}.
          {' '}Replace removes what is on this device now, and Undo cannot bring it back. Download it first, or choose Combine.</p>}
        {pending.plan.leftOut.length > 0 && <p>Studio holds 30 scapes, so the published version of {listed(pending.plan.leftOut)} stays in the file.</p>}
        {pending.plan.blocked && <p role="alert">{pending.plan.blocked}</p>}
        <div className="studio-window-actions">
          <button className="studio-window-primary" type="button" disabled={disabled || reading || Boolean(pending.plan.blocked)}
            onClick={restore}>{pending.plan.mode === 'replace' ? 'Replace with backup' : 'Combine with backup'}</button>
          <button className="studio-window-button" type="button" disabled={disabled || reading} onClick={download}>Download current first</button>
          <button className="studio-window-button" type="button" onClick={cancelRestore}>Cancel</button>
        </div>
      </div>}
      {pending && !pending.plan && <div className="studio-backup-review">
        <strong>{collection || pending.backup.version === 2 ? 'Replace all your scapes on this device?' : 'Replace this scape on this device?'}</strong>
        <p>Backup from {new Date(pending.backup.createdAt).toLocaleString()}. {pending.summary}</p>
        <p>Everything in the scape is replaced, private parts too, and undo history is cleared. Download your current work first if you want to keep it. Your published work stays as it is.</p>
        <div className="studio-window-actions">
          <button className="studio-window-primary" type="button" disabled={disabled || recoveryPending} onClick={restore}>Replace with backup</button>
          <button className="studio-window-button" type="button" onClick={cancelRestore}>Cancel</button>
        </div>
      </div>}
      {!native && recoveryPending && <p>Save or download your unsaved text first. Then you can restore a backup.</p>}
    </section>
    {message && <p role="status" className="studio-backup-message">{message}</p>}
  </div>;
}
