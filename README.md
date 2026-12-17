# JobAgent – veille d'offres sur les sites carrières (NestJS + Angular + PostgreSQL)

Un agent IA (Gemini + recherche web Tavily) cherche des offres sur les **sites carrières des entreprises** et les **plateformes d'emploi**.
Les recherches couvrent notamment LinkedIn, Welcome to the Jungle, Indeed, Glassdoor, France Travail, APEC et HelloWork.
Le backend lance une recherche générale sur les sites carrière et une recherche Tavily ciblée sur les domaines des job boards; les réseaux sociaux généralistes restent exclus.
L'agent se relance **tous les jours à 8h (Europe/Paris)** pour toutes les recherches enregistrées.

## Démarrage
```bash
cd backend
cp .env.example .env                 # configurer DB_PASSWORD, clés API et JWT_SECRET
npm install
npm run start:dev                    # démarre PostgreSQL Docker, compile puis lance le backend
# Documentation interactive : http://localhost:3000/api-docs
# Au premier démarrage, le backend applique les migrations.
# Dans un second terminal backend, après le démarrage du serveur :
# npm run admin:create               # saisie masquée du mot de passe admin

cd ../frontend
npm install
npm start                            # http://localhost:4200
```

Le backend se connecte au PostgreSQL indiqué par `DB_HOST`, `DB_PORT` et `DB_NAME`. Docker publie son PostgreSQL sur `localhost:5433`, ce qui permet de le faire tourner en parallèle du service PostgreSQL Windows sur `localhost:5432`. `npm run start:dev` démarre Docker, compile les sources puis lance NestJS. Relancez cette commande après chaque modification du backend. Le volume `backend_pgdata` conserve la base Docker entre les redémarrages. Dans DBeaver, la base Docker utilise l'hôte `localhost`, le port `5433`, puis `DB_NAME`, `DB_USER` et `DB_PASSWORD` du fichier `.env`.

La sauvegarde locale de la base Windows est conservée dans `backend/backups/` (dossier ignoré par Git) et a été importée dans le volume Docker. Pour la refaire manuellement, utilisez `pg_dump` depuis le serveur Windows puis `pg_restore` vers `localhost:5433`; conservez les fichiers de sauvegarde hors de Git. Pour utiliser directement le PostgreSQL Windows, définissez `DB_PORT=5432` et ne publiez pas le conteneur Docker sur le même port.

Créez `GEMINI_API_KEY` dans [Google AI Studio](https://aistudio.google.com/api-keys) et `TAVILY_API_KEY` dans [Tavily](https://app.tavily.com/home), puis renseignez-les dans `backend/.env`.
Générez aussi un secret JWT aléatoire d'au moins 32 octets avec `node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"`, puis placez-le dans `JWT_SECRET` avant de lancer le serveur. Le secret et les identifiants restent dans le fichier `.env` local, jamais dans le frontend ou dans Git.

## Réinitialisation du mot de passe
La page de connexion propose **Mot de passe oublié ?**. Une demande affiche toujours le même message, que l'adresse existe ou non. Si elle correspond au compte administrateur, un lien unique est envoyé; il expire après 15 minutes et une nouvelle demande est limitée à une par minute. Le jeton est stocké uniquement sous forme de hash et son utilisation invalide les sessions déjà ouvertes.

En local, l'adaptateur SMTP utilise MailHog par défaut (`127.0.0.1:1025`, interface web généralement sur `http://localhost:8025`). Démarrez votre instance MailHog puis copiez les paramètres suivants dans `backend/.env` si nécessaire :
```dotenv
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=JobAgent <noreply@localhost>
```

Pour envoyer réellement les e-mails en déploiement, configurez un fournisseur SMTP avec une offre gratuite, par exemple [Brevo](https://www.brevo.com/pricing/) (son offre gratuite indique actuellement 300 e-mails par jour). Créez et vérifiez un expéditeur dans le compte Brevo, puis configurez `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER` avec l'identifiant SMTP du compte, `SMTP_PASSWORD` avec la clé SMTP (pas une clé API), et `SMTP_FROM` avec l'expéditeur vérifié. Ne mettez jamais ces valeurs dans le frontend ni dans Git. La variable `FRONTEND_URL` doit pointer vers le site public en HTTPS pour que le lien de réinitialisation soit correct.

### Contrat HTTP du reset
Les deux routes sont publiques et n'exigent pas de cookie de session :

| Méthode | Route | Résultat |
| --- | --- | --- |
| `POST` | `/api/auth/password-reset` | `202 Accepted`; la réponse ne révèle pas si l'adresse correspond à un compte. |
| `POST` | `/api/auth/password-reset/confirm` | `200 OK` si le jeton est valide; `400 Bad Request` si le jeton est invalide/expiré ou si les champs sont invalides. |

Demander un lien :
```json
{
  "email": "admin@example.com"
}
```

La réponse `202` est toujours :
```json
{
  "message": "Si un compte est associé à cette adresse, un e-mail de réinitialisation a été envoyé."
}
```

Confirmer le changement avec le jeton reçu par e-mail :
```json
{
  "token": "<jeton reçu par e-mail>",
  "password": "<nouveau mot de passe de 12 à 200 caractères>"
}
```

Le jeton aléatoire est à usage unique, valide 15 minutes et stocké uniquement sous forme de hash SHA-256. Une demande pour un même compte est limitée à une par minute. Après confirmation, les sessions déjà ouvertes sont invalidées. Si l'envoi SMTP échoue, l'erreur est journalisée côté backend tandis que la réponse publique reste générique.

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
Le document JSON généré à l'exécution est disponible sur `http://localhost:3000/api-docs-json`; il inclut les routes publiques de réinitialisation du mot de passe, leurs corps de requête, validations et réponses.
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
