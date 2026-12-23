import { useCallback, useEffect, useState } from 'react';
import { LUKSO_CHAIN_ID } from './config.js';
import { parseCanonicalAssetId } from '../publication/domain/assetReference.js';

const FRESH_MS = 60_000;
const reads = new Map();

function readableToken({ stableAssetId, standard }) {
  const identity = standard === 'LSP8' && parseCanonicalAssetId(stableAssetId);
  return identity?.chainId === LUKSO_CHAIN_ID && /^0x[a-f0-9]{64}$/.test(identity.tokenId) ? identity : null;
}

// Reads what the chain says about a token now. One reading serves everyone who
// asks within a minute, so the viewer can start it before its text is shown.
export function readTokenMetadata(dossier) {
  const token = dossier && readableToken(dossier);
  if (!token) return null;
  const known = reads.get(dossier.stableAssetId);
  if (known && Date.now() - known.at < FRESH_MS) return known;
  const read = { at: Date.now(), record: known?.record };
  read.done = import('./data/lsp8TokenMetadataResolver.js')
    .then(({ lsp8CollectionMetadataResolver }) => lsp8CollectionMetadataResolver.resolve(token.contractAddress, [token], { strict: true, refreshContract: true }))
    .then(records => {
      read.record = records.get(token.tokenId);
      if (!read.record) throw new Error('Token metadata unavailable');
    });
  read.done.catch(() => { if (reads.get(dossier.stableAssetId) === read) reads.delete(dossier.stableAssetId); });
  reads.set(dossier.stableAssetId, read);
  return read;
}

// The stored text shows at once; what the chain says takes its place quietly.
export function useTokenMetadata(dossier) {
  const [result, setResult] = useState(() => ({ record: readTokenMetadata(dossier)?.record }));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const read = readTokenMetadata(dossier);
    if (!read) return undefined;
    let current = true;
    read.done.then(() => { if (current) setResult({ record: read.record }); }, () => { if (current) setResult({ record: read.record, failed: true }); });
    return () => { current = false; };
  }, [dossier, attempt]);
  const retry = useCallback(() => { setResult({}); setAttempt(count => count + 1); }, []);
  const { record, failed } = result;
  const text = record ? typeof record.description === 'string' ? record.description : '' : dossier.description;
  const attributes = (record ? record.attributes.filter(entry => typeof entry.key === 'string' && entry.key.trim()).map(({ key, value }) => ({ label: key, value })) : dossier.traits) || [];
  const empty = !text && !attributes.length;
  return { text, attributes, empty, failed, retry, loading: empty && !record && !failed && Boolean(readableToken(dossier)) };
}

// While nothing is known yet, the line that says so stands where the text comes.
export default function TokenMetadataDetails({ metadata: { text, attributes, empty, loading, failed } }) {
  return <>
    {(text || empty) && <section aria-label="Description"><h4>Description</h4>
      <p role={loading ? 'status' : undefined}>{text || (loading ? 'Loading description…' : failed ? 'Description unavailable.' : 'No description provided.')}</p></section>}
    {attributes.length > 0 && <section><h4>Attributes</h4><dl aria-label="Traits">
      {attributes.map(({ label, value }, index) => <div key={index}><dt>{label}</dt><dd>{String(value ?? '')}</dd></div>)}
    </dl></section>}
  </>;
}
