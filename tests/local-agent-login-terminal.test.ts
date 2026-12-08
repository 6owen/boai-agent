import { execFile } from 'node:child_process'
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { expect, it } from 'vitest'
import { localAgentLogin } from '@boai/shared/domain/local-configs'
import type { LaunchProfile } from '@boai/shared/domain/backends'
import { isPublicMethod } from '@boai/shared/ipc/public-methods'
import { isMainWindowMethod } from '../apps/electron/src/main/main-window-methods'
import { loginTerminalScript } from '../apps/electron/src/main/local-configs/login-terminal'

it('executes the selected program and login argv literally, in its configured Codex home', async () => {
  const root = await mkdtemp(join(tmpdir(), 'boai-login-test-'))
  try {
    const executable = join(root, "it's a program"), codexHome = join(root, "account's home")
    await writeFile(executable, '#!/bin/sh\nprintf "%s\\n" "$CODEX_HOME" "$@" > "$HOME/received"')
    await chmod(executable, 0o700)
    const launch = join(root, 'terminal'); await mkdir(launch)
    const file = join(launch, 'login.command')
    await writeFile(file, loginTerminalScript({ name: '账号', executable, codexHome, protocol: 'codex-app-server', useExistingLogin: true, args: [] }))
    await promisify(execFile)('/bin/sh', [file], { env: { HOME: root } })
    expect(await readFile(join(root, 'received'), 'utf8')).toBe(codexHome + '\nlogin\n')
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' })
  } finally { await rm(root, { recursive: true, force: true }) }
})

it('offers only native login flows for the selected local configuration', () => {
  const base = { protocol: 'claude-cli', useExistingLogin: true, args: [] } as Pick<LaunchProfile, 'protocol' | 'useExistingLogin' | 'args' | 'runtimePlugin'>
  expect(localAgentLogin(base)?.args).toEqual(['auth', 'login'])
  expect(localAgentLogin({ ...base, useExistingLogin: false })).toBeUndefined()
  expect(localAgentLogin({ ...base, args: ['--other-config'] })).toBeUndefined()
  expect(localAgentLogin({ ...base, protocol: 'acp' })).toBeUndefined()
  for (const [providerId, args] of [['pi', []], ['opencode', ['auth', 'login']]] as const) {
    const runtimePlugin = { pluginId: 'boai.runtime.' + providerId, providerId, packageHash: 'hash' }
    expect(localAgentLogin({ ...base, protocol: 'runtime-plugin', runtimePlugin })?.args).toEqual(args)
  }
  expect(isMainWindowMethod('openLocalAgentLogin')).toBe(true)
  expect(isPublicMethod('openLocalAgentLogin')).toBe(false)
})
