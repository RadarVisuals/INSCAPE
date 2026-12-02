import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';

// The maintained editor and publication boundaries share one formatting gate
// in local development and release verification. This is intentionally scoped;
// it does not rewrite unrelated application code as part of a feature change.
export const CORE_FORMAT_FILES = Object.freeze([
  'src/public/ownerSystemWorkflow/OwnerSystemWorkflowRuntime.jsx',
  'src/public/ownerSystemWorkflow/WorkbenchView.jsx',
  'src/public/ownerSystemWorkflow/WorkbenchViewProvider.jsx',
  'src/public/ownerSystemWorkflow/workbenchSelectionInput.js',
  'src/public/ownerSystemWorkflow/workbenchInputTarget.js',
  'src/public/ownerSystemWorkflow/workbenchTransformCommands.js',
  'src/public/ownerSystemWorkflow/usePublicationProfile.js',
  'src/public/ownerSystemWorkflow/useWorkbenchGalleryJourney.js',
  'src/public/ownerSystemWorkflow/workbenchPublicationState.js',
  'src/public/ownerSystemWorkflow/WorkbenchSaveRecovery.jsx',
  'src/public/workbenchOverview/OwnerWorkbenchOverview.jsx',
  'src/public/workbenchOverview/CompositionRemovalReview.jsx',
  'src/profileDocument/state/publishedProfileResolutionStore.js',
]);

export async function formatCore({ root = resolve(import.meta.dirname, '..'), write = false } = {}) {
  const changed = [];
  for (const relative of CORE_FORMAT_FILES) {
    const filepath = resolve(root, relative);
    const source = await readFile(filepath, 'utf8');
    const options = { ...(await prettier.resolveConfig(filepath)), filepath };
    if (await prettier.check(source, options)) continue;
    changed.push(relative);
    if (write) await writeFile(filepath, await prettier.format(source, options));
  }
  return changed;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || args.length === 1 && args[0] !== '--write') throw Error('Use no arguments or --write.');
    const write = args[0] === '--write';
    const changed = await formatCore({ write });
    for (const file of changed) console.log(`${write ? 'Formatted' : 'Formatting required'}: ${file}`);
    console.log(`Core formatting: ${CORE_FORMAT_FILES.length} files; ${changed.length} ${write ? 'updated' : 'unformatted'}.`);
    if (changed.length && !write) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
