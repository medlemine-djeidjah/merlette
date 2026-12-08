import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { getObservations } from '../../api/observations'
import { useAuth } from '../../hooks/useAuth'
import Avatar from '../common/Avatar'
import BrandLogo from '../common/BrandLogo'
import ObservationCard from './ObservationCard'
import ObservationFilters from './ObservationFilters'
import Pagination from '../common/Pagination'
import { EmptyState, ErrorState, Loading } from '../common/Feedback'
import Icon from '../common/Icon'

export default function ObservationFeed({ mine = false }: { mine?: boolean }) {
  const [params, setParams] = useSearchParams()
  const { user } = useAuth()
  const rawPage = Number(params.get('page') || 1)
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const category = params.get('category') || ''
  const status = ['NEEDS_ID', 'IDENTIFIED'].includes(params.get('status') || '') ? params.get('status')! : ''
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'recent'

  const feed = useQuery({
    queryKey: ['observations', mine ? user?.id : 'all', page, category, status, sort],
    queryFn: () =>
      getObservations({
        page,
        limit: 12,
        sort,
        ...(category && { category }),
        ...(status && { status }),
        ...(mine && user && { userId: user.id }),
      }),
    enabled: !mine || !!user,
    placeholderData: keepPreviousData,
  })

  function filter(key: string, value: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      if (value) next.set(key, value)
      else next.delete(key)
      next.delete('page')
      return next
    })
  }

  function go(nextPage: number) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      next.set('page', String(nextPage))
      return next
    })
    document.getElementById('observations')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section id="observations" className="feed-wrapper">
      {mine ? (
        <header className="page-heading">
          <span className="eyebrow">Mon carnet</span>
          <h1>Mes observations</h1>
          <p>Toutes les rencontres que vous avez partagées.</p>
        </header>
      ) : user ? (
        <Link to="/observations/new" className="composer-card" aria-label="Partager une nouvelle observation">
          <Avatar name={user.username} url={user.avatarUrl} size="md" />
          <span className="composer-prompt">Qu’avez-vous observé aujourd’hui ?</span>
          <span className="composer-icon" aria-hidden="true">
            <Icon name="image" size={18} />
          </span>
        </Link>
      ) : (
        <div className="welcome-banner">
          <div className="welcome-banner-copy">
            <BrandLogo size={34} />
            <div>
              <h1>Le fil du vivant.</h1>
              <p>Partagez vos observations et identifiez les espèces ensemble.</p>
            </div>
          </div>
          <Link to="/register" className="button button-small">Rejoindre</Link>
        </div>
      )}

      <ObservationFilters category={category} status={status} sort={sort} onChange={filter} />

      {feed.isPending && <Loading cards />}
      {feed.isError && <ErrorState error={feed.error} retry={() => feed.refetch()} />}

      {feed.data && !feed.isError && (
        <div aria-busy={feed.isFetching} style={{ opacity: feed.isPlaceholderData ? 0.6 : 1 }}>
          <div className="results-line" aria-live="polite">
            <span>
              {feed.data.pagination.total} observation{feed.data.pagination.total > 1 ? 's' : ''}
              {feed.isFetching ? ' · Actualisation…' : ''}
            </span>
            {(category || status) && (
              <button type="button" className="text-link" onClick={() => setParams({})}>
                Effacer les filtres
              </button>
            )}
          </div>

          {feed.data.data.length ? (
            <div className="post-stream">
              {feed.data.data.map(o => (
                <ObservationCard key={o.id} observation={o} />
              ))}
            </div>
          ) : (
            <EmptyState
              title={category || status ? 'Aucune observation trouvée' : 'Le fil ne demande qu’à s’animer'}
              action={
                <Link className="button" to="/observations/new">
                  <Icon name="plus" size={16} />
                  Partager une observation
                </Link>
              }
            >
              {category || status
                ? 'Essayez une autre catégorie ou un autre statut.'
                : 'Partagez votre première découverte naturaliste.'}
            </EmptyState>
          )}

          <Pagination pagination={feed.data.pagination} onChange={go} />
        </div>
      )}
    </section>
  )
}
