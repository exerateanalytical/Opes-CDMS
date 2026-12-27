# OPES CDMS — Production Deployment Guide (Contabo Ubuntu + Docker)

This guide is designed for direct execution on a **Contabo Ubuntu 22.04 / 24.04 VPS** running Docker & Docker Compose (or for handing off directly to an AI deployment engineer such as Claude).

---

## 1. Prerequisites on Your Contabo Ubuntu Server

```bash
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl gnupg nginx certbot python3-certbot-nginx ufw

# Install Docker Engine + Docker Compose plugin
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

# Firewall: allow SSH, HTTP, HTTPS only (PostgreSQL & port 3000 remain private)
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable
```

---

## 2. Configure Production Environment (`.env`)

Upload or clone the repository to `/opt/opes-cdms`, then create `.env`:

```bash
cd /opt/opes-cdms
cp .env.example .env
```

Edit `.env` and fill in production values:

```dotenv
NODE_ENV=production
PORT=3000
APP_URL=https://your-hospital-domain.org

# PostgreSQL (Docker Compose service name is "postgres")
SQL_HOST=postgres
SQL_PORT=5432
SQL_DB_NAME=opes_dms
SQL_USER=opes_app
SQL_PASSWORD=REPLACE_WITH_STRONG_32_CHAR_PASSWORD
SQL_SSL=false

# Staff Session HMAC Secret (REQUIRED in production — generate with `openssl rand -hex 32`)
STAFF_SESSION_SECRET=REPLACE_WITH_64_HEX_RANDOM_SECRET

# Demo Logins (Admin can also disable or permanently delete individual demo accounts in Admin Panel)
ALLOW_DEMO_LOGIN=true

# Optional: Real SMTP Email Delivery (e-signatures, ROI alerts, Admin SMTP test)
DMS_SMTP_HOST=smtp.your-provider.com
DMS_SMTP_PORT=587
DMS_SMTP_USER=notifications@your-hospital-domain.org
DMS_SMTP_PASSWORD=YOUR_SMTP_APP_PASSWORD
DMS_SMTP_FROM="OPES CDMS <notifications@your-hospital-domain.org>"

# Optional Future Billing (Platform runs 100% Free until Admin enables Billing in Admin Panel)
PAYPAL_MODE=sandbox
PAYPAL_CLIENT_ID=
PAYPAL_CLIENT_SECRET=

MTN_MOMO_ENV=sandbox
MTN_MOMO_SUBSCRIPTION_KEY=
MTN_MOMO_API_USER=
MTN_MOMO_API_KEY=
MTN_MOMO_CALLBACK_URL=https://your-hospital-domain.org/api/v1/payments/mtn-momo/callback
```

Generate a strong session secret cleanly:
```bash
openssl rand -hex 32
```

---

## 3. Build, Migrate PostgreSQL & Seed

```bash
# 1. Start PostgreSQL and build the OPES CDMS container
docker compose up -d --build

# 2. Apply all 63 PostgreSQL tables cleanly via Drizzle migrations
docker compose exec app npm run db:migrate

# 3. Seed 29 hospital departments, 1,323 bilingual clinical forms, default institution, blog posts & settings (idempotent)
docker compose exec app npm run db:seed

# 4. Verify live health and deep readiness
curl -fsS http://127.0.0.1:3000/healthz
curl -fsS http://127.0.0.1:3000/readyz
```

Expected `/readyz` response: `"status": "ready"`, `"database": "ok"`, `"storage": "ok"`.

---

## 4. Configure Nginx Reverse Proxy + Let's Encrypt HTTPS

```bash
sudo cp deploy/nginx.opes-cdms.conf /etc/nginx/sites-available/opes-cdms.conf
sudo sed -i 's/your-domain.org/YOUR_REAL_DOMAIN/g' /etc/nginx/sites-available/opes-cdms.conf
sudo ln -sf /etc/nginx/sites-available/opes-cdms.conf /etc/nginx/sites-enabled/opes-cdms.conf
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Issue and auto-renew SSL certificates
sudo certbot --nginx -d YOUR_REAL_DOMAIN -d www.YOUR_REAL_DOMAIN
```

---

## 5. First-Login Production Security Checklist

1. Sign in as System Administrator (`ADMIN-001` / default demo login) and open **Admin Panel** in the left sidebar.
2. Under **Users & Staff**, create your permanent Administrator account with a strong password and Ward PIN.
3. Under **Security / Identity** (Enterprise Suite), enable **TOTP Authenticator MFA** for your Administrator account (enforced live on every password login).
4. Under **Admin Panel → Overview & Demo Logins**, disable or permanently delete the Quick Demo accounts once reviewer testing is complete (or set `ALLOW_DEMO_LOGIN=false` in `.env`).
5. Under **Admin Panel → Overview**, click **Send Test Email** to confirm your SMTP relay works.
6. Verify SEO endpoints live:
   - `https://YOUR_REAL_DOMAIN/robots.txt`
   - `https://YOUR_REAL_DOMAIN/sitemap.xml`
   - `https://YOUR_REAL_DOMAIN/blog`

---

## 6. Routine Maintenance & Automated Backups

### Daily PostgreSQL Backup (add to `crontab -e`)
```bash
0 2 * * * docker exec opes-cdms-db pg_dump -U opes_app -d opes_dms | gzip > /var/backups/opes-cdms-$(date +\%F).sql.gz && find /var/backups -name "opes-cdms-*.sql.gz" -mtime +14 -delete
```

### Zero-Downtime Upgrade
```bash
cd /opt/opes-cdms
git pull
docker compose build app
docker compose up -d app
docker compose exec app npm run db:migrate
```
