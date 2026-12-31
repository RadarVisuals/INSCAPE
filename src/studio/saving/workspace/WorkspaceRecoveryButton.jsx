import { useEffect, useRef, useState } from 'react';
import { savedWork } from './profileWorkspace.js';
import { useJsonDownload } from './useJsonDownload.js';

// The edits in this tab or, with `asSaved`, what the browser holds as it is.
export default function WorkspaceRecoveryButton({ profile, asSaved = false, disabled = false, className }) {
  const download = useJsonDownload(profile);
  const [message, setMessage] = useState('');
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function recover() {
    try {
      const source = asSaved ? await savedWork(profile)
        : (await import('../studioBackup.js')).serializeWorkspaceRecovery(profile);
      if (!mounted.current) return;
      download(source, `inscape-${asSaved ? 'saved-work' : 'workspace-recovery'}-${profile.slice(2, 10)}.json`);
      setMessage(asSaved ? 'Check your browser’s downloads and keep the file: a later version of Inscape may read it.'
        : 'Check your downloads for the private recovery file before closing this tab.');
    } catch (error) { if (mounted.current) setMessage(error.message || 'The recovery file could not be created.'); }
  }
  return <><button type="button" className={className} disabled={disabled} onClick={recover}>{asSaved ? 'Download your saved work' : 'Download tab recovery'}</button>{message && <span role="status"> {message}</span>}</>;
}
