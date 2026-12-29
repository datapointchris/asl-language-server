// --socket and --pipe connect out to an editor that is already listening. vscode-languageserver
// opens those transports with no handler for a connect that fails, so a refused port or a missing
// pipe would drain the event loop and exit 0 without a word. This module opens the socket itself,
// so a failed connect names where it tried and exits 4: nothing answered, and a later start can.
// The library takes the socket as a stream, and exits 0 or 1 when it closes, as on --stdio.

import net from 'node:net'

const NO_ANSWER = 4
const REASONS: Record<string, string> = {
  ECONNREFUSED: 'connection refused',
  ENOENT: 'nothing listens at that path',
  ETIMEDOUT: 'timed out',
}

// Returns the socket for a --socket or --pipe start, or undefined for --stdio and --node-ipc. It
// reads the value after '=' or as the next argument, as the library and the argument check do.
export function editorSocket(args: string[]): net.Socket | undefined {
  for (let i = 0; i < args.length; i++) {
    const flag = args[i].split('=')[0]
    if (flag !== '--socket' && flag !== '--pipe') continue
    const value = args[i] === flag ? args[i + 1] : args[i].slice(flag.length + 1)
    const address = flag === '--socket' ? `127.0.0.1:${value}` : value
    const socket = flag === '--socket' ? net.createConnection(Number(value), '127.0.0.1') : net.createConnection(value)
    let connected = false
    socket.once('connect', () => (connected = true))
    socket.on('error', (error: NodeJS.ErrnoException) => {
      if (connected) return
      const reason = (error.code && REASONS[error.code]) ?? error.message
      process.stderr.write(`asl-language-server: no answer from the editor at ${address} (${flag}): ${reason}\n`)
      process.exit(NO_ANSWER)
    })
    return socket
  }
  return undefined
}
