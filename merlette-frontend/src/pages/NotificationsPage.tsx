import { useNavigate, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getNotifications, markAllRead, markRead } from '../api/notifications'
import type { Notification } from '../types'
import { features } from '../config/features'
import { useAuth } from '../hooks/useAuth'
import { useNotifications } from '../hooks/useNotifications'
import { useToast } from '../context/toast'
import NotificationItem from '../components/notifications/NotificationItem'
import Pagination from '../components/common/Pagination'
import { ComingSoon, EmptyState, ErrorState, Loading } from '../components/common/Feedback'
import Icon from '../components/common/Icon'

export default function NotificationsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const unread = params.get('unread') === 'true'
  const rawPage = Number(params.get('page') || 1)
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const cache = useQueryClient()
  const navigate = useNavigate()

  const unreadTotal = useNotifications().data?.count || 0
  const query = useQuery({
    queryKey: ['notifications', user?.id, page, unread],
    queryFn: () => getNotifications(page, unread),
    enabled: features.notifications && !!user,
    staleTime: 5000,
    refetchInterval: 15000,
  })

  const action = useMutation({
    mutationFn: async (input: { kind: 'open' | 'read' | 'readAll'; notification?: Notification }) => {
      if (input.kind === 'readAll') {
        await markAllRead()
        return
      }
      if (input.notification && !input.notification.isRead) {
        await markRead(input.notification.id)
      }
    },
    onSuccess: async (_, input) => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['notifications'] }),
        cache.invalidateQueries({ queryKey: ['notification-count'] }),
      ])
      if (input.kind === 'readAll') {
        toast.show('Notifications marquées comme lues', 'success')
      } else if (input.kind === 'open' && input.notification?.observationId != null) {
        navigate(`/observations/${input.notification.observationId}`)
      }
    },
  })

  return (
    <>
      <header className="page-heading">
        <div className="section-heading">
          <h1>Notifications</h1>
          <button
            type="button"
            className="button button-secondary button-small"
            disabled={!features.notifications || action.isPending || unreadTotal === 0}
            onClick={() => action.mutate({ kind: 'readAll' })}
          >
            <Icon name="check" size={15} />
            Tout marquer lu
          </button>
        </div>
      </header>

      <div className="segmented-control" style={{ marginBottom: 16 }}>
        <button type="button" className={!unread ? 'active' : ''} aria-pressed={!unread} onClick={() => setParams({})}>
          Toutes
        </button>
        <button type="button" className={unread ? 'active' : ''} aria-pressed={unread} onClick={() => setParams({ unread: 'true' })}>
          Non lues{unreadTotal > 0 ? ` (${unreadTotal})` : ''}
        </button>
      </div>

      {!features.notifications ? (
        <ComingSoon title="Notifications" icon="bell">Bientôt disponible.</ComingSoon>
      ) : (
        <>
          {query.isPending && <Loading />}
          {query.isError && <ErrorState error={query.error} retry={() => query.refetch()} />}
          {action.isError && <ErrorState error={action.error} />}
          {query.data && (
            query.data.data.length ? (
              <>
                <div className="list-panel">
                  {query.data.data.map(n => (
                    <NotificationItem
                      key={n.id}
                      notification={n}
                      pending={action.isPending}
                      onOpen={() => action.mutate({ kind: 'open', notification: n })}
                      onMarkRead={() => action.mutate({ kind: 'read', notification: n })}
                    />
                  ))}
                </div>
                <Pagination
                  pagination={query.data.pagination}
                  onChange={next => setParams({ page: String(next), ...(unread && { unread: 'true' }) })}
                />
              </>
            ) : (
              <EmptyState title={unread ? 'Tout est lu' : 'Aucune notification'} icon="bell">
                {unread ? 'Vous êtes à jour.' : 'Les nouvelles activités apparaîtront ici.'}
              </EmptyState>
            )
          )}
        </>
      )}
    </>
  )
}
