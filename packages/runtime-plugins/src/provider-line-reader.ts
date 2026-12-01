/*
 * [INPUT]: Raw bytes from a verified native process.
 * [OUTPUT]: Complete UTF-8 lines, with a byte cap applied before concatenation.
 * [POS]: Shared provider stdout framing for Codex, Claude and Pi. The caller owns protocol and process exit.
 * [PROTOCOL]: Update runtime-plugins/src/.folder.md when changing the framing contract.
 *
 * Adapted from Paseo v0.18.2, packages/server/src/server/agent/providers/jsonl-frame-decoder.ts
 * Licensed under Apache-2.0 (../Paseo-LICENSE.txt). BOAI changes: fail closed at the existing limit,
 * preserve CR bytes, and optionally flush an unterminated final line for existing stdio clients.
 */
export class ProviderLineReader {
  private parts: Buffer[] = []
  private bytes = 0
  private closed = false

  constructor(private readonly limit: number, private readonly onLine: (line: string) => void,
    private readonly onLimit: () => void) {}

  write(chunk: Buffer) {
    let start = 0
    while (!this.closed && start < chunk.length) {
      const newline = chunk.indexOf(10, start)
      const end = newline === -1 ? chunk.length : newline
      const length = end - start
      if (length > this.limit - this.bytes) {
        this.close()
        this.onLimit()
        return
      }
      if (length) this.parts.push(chunk.subarray(start, end))
      this.bytes += length
      if (newline === -1) return
      this.emitLine()
      start = newline + 1
    }
  }

  end() {
    if (!this.closed && this.bytes) this.emitLine()
    this.close()
  }

  close() {
    this.closed = true
    this.parts = []
    this.bytes = 0
  }

  private emitLine() {
    const line = Buffer.concat(this.parts, this.bytes).toString('utf8')
    this.parts = []
    this.bytes = 0
    this.onLine(line)
  }
}
