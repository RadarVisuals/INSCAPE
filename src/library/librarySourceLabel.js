// A work under its title, with the number of its token: “Creep · #4”.
export function librarySourceLabel(asset) {
  const tokenId = asset.assetRecord?.tokenId || asset.tokenId || asset.stableAssetId?.split(':')[2];
  let token = null;
  if (/^0x[0-9a-f]+$/iu.test(tokenId || '')) {
    const decimal = BigInt(tokenId).toString();
    token = decimal.length <= 10 ? '#' + decimal : tokenId.slice(0, 8) + '…' + tokenId.slice(-4);
  }
  return [asset.title || asset.name, token].filter(Boolean).join(' · ');
}
