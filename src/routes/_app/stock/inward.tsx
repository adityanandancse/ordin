import { createFileRoute } from '@tanstack/react-router'
import { ModuleGate } from '@/components/module-gate'
import { PagePlaceholder } from '@/components/page-placeholder'

export const Route = createFileRoute('/_app/stock/inward')({
  component: () => (
    <ModuleGate module="stock">
      <PagePlaceholder title="Stock Inward" />
    </ModuleGate>
  ),
})
