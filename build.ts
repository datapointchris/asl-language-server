import { chmodSync, readFileSync } from 'node:fs'
import { build, type Plugin } from 'esbuild'

const { version, engines } = JSON.parse(readFileSync('package.json', 'utf8')) as {
  version: string
  engines: { node: string }
}
const OUTFILE = 'dist/asl-language-server.cjs'

// Two of yaml-language-server's imports are redirected to smaller builds of the same code.
//
// It deep-imports vscode-json-languageservice's UMD files by path. A UMD module's requires sit
// inside a factory esbuild cannot follow, so they fail at runtime; the ESM build beside them holds
// the same modules.
//
// Its YAML formatter requires all of prettier and then passes the YAML parser in as a plugin, so
// prettier's standalone build is all it uses. The full one is most of the bundle.
const redirectYamlLanguageServerImports: Plugin = {
  name: 'redirect-yaml-language-server-imports',
  setup(build) {
    build.onResolve({ filter: /^vscode-json-languageservice\/lib\/umd\// }, (args) =>
      build.resolve(args.path.replace('/lib/umd/', '/lib/esm/'), { kind: args.kind, resolveDir: args.resolveDir }),
    )
    build.onResolve({ filter: /^prettier$/ }, (args) =>
      build.resolve('prettier/standalone', { kind: args.kind, resolveDir: args.resolveDir }),
    )
  },
}

await build({
  // The entry answers --version and --help itself, and the server it imports on a transport flag
  // stays in this one file, behind a lazy initializer.
  entryPoints: ['src/command-line.ts'],
  outfile: OUTFILE,
  bundle: true,
  platform: 'node',
  // `>=N` becomes `nodeN`. esbuild refuses what any other form of range becomes.
  target: engines.node.replace('>=', 'node'),
  format: 'cjs',
  mainFields: ['module', 'main'],
  plugins: [redirectYamlLanguageServerImports],
  banner: { js: '#!/usr/bin/env node' },
  // package.json holds 0.0.0 outside a release build, which would read as a real release.
  define: { ASL_LANGUAGE_SERVER_VERSION: JSON.stringify(version === '0.0.0' ? 'dev' : version) },
  legalComments: 'eof',
  logLevel: 'warning',
})

chmodSync(OUTFILE, 0o755)
