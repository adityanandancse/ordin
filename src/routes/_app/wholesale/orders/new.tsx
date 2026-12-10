import { createFileRoute } from '@tanstack/react-router'
import { ModuleGate } from '@/components/module-gate'
import { PagePlaceholder } from '@/components/page-placeholder'
import { OrderForm } from '@/components/wholesale/order-form'
import { useSession } from '@/context/session'
import { useWholesaleOrder } from '@/hooks/use-orders'
import { canEditOrder, canPunchOrders } from '@/lib/permissions'

export const Route = createFileRoute('/_app/wholesale/orders/new')({
  validateSearch: (search: Record<string, unknown>): { edit?: string } => ({
    edit: typeof search.edit === 'string' ? search.edit : undefined,
  }),
  component: () => (
    <ModuleGate module="wholesale">
      <NewOrderScreen />
    </ModuleGate>
  ),
})

function NewOrderScreen() {
  const { edit } = Route.useSearch()
  const { role, user } = useSession()
  const orderQuery = useWholesaleOrder(edit)

  if (!canPunchOrders(role)) {
    return (
      <PagePlaceholder
        title="Orders are read-only"
        description="Your role can view orders but not punch or edit them."
      />
    )
  }

  if (edit) {
    if (orderQuery.isLoading) {
      return <p className="text-sm text-muted-foreground">Loading order…</p>
    }
    const order = orderQuery.data
    if (!order) {
      return (
        <PagePlaceholder
          title="Order not found"
          description="It may have been removed."
        />
      )
    }
    if (!canEditOrder(role, order, user?.id)) {
      return (
        <PagePlaceholder
          title="Can’t edit this order"
          description="Only draft or pending orders you own can be edited."
        />
      )
    }
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Edit order</h1>
          <p className="text-sm text-muted-foreground">{order.ref}</p>
        </div>
        <OrderForm order={order} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New wholesale order</h1>
        <p className="text-sm text-muted-foreground">
          Punch an order, save it as a draft or submit it for approval.
        </p>
      </div>
      <OrderForm />
    </div>
  )
}
