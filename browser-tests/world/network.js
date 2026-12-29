import { DEVELOPMENT_PUBLICATION_SERVICE } from '../../src/publication/domain/publicationOrigin.js';
import { LUKSO_INDEXER_URL, LUKSO_RPC_URL } from '../../src/library/config.js';

const OPEN = { 'access-control-allow-origin': '*' };
const MEDIA = 'https://api.universalprofile.cloud';
// The sign-in window looks for phones over WalletConnect. The tests have no phone.
const PHONE_SIGN_IN = /(?:walletconnect\.(?:com|org)|web3modal\.org)$/u;

const respond = (route, body) => route.fulfill({ json: body, headers: OPEN });

function readFile(route, ipfs) {
  const [, , cid] = new URL(route.request().url()).pathname.split('/');
  const file = ipfs.read(cid);
  if (!file) return route.fulfill({ status: 404, headers: OPEN, body: '' });
  return route.fulfill({ body: file.bytes, contentType: file.type, headers: OPEN });
}

async function upload(route, uploads) {
  const request = route.request();
  const answer = await uploads(new Request(request.url(), {
    method: request.method(), headers: await request.allHeaders(), body: request.postDataBuffer() || undefined,
  }));
  return route.fulfill({ status: answer.status, headers: Object.fromEntries(answer.headers),
    body: Buffer.from(await answer.arrayBuffer()) });
}

// Sends every request that leaves the site to the pretend world. A request to
// anywhere else is stopped and reported, so a test can never touch the real one.
export async function connectWorld(context, { world, origin, report }) {
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return route.fallback();
    if (url.href.startsWith(LUKSO_RPC_URL)) return respond(route, await world.chain.answer(request.postDataJSON()));
    if (url.href === LUKSO_INDEXER_URL) return respond(route, world.indexer.answer(request.postDataJSON()));
    if (url.origin === MEDIA) return readFile(route, world.ipfs);
    if (url.origin === DEVELOPMENT_PUBLICATION_SERVICE) return upload(route, world.uploads);
    if (!PHONE_SIGN_IN.test(url.hostname)) report(`Unexpected request to ${url.href.slice(0, 200)}`);
    return route.abort();
  });
  await context.routeWebSocket(/.*/u, () => {});
}
