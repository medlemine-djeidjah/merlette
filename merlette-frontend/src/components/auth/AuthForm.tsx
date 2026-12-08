import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { login, register } from '../../api/auth'
import { errorMessage, extractFieldErrors } from '../../api/client'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../context/toast'
import {
  passwordStrength,
  validateEmail,
  validatePassword,
  validateUsername,
} from '../../utils/validation'
import type { FieldErrors } from '../../utils/validation'
import BrandLogo from '../common/BrandLogo'
import Icon from '../common/Icon'
import Botanical from '../common/Botanical'

export default function AuthForm({ registration = false }: { registration?: boolean }) {
  const { user, loading, accept, sessionError } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [pending, setPending] = useState(false)
  const [visible, setVisible] = useState(false)

  const from = location.state?.from
  const destination = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/'
  const strength = registration ? passwordStrength(password) : { score: 0 as const, label: '' }

  function clearField(name: string) {
    setErrors(prev => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  function validateAll(): FieldErrors {
    const next: FieldErrors = {}
    if (registration) {
      const u = validateUsername(username)
      if (u) next.username = u
    }
    const e = validateEmail(email)
    if (e) next.email = e
    const p = validatePassword(password, registration)
    if (p) next.password = p
    if (registration && confirmPassword !== password) {
      next.confirmPassword = 'Les deux mots de passe ne correspondent pas.'
    }
    return next
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    const nextErrors = validateAll()
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setErrors({})
    setPending(true)
    try {
      const input = { email: email.trim(), password }
      const session = registration
        ? await register({ ...input, username: username.trim() })
        : await login(input)
      accept(session)
      toast.show(registration ? `Bienvenue sur Merlette, ${session.user.username} !` : `Content de vous revoir, ${session.user.username} !`, 'success')
      navigate(destination, { replace: true })
    } catch (err) {
      const fieldErrs = extractFieldErrors(err)
      if (Object.keys(fieldErrs).length) setErrors(fieldErrs)
      setFormError(errorMessage(err))
    } finally {
      setPending(false)
    }
  }

  if (user && !loading) return <Navigate to={destination} replace />

  return (
    <section className="auth-layout">
      <aside className="auth-story">
        <div className="auth-brand-row">
          <BrandLogo size={38} />
          <span className="eyebrow">Communauté Merlette</span>
        </div>
        <h2>
          Le vivant se reconnaît<br />
          <em>mieux ensemble.</em>
        </h2>
        <p>
          Partagez vos rencontres naturalistes, proposez des espèces et apprenez au fil des votes de la communauté.
        </p>
        <Botanical className="auth-art" />
        <span className="auth-caption">Observer · Proposer · Comprendre</span>
      </aside>

      <div className="auth-form-panel">
        <span className="eyebrow">{registration ? 'Nouveau membre' : 'Bon retour'}</span>
        <h1>{registration ? 'Rejoindre Merlette.' : 'Connexion.'}</h1>
        <p>
          {registration
            ? 'Créez votre compte pour publier vos observations et voter sur les identifications.'
            : 'Retrouvez votre fil, vos discussions et vos notifications.'}
        </p>

        {(formError || sessionError) && (
          <div id="auth-error" role="alert" className="feedback feedback-error">
            <Icon name="info" size={18} />
            <p>{formError || sessionError}</p>
          </div>
        )}

        <form onSubmit={submit} noValidate aria-describedby={formError || sessionError ? 'auth-error' : undefined}>
          {registration && (
            <label className={`field ${errors.username ? 'field-invalid' : ''}`}>
              <span>Nom d’utilisateur *</span>
              <input
                name="username"
                value={username}
                onChange={e => { setUsername(e.target.value); clearField('username') }}
                onBlur={() => {
                  const err = validateUsername(username)
                  if (err) setErrors(prev => ({ ...prev, username: err }))
                }}
                placeholder="Ex. lea_martin"
                maxLength={30}
                autoComplete="username"
                aria-invalid={Boolean(errors.username)}
              />
              {errors.username ? (
                <span className="field-error" role="alert">{errors.username}</span>
              ) : (
                <small>3 à 30 caractères : lettres sans accents, chiffres ou « _ ».</small>
              )}
            </label>
          )}

          <label className={`field ${errors.email ? 'field-invalid' : ''}`}>
            <span>Adresse e-mail *</span>
            <input
              name="email"
              type="email"
              value={email}
              onChange={e => { setEmail(e.target.value); clearField('email') }}
              onBlur={() => {
                if (email) {
                  const err = validateEmail(email)
                  if (err) setErrors(prev => ({ ...prev, email: err }))
                }
              }}
              placeholder="vous@exemple.fr"
              maxLength={255}
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
            />
            {errors.email && <span className="field-error" role="alert">{errors.email}</span>}
          </label>

          <label className={`field ${errors.password ? 'field-invalid' : ''}`}>
            <span>Mot de passe *</span>
            <div className="password-input">
              <input
                name="password"
                type={visible ? 'text' : 'password'}
                value={password}
                onChange={e => { setPassword(e.target.value); clearField('password') }}
                placeholder={registration ? 'Au moins 8 caractères' : 'Votre mot de passe'}
                maxLength={72}
                autoComplete={registration ? 'new-password' : 'current-password'}
                aria-invalid={Boolean(errors.password)}
              />
              <button
                type="button"
                aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </div>
            {registration && password.length > 0 && (
              <div className={`strength-bar strength-${strength.score}`}>
                <div className="strength-segments">
                  <span />
                  <span />
                  <span />
                </div>
                <small>Robustesse : <strong>{strength.label}</strong></small>
              </div>
            )}
            {errors.password ? (
              <span className="field-error" role="alert">{errors.password}</span>
            ) : registration ? (
              <small>8 caractères minimum (72 max).</small>
            ) : null}
          </label>

          {registration && (
            <label className={`field ${errors.confirmPassword ? 'field-invalid' : ''}`}>
              <span>Confirmer le mot de passe *</span>
              <input
                name="confirmPassword"
                type={visible ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => { setConfirmPassword(e.target.value); clearField('confirmPassword') }}
                onBlur={() => {
                  if (confirmPassword && confirmPassword !== password) {
                    setErrors(prev => ({ ...prev, confirmPassword: 'Les deux mots de passe ne correspondent pas.' }))
                  }
                }}
                placeholder="Saisissez à nouveau votre mot de passe"
                maxLength={72}
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
              />
              {errors.confirmPassword && <span className="field-error" role="alert">{errors.confirmPassword}</span>}
            </label>
          )}

          <button type="submit" className="button button-full" disabled={pending || loading}>
            {pending ? 'Un instant…' : registration ? 'Créer mon compte' : 'Se connecter'}
            {!pending && <Icon name="arrow" size={16} />}
          </button>
        </form>

        <div className="auth-switch">
          {registration ? 'Déjà inscrit ?' : 'Nouveau sur Merlette ?'}
          <Link to={registration ? '/login' : '/register'} state={location.state}>
            {registration ? 'Se connecter' : 'Créer un compte'}
          </Link>
        </div>
      </div>
    </section>
  )
}
