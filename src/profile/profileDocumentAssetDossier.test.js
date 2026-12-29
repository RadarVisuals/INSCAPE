import assert from 'node:assert/strict';
import test from 'node:test';
import { createProfileDocumentAssetResolver } from '../publication/domain/profileDocumentAsset.js';
import { createProfileDocumentAssetDossier, creatorFacts } from './profileDocumentAssetDossier.js';

test('shared visitor Metadata retains every published creator and its source scope without rewriting the asset', () => {
  const contractAddress = '0x3333333333333333333333333333333333333333';
  const id = `42:${contractAddress}:0x01`;
  const asset = createProfileDocumentAssetResolver([{ id, chainId: 42, contractAddress, tokenId: '0x01',
    standard: 'LSP8', name: 'Lunar study', description: 'A layered landscape', collectionName: 'Lunar Desert',
    imageUrl: 'https://assets.example/lunar.png', imageWidth: 1600, imageHeight: 900, creators: [], attributes: [] }])(id);
  asset.creators = [
    { address: '0x1111111111111111111111111111111111111111', name: 'First artist', source: 'LSP4Creators[]', scope: 'contract' },
    { address: '0x2222222222222222222222222222222222222222', name: 'Second artist', source: 'LSP4Creators[]', scope: 'tokenId' },
  ];
  const bytes = JSON.stringify(asset);
  const metadata = createProfileDocumentAssetDossier(asset);
  assert.deepEqual(metadata.creators, asset.creators);
  assert.equal(metadata.collection, 'Lunar Desert');
  assert.equal(metadata.description, 'A layered landscape');
  assert.equal(metadata.assetDetailHref, `https://explorer.lukso.network/address/${contractAddress}`);
  assert.deepEqual(creatorFacts(asset.creators, true).map(entry => entry.provenance),
    ['LSP4Creators[] / contract', 'LSP4Creators[] / tokenId']);
  assert.deepEqual(creatorFacts(asset.creators, false).map(entry => entry.provenance),
    ['AS SAVED WITH THIS PAGE', 'AS SAVED WITH THIS PAGE'], 'a page never speaks for the blockchain');
  assert.equal(metadata.technical.find(entry => entry.label === 'SOURCE DIMENSIONS').value, '1600 × 900 PX');
  assert.equal(JSON.stringify(asset), bytes);
  const unavailable = { ...asset, media: { ...asset.media, url: null, width: null, height: null } };
  const dossier = createProfileDocumentAssetDossier(unavailable);
  assert.equal(dossier.description, asset.description, 'metadata remains readable without ready media');
  assert.deepEqual(dossier.creators, asset.creators);
  assert.equal(dossier.technical.some(entry => entry.label === 'SOURCE DIMENSIONS'), false);
  assert.equal(createProfileDocumentAssetDossier(null), null);
});
