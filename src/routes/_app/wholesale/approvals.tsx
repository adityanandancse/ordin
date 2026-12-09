import { createFileRoute } from '@tanstack/react-router'
import { ModuleGate } from '@/components/module-gate'
import { PagePlaceholder } from '@/components/page-placeholder'

export const Route = createFileRoute('/_app/wholesale/approvals')({
  component: () => (
    <ModuleGate module="wholesale">
      <PagePlaceholder title="Approvals" />
    </ModuleGate>
  ),
})
