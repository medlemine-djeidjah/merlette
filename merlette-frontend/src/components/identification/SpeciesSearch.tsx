import { useEffect, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ensureSpecies, exploreSpecies } from '../../api/species'
import type { SpeciesCard } from '../../api/species'
import type { Species } from '../../types'
import { ErrorState } from '../common/Feedback'
import SpeciesDetailModal from '../species/SpeciesDetailModal'
import Icon from '../common/Icon'

export default function SpeciesSearch({
  category,
  onSelect,
  disabled = false,
  browse = false,
}: {
  category?: string
  onSelect?: (species: Species) => void
  disabled?: boolean
  browse?: boolean
}) {
  const [value, setValue] = useState('')
  const [search, setSearch] = useState('')
  const [active, setActive] = useState(-1)
  const [closed, setClosed] = useState(false)
  const [importing, setImporting] = useState(false)
  const [inspecting, setInspecting] = useState<SpeciesCard | null>(null)
  const listId = useId()

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(value.trim()), 300)
    return () => clearTimeout(timeout)
  }, [value])

  const query = useQuery({
    queryKey: ['species-search', search, category],
    queryFn: () => exploreSpecies(search, category, 10),
    enabled: search.length >= 2 && value.trim().length >= 2 && !disabled && !closed,
    staleTime: 1000 * 60 * 5,
  })

  const results = search === value.trim() && !closed ? query.data || [] : []
  const expanded = !disabled && !query.isFetching && results.length > 0

  async function choose(item: SpeciesCard) {
    if (browse && !onSelect) {
      setInspecting(item)
      return
    }
    if (!onSelect) return

    setValue(item.commonName)
    setClosed(true)
    setActive(-1)

    if (item.localId != null) {
      onSelect({
        id: item.localId,
        commonName: item.commonName,
        scientificName: item.scientificName,
      })
      return
    }

    setImporting(true)
    try {
      const saved = await ensureSpecies({
        commonName: item.commonName,
        scientificName: item.scientificName,
        categorySlug: item.categorySlug,
      })
      onSelect(saved)
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="species-search">
      <label className="field">
        {!browse && <span>Espèce</span>}
        <input
          type="search"
          value={value}
          onChange={e => { setValue(e.target.value); setActive(-1); setClosed(false) }}
          onFocus={() => setClosed(false)}
          placeholder="Ex. Mésange bleue, Vulpes…"
          maxLength={150}
          disabled={disabled || importing}
          autoComplete="off"
          role={onSelect ? 'combobox' : undefined}
          aria-autocomplete={onSelect ? 'list' : undefined}
          aria-expanded={onSelect ? expanded : undefined}
          aria-controls={onSelect && expanded ? listId : undefined}
          aria-activedescendant={onSelect && expanded && active >= 0 && active < results.length ? `${listId}-${active}` : undefined}
          onKeyDown={e => {
            if (!onSelect) return
            if (e.key === 'Escape') { setClosed(true); setActive(-1) }
            if (!expanded) return
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((active + 1) % results.length) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((active <= 0 ? results.length : active) - 1) }
            if (e.key === 'Enter' && active >= 0 && active < results.length) { e.preventDefault(); void choose(results[active]) }
          }}
        />
      </label>

      {importing && <p className="field-help" role="status">Ajout de l’espèce…</p>}

      {value.trim().length >= 2 && !disabled && !closed && (
        <>
          {(query.isFetching || search !== value.trim()) && <p className="field-help" role="status">Recherche…</p>}
          {query.isError && <ErrorState error={query.error} retry={() => query.refetch()} />}
          {query.data && search === value.trim() && !query.isFetching && (
            query.data.length ? (
              <div className="species-results" id={listId} role={onSelect ? 'listbox' : undefined}>
                {query.data.map((item, index) => (
                  <button
                    type="button"
                    key={`${item.scientificName}-${index}`}
                    className="species-result"
                    style={active === index ? { background: 'var(--light)' } : undefined}
                    role={onSelect ? 'option' : undefined}
                    aria-selected={onSelect ? active === index : undefined}
                    id={`${listId}-${index}`}
                    disabled={disabled || importing}
                    onClick={() => void choose(item)}
                  >
                    <div className="species-result-left">
                      {item.photoUrl ? (
                        <img className="species-result-thumb" src={item.photoUrl} alt="" />
                      ) : (
                        <span className="species-result-thumb species-result-thumb-empty">
                          <Icon name="leaf" size={14} />
                        </span>
                      )}
                      <span>
                        {item.commonName}
                        <small>{item.scientificName}</small>
                      </span>
                    </div>
                    <Icon name={onSelect ? 'plus' : 'arrow'} size={15} />
                  </button>
                ))}
              </div>
            ) : (
              <p className="field-help">Aucun résultat.</p>
            )
          )}
        </>
      )}

      {inspecting && <SpeciesDetailModal species={inspecting} onClose={() => setInspecting(null)} />}
    </div>
  )
}
