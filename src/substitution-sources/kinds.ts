// The kinds of file that can fill a definition's `${...}`. The workspace walk, the file watcher, and
// how a message or hover names and quotes a supplier all read this table, so a kind added here is
// found, watched and shown everywhere at once.

import path from 'node:path'
import { samSuppliers } from './sam.ts'
import type { Supplier } from './supplier.ts'
import { templatefileCalls, terraformSuppliers } from './terraform.ts'

export interface SourceKind {
  // The extensions of the files this kind reads, without the dot.
  extensions: string[]
  // Parses one file once, and returns what answers which of its suppliers fill a definition.
  read(text: string, file: string): (documentPath: string) => Supplier[]
  // How a message or hover names one supplier of this kind.
  describe(supplier: Supplier): string
  // The language of a code block quoting this kind's source.
  fenceLanguage: string
}

export const SOURCE_KINDS = {
  terraform: {
    extensions: ['tf'],
    read(text: string, file: string) {
      const calls = text.includes('templatefile') ? templatefileCalls(text) : []
      return (documentPath: string) => (calls.length > 0 ? terraformSuppliers(calls, text, file, documentPath) : [])
    },
    describe: () => 'templatefile()',
    fenceLanguage: 'hcl',
  },
  sam: {
    extensions: ['yaml', 'yml'],
    read: (text: string, file: string) => (documentPath: string) => samSuppliers(text, file, documentPath),
    describe: (supplier: Supplier) => supplier.variablesExpression,
    fenceLanguage: 'yaml',
  },
} satisfies Record<string, SourceKind>

export type SourceKindName = keyof typeof SOURCE_KINDS

export function kindOfFile(file: string): SourceKind | undefined {
  const extension = path.extname(file).slice(1)
  return Object.values(SOURCE_KINDS).find((kind) => kind.extensions.includes(extension))
}

export function sourceKindOf(supplier: Supplier): SourceKind {
  return SOURCE_KINDS[supplier.kind]
}
