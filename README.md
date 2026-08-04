# LazyCity Launcher

Launcher Minecraft modulable avec panneau de gestion web. Gérez vos instances, versions, mods et paramètres depuis une interface web hébergée sur votre serveur, et lancez le jeu depuis le client desktop.

## Architecture

```
launcher/
├── server/     → API REST + hébergement du panneau web (Node.js + Express + SQLite)
├── web/        → Interface d'administration (React + Vite + Tailwind)
├── client/     → Application desktop (Electron + @xmcl/core)
└── shared/     → Types TypeScript partagés
```

### Fonctionnalités

- **Panneau web** : création/gestion d'instances, upload de mods, configuration RAM/JVM
- **Multi mod loaders** : Vanilla, Fabric, Forge, NeoForge, Quilt
- **Versions Minecraft** : récupération automatique depuis les API officielles
- **Client desktop** : synchronisation avec le serveur, téléchargement des mods, lancement du jeu
- **Authentification** : JWT pour sécuriser l'administration

## Installation

### Prérequis

- Node.js 20+
- Java 17+ ou 21 (selon la version Minecraft)
- npm

### Setup

```bash
cd launcher
npm install
npm run build
```

### Configuration serveur

Copiez le fichier d'environnement :

```bash
cp server/.env.example server/.env
```

Variables importantes dans `server/.env` :

| Variable | Description | Défaut |
|----------|-------------|--------|
| `PORT` | Port du serveur | `3001` |
| `JWT_SECRET` | Clé secrète JWT | *(à changer)* |
| `ADMIN_USERNAME` | Identifiant admin | `admin` |
| `ADMIN_PASSWORD` | Mot de passe admin | `admin` |
| `PUBLIC_URL` | URL publique du serveur | `http://localhost:3001` |
| `DATA_DIR` | Dossier de stockage | `./data` |

### Lancement en développement

Terminal 1 — API + Web :
```bash
npm run dev:server   # API sur :3001
npm run dev:web      # Web dev sur :5173 (proxy API)
```

Terminal 2 — Client desktop :
```bash
npm run dev:client
```

### Lancement en production

```bash
npm run build
npm start            # Serveur sur :3001 (API + web compilé)
```

Le panneau web est accessible à l'adresse configurée dans `PUBLIC_URL`.

### Client desktop

```bash
cd client
npm run build
npm start            # Lancer l'application Electron

# Ou créer un installateur :
npm run dist         # Génère un .exe (Windows) ou AppImage (Linux)
```

Dans les paramètres du client, configurez l'URL de votre serveur (ex: `https://launcher.votredomaine.com`).

## Déploiement sur un serveur web

### Option 1 : Node.js direct

```bash
# Sur le serveur
git clone <repo> && cd launcher
npm install && npm run build

# Avec PM2
pm2 start server/dist/index.js --name lazycity-launcher
```

Placez un reverse proxy (Nginx/Caddy) devant le port 3001 :

```nginx
server {
    listen 443 ssl;
    server_name launcher.votredomaine.com;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        client_max_body_size 200M;  # Pour l'upload de mods
    }
}
```

### Option 2 : Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY . .
RUN npm install && npm run build
ENV PORT=3001
EXPOSE 3001
VOLUME /app/server/data
CMD ["node", "server/dist/index.js"]
```

```bash
docker build -t lazycity-launcher .
docker run -d -p 3001:3001 -v launcher-data:/app/server/data lazycity-launcher
```

## API

| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| POST | `/api/auth/login` | Non | Connexion admin |
| GET | `/api/instances` | Optionnel | Liste des instances |
| POST | `/api/instances` | Oui | Créer une instance |
| PUT | `/api/instances/:id` | Oui | Modifier une instance |
| DELETE | `/api/instances/:id` | Oui | Supprimer une instance |
| POST | `/api/instances/:id/mods` | Oui | Upload un mod (.jar) |
| PATCH | `/api/instances/:id/mods/:modId` | Oui | Activer/désactiver un mod |
| GET | `/api/versions/minecraft` | Non | Versions Minecraft disponibles |
| GET | `/api/versions/loader/:loader/:mc` | Non | Versions du mod loader |

## Configuration du launcher (`launcher.config.json`)

Fichier principal à la racine de `launcher/` (copié dans `client/` pour l'app desktop) :

```json
{
  "name": "LazyCity",
  "tagline": "Launcher officiel — Compte Minecraft requis",
  "apiUrl": "http://localhost:3001",
  "premiumOnly": true,
  "branding": {
    "logo": "assets/logo.png",
    "background": "assets/background.png",
    "accentColor": "#22c55e"
  },
  "icons": {
    "grass": "assets/icons/grass.png",
    "default": "assets/logo.png"
  }
}
```

- **Images** : placez logo, fond et icônes dans `client/assets/`
- **Serveur** : copiez aussi dans `server/data/branding/` pour servir via `/api/launcher/assets/`
- **Auth** : connexion Microsoft obligatoire (compte Minecraft Java premium via MSMC)

## Workflow typique

1. **Admin** : se connecte au panneau web, crée une instance (ex: MC 1.21.1 + NeoForge)
2. **Admin** : upload les mods (.jar) via l'interface
3. **Joueur** : ouvre le client desktop → **Se connecter avec Microsoft** → sync → Jouer
4. Seuls les comptes **Minecraft Java premium** peuvent lancer le jeu

## Licence

Projet LazyCity — usage personnel.
