import { useQuery } from '@tanstack/react-query'
import type { Article, Contact, Godown, Inward, Roll } from '@/domain'
import { qk, repositories } from '@/data'
import { useSession } from '@/context/session'

/**
 * Shared TanStack Query hooks for the stock module. Every query is scoped to
 * the active tenant and keyed through the central key factory, so realtime
 * events invalidate them automatically.
 */

const NONE = 'none'

export function useArticles() {
  const { tenantId } = useSession()
  return useQuery({
    queryKey: qk.list(tenantId ?? NONE, 'article'),
    queryFn: () => repositories.articles.list(tenantId as string),
    enabled: Boolean(tenantId),
  })
}

export function useRolls() {
  const { tenantId } = useSession()
  return useQuery({
    queryKey: qk.list(tenantId ?? NONE, 'roll'),
    queryFn: () => repositories.rolls.list(tenantId as string),
    enabled: Boolean(tenantId),
  })
}

export function useRoll(id: string | undefined) {
  const { tenantId } = useSession()
  return useQuery({
    queryKey: qk.detail(tenantId ?? NONE, 'roll', id ?? NONE),
    queryFn: () => repositories.rolls.get(tenantId as string, id as string),
    enabled: Boolean(tenantId && id),
  })
}

export function useGodowns() {
  const { tenantId } = useSession()
  return useQuery({
    queryKey: qk.list(tenantId ?? NONE, 'godown'),
    queryFn: () => repositories.godowns.list(tenantId as string),
    enabled: Boolean(tenantId),
  })
}

export function useContacts() {
  const { tenantId } = useSession()
  return useQuery({
    queryKey: qk.list(tenantId ?? NONE, 'contact'),
    queryFn: () => repositories.contacts.list(tenantId as string),
    enabled: Boolean(tenantId),
  })
}

export function useInwards() {
  const { tenantId } = useSession()
  return useQuery({
    queryKey: qk.list(tenantId ?? NONE, 'inward'),
    queryFn: () => repositories.inwards.list(tenantId as string),
    enabled: Boolean(tenantId),
  })
}

export type { Article, Contact, Godown, Inward, Roll }
