import { createFileRoute } from '@tanstack/react-router'
import { ModuleGate } from '@/components/module-gate'
import { PagePlaceholder } from '@/components/page-placeholder'

export const Route = createFileRoute('/_app/retail/due')({
  component: () => (
    <ModuleGate module="retail">
      <PagePlaceholder title="Due Deliveries" />
    </ModuleGate>
  ),
})
