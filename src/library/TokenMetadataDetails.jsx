import { useCallback, useEffect, useState } from 'react';
import { LUKSO_CHAIN_ID } from './config.js';
import { parseCanonicalAssetId } from '../publication/domain/assetReference.js';

const FRESH_MS = 60_000;
const reads = new Map();

// Which contract, and which token when it has a complete id. The standard a page
// claims plays no part: a page could leave it out to avoid this reading.
function readableWork({ stableAssetId }) {
  const { chainId, contractAddress, tokenId } = parseCanonicalAssetId(stableAssetId) || {};
  if (chainId !== LUKSO_CHAIN_ID) return null;
  return { contractAddress, tokenId: /^0x[a-f0-9]{64}$/.test(tokenId) ? tokenId : null };
}
const readableToken = dossier => Boolean(readableWork(dossier)?.tokenId);

async function readFromChain(read, work) {
  const { lsp8CollectionMetadataResolver: resolver } = await import('./data/lsp8TokenMetadataResolver.js');
  const [records] = await Promise.all([
    work.tokenId && resolver.resolve(work.contractAddress, [work], { strict: true, refreshContract: true }),
    resolver.resolveCredits(work).then(credits => { read.credits = credits; }),
  ]);
  if (!work.tokenId) return;
  read.record = records.get(work.tokenId);
  if (!read.record) throw new Error('Token metadata unavailable');
}

// Reads what the chain says about a work now. One reading serves everyone who
// asks within a minute, so the viewer can start it before its text is shown.
export function readTokenMetadata(dossier) {
  const work = dossier && readableWork(dossier);
  if (!work) return null;
  const known = reads.get(dossier.stableAssetId);
  if (known && Date.now() - known.at < FRESH_MS) return known;
  const read = { at: Date.now(), record: known?.record, credits: known?.credits };
  read.done = readFromChain(read, work);
  read.done.catch(() => { if (reads.get(dossier.stableAssetId) === read) reads.delete(dossier.stableAssetId); });
  reads.set(dossier.stableAssetId, read);
  return read;
}

const found = read => ({ record: read?.record, credits: read?.credits });

// The stored text shows at once; what the chain says takes its place quietly.
export function useTokenMetadata(dossier) {
  const [result, setResult] = useState(() => found(readTokenMetadata(dossier)));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const read = readTokenMetadata(dossier);
    if (!read) return undefined;
    let current = true;
    read.done.then(() => { if (current) setResult(found(read)); }, () => { if (current) setResult({ ...found(read), failed: true }); });
    return () => { current = false; };
  }, [dossier, attempt]);
  const retry = useCallback(() => { setResult({}); setAttempt(count => count + 1); }, []);
  const { record, credits, failed } = result;
  const text = record ? typeof record.description === 'string' ? record.description : '' : dossier.description;
  const attributes = (record ? record.attributes.filter(entry => typeof entry.key === 'string' && entry.key.trim()).map(({ key, value }) => ({ label: key, value })) : dossier.traits) || [];
  const empty = !text && !attributes.length;
  return { text, attributes, empty, credits, chainName: record?.name || credits?.contractName || null, failed, retry, loading: empty && !record && !failed && readableToken(dossier) };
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
