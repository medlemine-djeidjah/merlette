import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createCategory, getCategories } from '../api/categories'
import { createSpecies } from '../api/species'
import { getObservations } from '../api/observations'
import { errorMessage, extractFieldErrors } from '../api/client'
import { features } from '../config/features'
import { useToast } from '../context/toast'
import { slugify } from '../utils/format'
import { validateCategory, validateSpecies } from '../utils/validation'
import type { FieldErrors } from '../utils/validation'
import SpeciesSearch from '../components/identification/SpeciesSearch'
import { ComingSoon, ErrorState, Loading } from '../components/common/Feedback'
import Icon from '../components/common/Icon'
import StatusBadge from '../components/observations/StatusBadge'

export default function AdminPage() {
  const [tab, setTab] = useState<'reference' | 'moderation'>('reference')
  const toast = useToast()
  const cache = useQueryClient()

  const [catName, setCatName] = useState('')
  const [catSlug, setCatSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [catErrors, setCatErrors] = useState<FieldErrors>({})
  const [catFormError, setCatFormError] = useState('')

  const [spCommon, setSpCommon] = useState('')
  const [spScientific, setSpScientific] = useState('')
  const [spCategoryId, setSpCategoryId] = useState('')
  const [spErrors, setSpErrors] = useState<FieldErrors>({})
  const [spFormError, setSpFormError] = useState('')

  const categories = useQuery({ queryKey: ['categories'], queryFn: getCategories })
  const recent = useQuery({
    queryKey: ['moderation-observations'],
    queryFn: () => getObservations({ limit: 15 }),
    enabled: tab === 'moderation' && features.management,
  })

  const categoryMutation = useMutation({
    mutationFn: createCategory,
    onSuccess: async category => {
      setCatName('')
      setCatSlug('')
      setSlugTouched(false)
      setCatErrors({})
      setCatFormError('')
      toast.show(`Catégorie « ${category.name} » ajoutée !`, 'success')
      await cache.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: err => {
      const f = extractFieldErrors(err)
      if (Object.keys(f).length) setCatErrors(f)
      setCatFormError(errorMessage(err))
    },
  })

  const speciesMutation = useMutation({
    mutationFn: createSpecies,
    onSuccess: async species => {
      setSpCommon('')
      setSpScientific('')
      setSpCategoryId('')
      setSpErrors({})
      setSpFormError('')
      toast.show(`Espèce « ${species.commonName} » ajoutée !`, 'success')
      await cache.invalidateQueries({ queryKey: ['species'] })
    },
    onError: err => {
      const f = extractFieldErrors(err)
      if (Object.keys(f).length) setSpErrors(f)
      setSpFormError(errorMessage(err))
    },
  })

  function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCatFormError('')
    const errs = validateCategory(catName, catSlug)
    if (Object.keys(errs).length) {
      setCatErrors(errs)
      return
    }
    setCatErrors({})
    categoryMutation.mutate({ name: catName.trim(), slug: catSlug.trim() })
  }

  function addSpecies(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSpFormError('')
    const errs = validateSpecies(spCommon, spScientific, spCategoryId)
    if (Object.keys(errs).length) {
      setSpErrors(errs)
      return
    }
    setSpErrors({})
    speciesMutation.mutate({
      commonName: spCommon.trim(),
      scientificName: spScientific.trim(),
      categoryId: Number(spCategoryId),
    })
  }

  return (
    <>
      <header className="page-heading">
        <span className="eyebrow">Administration</span>
        <h1>Gestion de la communauté</h1>
        <p>Enrichissez le référentiel des espèces et modérez les observations publiées.</p>
      </header>

      <div className="segmented-control" style={{ marginBottom: 24 }}>
        <button type="button" className={tab === 'reference' ? 'active' : ''} onClick={() => setTab('reference')} aria-pressed={tab === 'reference'}>
          Référentiel
        </button>
        <button type="button" className={tab === 'moderation' ? 'active' : ''} onClick={() => setTab('moderation')} aria-pressed={tab === 'moderation'}>
          Modération
        </button>
      </div>

      {categories.isError && <ErrorState error={categories.error} retry={() => categories.refetch()} />}

      {tab === 'reference' ? (
        <>
          <div className="admin-grid">
            <section className="panel">
              <h2>Nouvelle catégorie</h2>
              <form className="form-stack" onSubmit={addCategory} noValidate>
                {catFormError && (
                  <div role="alert" className="feedback feedback-error">
                    <Icon name="info" size={16} />
                    <p>{catFormError}</p>
                  </div>
                )}
                <label className={`field ${catErrors.name ? 'field-invalid' : ''}`}>
                  <span>Nom *</span>
                  <input
                    value={catName}
                    onChange={e => {
                      const next = e.target.value
                      setCatName(next)
                      if (!slugTouched) setCatSlug(slugify(next))
                      setCatErrors(prev => { const n = { ...prev }; delete n.name; return n })
                    }}
                    maxLength={50}
                    placeholder="Ex. Lichens"
                    disabled={!features.administration}
                  />
                  {catErrors.name && <span className="field-error" role="alert">{catErrors.name}</span>}
                </label>

                <label className={`field ${catErrors.slug ? 'field-invalid' : ''}`}>
                  <span>Identifiant (slug) *</span>
                  <input
                    value={catSlug}
                    onChange={e => {
                      setSlugTouched(true)
                      setCatSlug(e.target.value)
                      setCatErrors(prev => { const n = { ...prev }; delete n.slug; return n })
                    }}
                    maxLength={50}
                    placeholder="Ex. lichens"
                    disabled={!features.administration}
                  />
                  {catErrors.slug ? (
                    <span className="field-error" role="alert">{catErrors.slug}</span>
                  ) : (
                    <small>Généré automatiquement ; minuscules sans accents et tirets.</small>
                  )}
                </label>

                <button type="submit" className="button" disabled={!features.administration || categoryMutation.isPending}>
                  {categoryMutation.isPending ? 'Ajout…' : 'Ajouter la catégorie'}
                  <Icon name="plus" size={16} />
                </button>
              </form>
            </section>

            <section className="panel">
              <h2>Nouvelle espèce</h2>
              <form className="form-stack" onSubmit={addSpecies} noValidate>
                {spFormError && (
                  <div role="alert" className="feedback feedback-error">
                    <Icon name="info" size={16} />
                    <p>{spFormError}</p>
                  </div>
                )}
                <label className={`field ${spErrors.commonName ? 'field-invalid' : ''}`}>
                  <span>Nom commun *</span>
                  <input
                    value={spCommon}
                    onChange={e => { setSpCommon(e.target.value); setSpErrors(prev => { const n = { ...prev }; delete n.commonName; return n }) }}
                    maxLength={150}
                    placeholder="Ex. Sittelle torchepot"
                    disabled={!features.administration}
                  />
                  {spErrors.commonName && <span className="field-error" role="alert">{spErrors.commonName}</span>}
                </label>

                <label className={`field ${spErrors.scientificName ? 'field-invalid' : ''}`}>
                  <span>Nom scientifique *</span>
                  <input
                    value={spScientific}
                    onChange={e => { setSpScientific(e.target.value); setSpErrors(prev => { const n = { ...prev }; delete n.scientificName; return n }) }}
                    maxLength={150}
                    placeholder="Ex. Sitta europaea"
                    disabled={!features.administration}
                  />
                  {spErrors.scientificName && <span className="field-error" role="alert">{spErrors.scientificName}</span>}
                </label>

                <label className={`field ${spErrors.categoryId ? 'field-invalid' : ''}`}>
                  <span>Catégorie *</span>
                  <select
                    value={spCategoryId}
                    onChange={e => { setSpCategoryId(e.target.value); setSpErrors(prev => { const n = { ...prev }; delete n.categoryId; return n }) }}
                    disabled={!features.administration}
                  >
                    <option value="" disabled>Choisir une catégorie</option>
                    {categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {spErrors.categoryId && <span className="field-error" role="alert">{spErrors.categoryId}</span>}
                </label>

                <button type="submit" className="button" disabled={!features.administration || speciesMutation.isPending || !categories.data}>
                  {speciesMutation.isPending ? 'Ajout…' : 'Ajouter l’espèce'}
                  <Icon name="plus" size={16} />
                </button>
              </form>
            </section>
          </div>

          <section className="panel" style={{ marginTop: 24 }}>
            <h2 style={{ marginBottom: 14 }}>Catégories existantes{categories.data ? ` · ${categories.data.length}` : ''}</h2>
            {categories.isPending && <Loading />}
            <div className="table-wrap">
              <table>
                <thead><tr><th>Catégorie</th><th>Identifiant</th></tr></thead>
                <tbody>
                  {categories.data?.map(c => <tr key={c.id}><td>{c.name}</td><td className="muted">{c.slug}</td></tr>)}
                </tbody>
              </table>
            </div>
          </section>

          {features.identification && (
            <section className="panel" style={{ marginTop: 24 }}>
              <h2 style={{ marginBottom: 14 }}>Rechercher dans le référentiel</h2>
              <SpeciesSearch browse />
            </section>
          )}
        </>
      ) : !features.management ? (
        <ComingSoon title="Modération" icon="settings">L’espace de modération n’est pas activé.</ComingSoon>
      ) : (
        <section className="panel">
          <p className="section-subtitle" style={{ marginBottom: 16 }}>
            Dernières observations publiées. Ouvrez une fiche pour l’examiner ou la supprimer.
          </p>
          {recent.isPending && <Loading />}
          {recent.isError && <ErrorState error={recent.error} retry={() => recent.refetch()} />}
          {recent.data && (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Observation</th><th>Auteur</th><th>Statut</th><th>Action</th></tr></thead>
                <tbody>
                  {recent.data.data.map(o => (
                    <tr key={o.id}>
                      <td>{o.title || `Observation #${o.id}`}</td>
                      <td><Link className="inline-user-link" to={`/users/${o.author.id}`}>@{o.author.username}</Link></td>
                      <td><StatusBadge status={o.status} /></td>
                      <td><Link className="text-link" to={`/observations/${o.id}`}>Examiner</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  )
}
