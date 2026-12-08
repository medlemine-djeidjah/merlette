import { Link, useNavigate } from 'react-router'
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
            <h3>Explorer le référentiel</h3>
          </div>
          <SpeciesSearch browse />
        </section>

        <section className="aside-card aside-highlight">
          <div className="aside-card-head">
            <Icon name="sparkles" size={16} />
            <h3>Besoin d’un œil attentif</h3>
          </div>
          <p className="aside-text">
            {needsId.data
              ? `${needsId.data.pagination.total} observation${needsId.data.pagination.total > 1 ? 's attendent' : ' attend'} encore une identification communautaire.`
              : 'Aidez la communauté à nommer les espèces récemment observées.'}
          </p>
          <p className="aside-rule">
            Une espèce est validée automatiquement dès <strong>3 votes concordants</strong> atteignant au moins <strong>2/3 des voix</strong>.
          </p>
          <button
            type="button"
            className="button button-secondary button-small button-full"
            onClick={() => navigate('/?status=NEEDS_ID')}
          >
            Voir les observations à identifier
            <Icon name="arrow" size={15} />
          </button>
        </section>

        <div className="aside-links">
          <Link to="/comment-ca-marche">Comment ça marche</Link>
          <span>·</span>
          <Link to="/especes">Espèces</Link>
          <span>·</span>
          <Link to="/observations/new">Publier</Link>
        </div>
      </aside>
    </div>
  )
}
