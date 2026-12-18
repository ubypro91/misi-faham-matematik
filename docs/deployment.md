# Deployment

## Status semasa (17 Dis 2026)
- **URL:** https://misi-faham-matematik.ubypro91.workers.dev (Cloudflare Workers, workers.dev)
- **D1:** `misi-faham-matematik` (`d60dc980-bd9f-4050-bd42-8d9dd469f3af`, rantau APAC) – migrasi `0001_init` + `0002_seed_content` (1,600 soalan) telah dijalankan. Data demo/akaun ujian **tidak** dimasukkan.
- `ENVIRONMENT=production` – kod OTP tidak pernah dipaparkan.
- **Belum dikonfigurasi (log masuk ibu bapa belum berfungsi):**
  - Penyedia e-mel untuk kod log masuk (`EMAIL_WEBHOOK_URL`, `EMAIL_API_KEY`). Tanpanya, `/api/auth/request` membalas 503 “Penghantaran emel belum dikonfigurasi”.
  - Cloudflare Turnstile (`TURNSTILE_SECRET`, `TURNSTILE_SITE_KEY`) + widget pada skrin log masuk. Production menolak permintaan kod tanpa Turnstile.
- **Berfungsi tanpa konfigurasi tambahan:** laman utama, demo `/embed/game` (level 1–3, tiada data disimpan), API kesihatan/konfigurasi.

## Mod beta tertutup (untuk pemilik/penguji)
Tetapkan dua **rahsia** Worker di papan pemuka Cloudflare (Workers & Pages → misi-faham-matematik → Settings → Variables and Secrets → Add, jenis *Secret*):
- `EMAIL_API_KEY` – kunci API Resend (resend.com → API Keys).
- `LOGIN_ALLOWLIST` – e-mel penguji, dipisah koma.

Dalam mod ini hanya e-mel tersenarai boleh meminta kod dan Turnstile tidak diwajibkan. Tanpa domain disahkan, Resend hanya menghantar ke e-mel akaun Resend sendiri (pengirim `onboarding@resend.dev`; semak folder spam). Rahsia kekal selepas `npm run deploy`.

## Kenapa ada dua fail konfigurasi
`wrangler.jsonc` (pembangunan lokal) menghidangkan `dist/` melalui Static Assets. Muat naik Static Assets tidak boleh melalui proksi persekitaran pembinaan (pengepala `Authorization` token muat naik ditimpa), jadi `wrangler.production.jsonc` membundel fail klien terus ke dalam Worker (`scripts/embed-assets.ts` → `src/worker/assets.gen.ts`, entri `src/worker/prod-entry.ts`). Saiz ~740 KB gzip, di bawah had Worker. Kekalkan kedua-dua fail selaras (D1, vars).

## Deploy semula
```bash
npm run deploy
```

Migrasi baharu:
```bash
npm run db:migrate:remote
```

## Langkah sebelum pelancaran awam
1. Penyedia e-mel transaksi (cth. Resend, Postmark, Mailgun) → `npx wrangler secret put EMAIL_WEBHOOK_URL -c wrangler.production.jsonc` dan `EMAIL_API_KEY`. Webhook menerima `POST {to, subject, text}` dengan `Authorization: Bearer <EMAIL_API_KEY>`; penyedia yang formatnya berbeza memerlukan penyesuai kecil dalam `sendOtpEmail`.
2. Turnstile: cipta widget untuk hos di atas, tetapkan rahsia, dan tambah widget pada skrin log masuk (belum dibina).
3. Akaun admin: selepas log masuk pertama, `UPDATE accounts SET role='admin' WHERE email='…'` melalui `wrangler d1 execute DB --remote -c wrangler.production.jsonc`.
4. `EMBED_ALLOWED_ORIGINS` – senarai origin rakan yang boleh membenamkan demo (tiada `*`).
5. Domain sendiri (pilihan) + kemas kini `APP_ORIGIN`.
6. Semakan kandungan oleh guru, pengesahan kurikulum, notis privasi/PDPA, polisi penyimpanan data, ujian Safari/iPad.
