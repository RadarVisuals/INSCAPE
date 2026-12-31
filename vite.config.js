import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { ownerRuntimeIsolationPlugin } from './scripts/ownerRuntimeIsolation.js';
import { waitForStylesheetsPlugin } from './scripts/waitForStylesheets.js';
import { diagnosticsEnvironmentPlugin, productionBuildHygienePlugin } from './scripts/productionBuild.js';
import { productionResponseSecurityHeaders } from './scripts/productionSecurityPolicy.js';
import { excludeUnsupportedWalletConnectorsPlugin } from './scripts/unsupportedWalletConnectors.js';
import { narrowLuksoWalletImportsPlugin } from './scripts/luksoWalletImports.js';
import { providerArtworkCompressionPlugin } from './scripts/providerArtworkCompression.js';
import { erc725ChainClientPlugin } from './scripts/erc725ChainClient.js';
import { artworkDocumentHostPlugin } from './scripts/artworkDocumentHost.js';
import { localFeedbackPlugin } from './scripts/localFeedback.js';
import { keeperChatgptPlugin } from './scripts/keeperChatgpt/service.js';

export function resolveReleaseCommit(environment = process.env) {
  const candidate = environment.COMMIT_REF || environment.GITHUB_SHA || environment.VITE_COMMIT_REF || 'development';
  return /^[0-9a-f]{7,40}$/iu.test(candidate) ? candidate.toLowerCase() : 'development';
}

// The local checkout, read from .git without running git: branch and commit.
function readCheckout(root = process.cwd()) {
  const read = path => readFileSync(`${root}/.git/${path}`, 'utf8').trim();
  const head = read('HEAD');
  if (!head.startsWith('ref: ')) return { commit: head };
  const ref = head.slice(5), branch = ref.replace(/^refs\/heads\//u, '');
  try { return { branch, commit: read(ref) }; }
  catch { return { branch, commit: read('packed-refs').split('\n').find(line => line.endsWith(' ' + ref))?.split(' ')[0] }; }
}

// The version a maker sees in Help & feedback: branch and short commit, from
// the deploy, or from the local checkout while developing.
export function resolveVersionLabel(environment = process.env, checkout = readCheckout) {
  const commit = resolveReleaseCommit(environment);
  let branch = environment.BRANCH || environment.GITHUB_REF_NAME || '', short = commit === 'development' ? '' : commit.slice(0, 7);
  if (!branch || !short) {
    try { const local = checkout(); branch ||= local.branch || ''; short ||= (local.commit || '').slice(0, 7); }
    catch { /* No checkout here: the label says what is known. */ }
  }
  return [branch, short].filter(part => /^[\w./-]{1,64}$/u.test(part)).join(' · ') || 'development';
}

export default defineConfig(({ mode }) => {
  const productionEnvironment = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    define: { __INSCAPE_RELEASE_COMMIT__: JSON.stringify(resolveReleaseCommit({ ...process.env, ...productionEnvironment })),
      __INSCAPE_VERSION__: JSON.stringify(resolveVersionLabel({ ...process.env, ...productionEnvironment })) },
    plugins: [keeperChatgptPlugin(), artworkDocumentHostPlugin(), localFeedbackPlugin(), diagnosticsEnvironmentPlugin(),
      react(), waitForStylesheetsPlugin(),
      narrowLuksoWalletImportsPlugin(), providerArtworkCompressionPlugin(), erc725ChainClientPlugin(), excludeUnsupportedWalletConnectorsPlugin(),
      ownerRuntimeIsolationPlugin(), productionBuildHygienePlugin()],
    build: { manifest: true, minify: 'terser', terserOptions: { maxWorkers: 4, compress: { passes: 2 } }, rollupOptions: {
      input: { app: 'index.html' },
      output: {
        // One shared icon family should not become dozens of tiny shared files.
        // Keep module/editor dependencies in their existing lazy boundaries.
        onlyExplicitManualChunks: true,
        // Vite already preloads a lazy route's transitive dependencies. Avoid
        // duplicating those imports again in every Rollup entry facade.
        hoistTransitiveImports: false,
        manualChunks: id => {
          const path = id.replaceAll('\\', '/');
          if (path.includes('/node_modules/lucide-react/')) return 'interface-icons';
        },
      },
    } },
    optimizeDeps: { entries: ['index.html'] },
    preview: { headers: productionResponseSecurityHeaders(productionEnvironment, { localPreview: true }) },
    // Never watch tool and test leftovers; they can hold many thousands of files.
    server: { watch: { ignored: ['**/.verification/**', '**/.browser-test-*/**', '**/.edge-*/**', '**/output/**', '**/dist/**'] } }
  };
});
