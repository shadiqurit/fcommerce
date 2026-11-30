# PicoF-Commerce SaaS

**PicoF-Commerce** is a multi-tenant F-commerce Order, Customer, Inventory & Invoice Management SaaS built for Bangladesh Facebook sellers (clothing, cosmetics, food, gadgets, and SMEs).

- **Currency:** BDT (`৳`) with decimal-safe integer paisa arithmetic on the backend
- **Timezone:** `Asia/Dhaka`
- **Languages:** English & বাংলা (Bangla) UI + selectable invoice language
- **Architecture:** Modular Monolith (Node.js 20+ / Express / Prisma ORM / MySQL 8+ / Vue 3 / Pinia / Tailwind CSS)

---

## Project Structure

```text
fcommerce/
  backend/
    prisma/
      schema.prisma
      migrations/
        migration_lock.toml
        20261130000000_init/migration.sql
    src/
      config/           # Environment & Prisma client
      middleware/       # JWT auth, strict tenant isolation, Zod validation, rate-limit, errors
      modules/          # auth, shops, products, customers, orders, payments, inventory, dashboard, reports, expenses, couriers
      utils/            # Decimal-safe money math, concurrency-safe sequences, pagination, audit logs
      app.js
      server.js
    tests/              # Unit, API integration & multi-tenant security tests
  frontend/
    src/
      assets/           # Tailwind CSS + print CSS (A4 & 80mm thermal)
      components/       # InvoiceA4, InvoiceThermal80mm, StatusBadge, Toasts, ConfirmDialog, Pagination
      composables/      # BDT currency & Asia/Dhaka date formatting
      i18n/             # Centralized EN & বাংলা dictionaries
      layouts/          # Responsive sidebar + shop switcher + language switcher
      pages/            # 18 complete screens connected to real APIs
      router/
      services/         # Axios client with JWT & active shop header
      stores/           # Pinia auth & UI stores
  database/
    schema.sql          # Executable MySQL 8+ schema reference
```

---

## Local Development Setup

### 1. Prerequisites
- **Node.js** 20+
- **MySQL** 8.0+

### 2. Create MySQL Database
```sql
CREATE DATABASE picof_commerce CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 3. Configure & Start Backend
```bash
cd backend
cp .env.example .env
# Edit backend/.env and set your MySQL DATABASE_URL and JWT_SECRET

npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```
Backend API runs at `http://localhost:4000/api` (health check: `GET /api/health`).

### 4. Configure & Start Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.

### 5. Run Tests & Production Build
```bash
# Backend unit, API & tenant-isolation tests
cd backend
npm test

# Frontend production build
cd frontend
npm run build
```

---

## Production Deployment Guide

### 1. Production Environment (`backend/.env`)
```env
NODE_ENV=production
PORT=4000
TZ=Asia/Dhaka
DATABASE_URL="mysql://picof_user:STRONG_DB_PASSWORD@127.0.0.1:3306/picof_commerce"
JWT_SECRET="generate-a-64-char-cryptographically-random-secret"
JWT_EXPIRES_IN="7d"
CORS_ORIGIN="https://app.yourdomain.com"
```

### 2. MySQL Production Setup
```sql
CREATE DATABASE picof_commerce CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'picof_user'@'localhost' IDENTIFIED BY 'STRONG_DB_PASSWORD';
GRANT ALL PRIVILEGES ON picof_commerce.* TO 'picof_user'@'localhost';
FLUSH PRIVILEGES;
```
Run Prisma migrations (do **not** run both `database/schema.sql` and `prisma migrate deploy` on the same DB):
```bash
cd backend
npm ci --omit=dev
npx prisma generate
npx prisma migrate deploy
```

### 3. Running Backend with PM2
```bash
npm install -g pm2
cd backend
pm2 start src/server.js --name picof-api --time
pm2 save
pm2 startup
```

### 4. Building Frontend
```bash
cd frontend
npm ci
VITE_API_BASE_URL=https://app.yourdomain.com/api npm run build
# Deploy frontend/dist/ to /var/www/picof-commerce/
```

### 5. Nginx Reverse Proxy Configuration
```nginx
server {
    listen 80;
    server_name app.yourdomain.com;

    root /var/www/picof-commerce;
    index index.html;

    # Vue Router SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy API requests to Node.js backend
    location /api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 6. Enable HTTPS (Let's Encrypt)
```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d app.yourdomain.com
```

### 7. Automated Daily MySQL Backups
Add a cron job (`crontab -e`) for daily backups at 03:00 AM Asia/Dhaka:
```cron
0 3 * * * mysqldump --single-transaction --routines --triggers -u picof_user -p'STRONG_DB_PASSWORD' picof_commerce | gzip > /var/backups/picof_commerce_$(date +\%F).sql.gz
```
Rotate backups older than 14 days:
```cron
30 3 * * * find /var/backups/ -name "picof_commerce_*.sql.gz" -mtime +14 -delete
```
