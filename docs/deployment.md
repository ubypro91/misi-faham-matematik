# Deployment

## Status semasa (17 Dis 2026)
- **URL:** https://misi-faham-matematik.ubypro91.workers.dev (Cloudflare Workers, workers.dev)
- **D1:** `misi-faham-matematik` (`d60dc980-bd9f-4050-bd42-8d9dd469f3af`, rantau APAC) – migrasi `0001_init` + `0002_seed_content` (1,600 soalan) telah dijalankan. Data demo/akaun ujian **tidak** dimasukkan.
- `ENVIRONMENT=production`.
- **Akses ibu bapa (tiada e-mel, tiada Turnstile):**
  - Pembelian di Sellhiz → pautan produk `https://misi-faham-matematik.ubypro91.workers.dev/mula?kod=<ACCESS_CODE>`.
  - Kali pertama: kod akses + e-mel (nama log masuk sahaja) + PIN penjaga → akaun dicipta.
  - Seterusnya (mana-mana peranti): e-mel + PIN. Peranti anak juga boleh disambung dengan kod pasangan.
  - Rahsia `ACCESS_CODE` (Workers & Pages → misi-faham-matematik → Settings → Variables and Secrets → *Secret*, atau `npx wrangler secret put ACCESS_CODE -c wrangler.production.jsonc`). Tanpanya `/api/auth/register` membalas 503.
- **Berfungsi tanpa konfigurasi tambahan:** laman utama, demo `/embed/game` (level 1–3, tiada data disimpan), API kesihatan/konfigurasi, log masuk akaun sedia ada.

## Menukar kod akses
Kod dikongsi oleh semua pembeli. Jika tersebar, tukar tanpa memutuskan pembeli yang sedang mendaftar:
1. Tetapkan `ACCESS_CODE=LAMA,BARU` (kedua-dua diterima).
2. Kemas kini pautan produk Sellhiz kepada `…/mula?kod=BARU`.
3. Selepas beberapa hari, tetapkan `ACCESS_CODE=BARU`.
Akaun yang sudah wujud tidak terjejas (log masuk guna e-mel + PIN).

## Reset PIN (ibu bapa terlupa)
Tiada e-mel pemulihan. Sahkan pembeli (e-mel pesanan Sellhiz), kemudian tetapkan PIN sementara:
```bash
node scripts/pin-reset.ts ibu@contoh.my 4826
```
Skrip mencetak arahan `wrangler d1 execute` untuk dijalankan. Beritahu ibu bapa PIN sementara itu; mereka boleh terus log masuk dengan e-mel + PIN tersebut.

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
1. Tetapkan rahsia `ACCESS_CODE` dan pautan produk Sellhiz `…/mula?kod=…`.
2. Akaun admin: selepas daftar, `UPDATE accounts SET role='admin' WHERE email='…'` melalui `wrangler d1 execute DB --remote -c wrangler.production.jsonc`.
3. `EMBED_ALLOWED_ORIGINS` – senarai origin rakan yang boleh membenamkan demo (tiada `*`).
4. Domain sendiri (pilihan) + kemas kini `APP_ORIGIN`.
5. Semakan kandungan oleh guru, pengesahan kurikulum, notis privasi/PDPA, polisi penyimpanan data, ujian Safari/iPad.
