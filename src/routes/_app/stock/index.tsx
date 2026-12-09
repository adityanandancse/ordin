import { createFileRoute } from '@tanstack/react-router'
import { ModuleGate } from '@/components/module-gate'
import { PagePlaceholder } from '@/components/page-placeholder'

export const Route = createFileRoute('/_app/stock/')({
  component: () => (
    <ModuleGate module="stock">
      <PagePlaceholder title="Stock" />
    </ModuleGate>
  ),
})
