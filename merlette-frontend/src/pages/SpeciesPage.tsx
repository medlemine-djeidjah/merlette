import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getCategories } from '../api/categories'
import { exploreSpecies } from '../api/species'
import type { SpeciesCard } from '../api/species'
import { features } from '../config/features'
import SocialRail from '../components/layout/SocialRail'
import SpeciesDetailModal from '../components/species/SpeciesDetailModal'
import Icon from '../components/common/Icon'
import { ComingSoon, EmptyState, ErrorState, Loading } from '../components/common/Feedback'

export default function SpeciesPage() {
  const [category, setCategory] = useState('')
  const [input, setInput] = useState('')
  const [debounced, setDebounced] = useState('')
  const [selected, setSelected] = useState<SpeciesCard | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(input.trim()), 300)
    return () => clearTimeout(t)
  }, [input])

  const categories = useQuery({ queryKey: ['categories'], queryFn: getCategories })
  const species = useQuery({
    queryKey: ['species-explore', debounced, category],
    queryFn: () => exploreSpecies(debounced.length >= 2 ? debounced : undefined, category || undefined, 24),
    enabled: features.identification,
    staleTime: 1000 * 60 * 5,
  })

  return (
    <div className="social-shell">
      <SocialRail />

      <div className="social-main-wide">
        <header className="page-heading">
          <h1>Espèces</h1>
        </header>

        {!features.identification ? (
          <ComingSoon title="Espèces">Référentiel indisponible.</ComingSoon>
        ) : (
          <>
            <div className="species-toolbar">
              <div className="species-search-box">
                <Icon name="search" size={18} />
                <input
                  type="search"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder="Rechercher (+1M d’espèces : Mésange, Renard, Orchidée…)"
                  aria-label="Rechercher une espèce"
                />
                {input && (
                  <button type="button" className="icon-button" aria-label="Effacer" onClick={() => setInput('')}>
                    <Icon name="close" size={16} />
                  </button>
                )}
              </div>

              <div className="category-strip" role="group" aria-label="Catégories">
                <button
                  type="button"
                  className={`filter-pill ${!category ? 'active' : ''}`}
                  aria-pressed={!category}
                  onClick={() => setCategory('')}
                >
                  Toutes
                </button>
                {categories.data?.map(c => (
                  <button
                    type="button"
                    key={c.id}
                    className={`filter-pill ${category === c.slug ? 'active' : ''}`}
                    aria-pressed={category === c.slug}
                    onClick={() => setCategory(c.slug)}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            {species.isPending && <Loading cards />}
            {species.isError && <ErrorState error={species.error} retry={() => species.refetch()} />}

            {species.data && (
              species.data.length ? (
                <div className="species-grid">
                  {species.data.map(item => (
                    <button
                      type="button"
                      key={`${item.scientificName}-${item.externalId ?? item.localId}`}
                      className="species-card"
                      onClick={() => setSelected(item)}
                    >
                      <div className="species-card-photo">
                        {item.photoUrl ? (
                          <img src={item.photoUrl} alt={item.commonName} loading="lazy" />
                        ) : (
                          <span className="species-card-placeholder">
                            <Icon name="leaf" size={28} />
                          </span>
                        )}
                        <span className="post-category-chip">{item.categoryName}</span>
                        {item.conservationStatus && ['CR', 'EN', 'VU'].includes(item.conservationStatus) && (
                          <span className="species-status-tag">{item.conservationStatus}</span>
                        )}
                      </div>
                      <div className="species-card-body">
                        <strong>{item.commonName}</strong>
                        <em className="species-latin">{item.scientificName}</em>
                        {item.observationsCount != null && item.observationsCount > 0 && (
                          <span className="species-card-meta">
                            {item.observationsCount.toLocaleString('fr-FR')} obs. iNaturalist
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState title="Aucune espèce trouvée" icon="search">
                  Essayez un autre nom commun ou scientifique.
                </EmptyState>
              )
            )}

            {selected && <SpeciesDetailModal species={selected} onClose={() => setSelected(null)} />}
          </>
        )}
      </div>
    </div>
  )
}
