import { ESLint } from 'eslint';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Every source diagnostic is a failure. No baseline, fingerprints or exceptions
// can hide a hook-lifecycle problem from the normal verification command.
export function lintReport(results, root) {
  return {
    files: results.length,
    failures: results.flatMap(result => {
      const file = relative(root, result.filePath).replaceAll('\\', '/');
      return result.messages.map(
        message =>
          `${file}:${message.line}:${message.column} ${message.ruleId || 'parse'}: ${message.message}`
      );
    }),
  };
}

export async function lintSource(root = resolve(import.meta.dirname, '..')) {
  const eslint = new ESLint({ cwd: root });
  return lintReport(await eslint.lintFiles(['src']), root);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = await lintSource();
    console.log(`Lint: ${report.files} source files; ${report.failures.length} diagnostics.`);
    for (const failure of report.failures) console.error(failure);
    if (report.failures.length) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
