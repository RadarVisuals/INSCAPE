import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const targetRoot = process.env.INSCAPE_LUKSO_AUDIT_TARGET
  ? resolve(projectRoot, process.env.INSCAPE_LUKSO_AUDIT_TARGET) : projectRoot;
const readTarget = (relativePath) => readFileSync(resolve(targetRoot, relativePath), 'utf8');

test('legacy ownership fallback discovers through LSP5 and then verifies each asset standard', () => {
  const source = readTarget('src/library/data/luksoRpcProfileRepository.js');
  assert.match(source, /LSP5ReceivedAssets\[\]/u);
  assert.match(source, /supportsInterface/u);
  assert.match(source, /name: 'balanceOf'/u);
  assert.match(source, /name: 'tokenIdsOf'/u);
  assert.doesNotMatch(source, /LSP5[\s\S]{0,160}ownershipVerified\s*:\s*true/u);
});

test('issued, creator-attributed and currently held relationships remain separate', async () => {
  const facts = readTarget('src/profile/identity/data/luksoProfileContractRepository.js');
  const creations = readTarget('src/library/creations/data/luksoCreationsRepository.js');
  const normalized = readTarget('src/library/creations/domain/normalizeCreation.js');
  assert.match(facts, /LSP12IssuedAssets\.json/u);
  assert.match(facts, /readRegisterLength\(lsp12Schema\.find\(s => s\.name === 'LSP12IssuedAssets\[\]'\)\.key/u);
  assert.doesNotMatch(facts, /\.getData\(\s*['"]LSP(?:5Received|12Issued)Assets\[\]/u);
  assert.match(creations, /AssetCreators/u);
  assert.match(creations, /TokenCreators/u);
  assert.doesNotMatch(creations, /\bHold\s*\(/u);
  for (const field of ['viewedProfileIsCreator', 'creatorAttributionLevel', 'ownershipKnown',
    'isOwnedByViewedProfile', 'currentOwnerAddress']) assert.match(normalized, new RegExp(`\\b${field}\\b`, 'u'));
  const { projectLibraryAssetUnion } = await import(pathToFileURL(resolve(targetRoot, 'src/library/browser/libraryAssetUnion.js')).href);
  const profileAddress = '0x1111111111111111111111111111111111111111';
  const contractAddress = '0x2222222222222222222222222222222222222222';
  const [created] = projectLibraryAssetUnion({ profileAddress, createdAssets: [{
    id: `42:${contractAddress}:contract`, chainId: 42, contractAddress,
    viewedProfileIsCreator: true, creatorAttributionLevel: 'contract', creators: [{ address: profileAddress }],
  }] }).assets;
  assert.equal(created.created, true);
  assert.equal(created.owned, false);
  assert.equal(created.isOwnedByViewedProfile, null);
});

test('metadata dossiers require provenance and do not convert creator evidence into owner authority', () => {
  const owned = readTarget('src/library/domain/normalizeProfileAsset.js');
  const created = readTarget('src/library/creations/domain/normalizeCreation.js');
  const publishedAsset = readTarget('src/publication/domain/profileDocumentV9Asset.js');
  const dossier = readTarget('src/profile/profileDocumentV9AssetDossier.js');
  assert.match(owned, /fieldProvenance/u);
  assert.match(created, /fieldProvenance/u);
  assert.match(publishedAsset, /fieldProvenance\?\.creators/u);
  assert.match(publishedAsset, /canonicalCreatorProvenance\.source/u);
  assert.match(publishedAsset, /canonicalCreatorProvenance\.scope/u);
  assert.match(dossier, /creator\.source/u);
  assert.match(dossier, /creator\.scope/u);
  assert.doesNotMatch(dossier, /viewedProfileIsCreator[^\n]*isOwnedByViewedProfile\s*=\s*true/u);
});

test('mainnet identity remains explicit and HTTPS-only at the central Library boundary', () => {
  const config = readTarget('src/library/config.js');
  assert.match(config, /LUKSO_CHAIN_ID = 42/u);
  assert.match(config, /https:\/\/rpc\.mainnet\.lukso\.network/u);
  assert.doesNotMatch(config, /http:\/\//u);
});
