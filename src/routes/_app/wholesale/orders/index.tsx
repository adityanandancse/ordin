import { createFileRoute } from '@tanstack/react-router'
import { ModuleGate } from '@/components/module-gate'
import { PagePlaceholder } from '@/components/page-placeholder'

export const Route = createFileRoute('/_app/wholesale/orders/')({
  component: () => (
    <ModuleGate module="wholesale">
      <PagePlaceholder title="Wholesale Orders" />
    </ModuleGate>
  ),
})
