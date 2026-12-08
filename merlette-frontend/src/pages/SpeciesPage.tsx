import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getCategories } from '../api/categories'
import { features } from '../config/features'
import SocialRail from '../components/layout/SocialRail'
import SpeciesSearch from '../components/identification/SpeciesSearch'
import { ComingSoon, ErrorState } from '../components/common/Feedback'

export default function SpeciesPage() {
  const [category, setCategory] = useState('')
  const categories = useQuery({ queryKey: ['categories'], queryFn: getCategories })

  return (
    <div className="social-shell">
      <SocialRail />
      <div className="social-main-wide">
        <header className="page-heading">
          <span className="eyebrow">Référentiel du vivant</span>
          <h1>Explorer les espèces</h1>
          <p>Oiseaux, plantes, insectes… Recherchez une espèce par son nom commun ou scientifique.</p>
        </header>

        <div className="panel form-stack">
          <div className="category-strip" role="group" aria-label="Filtrer par catégorie">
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

          {categories.isError && <ErrorState error={categories.error} retry={() => categories.refetch()} />}
          <SpeciesSearch category={category || undefined} disabled={!features.identification} browse />
        </div>

        {!features.identification && (
          <div style={{ marginTop: 20 }}>
            <ComingSoon title="Le répertoire prend forme">La recherche d’espèces sera bientôt disponible.</ComingSoon>
          </div>
        )}
      </div>
    </div>
  )
}
