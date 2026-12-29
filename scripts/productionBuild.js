import { readFileSync } from 'node:fs';
import { readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, parse, relative, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { assertOwnerRuntimeGraph } from './ownerRuntimeIsolation.js';
import { NETLIFY_HEADERS_FILE, writeNetlifyHeaders } from './productionSecurityPolicy.js';

export const BUILD_REPORT_FILE = 'bundle-report.json';
export const GENERATED_BUILD_FILES = Object.freeze([BUILD_REPORT_FILE, 'owner-runtime-graph.json', NETLIFY_HEADERS_FILE]);
export const UNUSED_PUBLIC_PATHS = Object.freeze([
  // Development-only files in public/ that production never requests.
  'assets/actors', // Images for the development Studio fixture.
  'assets/stage', // Images for the development Studio fixture.
]);

const PROHIBITED_ARTIFACT_RULES = Object.freeze([
  Object.freeze({ label: 'editor lock file', pattern: /~lock~/iu }),
  Object.freeze({ label: 'editor swap, backup, or temporary file', pattern: /(?:\.sw[ponx]|\.bak|\.backup|\.tmp|\.temp|\.orig|\.rej|~)$/iu }),
  Object.freeze({ label: 'platform metadata file', pattern: /(?:^|\/)(?:\.DS_Store|Thumbs\.db|desktop\.ini|\.directory|\._[^/]+)$/iu }),
  Object.freeze({ label: 'credential-looking file', pattern: /(?:^|\/)(?:\.env(?:\.[^/]*)?|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?|credentials?(?:\.[^/]*)?|secrets?(?:\.[^/]*)?|passwords?(?:\.[^/]*)?|tokens?(?:\.[^/]*)?|[^/]+\.(?:pem|p12|pfx|key))$/iu })
]);

// Content fingerprints keep the two historical leaks detectable even if they
// are renamed. Never log or retain their workstation/editor metadata.
const PROHIBITED_ARTIFACT_SHA256 = new Set([
  '8a9b66f1e88c45f3bad9026061cb368090bf0e28b7a51a5ec815e961d2c65b50',
  '8e52629cdf832579ffddf6809aa4520fce75149cb6b20b329e822e6f28fe01e8'
]);

// How large the app may become, in bytes. The build check fails above a limit
// and warns from 95% of coreJavaScript.
// Never raise a limit to make a build pass: only the owner decides that. First
// look for what can go, or for what can load later. A test holds these numbers.
export const PRODUCTION_BUDGETS = Object.freeze({
  // What every visitor downloads before anything shows.
  initialJavaScript: Object.freeze({ raw: 1_303_524, gzip: 379_811 }),
  // The first part of Studio, for the owner only.
  ownerJavaScript: Object.freeze({ raw: 378_237, gzip: 114_888 }),
  // Signing in with a wallet, loaded when it is needed. Netlify's Linux build comes
  // out larger than one on Windows, so this limit leaves room for the difference.
  standaloneWalletJavaScript: Object.freeze({ raw: 4_600_000, gzip: 1_225_000 }),
  initialCss: Object.freeze({ raw: 51_807, gzip: 10_301 }),
  ownerCss: Object.freeze({ raw: 143_870, gzip: 21_140 }),
  // All of the app's own code together, without the wallet.
  coreJavaScript: Object.freeze({ raw: 3_000_000, gzip: 1_000_000 }),
  // Fonts and images. Fonts are woff2; development-only images stay out.
  // The largest file is Literata.woff2. The sign-in screen's marble is one 128 kB
  // drawing (46 kB compressed): smaller pictures of it lost its edges.
  publicAssets: Object.freeze({ raw: 1_550_000 }),
  largestPublicAsset: Object.freeze({ raw: 420_000 })
});

const normalize = (value) => value.replaceAll('\\', '/');
const LEGACY_FONT_PATTERN = /(?:PP Monument|Geist(?: Sans| Mono)?|IBM Plex Mono|Space Mono|Bahnschrift|system-ui|\bmonospace\b)/iu;
const PRODUCTION_FONT_FILES = Object.freeze([
  'assets/fonts/Cormorant/Cormorant.woff2',
  'assets/fonts/Cormorant/OFL.txt',
  'assets/fonts/IBM_Plex_Mono/IBMPlexMono-Regular.woff2',
  'assets/fonts/IBM_Plex_Mono/OFL.txt',
  'assets/fonts/IBM_Plex_Sans_Condensed/IBMPlexSansCondensed-Regular.woff2',
  'assets/fonts/IBM_Plex_Sans_Condensed/OFL.txt',
  'assets/fonts/Literata/Literata.woff2',
  'assets/fonts/Literata/OFL.txt',
  'assets/fonts/Sora/OFL.txt',
  'assets/fonts/Sora/Sora-VariableFont_wght.woff2',
]);
const isWithin = (parent, child) => {
  const path = relative(parent, child);
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
};

export function assertSafeOutputDirectory(projectRoot, outputDirectory) {
  const root = resolve(projectRoot);
  const output = resolve(outputDirectory);
  const filesystemRoot = parse(output).root;
  if (output === root || output === filesystemRoot || output === resolve(homedir()) || output === resolve(tmpdir())) {
    throw new Error(`Refusing unsafe build output directory: ${output}`);
  }
  if (!isWithin(root, output) && !isWithin(resolve(tmpdir()), output)) {
    throw new Error(`Build output must be inside the project or system temporary directory: ${output}`);
  }
  return output;
}

export function resolveBuildOutputDirectory(config) {
  return assertSafeOutputDirectory(config.root, resolve(config.root, config.build.outDir));
}

export async function pruneProductionAuthoringAssets(outputDirectory, {
  projectRoot = process.cwd(), paths = UNUSED_PUBLIC_PATHS
} = {}) {
  const verifiedOutput = assertSafeOutputDirectory(projectRoot, outputDirectory);
  const targets = paths.map((path) => {
    const target = resolve(verifiedOutput, path);
    if (!isWithin(verifiedOutput, target)) throw new Error(`Refusing build-output prune path outside verified output directory: ${path}`);
    return target;
  });
  // Windows can briefly retain directory entries after their files are removed.
  // Retry only within the verified build output; persistent failures still reject.
  await Promise.all(targets.map((target) => rm(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })));
}

async function walk(directory, root = directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const values = await Promise.all(entries.map(async (entry) => entry.isDirectory()
    ? walk(resolve(directory, entry.name), root)
    : normalize(relative(root, resolve(directory, entry.name)))));
  return values.flat().sort();
}

export async function findProhibitedProductionArtifacts(outputDirectory) {
  const files = await walk(outputDirectory);
  const findings = [];
  for (const file of files) {
    const filenameRule = PROHIBITED_ARTIFACT_RULES.find(({ pattern }) => pattern.test(file));
    if (filenameRule) findings.push({ file, reason: filenameRule.label });
    const bytes = await readFile(resolve(outputDirectory, file));
    if (file.endsWith('.js')) {
      for (const marker of ['review-category', 'review-section', 'review-activity-', 'fixture-asset-received', '/fixtures/profile-identity-radar.svg']) {
        if (bytes.includes(marker)) findings.push({ file, reason: `development fixture marker: ${marker}` });
      }
    }
    const fingerprint = createHash('sha256').update(bytes).digest('hex');
    if (PROHIBITED_ARTIFACT_SHA256.has(fingerprint)) findings.push({ file, reason: 'historical leaked lock-file content' });
  }
  return findings;
}

export async function assertNoProhibitedProductionArtifacts(outputDirectory) {
  const findings = await findProhibitedProductionArtifacts(outputDirectory);
  if (findings.length) {
    throw new Error(`Production artifact hygiene failed:\n${findings.map(({ file, reason }) => `- ${file}: ${reason}`).join('\n')}`);
  }
  return true;
}

export async function assertProductionFontContract(outputDirectory) {
  const files = await walk(outputDirectory);
  const cssFiles = files.filter((file) => file.endsWith('.css'));
  const css = (await Promise.all(cssFiles.map((file) => readFile(resolve(outputDirectory, file), 'utf8')))).join('\n');
  if (LEGACY_FONT_PATTERN.test(css)) throw new Error('Production font contract failed: a CSS chunk contains a legacy font');
  for (const [family, fontPath] of [
    ['Inscape Sora', '/assets/fonts/Sora/Sora-VariableFont_wght.woff2'],
    ['Inscape IBM Plex Sans Condensed', '/assets/fonts/IBM_Plex_Sans_Condensed/IBMPlexSansCondensed-Regular.woff2'],
  ]) {
    if (!css.includes(family) || !css.includes(fontPath)) {
      throw new Error(`Production font contract failed: missing ${family} declaration or request`);
    }
  }
  const fontFiles = files.filter((file) => file.startsWith('assets/fonts/'));
  if (JSON.stringify(fontFiles) !== JSON.stringify(PRODUCTION_FONT_FILES)) {
    throw new Error(`Production font contract failed: unexpected font assets: ${fontFiles.join(', ')}`);
  }
  return true;
}

function manifestClosure(manifest, entryKey, { includeDynamic = false, excludeKeys = new Set() } = {}) {
  const keys = new Set();
  const visit = (key) => {
    if (keys.has(key) || excludeKeys.has(key)) return;
    const record = manifest[key];
    if (!record) throw new Error(`Vite manifest references missing entry: ${key}`);
    keys.add(key);
    for (const imported of record.imports || []) visit(imported);
    if (includeDynamic) for (const imported of record.dynamicImports || []) visit(imported);
  };
  visit(entryKey);
  return keys;
}

async function measure(outputDirectory, file) {
  const bytes = await readFile(resolve(outputDirectory, file));
  return { file, raw: bytes.byteLength, gzip: gzipSync(bytes, { level: 9 }).byteLength };
}

const sum = (items) => ({
  raw: items.reduce((total, item) => total + item.raw, 0),
  gzip: items.reduce((total, item) => total + item.gzip, 0)
});

function entryKey(manifest) {
  const keys = Object.keys(manifest).filter((key) => manifest[key].isEntry);
  if (keys.length !== 1 || keys[0] !== 'index.html') {
    throw new Error(`Unexpected Vite application entries: ${keys.join(', ')}`);
  }
  return 'index.html';
}

function ownerKey(manifest) {
  const ownerPaths = ['src/studio/EditorShell.jsx'];
  const key = Object.keys(manifest).find((candidate) => ownerPaths.some((path) => normalize(candidate).endsWith(`/${path}`)
    || normalize(candidate) === path)) || Object.keys(manifest).find((candidate) => {
    const record = manifest[candidate];
    return record.isDynamicEntry === true && record.file?.endsWith('.js')
      && ownerPaths.some((path) => normalize(candidate).includes(path.split('/').at(-1).replace('.jsx', ''))
        || normalize(record.file).includes(path.split('/').at(-1).replace('.jsx', '')));
  });
  if (!key) throw new Error('Vite manifest is missing the selected owner runtime dynamic entry');
  return key;
}

function standaloneWalletKey(manifest, graph, initialKeys) {
  const file = graph.standaloneWallet.file;
  const reachableKeys = manifestClosure(manifest, entryKey(manifest), { includeDynamic: true });
  const key = [...reachableKeys].find((candidate) => manifest[candidate].file === file);
  if (!key) throw new Error('Vite manifest is missing the reachable standalone wallet source chunk');
  if ([...initialKeys].some((candidate) => manifest[candidate].file === file)) {
    throw new Error('Standalone wallet runtime leaked into the initial manifest closure');
  }
  return key;
}

function cssFiles(manifest, keys) {
  return [...new Set([...keys].flatMap((key) => manifest[key].css || []))].sort();
}

// Route cost includes startup once and static dependencies only. Optional tools
// remain excluded until opened; aggregate core budgets still cover all of them.
export async function measureWorkspaceRoutes(outputDirectory, manifest, initialKeys, ownerRuntimeGraph) {
  const routes = {
    publicAbout: 'src/profile/ProfileOverview.jsx',
    publicGallery: 'src/profile/PublishedCanvasGallery.jsx',
    studioEditing: 'src/studio/editor/EditorRuntime.jsx',
  };
  const startupJs = new Set([...initialKeys].map(key => manifest[key].file));
  const startupCss = new Set(cssFiles(manifest, initialKeys));
  const results = {};
  for (const [name, source] of Object.entries(routes)) {
    // The shared Editor can be an internal Rollup chunk without a src facade.
    // Resolve its actual module membership rather than reviving a separate
    // Composition editor chunk or depending on a generated chunk name.
    const matchesSource = id => typeof id === 'string' && (normalize(id) === source || normalize(id).endsWith('/' + source));
    const chunk = ownerRuntimeGraph?.ownerChunks.find(chunk => chunk.modules.some(matchesSource));
    const key = Object.keys(manifest).find(key => matchesSource(key) || matchesSource(manifest[key].src) || chunk && manifest[key].file === chunk.file);
    if (!key) continue;
    const keys = new Set([...initialKeys, ...manifestClosure(manifest, key)]);
    const js = await Promise.all([...new Set([...keys].map(k => manifest[k].file))].sort().map(file => measure(outputDirectory, file)));
    const css = await Promise.all(cssFiles(manifest, keys).map(file => measure(outputDirectory, file)));
    results[name] = { source, entryFile: manifest[key].file, javaScript: sum(js), css: sum(css),
      additionalJavaScript: sum(js.filter(item => !startupJs.has(item.file))),
      additionalCss: sum(css.filter(item => !startupCss.has(item.file))),
      files: js.map(item => item.file), cssFiles: css.map(item => item.file) };
  }
  return results;
}

function publicAssetFile(file) {
  return !file.startsWith('.vite/') && !file.endsWith('.html') && !file.endsWith('.js') && !file.endsWith('.css')
    && !GENERATED_BUILD_FILES.includes(file);
}

export function checkProductionBudgets(report, budgets = PRODUCTION_BUDGETS, { warn = console.warn } = {}) {
  assertOwnerRuntimeGraph(report.ownerRuntimeGraph);
  const failures = [];
  for (const [name, limits] of Object.entries(budgets)) {
    const actual = report.totals[name];
    if (!actual) throw new Error(`Bundle report is missing budget category: ${name}`);
    for (const [measurement, allowed] of Object.entries(limits)) {
      if (actual[measurement] > allowed) failures.push({ name, measurement, actual: actual[measurement], allowed,
        difference: actual[measurement] - allowed });
    }
  }
  if (failures.length) {
    throw new Error(`Production bundle budget failed:\n${failures.map((failure) =>
      `- ${failure.name}.${failure.measurement}: ${failure.actual} > ${failure.allowed} (+${failure.difference} bytes)`).join('\n')}`);
  }
  const warnings = Object.entries(budgets.coreJavaScript || {}).flatMap(([measurement, allowed]) => {
    const actual = report.totals.coreJavaScript[measurement];
    return actual >= allowed * 0.95
      ? [`- coreJavaScript.${measurement}: ${actual} / ${allowed} bytes (${(actual / allowed * 100).toFixed(1)}%; ${allowed - actual} bytes remaining)`]
      : [];
  });
  if (warnings.length) warn(`Production bundle budget warning (95% threshold):\n${warnings.join('\n')}`);
  return true;
}

function utilization(totals, budgets) {
  return Object.fromEntries(Object.entries(budgets).map(([name, limits]) => [name,
    Object.fromEntries(Object.entries(limits).map(([measurement, allowed]) => [measurement,
      Number(((totals[name][measurement] / allowed) * 100).toFixed(1))]))]));
}

export async function analyzeProductionBuild(outputDirectory, { budgets = PRODUCTION_BUDGETS, chunkGroups = {} } = {}) {
  let manifest; let ownerRuntimeGraph;
  try { manifest = JSON.parse(await readFile(resolve(outputDirectory, '.vite/manifest.json'), 'utf8')); }
  catch (error) { throw new Error(`Cannot check production build: missing or invalid Vite manifest in ${outputDirectory}`, { cause: error }); }
  try { ownerRuntimeGraph = JSON.parse(await readFile(resolve(outputDirectory, 'owner-runtime-graph.json'), 'utf8')); }
  catch (error) { throw new Error(`Cannot check production build: missing or invalid owner runtime graph in ${outputDirectory}`, { cause: error }); }
  assertOwnerRuntimeGraph(ownerRuntimeGraph);

  const initialKeys = manifestClosure(manifest, entryKey(manifest));
  const ownerKeys = manifestClosure(manifest, ownerKey(manifest));
  const walletEntryKey = standaloneWalletKey(manifest, ownerRuntimeGraph, initialKeys);
  const walletKeys = manifestClosure(manifest, walletEntryKey, { includeDynamic: true, excludeKeys: initialKeys });
  const initialFiles = new Set([...initialKeys].map((key) => manifest[key].file));
  const ownerFiles = [...ownerKeys].map((key) => manifest[key].file).filter((file) => !initialFiles.has(file));
  const walletFiles = [...new Set([...walletKeys].map((key) => manifest[key].file))]
    .filter((file) => !initialFiles.has(file));
  const initialJs = await Promise.all([...initialFiles].sort().map((file) => measure(outputDirectory, file)));
  const ownerJs = await Promise.all(ownerFiles.sort().map((file) => measure(outputDirectory, file)));
  const walletJs = await Promise.all(walletFiles.sort().map((file) => measure(outputDirectory, file)));
  const initialCssNames = cssFiles(manifest, initialKeys);
  const ownerCssNames = cssFiles(manifest, ownerKeys).filter((file) => !initialCssNames.includes(file));
  const initialCss = await Promise.all(initialCssNames.map((file) => measure(outputDirectory, file)));
  const ownerCss = await Promise.all(ownerCssNames.map((file) => measure(outputDirectory, file)));
  const files = await walk(outputDirectory);
  const allJavaScript = await Promise.all(files.filter((file) => file.endsWith('.js')).map((file) => measure(outputDirectory, file)));
  const coreJavaScript = allJavaScript.filter(({ file }) => !walletFiles.includes(file));
  const publicFiles = files.filter(publicAssetFile);
  const publicAssets = await Promise.all(publicFiles.map(async (file) => ({ file, raw: (await stat(resolve(outputDirectory, file))).size })));
  publicAssets.sort((left, right) => right.raw - left.raw || left.file.localeCompare(right.file));
  const lazyJavaScript = allJavaScript.filter(({ file }) => !initialFiles.has(file) && !ownerFiles.includes(file)
      && !walletFiles.includes(file))
    .sort((left, right) => right.raw - left.raw || left.file.localeCompare(right.file));
  const totals = {
    initialJavaScript: sum(initialJs), ownerJavaScript: sum(ownerJs), standaloneWalletJavaScript: sum(walletJs),
    initialCss: sum(initialCss), ownerCss: sum(ownerCss), coreJavaScript: sum(coreJavaScript),
    totalJavaScript: sum(allJavaScript), publicAssets: { raw: publicAssets.reduce((total, item) => total + item.raw, 0) },
    largestPublicAsset: { raw: publicAssets[0]?.raw || 0 }
  };
  return {
    version: 2, budgets, utilizationPercent: utilization(totals, budgets), totals,
    standaloneWalletEntry: ownerRuntimeGraph.standaloneWallet,
    workspaceRoutes: await measureWorkspaceRoutes(outputDirectory, manifest, initialKeys, ownerRuntimeGraph),
    initialJavaScript: initialJs, ownerJavaScript: ownerJs, standaloneWalletJavaScript: walletJs,
    lazyJavaScript, initialCss, ownerCss,
    publicAssetCount: publicAssets.length, largestPublicAssets: publicAssets.slice(0, 10),
    chunkModuleGroups: chunkGroups, ownerRuntimeGraph
  };
}

function moduleGroup(id) {
  const normalized = normalize(id);
  const marker = '/node_modules/';
  if (normalized.includes(marker)) {
    const name = normalized.split(marker)[1].split('/');
    return `node_modules/${name[0].startsWith('@') ? `${name[0]}/${name[1]}` : name[0]}`;
  }
  const source = normalized.split('/src/')[1];
  return source ? `src/${source.split('/')[0]}` : 'other';
}

export function collectChunkModuleGroups(bundle) {
  return Object.fromEntries(Object.values(bundle).filter((output) => output.type === 'chunk')
    .sort((left, right) => left.fileName.localeCompare(right.fileName)).map((chunk) => {
      const groups = {};
      for (const [id, details] of Object.entries(chunk.modules)) {
        const group = moduleGroup(id);
        groups[group] = (groups[group] || 0) + (details.renderedLength || 0);
      }
      return [chunk.fileName, Object.entries(groups).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
        .slice(0, 8).map(([group, renderedBytes]) => ({ group, renderedBytes }))];
    }));
}

export function productionBuildHygienePlugin() {
  let outputDirectory; let productionEnvironment = {}; let chunkGroups = {};
  return {
    name: 'production-build-hygiene', apply: 'build',
    configResolved(config) {
      outputDirectory = resolveBuildOutputDirectory(config);
      productionEnvironment = config.env;
    },
    generateBundle(_options, bundle) { chunkGroups = collectChunkModuleGroups(bundle); },
    async writeBundle() {
      await assertNoProhibitedProductionArtifacts(outputDirectory);
      await pruneProductionAuthoringAssets(outputDirectory);
      await writeNetlifyHeaders(outputDirectory, { env: productionEnvironment });
      await assertNoProhibitedProductionArtifacts(outputDirectory);
      await assertProductionFontContract(outputDirectory);
      const report = await analyzeProductionBuild(outputDirectory, { chunkGroups });
      await writeFile(resolve(outputDirectory, BUILD_REPORT_FILE), `${JSON.stringify(report, null, 2)}\n`);
      checkProductionBudgets(report);
      console.log('Production budgets passed; owner and standalone wallet runtimes remain outside the initial entry.');
    }
  };
}

export function diagnosticsEnvironmentPlugin() {
  const selectedSource = readFileSync(resolve(process.cwd(), 'src/studio/ownerRuntimeSelected.js'), 'utf8');
  const ownerRuntimeSelection = selectedSource.match(/OWNER_RUNTIME_SELECTION\s*=\s*'([^']+)'/u)?.[1];
  if (ownerRuntimeSelection !== 'EDITOR') {
    throw new TypeError(`Unsupported owner runtime build selection: ${String(ownerRuntimeSelection)}`);
  }
  return {
    name: 'diagnostics-environment',
    config(_config, { command }) {
      return {
        define: {
        __DEVELOPMENT_DIAGNOSTICS__: JSON.stringify(command === 'serve'),
        __OWNER_RUNTIME_SELECTION__: JSON.stringify(ownerRuntimeSelection),
        },
      };
    }
  };
}

export async function checkExistingBuild(outputDirectory) {
  const resolvedOutput = resolve(outputDirectory);
  await assertNoProhibitedProductionArtifacts(resolvedOutput);
  await assertProductionFontContract(resolvedOutput);
  const report = await analyzeProductionBuild(resolvedOutput);
  checkProductionBudgets(report);
  return report;
}
