/*
 * [INPUT]: A live pinned Paseo ACP session and the run's selected model.
 * [OUTPUT]: The native set_config_option receipt with the asserted current value.
 * [POS]: ACP compatibility control for BOAI's explicit model source.
 * [PROTOCOL]: Recheck ACP session state/notification APIs when updating Paseo.
 */
export async function verifyAcpModel(manager, agentId, modelId) {
  const agent = manager.getAgent(agentId)
  const session = agent?.session?.[Symbol.for('boai.paseo.native-session')] ?? agent?.session
  if (agent?.provider !== 'boai-acp' || !session?.sessionId || !session.connection) {
    throw new Error('ACP 原生会话尚未建立，未发送本轮消息')
  }
  const option = session.configOptions.find(value => value.category === 'model')
  if (!option) throw new Error('此ACP程序未提供模型配置，请留空使用原生默认模型')
  const { configOptions } = await session.connection.setSessionConfigOption({
    sessionId: session.sessionId, configId: option.id, value: modelId,
  })
  // Paseo 0.18.2 substitutes the requested value when the provider omits it.
  // The source receipt must come from this actual native response.
  if (configOptions?.find(value => value.id === option.id)?.currentValue !== modelId) {
    throw new Error('ACP未确认所选网关模型，未发送本轮消息')
  }
  await session.sessionUpdate({ sessionId: session.sessionId, update: { sessionUpdate: 'config_option_update', configOptions } })
}
