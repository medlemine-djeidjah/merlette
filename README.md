<p align="center">
  <img src="merlette-frontend/public/brand/icon-256.png" alt="Merlette logo" width="110" />
</p>

<h1 align="center">Merlette</h1>

<p align="center">
  <strong>Le vivant se reconnaît ensemble.</strong><br />
  Plateforme communautaire de science participative pour publier, discuter et identifier des observations naturalistes par consensus.
</p>

<p align="center">
  <a href="https://github.com/medlemine-djeidjah/merlette/actions/workflows/ci-cd.yml">
    <img src="https://github.com/medlemine-djeidjah/merlette/actions/workflows/ci-cd.yml/badge.svg" alt="CI/CD" />
  </a>
  <img src="https://img.shields.io/badge/Java-21-34583d" alt="Java 21" />
  <img src="https://img.shields.io/badge/Spring_Boot-4.1-34583d" alt="Spring Boot 4.1" />
  <img src="https://img.shields.io/badge/React-19-263c30" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-6-263c30" alt="TypeScript" />
  <img src="https://img.shields.io/badge/PostgreSQL-17-34583d" alt="PostgreSQL 17" />
  <img src="https://img.shields.io/badge/Docker-Compose-263c30" alt="Docker Compose" />
</p>

---

## Déploiement en production

L'application est déployée en continu sur un VPS OVH via Docker Compose et GitHub Actions :

| Service | URL |
|---|---|
| **Application Web** | https://vps-60d895f0.vps.ovh.net |
| **Documentation API (Swagger UI)** | https://vps-60d895f0.vps.ovh.net/docs |
| **Santé de l'API** | https://vps-60d895f0.vps.ovh.net/api/health |

La pipeline exécute `bash scripts/deploy.sh` après les tests backend, frontend et seed.
Le script applique `docker-compose.yml` et `docker-compose.https.yml` : Caddy expose les ports
TCP 80/443, redirige HTTP vers HTTPS et renouvelle les certificats. Nginx et le backend restent
sur le réseau Docker. Le nom public est configurable avec `SITE_ADDRESS` dans `.env` ; par
défaut il s’agit du nom OVH ci-dessus. Il doit pointer vers le VPS et les ports 80/443 doivent
être accessibles. Python 3 et Docker Compose récent sont nécessaires sur le VPS.

Après vérification HTTPS, le déploiement ajoute une seule fois **10 observations de démo** :
8 identifiées (une par catégorie) et 2 à identifier. Les photos et métadonnées proviennent
d’observations iNaturalist de l’espèce exacte, sous licence CC0, CC BY ou CC BY-SA. Chaque fiche
porte le préfixe `[Démo]`, la source et les crédits. Trois comptes de démo sans connexion
possible fournissent les votes nécessaires au consensus. Aucun compte existant n’est modifié.

Le script `scripts/seed_demo.py` prépare les images, sauvegarde la base dans `backups/` puis
insère les données dans une transaction. Une relance ne crée pas de doublons et ne recrée pas
les démos supprimées. Si les sources ne sont pas disponibles, aucune observation n’est insérée
et la pipeline signale l’échec ; elle peut être relancée une fois les sources accessibles.

La fiche encyclopédique pointe vers la dernière observation Merlette identifiée comme cette
espèce exacte. Sans observation correspondante, elle l’indique. Les compteurs iNaturalist
restent explicitement séparés. Le PRD FR-08 impose la recherche du référentiel sans définir
ce raccourci ; la règle de consensus du §6.1 reste inchangée.

Les boutons de partage copient les liens publics `/users/:id` et `/observations/:id`.
La localisation est demandée après un clic sur « Utiliser ma position », sur HTTPS.
Si Brave a déjà bloqué la localisation, l’utilisateur doit l’autoriser dans les paramètres du
site ; un lien de carte reste utilisable lorsque le navigateur ou l’appareil ne fournit pas de position.

---

## Fonctionnalités

- **Observations & photos** — Publication avec 1 à 5 photos (JPEG/PNG/WEBP, 5 Mo max), catégorie, lieu, date et description, avec fil filtrable et paginé.
- **Identification participative & consensus** — Proposition d'espèces depuis le référentiel, vote communautaire (1 vote par observation, modifiable ou retirable) et validation automatique dès **3 votes concordants** représentant **≥ 2/3 des voix**.
- **Discussions & commentaires** — Commentaires sur chaque observation et vue centralisée *Mes discussions*.
- **Notifications temps réel (polling)** — Alertes lors d'une nouvelle proposition, d'un commentaire ou de l'atteinte d'un consensus.
- **Comptes, profils & administration** — Authentification JWT sans état (bcrypt), profils publics avec statistiques et gestion du référentiel (catégories & espèces) réservée au rôle `ADMIN`.

---

## Architecture & Stack technique

| Couche | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, React Router 8, TanStack Query, Tailwind CSS 4 |
| **Backend** | Spring Boot 4.1 (Java 21), Spring Security + OAuth2 JWT (HS256), Spring Data JPA, Flyway, Springdoc OpenAPI |
| **Base de données** | PostgreSQL 17 (migrations versionnées + jeu de données initial) |
| **Serveur web & Proxy** | Nginx 1.27 (SPA routing + reverse proxy `/api`, `/uploads`, `/docs`) |
| **Conteneurisation & CI/CD** | Docker, Docker Compose, GitHub Actions (tests Testcontainers, lint/build frontend, déploiement SSH automatisé) |

---

## Structure du projet

| Dossier / Fichier | Rôle |
|---|---|
| [`merlette-frontend/`](merlette-frontend/) | Application React + Vite, Nginx et kit de marque ([`public/brand/`](merlette-frontend/public/brand/)) |
| [`merlette-backend/`](merlette-backend/) | API REST Spring Boot, migrations Flyway et tests d'intégration Testcontainers |
| [`docs/`](docs/) | Documentation complète : user stories, PRD, diagrammes UML, schéma SQL, contrat d'API et specs techniques |
| [`postman/`](postman/) | Collection Postman de scénarios de test bout-en-bout |
| [`docker-compose.yml`](docker-compose.yml) | Stack de production complète (`db`, `backend`, `frontend`) |
| [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) | Pipeline CI/CD (tests backend, lint & build frontend, déploiement VPS) |

---

## Démarrage rapide

### 1. Stack complète avec Docker Compose

```bash
cp .env.example .env
# Éditer .env et renseigner POSTGRES_PASSWORD et JWT_SECRET (32+ caractères)
docker compose up -d --build
```

L'application est ensuite accessible sur `http://localhost` (ou le port défini par `HTTP_PORT`).

### 2. Développement local

**Backend (Spring Boot + PostgreSQL) :**

```bash
cd merlette-backend
cp .env.example .env
docker compose up -d          # Démarre PostgreSQL 17 en local
./mvnw spring-boot:run        # API sur http://localhost:8080 (Swagger sur /docs)
```

**Frontend (React + Vite) :**

```bash
cd merlette-frontend
cp .env.example .env
npm ci
npm run dev                   # Interface sur http://localhost:5173
```

---

## Tests & CI/CD

- **Backend** : `./mvnw test` exécute les tests unitaires (règle de consensus, stockage de fichiers) ainsi que l'ensemble des tests d'intégration API sur une base PostgreSQL 17 jetable via Testcontainers.
- **Frontend** : `npm run lint` (Oxlint) et `npm run build` (`tsc -b && vite build`).
- **Pipeline GitHub Actions** : chaque `push` ou `pull_request` sur `main` lance les jobs `Backend CI` et `Frontend CI`. Sur `main`, si les deux réussissent, le job `Deploy to Production VPS` met à jour et redéploie automatiquement la stack Docker sur le serveur de production.

---

## Auteurs

Projet réalisé dans le cadre d'un projet académique par :

- **[@medlemine-djeidjah](https://github.com/medlemine-djeidjah)** — Architecture, Backend Spring Boot & PostgreSQL, Tests d'intégration, Docker, Déploiement & CI/CD
- **[@Mohamed23012](https://github.com/Mohamed23012)** — Frontend React/TypeScript, Design System, Parcours utilisateur & Tests frontend

---

## Documentation complémentaire

Voir [`docs/README.pdf`](docs/README.pdf) pour l'index complet des livrables (PRD, UML, base de données, contrats API et scénarios Postman), ainsi que [`merlette-frontend/public/brand/BRAND.md`](merlette-frontend/public/brand/BRAND.md) pour la charte graphique (générée avec [LogoLoom](https://github.com/mcpware/logoloom)).
