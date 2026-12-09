/*
 * [INPUT]: Actual contact profile components and their product stylesheet.
 * [OUTPUT]: Contact card composition with local fixture data and edit state.
 * [POS]: Isolated design iframe; no employee service or persistence.
 * [PROTOCOL]: Update examples/.folder.md when changing this example.
 */
import { useState } from 'react'
import { Button, Input } from '@boai/ui'
import { Contact, FolderOpen, Pencil } from '@boai/ui/icons'
import {
  ContactProfileCard,
  ContactProfileRow,
  ContactProfileSection,
} from '../../../electron/src/renderer/components/employee/profile-card'
import pageStyles from '../../../electron/src/renderer/styles/pages.css?inline'

export default function ProjectCardExample() {
  const [editing, setEditing] = useState(false),
    [name, setName] = useState('设计助手')
  return (
    <div className="w-full">
      <style>{pageStyles}</style>
      <ContactProfileSection
        title="基本资料"
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditing(!editing)}
          >
            <Pencil />
            {editing ? '完成' : '编辑'}
          </Button>
        }
      >
        <ContactProfileCard label="员工基本资料">
          <ContactProfileRow icon={<Contact />} title="名称">
            {editing ? (
              <Input
                aria-label="员工名称"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            ) : (
              name
            )}
          </ContactProfileRow>
          <ContactProfileRow icon={<FolderOpen />} title="项目目录">
            <span>boai-agent</span>
          </ContactProfileRow>
        </ContactProfileCard>
      </ContactProfileSection>
    </div>
  )
}
