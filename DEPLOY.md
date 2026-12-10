# Déploiement en production — LazyCity Launcher

Guide pas à pas pour installer le serveur (API + panel admin) sur une VPS Linux, puis distribuer le client aux joueurs.

---

## 0. Prérequis

| Élément | Recommandation |
|--------|----------------|
| VPS | 2 vCPU, 2–4 Go RAM, 40 Go disque mini |
| OS | Ubuntu 22.04 / 24.04 (ou Debian équivalent) |
| Domaine | ex. `launcher.lazycity.fr` |
| Accès | SSH root ou utilisateur sudo |
| Node.js | **22 LTS** (le serveur utilise `node:sqlite`) |

Le serveur héberge : **API + panel admin + mods + mises à jour launcher**.  
Le client joueur (`.exe`) se build sur **un PC Windows**, pas sur la VPS.

---

## 1. DNS

Chez ton registrar, crée un enregistrement :

```text
Type    A
Nom     launcher   (ou @)
Valeur  IP_DE_TA_VPS
TTL     300
```

Vérifie :

```bash
ping launcher.lazycity.fr
```

---

## 2. Préparer la VPS

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git ufw nginx certbot python3-certbot-nginx
```

### Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

Ne **pas** ouvrir le port `3001` publiquement : Nginx proxyfie en HTTPS.

### Node.js 22

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # doit afficher v22.x
npm -v
```

### PM2

```bash
sudo npm install -g pm2
```

---

## 3. Installer le projet

```bash
sudo mkdir -p /opt/lazycity-launcher
sudo mkdir -p /var/lib/lazycity/data
sudo chown -R $USER:$USER /opt/lazycity-launcher /var/lib/lazycity

cd /opt/lazycity-launcher
git clone <URL_DE_TON_REPO> .
# ou scp / rsync depuis ton PC si pas de repo distant
```

### Dépendances

```bash
cd /opt/lazycity-launcher
npm run install:all
```

Si `install:all` échoue, en manuel :

```bash
cd shared && npm install && npm run build && cd ..
cd server && npm install && cd ..
cd web && npm install && cd ..
```

---

## 4. Configuration `.env`

```bash
cp server/.env.example server/.env
nano server/.env
```

Contenu recommandé :

```env
PORT=3001

# Génère une clé : openssl rand -hex 32
JWT_SECRET=colle_ici_une_longue_cle_secrete

ADMIN_USERNAME=admin
ADMIN_PASSWORD=UnMotDePasseFortIci

# CHEMIN ABSOLU (important avec PM2)
DATA_DIR=/var/lib/lazycity/data

# URL publique HTTPS (sans slash final)
PUBLIC_URL=https://launcher.lazycity.fr

JWT_EXPIRES_HOURS=168
```

Générer le secret :

```bash
openssl rand -hex 32
```

### Config launcher (branding / URL)

Fichier lu au runtime :

`/var/lib/lazycity/data/launcher.config.json`

S’il n’existe pas, des valeurs par défaut sont utilisées. Exemple :

```bash
nano /var/lib/lazycity/data/launcher.config.json
```

```json
{
  "name": "LazyCity",
  "tagline": "Launcher officiel",
  "apiUrl": "https://launcher.lazycity.fr",
  "premiumOnly": true,
  "branding": {
    "logo": "/api/launcher/assets/logo.png",
    "background": "/api/launcher/assets/background.png",
    "accentColor": "#22c55e"
  },
  "links": {
    "discord": "https://discord.lazycity.fr",
    "website": "https://lazycity.fr"
  }
}
```

Logo / fond (optionnel) :

```bash
mkdir -p /var/lib/lazycity/data/branding
# copie logo.png et background.png dans ce dossier
```

---

## 5. Build

```bash
cd /opt/lazycity-launcher
npm run build
```

Compile `shared` → `web` → `server`.  
Le panel est servi depuis `web/dist` par le serveur Node.

Test manuel :

```bash
cd /opt/lazycity-launcher/server
node dist/index.js
```

Tu dois voir quelque chose comme :

```text
API:    https://launcher.lazycity.fr/api
Web:    https://launcher.lazycity.fr
```

`Ctrl+C` pour arrêter, puis passer à PM2.

---

## 6. Lancer avec PM2

**Important** : démarrer avec le cwd = `server/` pour que `dotenv` trouve `.env`.

```bash
cd /opt/lazycity-launcher/server
pm2 start dist/index.js --name lazycity
pm2 status
pm2 logs lazycity --lines 50
```

Persistance au reboot :

```bash
pm2 save
pm2 startup
# exécute ensuite la commande que PM2 affiche (sudo env PATH=...)
```

Commandes utiles :

```bash
pm2 restart lazycity
pm2 stop lazycity
pm2 logs lazycity
```

Test local sur la VPS :

```bash
curl -s http://127.0.0.1:3001/api/health
```

---

## 7. Nginx + HTTPS

### Config HTTP (pour Certbot)

```bash
sudo nano /etc/nginx/sites-available/lazycity
```

```nginx
server {
    listen 80;
    server_name launcher.lazycity.fr;

    client_max_body_size 1024M;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
```

Active le site :

```bash
sudo ln -s /etc/nginx/sites-available/lazycity /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### Certificat SSL

```bash
sudo certbot --nginx -d launcher.lazycity.fr
```

Suivre les prompts (email, redirection HTTPS = yes), puis :

```bash
sudo systemctl reload nginx
```

Ouvre dans le navigateur :

`https://launcher.lazycity.fr` → page de login admin.

---

## 8. Premier usage du panel

1. Connecte-toi avec `ADMIN_USERNAME` / `ADMIN_PASSWORD`
2. Change le mot de passe (page **Administrateurs**)
3. Crée une **instance** (version Minecraft + loader)
4. Upload les **mods**
5. Remplis **Serveur** (host / port) si tu veux l’auto-join

---

## 9. Build du client (PC Windows)

Les joueurs n’installent pas Node : tu génères un installateur `.exe`.

### Pointer vers la prod

Dans `client/launcher.config.json` **et** `launcher.config.json` :

```json
"apiUrl": "https://launcher.lazycity.fr"
```

### Version

Dans `client/package.json` :

```json
"version": "1.0.0"
```

### Build installateur

```powershell
cd E:\LazyCity\mod\launcher
npm run build --prefix client
npm run dist --prefix client
```

L’installateur se trouve dans `client\release\`  
(ex. `LazyCity Launcher Setup 1.0.0.exe`).

### Distribuer

- Envoie le `.exe` aux joueurs **ou**
- Panel → **Mises à jour** → version + fichier → **Publier**

Ensuite les mises à jour se font via le panel : bump version → `npm run dist` → upload.

---

## 10. Mettre à jour le code serveur

```bash
cd /opt/lazycity-launcher
git pull
npm run install:all
npm run build
cd server
pm2 restart lazycity
```

Les données dans `/var/lib/lazycity/data` ne sont **pas** écrasées.

---

## 11. Sauvegardes

À sauvegarder absolument :

```text
/var/lib/lazycity/data/
  ├── launcher.db
  ├── mods/
  ├── resourcepacks/
  ├── shaders/
  ├── updates/
  ├── branding/
  └── launcher.config.json
```

Exemple de sauvegarde quotidienne (cron) :

```bash
crontab -e
```

```cron
0 3 * * * mkdir -p /root/backups && tar -czf /root/backups/lazycity-$(date +\%F).tar.gz -C /var/lib lazycity/data
```

---

## 12. Checklist go-live

| Test | Attendu |
|------|---------|
| `https://launcher.lazycity.fr/api/health` | `{"status":"ok",...}` |
| Login admin | OK |
| Créer instance + upload mod | OK |
| Client `.exe` avec le bon `apiUrl` | Login Microsoft + liste des instances |
| Publier une maj dans le panel | Bannière de mise à jour dans le client |

---

## 13. Problèmes fréquents

| Problème | Cause probable / fix |
|----------|----------------------|
| Panel **502** | Process PM2 down → `pm2 status` / `pm2 logs lazycity` |
| Upload mods / maj échoue | Manque `client_max_body_size 1024M;` dans Nginx → reload |
| Client ne trouve pas le serveur | `apiUrl` du `.exe` ≠ `PUBLIC_URL` HTTPS |
| Données “perdues” après restart | `DATA_DIR` relatif / mauvais cwd → chemin absolu `/var/lib/lazycity/data` |
| Crash SQLite au start | Node trop vieux → installer Node **22** |
| Assets cassés en HTTPS | Vérifier `PUBLIC_URL=https://launcher.lazycity.fr` (sans `/` final) |
| `.env` non chargé | PM2 pas démarré depuis `server/` |

---

## Résumé

1. VPS + Node 22 + clone + `npm run install:all` + `npm run build`
2. `.env` avec `PUBLIC_URL`, `JWT_SECRET`, `DATA_DIR` absolu
3. PM2 depuis `server/` + Nginx + Certbot
4. Client Windows : `apiUrl` prod → `npm run dist` → distribuer / publier via **Mises à jour**
5. Sauvegarder `/var/lib/lazycity/data` régulièrement
