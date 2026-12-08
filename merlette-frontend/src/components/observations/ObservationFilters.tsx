import { useQuery } from '@tanstack/react-query'
import { getCategories } from '../../api/categories'
import { ErrorState } from '../common/Feedback'

interface Props {
  category: string
  status: string
  sort: string
  onChange: (key: string, value: string) => void
}

export default function ObservationFilters({ category, status, sort, onChange }: Props) {
  const categories = useQuery({ queryKey: ['categories'], queryFn: getCategories })

  return (
    <div className="feed-filters">
      {categories.isError && <ErrorState error={categories.error} retry={() => categories.refetch()} />}

      <div className="category-strip" role="group" aria-label="Filtrer par catégorie">
        <button
          type="button"
          className={`filter-pill ${!category ? 'active' : ''}`}
          aria-pressed={!category}
          onClick={() => onChange('category', '')}
        >
          Toutes
        </button>
        {categories.data?.map(c => (
          <button
            type="button"
            key={c.id}
            className={`filter-pill ${category === c.slug ? 'active' : ''}`}
            aria-pressed={category === c.slug}
            onClick={() => onChange('category', c.slug)}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="filter-subrow">
        <div className="segmented-control" role="group" aria-label="Filtrer par statut">
          {[
            ['', 'Tout'],
            ['NEEDS_ID', 'À identifier'],
            ['IDENTIFIED', 'Identifiées'],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value || 'all'}
              className={status === value ? 'active' : ''}
              aria-pressed={status === value}
              onClick={() => onChange('status', value)}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="sort-picker">
          <span className="sr-only">Trier les observations</span>
          <select className="select-clean" value={sort} onChange={e => onChange('sort', e.target.value)}>
            <option value="recent">Plus récentes</option>
            <option value="oldest">Plus anciennes</option>
          </select>
        </label>
      </div>
    </div>
  )
}
