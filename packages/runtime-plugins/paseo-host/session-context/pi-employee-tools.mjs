/*
 * [INPUT]: Pi extension API and the current employee's private tool/source capability.
 * [OUTPUT]: Native Pi tool names and invocation IDs, and this run's ephemeral model provider.
 * [POS]: Packaged alongside the Paseo hook for the external Pi executable.
 * [PROTOCOL]: Update the runtime-plugins map when changing this bridge.
 */
const lease = Symbol.for('boai.pi.employee-tools')

// Pi can reload extensions in this process. Retain its lease locally and remove the
// bootstrap values from the environment inherited by subprocesses launched by tools.
export default async function registerEmployeeTools(pi) {
  const { source, url } = process[lease] ??= {
    source: process.env.BOAI_PI_EMPLOYEE_SOURCE, url: process.env.BOAI_PI_EMPLOYEE_TOOLS,
  }
  delete process.env.BOAI_PI_EMPLOYEE_SOURCE
  delete process.env.BOAI_PI_EMPLOYEE_TOOLS
  if (source) {
    const gateway = JSON.parse(source)
    pi.registerProvider(gateway.providerId, gateway.configuration)
  }

  if (!url) return
  async function request(id, method, params, signal) {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    })
    const value = await response.json()
    if (value.error) throw new Error(value.error.message)
    return value.result
  }

  const { tools } = await request('list', 'tools/list', {})
  for (const tool of tools) {
    pi.registerTool({
      name: tool.name, label: tool.name, description: tool.description, parameters: tool.inputSchema,
      async execute(callId, input, signal) {
        const result = await request(callId, 'tools/call', { name: tool.name, arguments: input, callId }, signal)
        if (result.isError) throw new Error(result.content?.map(part => part.text ?? '').join('\n') || 'BOAI工具失败')
        return { content: result.content, details: {} }
      },
    })
  }
}
