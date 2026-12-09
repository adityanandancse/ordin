import { createFileRoute } from '@tanstack/react-router'
import { ModuleGate } from '@/components/module-gate'
import { PagePlaceholder } from '@/components/page-placeholder'

export const Route = createFileRoute('/_app/wholesale/cutting')({
  component: () => (
    <ModuleGate module="wholesale">
      <PagePlaceholder title="Cutting" />
    </ModuleGate>
  ),
})
