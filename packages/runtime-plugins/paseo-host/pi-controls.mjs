/*
 * [INPUT]: Private Paseo worker, live Pi session and the current BOAI run's requested source or turn.
 * [OUTPUT]: Verified live model selection or a single Pi follow_up acknowledged by its original turn.
 * [POS]: Pi compatibility controls on the pinned Paseo 0.18.2 provider session.
 * [PROTOCOL]: Recheck the upstream PiRuntimeSession and AgentManager APIs when updating Paseo.
 */
const nativeSession = Symbol.for('boai.paseo.native-session')

export async function runPiControl(manager, providerId, request) {
  if (providerId !== 'pi') throw new Error('当前会话不是 Pi')
  if (request.kind === 'pi-verify-gateway') {
    const { providerId: selectedProvider, modelId, baseUrl } = request.source
    // The manager reopens an interactive session in its lifecycle lane before set_model.
    await manager.setAgentModel(request.agentId, selectedProvider + '/' + modelId)
    const session = manager.getAgent(request.agentId)?.session?.[nativeSession]
    const state = await session?.runtimeSession?.getState()
    if (state?.model?.provider !== selectedProvider || state.model.id !== modelId || state.model.baseUrl !== baseUrl) {
      throw new Error('Pi 实际模型来源与所选网关不一致，未发送本轮消息')
    }
    return
  }
  if (request.kind !== 'pi-follow-up') throw new Error('未知的 Pi 操作')
  const live = manager.getAgent(request.agentId)
  const currentTurn = agent => agent?.activeForegroundTurnId ?? agent?.activeTurnId
  if (!request.expectedTurnId || currentTurn(live) !== request.expectedTurnId || !live.session?.[nativeSession]?.runtimeSession) {
    throw new Error('Pi 原活动轮次已变化')
  }
  await live.session[nativeSession].runtimeSession.request({ type: 'follow_up', message: request.text })
  if (currentTurn(manager.getAgent(request.agentId)) !== request.expectedTurnId) {
    throw new Error('Pi 补充期间原活动轮次已结束，受理结果需要核对')
  }
}
