import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getProposals, proposeSpecies, removeProposal, removeVote, vote } from '../../api/proposals'
import { features } from '../../config/features'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../context/toast'
import type { Observation, Species } from '../../types'
import { EmptyState, ErrorState } from '../common/Feedback'
import SpeciesSearch from './SpeciesSearch'
import Icon from '../common/Icon'

export default function ProposalList({ observation }: { observation: Observation }) {
  const { user } = useAuth()
  const toast = useToast()
  const location = useLocation()
  const cache = useQueryClient()
  const [searching, setSearching] = useState(false)

  const query = useQuery({
    queryKey: ['proposals', observation.id],
    queryFn: () => getProposals(observation.id),
    enabled: features.identification,
  })

  const action = useMutation({
    mutationFn: async ({ kind, id }: { kind: 'vote' | 'removeVote' | 'removeProposal' | 'propose'; id: number }) => {
      if (kind === 'vote') return vote(observation.id, id)
      if (kind === 'removeVote') return removeVote(observation.id)
      if (kind === 'removeProposal') return removeProposal(id)
      return proposeSpecies(observation.id, id)
    },
    onSuccess: async (_, vars) => {
      setSearching(false)
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['proposals', observation.id] }),
        cache.invalidateQueries({ queryKey: ['observation', String(observation.id)] }),
        cache.invalidateQueries({ queryKey: ['observations'] }),
        cache.invalidateQueries({ queryKey: ['notification-count'] }),
      ])
      const messages = {
        propose: 'Proposition ajoutée et votée !',
        vote: 'Votre vote a été enregistré.',
        removeVote: 'Votre vote a été retiré.',
        removeProposal: 'Proposition retirée.',
      }
      toast.show(messages[vars.kind], 'success')
    },
  })

  function select(species: Species) {
    action.mutate({ kind: 'propose', id: species.id })
  }

  if (!features.identification) {
    return (
      <section className="panel detail-section">
        <h2>Identification</h2>
        <p className="section-subtitle">Les propositions d’espèces ne sont pas activées.</p>
      </section>
    )
  }

  const topVotes = query.data?.proposals.reduce((max, p) => Math.max(max, p.votes), 0) || 0
  const remaining = Math.max(0, 3 - topVotes)

  return (
    <section className="panel detail-section">
      <div className="section-heading">
        <div>
          <h2>Propositions d’identification</h2>
          {query.data && (
            <p className="section-subtitle">
              {query.data.totalVotes} vote{query.data.totalVotes > 1 ? 's' : ''} · {query.data.proposals.length} proposition{query.data.proposals.length > 1 ? 's' : ''}
              {!query.data.consensus.reached && remaining > 0 && ` · Encore ${remaining} vote${remaining > 1 ? 's' : ''} requis pour un consensus`}
            </p>
          )}
        </div>
        {query.data?.consensus.reached && (
          <span className="status-badge identified">
            <Icon name="check" size={13} />Consensus atteint
          </span>
        )}
      </div>

      {query.isLoading && <p role="status" className="section-subtitle">Chargement des propositions…</p>}
      {query.isError && <ErrorState error={query.error} retry={() => query.refetch()} />}
      {action.isError && <ErrorState error={action.error} />}

      {query.data && (
        <>
          {!query.data.proposals.length && (
            <EmptyState title="Aucune proposition pour le moment">
              Vous reconnaissez cette espèce ? Soyez le premier à proposer un nom.
            </EmptyState>
          )}

          <div className="proposal-list">
            {query.data.proposals.map(proposal => {
              const selected = !!user && proposal.voters.some(voter => voter.id === user.id)
              const isWinner = query.data.consensus.reached && query.data.consensus.proposalId === proposal.id
              const percent = Math.max(0, Math.min(100, proposal.percent))

              return (
                <article key={proposal.id} className={`proposal-card ${selected ? 'selected' : ''} ${isWinner ? 'winner' : ''}`}>
                  <div className="proposal-top">
                    <div>
                      <div className="proposal-name-row">
                        <h3>{proposal.species.commonName}</h3>
                        {isWinner && <span className="pill pill-green">Retenue</span>}
                      </div>
                      <p className="species-latin">{proposal.species.scientificName}</p>
                      <span className="field-help">
                        Proposée par{' '}
                        <Link className="inline-user-link" to={`/users/${proposal.proposedBy.id}`}>
                          @{proposal.proposedBy.username}
                        </Link>
                      </span>
                    </div>
                    {user && (
                      <button
                        type="button"
                        className={`button button-small ${selected ? '' : 'button-secondary'}`}
                        disabled={action.isPending}
                        onClick={() => action.mutate({ kind: selected ? 'removeVote' : 'vote', id: proposal.id })}
                      >
                        {selected ? (
                          <><Icon name="check" size={14} />Voté</>
                        ) : (
                          'Voter'
                        )}
                      </button>
                    )}
                  </div>

                  <div
                    className="vote-bar"
                    role="meter"
                    aria-label={`Votes pour ${proposal.species.commonName}`}
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <span style={{ width: `${percent}%` }} />
                  </div>

                  <div className="vote-meta">
                    <span>{proposal.votes} vote{proposal.votes > 1 ? 's' : ''} · {percent.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %</span>
                    {selected && <span className="vote-yours">Votre choix</span>}
                  </div>

                  {proposal.voters.length > 0 && (
                    <details className="voters-details">
                      <summary>Voir les votants ({proposal.voters.length})</summary>
                      <div className="voters-list">
                        {proposal.voters.map(v => (
                          <Link key={v.id} to={`/users/${v.id}`} className="voter-chip">
                            @{v.username}
                          </Link>
                        ))}
                      </div>
                    </details>
                  )}

                  {user?.id === proposal.proposedBy.id && !proposal.voters.some(v => v.id !== user.id) && (
                    <button
                      type="button"
                      className="text-link danger-link"
                      style={{ marginTop: 10 }}
                      disabled={action.isPending}
                      onClick={() => action.mutate({ kind: 'removeProposal', id: proposal.id })}
                    >
                      Retirer ma proposition
                    </button>
                  )}
                </article>
              )
            })}
          </div>
        </>
      )}

      {user ? (
        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            className="button button-secondary button-full"
            aria-expanded={searching}
            onClick={() => setSearching(!searching)}
          >
            <Icon name={searching ? 'close' : 'plus'} size={16} />
            {searching ? 'Fermer la recherche' : 'Proposer une espèce'}
          </button>
          {searching && <SpeciesSearch category={observation.category.slug} onSelect={select} disabled={action.isPending} />}
        </div>
      ) : (
        <div className="soft-note" style={{ marginTop: 16 }}>
          <Link className="text-link" to="/login" state={{ from: location.pathname }}>Connectez-vous</Link> pour proposer une espèce ou voter.
        </div>
      )}
    </section>
  )
}
