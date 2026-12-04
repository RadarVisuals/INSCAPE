import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { ownerRuntimeIsolationPlugin } from './scripts/ownerRuntimeIsolation.js';
import { diagnosticsEnvironmentPlugin, productionBuildHygienePlugin } from './scripts/productionBuild.js';
import { productionResponseSecurityHeaders } from './scripts/productionSecurityPolicy.js';
import { excludeUnsupportedWalletConnectorsPlugin } from './scripts/unsupportedWalletConnectors.js';
import { narrowLuksoWalletImportsPlugin } from './scripts/luksoWalletImports.js';
import { providerArtworkCompressionPlugin } from './scripts/providerArtworkCompression.js';
import { artworkDocumentHostPlugin } from './scripts/artworkDocumentHost.js';
import { keeperChatgptPlugin } from './scripts/keeperChatgpt/service.js';

export function resolveReleaseCommit(environment = process.env) {
  const candidate = environment.COMMIT_REF || environment.GITHUB_SHA || environment.VITE_COMMIT_REF || 'development';
  return /^[0-9a-f]{7,40}$/iu.test(candidate) ? candidate.toLowerCase() : 'development';
}

export default defineConfig(({ mode }) => {
  const productionEnvironment = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    define: { __INSCAPE_RELEASE_COMMIT__: JSON.stringify(resolveReleaseCommit({ ...process.env, ...productionEnvironment })) },
    plugins: [keeperChatgptPlugin(), artworkDocumentHostPlugin(), diagnosticsEnvironmentPlugin(),
      react(),
      narrowLuksoWalletImportsPlugin(), providerArtworkCompressionPlugin(), excludeUnsupportedWalletConnectorsPlugin(),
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
