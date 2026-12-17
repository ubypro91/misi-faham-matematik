# Deployment (BELUM DILAKSANAKAN – perlu kelulusan pemilik)

Tiada sumber Cloudflare dicipta, tiada push ke GitHub, tiada migrasi production. Langkah di bawah untuk pemilik apabila diluluskan:

1. `npx wrangler login` (akaun pemilik).
2. Cipta D1: `npx wrangler d1 create misi-faham-matematik` → salin `database_id` ke `wrangler.jsonc`.
3. Tetapkan `vars`: `ENVIRONMENT=production`, `APP_ORIGIN=https://domain-anda`, `EMBED_ALLOWED_ORIGINS=https://laman-rakan.example` (tanpa `*`).
4. Rahsia: `npx wrangler secret put TURNSTILE_SECRET`, `TURNSTILE_SITE_KEY`, `EMAIL_WEBHOOK_URL`, `EMAIL_API_KEY` (penyedia e-mel transaksi untuk OTP). **Jangan** tetapkan `DEV_OTP_ECHO` di production.
5. Migrasi: `npx wrangler d1 migrations apply DB --remote` (skema + kandungan; data demo **tidak** termasuk).
6. Akaun admin: `UPDATE accounts SET role='admin' WHERE email='…'` selepas log masuk pertama.
7. `npm run build && npx wrangler deploy`.

Sebelum pelancaran awam: semakan kandungan oleh guru, pengesahan kurikulum, notis privasi/PDPA, polisi penyimpanan data, ujian Safari/iPad sebenar.
