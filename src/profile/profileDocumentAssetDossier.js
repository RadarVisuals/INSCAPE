const clean = (value) => typeof value === 'string' && value.trim() ? value.trim() : null;

// Only creators that were read from the contract carry its field as their
// source. A published page can name anyone, so there the page is the source.
export function creatorFacts(creators, fromChain) {
  const groups = new Map();
  for (const creator of creators) {
    const key = `${creator.source} / ${creator.scope}`;
    groups.set(key, [...(groups.get(key) || []), creator]);
  }
  return [...groups].map(([field, group]) => ({
    label: group[0].scope === 'tokenId' ? 'CREATORS / TOKEN' : 'CREATORS / CONTRACT',
    value: group.map(({ name, address }) => clean(name) ? `${name} — ${address}` : address).join('\n'),
    provenance: fromChain ? field : 'AS SAVED WITH THIS PAGE',
  }));
}

// Source facts remain readable independently of loading/inspecting the image.
export function createProfileDocumentAssetDossier(published) {
  if (!published) return null;
  const dimensions = published.media;
  const technical = [
    published.contractAddress ? { label: 'CONTRACT', value: published.contractAddress } : null,
    published.tokenId && published.tokenStandard === 'LSP8' ? { label: 'TOKEN ID / TOKEN', value: published.tokenId } : null,
    published.tokenStandard !== 'UNKNOWN' ? { label: 'STANDARD / CONTRACT', value: published.tokenStandard } : null,
    { label: 'NETWORK', value: published.network === 'lukso-mainnet' ? 'LUKSO MAINNET' : published.network },
    dimensions?.width && dimensions?.height ? { label: 'SOURCE DIMENSIONS', value: `${dimensions.width} × ${dimensions.height} PX` } : null,
    published.contractAddress ? { label: 'EXPLORER / DERIVED', value: `https://explorer.lukso.network/address/${published.contractAddress}`,
      href: `https://explorer.lukso.network/address/${published.contractAddress}` } : null,
  ].filter(Boolean);
  return { stableAssetId: published.stableAssetId, standard: published.tokenStandard, title: clean(published.name), description: clean(published.description),
      collection: clean(published.collectionName), creators: published.creators.map(creator => ({ ...creator })),
      assetDetailHref: published.contractAddress ? `https://explorer.lukso.network/address/${published.contractAddress}` : null,
      traits: published.attributes.map((attribute) => ({ label: clean(attribute.key), value: String(attribute.value ?? '') }))
        .filter((attribute) => attribute.label), technical };
}
