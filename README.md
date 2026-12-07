# JobAgent – veille d'offres sur les sites carrières (NestJS + Angular + PostgreSQL)

Un agent IA (Gemini + recherche web Tavily) cherche des offres sur les **sites carrières des entreprises** et les **plateformes d'emploi**.
Les recherches couvrent notamment LinkedIn, Welcome to the Jungle, Indeed, Glassdoor, France Travail, APEC et HelloWork.
Le backend lance une recherche générale sur les sites carrière et une recherche Tavily ciblée sur les domaines des job boards; les réseaux sociaux généralistes restent exclus.
L'agent se relance **tous les jours à 8h (Europe/Paris)** pour toutes les recherches enregistrées.

## Démarrage
```bash
docker compose up -d                 # PostgreSQL

cd backend
cp .env.example .env                 # puis renseigner GEMINI_API_KEY et TAVILY_API_KEY
npm install
npm run start:dev                    # http://localhost:3000/api
# Documentation interactive : http://localhost:3000/api-docs

cd ../frontend
npm install
npm start                            # http://localhost:4200
```

Créez `GEMINI_API_KEY` dans [Google AI Studio](https://aistudio.google.com/api-keys) et `TAVILY_API_KEY` dans [Tavily](https://app.tavily.com/home), puis renseignez-les dans `backend/.env`.

## Utilisation
1. Dans l'onglet **Recherche**, saisir l'intitulé (ex. « développeur web ») et le lieu (ex. « Lyon »), puis **Lancer l'agent**.
2. La recherche est enregistrée : l'agent la relancera automatiquement chaque matin à 8h.
3. L'onglet **Toutes les offres** affiche les offres enregistrées en base pour l'ensemble des recherches.
4. Utilisez l'icône stylo d'une carte pour marquer une offre comme postulée; elle reste dans sa liste et apparaît également dans l'onglet **Postulé**. Son statut est conservé en base.
5. Les nouvelles offres sont ajoutées en base; le dédoublonnage combine l'URL source, le titre et l'entreprise afin de garder plusieurs annonces d'une même page de résultats.

## Structure
- `backend/src/domain/` : modèles et règles métier, sans dépendance framework ou base de données
- `backend/src/application/` : cas d'usage et ports (recherche, offres, agent, journalisation)
- `backend/src/adapters/inbound/` : adaptateurs entrants HTTP (NestJS) et cron quotidien
- `backend/src/adapters/outbound/` : adaptateurs PostgreSQL (TypeORM), recherche Tavily et extraction Gemini
- `frontend/src/domain/` : types métier partagés par l'interface
- `frontend/src/application/` : port API et cas d'usage indépendants d'Angular
- `frontend/src/adapters/inbound/ui/` : interface Angular, cartes, onglets et classes Tailwind
- `frontend/tailwind.config.js` : configuration du thème Tailwind et des couleurs de l'interface
- `frontend/src/adapters/outbound/http/` : adaptateur HTTP Angular et câblage de son port

## Tests (TDD)
Les cas d'usage et les adaptateurs de recherche/extraction sont testés sans PostgreSQL ni appels à Gemini/Tavily :
```bash
cd backend
npm test
```
Le test compile d'abord le backend puis exécute les tests Node.js.

Les tests du front, également avec le runner natif de Node.js :
```bash
cd frontend
npm test
npm run build
```

## Documentation de l'API
La documentation Swagger interactive est disponible sur `http://localhost:3000/api-docs`.
Le contrat OpenAPI est versionné dans `backend/documentation/openapi.yaml`; pour le régénérer après une modification des routes ou DTOs :
```bash
cd backend
npm run openapi:generate
```

## Notes
- `synchronize: true` crée les tables automatiquement : à remplacer par des migrations en production.
- Chaque exécution consomme des appels API Tavily et Gemini; vérifiez leurs tarifs et limites avant d'augmenter le volume de recherches.
- Les erreurs temporaires Gemini (408, 429 et 5xx transitoires) sont retentées jusqu'à 3 fois, avec des attentes de 1 puis 2 secondes; les erreurs de clé ou de configuration ne sont pas retentées.
- Vérifiez toujours l'offre sur le site de l'entreprise : l'IA peut se tromper ou renvoyer une offre expirée.
