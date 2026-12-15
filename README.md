# JobAgent – veille d'offres sur les sites carrières (NestJS + Angular + PostgreSQL)

Un agent IA (Gemini + recherche web Tavily) cherche des offres sur les **sites carrières des entreprises** et les **plateformes d'emploi**.
Les recherches couvrent notamment LinkedIn, Welcome to the Jungle, Indeed, Glassdoor, France Travail, APEC et HelloWork.
Le backend lance une recherche générale sur les sites carrière et une recherche Tavily ciblée sur les domaines des job boards; les réseaux sociaux généralistes restent exclus.
L'agent se relance **tous les jours à 8h (Europe/Paris)** pour toutes les recherches enregistrées.

## Démarrage
```bash
cd backend
cp .env.example .env                 # configurer DB_PASSWORD, clés API et JWT_SECRET
docker compose up -d                 # PostgreSQL, publié sur localhost uniquement
npm install
npm run start:dev                    # http://localhost:3000/api
# Documentation interactive : http://localhost:3000/api-docs
# Au premier démarrage, le backend applique les migrations.
# Dans un second terminal backend, après le démarrage du serveur :
# npm run admin:create               # saisie masquée du mot de passe admin

cd ../frontend
npm install
npm start                            # http://localhost:4200
```

Créez `GEMINI_API_KEY` dans [Google AI Studio](https://aistudio.google.com/api-keys) et `TAVILY_API_KEY` dans [Tavily](https://app.tavily.com/home), puis renseignez-les dans `backend/.env`.
Générez aussi un secret JWT aléatoire d'au moins 32 octets avec `node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"`, puis placez-le dans `JWT_SECRET` avant de lancer le serveur. Le secret et les identifiants restent dans le fichier `.env` local, jamais dans le frontend ou dans Git.

## Utilisation
1. Ouvrez `http://localhost:4200` et connectez-vous avec le compte administrateur `ayari.hakim1@gmail.com`.
2. Le backend stocke uniquement le hash bcrypt du mot de passe. La session utilise un cookie JWT `HttpOnly`, `SameSite=Strict`, avec expiration après une heure.
3. Dans l'onglet **Recherche**, saisir l'intitulé (ex. « développeur web ») et le lieu (ex. « Lyon »), puis **Lancer l'agent**.
4. La recherche est enregistrée : l'agent la relancera automatiquement chaque matin à 8h.
5. L'onglet **Toutes les offres** affiche les offres enregistrées en base pour l'ensemble des recherches.
6. Utilisez l'icône stylo d'une carte pour marquer une offre comme postulée; elle reste dans sa liste et apparaît également dans l'onglet **Postulé**. Son statut est conservé en base.
7. Les nouvelles offres sont ajoutées en base; le dédoublonnage combine l'URL source, le titre et l'entreprise afin de garder plusieurs annonces d'une même page de résultats.

## Structure
- `backend/src/domain/` : modèles et règles métier, sans dépendance framework ou base de données
- `backend/src/application/` : cas d'usage et ports (recherche, offres, agent, journalisation)
- `backend/src/application/authentication.service.ts` : authentification de l'administrateur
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
- Le backend écoute sur `127.0.0.1` par défaut, et PostgreSQL est publié uniquement sur `127.0.0.1:5432`. Pour une exposition distante, configurer un reverse proxy HTTPS, un pare-feu, un secret JWT robuste et `NODE_ENV=production`.
- `synchronize` est désactivé en production; les migrations créent et mettent à jour le schéma.
- En production, `DB_USER`, `DB_PASSWORD` et `JWT_SECRET` doivent être configurés; ne pas utiliser les identifiants par défaut du Compose de développement.
- Chaque exécution consomme des appels API Tavily et Gemini; vérifiez leurs tarifs et limites avant d'augmenter le volume de recherches.
- Les erreurs temporaires Gemini (408, 429 et 5xx transitoires) sont retentées jusqu'à 5 tentatives, avec des attentes de 1, 2, 4 puis 8 secondes; les erreurs de clé ou de configuration ne sont pas retentées.
- Vérifiez toujours l'offre sur le site de l'entreprise : l'IA peut se tromper ou renvoyer une offre expirée.
