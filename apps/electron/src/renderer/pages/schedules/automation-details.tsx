/*
 * [OUTPUT]: 计划摘要与运行详情共用资料卡的自适应字段行和分隔线。
 * [INPUT]: 已保存计划与通讯录快照。
 * [OUTPUT]: 紧凑只读配置Card。
 * [POS]: 定时任务详情的只读配置卡片，独立于执行记录与创建草稿。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import type { AutomationDefinition, Snapshot } from '@boai/shared/domain'
import { CalendarClock, Clock, Contact, FileText, MessageCircle, Pencil } from '@/components/icons'
import { ContactProfileCard as DetailCard, ContactProfileRow as DetailRow } from '@boai/ui/contact-profile'
import { automationOwnerLabel } from './automation-owner'
import { scheduleSummary } from './schedule-presentation'

export function AutomationDetails({ definition, snapshot }: { definition: AutomationDefinition; snapshot: Snapshot }) {
  return <DetailCard label="计划摘要">
    <DetailRow icon={<Pencil />} title="名称">{definition.name}</DetailRow>
    <DetailRow icon={<MessageCircle />} title="描述">{definition.description || <span className="text-muted-foreground">未填写</span>}</DetailRow>
    <DetailRow icon={<FileText />} title="任务指令">{definition.prompt}</DetailRow>
    <DetailRow icon={<Clock />} title="频率">{scheduleSummary(definition)}</DetailRow>
    {definition.frequency === 'monthly' && definition.startsOn && <DetailRow icon={<CalendarClock />} title="开始日期">{definition.startsOn}</DetailRow>}
    <DetailRow icon={<Contact />} title="执行员工">{automationOwnerLabel(definition.owner, snapshot)}</DetailRow>
  </DetailCard>
}
