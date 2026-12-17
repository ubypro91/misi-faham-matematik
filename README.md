# Misi Faham Matematik

> **Bukan Sekadar Pandai Mengira, Tetapi Pandai Memahami Soalan Matematik!**

Game web pendidikan untuk murid **Tahun 1–4** (Bahasa Melayu Malaysia) yang melatih **penyelesaian masalah berayat** melalui langkah Polya (Faham → Rancang → Selesaikan → Semak) dan pendekatan Konkrit–Piktorial–Abstrak (objek, model bar, ayat matematik).

- 8 dunia × 10 level × 5 soalan × 4 tahun = **1,600 soalan teras** (dijana deterministik, disemak automatik)
- Jenis soalan: seret & lepas 65%, susunan 15%, padanan 15%, objektif 5%
- Profil anak di bawah akaun ibu bapa, peta level, bintang/XP/sticker, latihan ulang kaji, laporan ibu bapa (PDF), sijil (PDF), pairing peranti, ranking pilihan (opt-in), mod demo boleh dibenam (iframe)

> ⚠️ **Status kurikulum: BELUM DISAHKAN.** Julat nombor & topik ialah andaian produk. Dokumen rasmi BPK/KPM (KP2027 Tahun 1; KSSR Semakan 2017 DSKP Tahun 2–4) tidak dapat dicapai dari persekitaran pembinaan. Tiada kod SK/SP dituntut. Lihat [`docs/curriculum-map.csv`](docs/curriculum-map.csv). Produk ini **tidak** berafiliasi dengan atau disahkan oleh KPM.

## Mula pantas (lokal)

Keperluan: Node 22+.

```bash
npm install
```

```bash
cp .env.example .dev.vars
```

```bash
npm run setup:local
```

```bash
npm run build && npx wrangler dev --port 8787
```

Buka http://127.0.0.1:8787.

### Akaun ujian (data seed lokal sahaja)

| Peranan | E-mel | PIN penjaga |
|---|---|---|
| Ibu bapa (3 profil anak: Aina T1, Ravi T3, Mei Ling T2) | `parent@contoh.test` | `1234` |
| Admin kandungan | `admin@contoh.test` | `1234` |

Langkah log masuk: **Log masuk** → masukkan e-mel → **Hantar kod** → kod 6 digit dipaparkan di skrin (hanya kerana `ENVIRONMENT=development` + `DEV_OTP_ECHO=1`) → **Sahkan** → masukkan PIN `1234`.

Ini **bukan** pintasan auth: aliran OTP + PIN yang sama digunakan di production; cuma kod dipaparkan dan bukannya dihantar melalui e-mel. Dalam production (`ENVIRONMENT=production`, lalai dalam `wrangler.jsonc`) kod tidak pernah dipaparkan (ada ujian integrasi untuk ini).

### Mod dev dengan HMR

```bash
npx wrangler dev --port 8787
```

```bash
npm run dev
```

Vite (http://localhost:5173) memproksi `/api` ke Worker.

## Skrip

| Skrip | Fungsi |
|---|---|
| `npm run typecheck` | TypeScript ketat |
| `npm run lint` | ESLint |
| `npm test` | Ujian unit + integrasi (Vitest; D1 disimulasi dengan `node:sqlite`) |
| `npm run test:e2e` | Playwright (Chromium) – menjalankan pelayan terasing dengan pangkalan data baharu di port 8788 |
| `npm run content:seed` | Jana semula `migrations/0002_seed_content.sql` daripada penjana kandungan |
| `node scripts/gen-curriculum-map.ts` | Jana semula `docs/curriculum-map.csv` |
| `npm run setup:local` | Migrasi D1 lokal + data demo |

## Seni bina ringkas

- **Klien**: React 19 + TypeScript + Vite, React Router, dnd-kit (seret/ketik/papan kekunci), canvas-confetti. Ruang ibu bapa & admin dimuat secara malas.
- **Pelayan**: satu Cloudflare Worker (Hono + Zod) yang juga menghidangkan aset statik (`run_worker_first`) supaya setiap respons mendapat pengepala keselamatan.
- **Data**: Cloudflare D1 ialah sumber kebenaran. Skor, betul/salah, XP, bintang, buka kunci dan ganjaran dikira **di pelayan sahaja**; jawapan tidak pernah dihantar ke klien sebelum percubaan tamat.
- **Kandungan**: dijana deterministik daripada ID soalan (`versi|level|qN|vN`), jadi soalan boleh diaudit, diversi dan digantikan (varian) tanpa memadam sejarah.

Butiran: [`docs/architecture.md`](docs/architecture.md).

## Benam (iframe)

```html
<iframe src="https://DOMAIN-ANDA/embed/game?tahun=1&dunia=1"
        title="Misi Faham Matematik – Demo"
        style="width:100%;min-height:720px;border:0"
        loading="lazy"></iframe>
```

- Origin induk mesti disenaraikan dalam `EMBED_ALLOWED_ORIGINS` (dipisah koma). Wildcard `*` ditolak. CSP `frame-ancestors` dibina daripada senarai ini hanya untuk `/embed/*`; halaman lain `frame-ancestors 'none'`.
- Mod demo: level 1–3 setiap dunia, tiada akaun, **kemajuan tidak disimpan**, butang "Buka Game Penuh".
- Saiz iframe dihantar melalui `postMessage({type:'mfm:resize', height})` hanya kepada origin dalam senarai benar.

## Kesediaan

| Jenis | Status |
|---|---|
| Fungsi | Berfungsi sepenuhnya secara lokal; diuji (lihat [`docs/test-report.md`](docs/test-report.md)) |
| Kandungan | 1,600 soalan lulus validasi automatik; **semakan manusia & pengesahan kurikulum belum dibuat** (`review_status = review`) |
| Deployment | **Dideploy** ke https://misi-faham-matematik.ubypro91.workers.dev (Worker + D1). Demo berfungsi; **log masuk ibu bapa belum berfungsi** sehingga penyedia e-mel & Turnstile dikonfigurasi – lihat [`docs/deployment.md`](docs/deployment.md) |

## Lesen & kredit

Lihat [`CREDITS.md`](CREDITS.md). Semua ilustrasi (maskot Riko, avatar, ikon objek, peta) ialah SVG asli yang dilukis dalam kod. Fon Nunito (SIL OFL 1.1). Kesan bunyi dijana dengan Web Audio (tiada fail audio berlesen pihak ketiga). Suara menggunakan TTS peranti (Web Speech API) jika tersedia.
