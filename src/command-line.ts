// The executable's entry. It answers --version and --help, and refuses any argument it cannot
// act on, before the language libraries load. The server and the libraries it imports are
// most of the bundle, and loading them costs a quarter of a second that none of those three needs.

import { VERSION } from './version.ts'

const USAGE = `asl-language-server ${VERSION}
Language server for Amazon States Language: *.asl.json, *.asl.yaml and
*.asl.yml, each also as a Terraform template ending in .tftpl.

Usage: asl-language-server --stdio

Transports, one per start:
  --stdio          speak the Language Server Protocol on stdin and stdout,
                   which is how an editor starts it
  --node-ipc       speak it over the IPC channel of a Node parent process
  --socket=<port>  connect to the editor's TCP port on 127.0.0.1
  --pipe=<name>    connect to the editor's named pipe or Unix socket

Other options:
  --clientProcessId=<pid>
                   exit once that process ends, as an editor may pass it
  --version        print the version and exit
  -h, --help       print this help and exit

Exit status:
  0  the editor sent shutdown, then exit
  1  the editor sent exit or closed the connection without a shutdown
  2  an argument it cannot act on
  4  --socket or --pipe reached no editor; start it once the editor listens

Reads the Terraform templatefile() calls and SAM DefinitionSubstitutions
under the workspace root, so \${...} and %{...} in a definition are checked
against what fills them.
`

const TRANSPORTS = ['--stdio', '--node-ipc', '--socket', '--pipe']
const CLIENT_PROCESS_ID = '--clientProcessId'
const FLAGS = [...TRANSPORTS, CLIENT_PROCESS_ID, '--version', '--help']

if (process.argv.includes('--version')) {
  process.stdout.write(`asl-language-server ${VERSION}\n`)
  process.exit(0)
}
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  process.stdout.write(USAGE)
  process.exit(0)
}
const refused = argumentRefusal(process.argv.slice(2))
if (refused !== undefined) {
  process.stderr.write(refused)
  process.exit(2)
}

// Accepts exactly one transport and an optional --clientProcessId, which are the arguments
// vscode-languageserver reads from argv. --socket, --pipe and --clientProcessId take their value
// after '=' or as the next argument, as the library reads them. Returns the refusal for anything
// else, because the library would ignore it without a word or answer it with a thrown stack trace.
function argumentRefusal(args: string[]): string | undefined {
  let transport: string | undefined
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    const flag = arg.split('=')[0]
    let problem: string | undefined
    if (flag === '--socket' || flag === '--pipe' || flag === CLIENT_PROCESS_ID) {
      const value = arg === flag ? args[++i] : arg.slice(flag.length + 1)
      if (flag === '--socket') problem = portProblem(value)
      else if (flag === '--pipe') problem = pipeProblem(value, arg !== flag)
      else problem = processIdProblem(value)
    } else if (arg !== '--stdio' && arg !== '--node-ipc') {
      return refusal(arg)
    }
    if (problem === undefined && flag !== CLIENT_PROCESS_ID) {
      if (transport !== undefined) problem = `it starts on one transport, and got ${transport} and ${flag}`
      transport = flag
    }
    if (problem !== undefined) return `asl-language-server: ${problem}\nRun 'asl-language-server --help' for usage.\n`
  }
  return transport === undefined ? refusal(undefined) : undefined
}

function processIdProblem(value: string | undefined): string | undefined {
  if (value === undefined || value === '') return `${CLIENT_PROCESS_ID} needs a process id, as ${CLIENT_PROCESS_ID}=<pid>`
  return /^\d+$/.test(value) ? undefined : `${CLIENT_PROCESS_ID} takes a process id, not '${value}'`
}

function portProblem(value: string | undefined): string | undefined {
  if (value === undefined || value === '') return '--socket needs a port, as --socket=<port>'
  const port = /^\d+$/.test(value) ? Number(value) : NaN
  return port >= 1 && port <= 65535 ? undefined : `--socket takes a port from 1 to 65535, not '${value}'`
}

function pipeProblem(value: string | undefined, afterEquals: boolean): string | undefined {
  if (value === undefined || value === '') return '--pipe needs a name, as --pipe=<name>'
  // The library keeps only the text before a second '=', so it would open a different pipe.
  return afterEquals && value.includes('=') ? `--pipe=<name> takes a name with no '=', not '${value}'` : undefined
}

// The error for an argument the server does not take, or for a start with no transport when
// `refused` is undefined. It names the argument as a flag where it starts with '-' and otherwise
// as a file the server does not take, and the transports it takes. It suggests any flag that is a
// prefix or near spelling of that argument, and points at --help for usage.
function refusal(refused: string | undefined): string {
  const lines: string[] = []
  if (refused === undefined) {
    lines.push('asl-language-server: no transport given')
  } else {
    lines.push(
      refused.startsWith('-')
        ? `asl-language-server: unknown flag '${refused}'`
        : `asl-language-server: unknown argument '${refused}'; it takes no files`,
    )
    const near = FLAGS.filter((flag) => (refused.length >= 3 && flag.startsWith(refused)) || editDistance(refused, flag) <= 2)
    if (near.length > 0) lines.push(`Did you mean ${near.join(' or ')}?`)
  }
  lines.push(`It starts on one transport: ${TRANSPORTS.join(', ')}.`)
  lines.push('An editor starts it with --stdio.')
  lines.push("Run 'asl-language-server --help' for usage.")
  return `${lines.join('\n')}\n`
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      current.push(Math.min(previous[j] + 1, current[j - 1] + 1, substitution))
    }
    previous = current
  }
  return previous[b.length]
}

void import('./server.ts')
