import { createFileRoute } from '@tanstack/react-router'
import { PagePlaceholder } from '@/components/page-placeholder'

export const Route = createFileRoute('/_app/settings')({
  component: () => <PagePlaceholder title="Settings" />,
})
