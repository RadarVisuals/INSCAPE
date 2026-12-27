import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

const CID = 'QmYwAPJzv5CZsnAzt8auVZRnGi2CWF7rP3pVYdWrJwEmQw';

// inscape.id has its own gateway for profile files, which refuses other files.
test('pictures never load from the gateway for profile files', async (t) => {
  process.env.VITE_PROFILE_DOCUMENT_IPFS_GATEWAY_URL = 'https://profiles.example/ipfs/';
  const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true } });
  t.after(() => vite.close());
  const { PROFILE_DOCUMENT_IPFS_GATEWAY_URL } = await vite.ssrLoadModule('/src/library/config.js');
  const { loadableMediaUrl, publishedMediaUrl } = await vite.ssrLoadModule('/src/publication/domain/publishedMedia.js');
  assert.equal(PROFILE_DOCUMENT_IPFS_GATEWAY_URL, 'https://profiles.example/ipfs/');
  for (const url of [`ipfs://${CID}`, `https://profiles.example/ipfs/${CID}`, `https://api.universalprofile.cloud/ipfs/${CID}`]) {
    assert.equal(loadableMediaUrl(url), `https://api.universalprofile.cloud/ipfs/${CID}`);
    assert.equal(publishedMediaUrl(url), `ipfs://${CID}`);
  }
});
