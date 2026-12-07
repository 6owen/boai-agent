/* Byte-limited UTF-8 lines for CLI version probes and the plugin runner. */
import { StringDecoder } from 'node:string_decoder'

export class ProviderLineReader {
  private decoder = new StringDecoder('utf8')
  private text = ''
  private size = 0
  private closed = false
  constructor(private readonly limit: number, private readonly onLine: (line: string) => void,
    private readonly onLimit: () => void) {}

  write(bytes: Buffer) {
    while (!this.closed && bytes.length) {
      const newline = bytes.indexOf(10)
      const part = newline < 0 ? bytes : bytes.subarray(0, newline)
      this.size += part.length
      if (this.size > this.limit) {
        this.close()
        this.onLimit()
        return
      }
      this.text += this.decoder.write(part)
      if (newline < 0) return
      this.flush()
      bytes = bytes.subarray(newline + 1)
    }
  }

  private flush() {
    const line = this.text + this.decoder.end()
    this.decoder = new StringDecoder('utf8')
    this.text = ''
    this.size = 0
    this.onLine(line)
  }

  end() {
    if (!this.closed && this.size) this.flush()
    this.close()
  }
  close() {
    this.closed = true
    this.text = ''
    this.size = 0
  }
}
