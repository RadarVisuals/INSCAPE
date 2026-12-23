import TokenMetadataDetails, { useTokenMetadata } from '../library/TokenMetadataDetails.jsx';
import { ExternalLink, UserRound } from 'lucide-react';
import { normalizeProfileAddress } from '../library/config.js';
import { useProfileIdentity } from '../profile/identity/index.js';
import ProfileAvatar from '../profile/ProfileAvatar.jsx';
import './artworkInfo.css';

const compact = (value) => value?.length > 18 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;

export function MetadataCreator({ creator }) {
  const address = normalizeProfileAddress(creator?.address);
  const identity = useProfileIdentity(address);
  const resolved = identity?.status === 'RESOLVED' && identity.isUniversalProfile;
  const name = resolved && identity.name || creator?.name || compact(address) || 'Unknown creator';
  // A creator opens on Inscape, where their own published work lives.
  const href = address ? `/?view=${address}` : null;
  const body = <><i>{resolved ? <ProfileAvatar candidates={identity.profileImageCandidates} url={identity.avatarUrl} fallback={<UserRound />} /> : <UserRound />}</i>
    <span><strong>{name}</strong>{address && <small>{compact(address)}</small>}</span>{href && <ExternalLink />}</>;
  if (!href) return <div>{body}</div>;
  return <a aria-label={`Open creator ${name}`} href={href} rel="noopener" target="_blank">{body}</a>;
}
// Read-only presentation shared by the dock, detached Info and the viewer,
// which already shows the title.
export function EditorMetadataContent({ dossier, titled = true }) {
  if (!dossier) return <p className="space-tools-empty">Select one artwork with source information.</p>;
  return <Metadata key={dossier.stableAssetId} dossier={dossier} titled={titled} />;
}

function Metadata({ dossier, titled }) {
  const metadata = useTokenMetadata(dossier);
  return <article className="artwork-info" aria-label="Artwork metadata">
    {titled && <header><h3>{dossier.title || 'Untitled artwork'}</h3>
      {dossier.collection && <p>{dossier.collection}</p>}
    </header>}
    <TokenMetadataDetails metadata={metadata} />
    <section className="artwork-info-creators" aria-label="Creators"><h4>{dossier.creators?.length > 1 ? 'Creators' : 'Creator'}</h4>
      {dossier.creators?.length ? dossier.creators.map((creator, index) => <MetadataCreator key={`${creator.address}-${index}`} creator={creator} />) : <MetadataCreator />}
    </section>
    {(dossier.technical?.length > 0 || dossier.assetDetailHref) && <details className="artwork-info-sources">
      <summary>Source details</summary>
      {dossier.technical?.length > 0 && <dl>{dossier.technical.map((entry, index) =>
        <div key={`${entry.label}-${index}`}><dt>{entry.label}</dt><dd>{entry.href
          ? <a href={entry.href} rel="noreferrer" target="_blank">{entry.value}</a> : entry.value}
          {entry.provenance && <small>{entry.provenance}</small>}</dd></div>)}</dl>}
      {dossier.assetDetailHref && <a className="artwork-info-source-link" href={dossier.assetDetailHref} rel="noreferrer" target="_blank">View asset source <ExternalLink size={14} /></a>}
    </details>}
    {/* Last, so that nothing moves when it appears. */}
    {metadata.failed && <p className="artwork-info-notice" role="status">Shown as saved; the chain could not be read. <button type="button" onClick={metadata.retry}>Retry</button></p>}
  </article>;
}
