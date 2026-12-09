import { createFileRoute } from '@tanstack/react-router'
import { PagePlaceholder } from '@/components/page-placeholder'
import { useSession } from '@/context/session'

export const Route = createFileRoute('/_app/dashboard')({
  component: DashboardPage,
})

function DashboardPage() {
  const { tenant } = useSession()
  return (
    <PagePlaceholder
      title="Dashboard"
      description={tenant ? `Welcome to ${tenant.name}.` : undefined}
    />
  )
}
