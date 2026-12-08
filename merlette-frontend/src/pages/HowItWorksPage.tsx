import { Link } from 'react-router'
import SocialRail from '../components/layout/SocialRail'
import Icon from '../components/common/Icon'

export default function HowItWorksPage() {
  return (
    <div className="social-shell">
      <SocialRail />
      <div className="social-main-wide">
        <header className="page-heading">
          <span className="eyebrow">Guide de la communauté</span>
          <h1>Observer. Partager. Identifier.</h1>
          <p>Merlette réunit curieux et naturalistes autour d’un fil participatif simple et bienveillant.</p>
        </header>

        <div className="how-grid">
          <article className="panel how-step">
            <div className="eyebrow">01 / Observer</div>
            <Icon name="camera" size={28} />
            <h2>Capturez la rencontre</h2>
            <p>Publiez de 1 à 5 photos nettes avec la catégorie, la date, le lieu et vos indices.</p>
          </article>
          <article className="panel how-step">
            <div className="eyebrow">02 / Identifier</div>
            <Icon name="leaf" size={28} />
            <h2>Proposez et votez</h2>
            <p>Chaque membre peut proposer une espèce du référentiel ou voter sur les propositions existantes.</p>
          </article>
          <article className="panel how-step">
            <div className="eyebrow">03 / Comprendre</div>
            <Icon name="checkCircle" size={28} />
            <h2>Validez par consensus</h2>
            <p>Dès 3 votes concordants atteignant 2/3 des voix, l’observation passe automatiquement en « Identifiée ».</p>
          </article>
        </div>

        <section className="panel consensus-note" style={{ marginTop: 20 }}>
          <h2>Règle du consensus communautaire</h2>
          <p>
            Une identification est retenue lorsqu’une proposition rassemble au moins <strong>3 votes</strong> et au moins{' '}
            <strong>2/3 des votes exprimés</strong> sur l’observation. Si de nouveaux votes modifient cet équilibre, le statut s’actualise automatiquement.
          </p>
          <Link className="button" style={{ marginTop: 18 }} to="/observations/new">
            Partager une observation
            <Icon name="arrow" size={16} />
          </Link>
        </section>
      </div>
    </div>
  )
}
