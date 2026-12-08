import { useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { getObservations } from '../api/observations'
import SocialRail from '../components/layout/SocialRail'
import ObservationFeed from '../components/observations/ObservationFeed'
import SpeciesSearch from '../components/identification/SpeciesSearch'
import Icon from '../components/common/Icon'

export default function HomePage() {
  const navigate = useNavigate()
  const needsId = useQuery({
    queryKey: ['observations', 'needs-id-count'],
    queryFn: () => getObservations({ status: 'NEEDS_ID', limit: 1 }),
  })

  return (
    <div className="social-shell social-shell-feed">
      <SocialRail />

      <div className="social-stream-col">
        <ObservationFeed />
      </div>

      <aside className="social-aside" aria-label="Découverte et communauté">
        <section className="aside-card">
          <div className="aside-card-head">
            <Icon name="search" size={16} />
            <h3>Rechercher une espèce</h3>
          </div>
          <SpeciesSearch browse />
        </section>

        <section className="aside-card aside-highlight">
          <div className="aside-card-head">
            <Icon name="sparkles" size={16} />
            <h3>À identifier</h3>
          </div>
          <p className="aside-text">
            {needsId.data
              ? `${needsId.data.pagination.total} observation${needsId.data.pagination.total > 1 ? 's attendent' : ' attend'} l’avis de la communauté.`
              : 'Aidez la communauté à nommer les dernières observations.'}
          </p>
          <p className="aside-rule">
            Consensus validé dès <strong>3 votes concordants</strong> (≥ 2/3 des voix).
          </p>
          <button
            type="button"
            className="button button-secondary button-small button-full"
            onClick={() => navigate('/?status=NEEDS_ID')}
          >
            Filtrer « À identifier »
            <Icon name="arrow" size={15} />
          </button>
        </section>
      </aside>
    </div>
  )
}
