import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { getSpeciesInfo, getSpeciesObservations } from '../../api/species'
import type { SpeciesCard } from '../../api/species'
import Icon from '../common/Icon'

const IUCN_LABELS: Record<string, { label: string; tone: string }> = {
  CR: { label: 'En danger critique (CR)', tone: 'danger' },
  EN: { label: 'En danger (EN)', tone: 'danger' },
  VU: { label: 'Vulnérable (VU)', tone: 'warn' },
  NT: { label: 'Quasi menacée (NT)', tone: 'warn' },
  LC: { label: 'Préoccupation mineure (LC)', tone: 'ok' },
}

export default function SpeciesDetailModal({
  species,
  onClose,
}: {
  species: SpeciesCard
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])

  const query = useQuery({
    queryKey: ['species-info', species.scientificName],
    queryFn: () => getSpeciesInfo(species.scientificName, species.commonName, species.categorySlug),
    staleTime: 1000 * 60 * 30,
  })

  const observations = useQuery({
    queryKey: ['species-observations', species.scientificName],
    queryFn: () => getSpeciesObservations(species.scientificName),
    staleTime: 0,
  })

  const data = query.data
  const photo = data?.photoUrl || species.photoUrl
  const statusKey = (data?.conservationStatus || species.conservationStatus || '').toUpperCase()
  const iucn = IUCN_LABELS[statusKey]
  const obsCount = data?.observationsCount ?? species.observationsCount
  const wikiUrl = data?.wikipediaUrl || species.wikipediaUrl

  return (
    <dialog
      ref={dialog}
      className="modal-dialog modal-wide"
      onClick={e => { if (e.target === dialog.current) onClose() }}
      onCancel={onClose}
      aria-labelledby="species-detail-title"
    >
      <div className="modal-header">
        <div>
          <h2 id="species-detail-title">{data?.commonName || species.commonName}</h2>
          <p className="species-latin">{species.scientificName}</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Fermer">
          <Icon name="close" />
        </button>
      </div>

      <div className="modal-body">
        {photo && (
          <figure className="species-modal-photo">
            <img src={photo} alt={species.commonName} />
            {(data?.photoAttribution || species.photoAttribution) && (
              <figcaption>{data?.photoAttribution || species.photoAttribution}</figcaption>
            )}
          </figure>
        )}

        <div className="meta-chips">
          <span className="pill">{data?.categoryName || species.categoryName}</span>
          {iucn && <span className={`iucn-badge iucn-${iucn.tone}`}>{iucn.label}</span>}
          {obsCount != null && obsCount > 0 && (
            <span className="meta-chip">
              <Icon name="eye" size={14} />
              {obsCount.toLocaleString('fr-FR')} obs. iNaturalist
            </span>
          )}
        </div>

        {data?.taxonomy && data.taxonomy.length > 0 && (
          <div className="taxonomy-trail" aria-label="Taxonomie">
            {data.taxonomy.map((step, i) => (
              <span key={`${step}-${i}`}>
                {i > 0 && <span className="tax-sep">›</span>}
                {step}
              </span>
            ))}
          </div>
        )}

        {query.isPending ? (
          <p className="field-help" role="status">Chargement de la fiche Wikipédia…</p>
        ) : data?.summary ? (
          <p className="species-summary">{data.summary}</p>
        ) : (
          <p className="field-help">Aucun résumé encyclopédique disponible pour cette espèce.</p>
        )}
      </div>

      <div className="modal-footer">
        {wikiUrl && (
          <a href={wikiUrl} target="_blank" rel="noreferrer" className="button button-secondary button-small">
            Wikipédia ↗
          </a>
        )}
        {observations.isPending ? (
          <span className="field-help" role="status">Recherche d’observations Merlette…</span>
        ) : observations.isError ? (
          <button type="button" className="button button-secondary button-small" onClick={() => observations.refetch()}>
            Réessayer la recherche d’observations
          </button>
        ) : observations.data.latestObservationId != null ? (
          <Link
            to={`/observations/${observations.data.latestObservationId}`}
            className="button button-small"
            onClick={onClose}
            title={observations.data.count > 1 ? 'Voir la dernière observation identifiée de cette espèce' : undefined}
          >
            {observations.data.count > 1 ? 'Voir la dernière observation' : 'Voir l’observation'}
            <Icon name="arrow" size={14} />
          </Link>
        ) : (
          <span className="field-help">Aucune observation identifiée de cette espèce sur Merlette.</span>
        )}
      </div>
    </dialog>
  )
}
