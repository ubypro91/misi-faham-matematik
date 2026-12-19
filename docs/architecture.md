# Seni bina & keputusan reka bentuk

## Komponen
```
Pelayar (React SPA)  ──fetch /api──▶  Cloudflare Worker (Hono)  ──▶  D1 (SQLite)
        ▲                                   │
        └──────── aset statik (dist/) ◀─────┘  (run_worker_first: semua respons melalui Worker → pengepala keselamatan)
```

| Lapisan | Fail utama |
|---|---|
| Kandungan (dikongsi, tetapi hanya `types.ts`/`config.ts` diimport oleh klien) | `src/shared/content/{lexicon,stories,builders,levels}.ts`, `src/shared/grading.ts`, `src/shared/mastery.ts`, `src/shared/rewards.ts` |
| API | `src/worker/app.ts`, `src/worker/routes/{auth,play,pair,parent,admin,demo}.ts`, `src/worker/pdf.ts`, `src/worker/index.ts` |
| Klien | `src/client/App.tsx`, `src/client/screens/*`, `src/client/game/*`, `src/client/art/*` |
| Skema | `migrations/0001_init.sql`; kandungan `migrations/0002_seed_content.sql` (dijana) |

## Keputusan

1. **Kandungan dijana deterministik daripada ID.** `1.0.0|g1-w2-l3|q4|v1` → RNG mulberry32 yang dibenih dengan hash ID → cerita, token, sasaran, jawapan, petunjuk. Kelebihan: tiada jawapan dalam bundle klien, setiap soalan boleh diaudit/dihasilkan semula, versi kandungan jelas, soalan rosak boleh dinyahaktif dan diganti dengan varian `v2` tanpa memadam sejarah percubaan.
2. **Pelayan ialah sumber kebenaran.** Klien hanya menghantar `{qIndex, tryNo, response, activeMs}`. Pelayan menyemak token wujud, tiada guna dua kali, kapasiti, kemudian menggred. Skor/XP/bintang/unlock/ganjaran dikira di `finalizeAttempt`. Medan seperti `correct`, `score`, `xp` dari klien diabaikan (diuji).
3. **Idempotensi.** `attempts UNIQUE(profile_id, client_attempt_id)`, `answer_events UNIQUE(attempt_id,q_index,try_no)`, `xp_ledger`/`reward_grants` dengan kunci sumber unik + `INSERT OR IGNORE`, dan `UPDATE attempts … WHERE finished_at IS NULL` sebagai kunci tamat. Cubaan semula rangkaian tidak menggandakan XP/sticker.
4. **Dua jenis sesi.** `parent` (daftar dengan kod akses pembelian + e-mel + PIN; log masuk e-mel + PIN; PIN PBKDF2 juga menaikkan sesi 15 minit untuk ruang ibu bapa) dan `device` (hasil pairing; berskop kepada profil tertentu; tidak boleh dinaikkan). Token sesi rawak 32 bait, disimpan sebagai SHA-256; kuki `HttpOnly; SameSite=Lax; Secure` (kecuali dev).
5. **Pairing.** Pautan `…/pair#t=<token>` (token dalam fragmen → tidak dihantar ke pelayan/log rujukan) + kod 8 aksara berasingan, kedua-duanya dihash, tamat 10 minit, sekali guna, perlu kelulusan ibu bapa pada peranti asal. Pembatalan peranti memadam sesinya serta-merta.
6. **CSRF.** Semua kaedah tidak selamat memerlukan `Origin` sama (atau `APP_ORIGIN`) dan badan JSON.
7. **Had kadar** disimpan dalam jadual D1 (`rate_limits`) – daftar per IP, log masuk per e-mel/IP, semakan PIN, pairing, demo.
8. **Penguasaan** (definisi produk, boleh ditentukur): ≥10 item unik, ≥80% betul tanpa bantuan pada cubaan pertama, ≥2 sesi, termasuk item transfer → “dikuasai sementara”. Ulang kaji berjarak 1/3/7/14 hari.
9. **Zon masa** laporan/minggu: Asia/Kuala_Lumpur.
10. **Tiada pihak ketiga dalam mod anak**: tiada analitik, iklan, CDN fon (Nunito dihoskan sendiri), CSP `default-src 'self'`.
11. **Vite + wrangler berasingan.** Plugin Vite Cloudflare versi terkini tidak lagi membaca `wrangler.jsonc` (memerlukan `cloudflare.config.ts` melalui CLI `cf`). Untuk mengelak memasang alat baharu tanpa kelulusan, klien dibina dengan Vite biasa dan Worker dijalankan dengan `wrangler dev`/`wrangler deploy` yang menghidangkan `dist/`.

## Model data (ringkas)
`accounts` → `child_profiles` → `attempts` → `answer_events`/`hint_events`; `level_progress` (bintang terbaik), `skill_mastery`, `review_queue`, `xp_ledger`, `reward_grants`, `leaderboard_events`, `certificates`; `devices`, `pairing_tokens`, `parent_sessions`; `question_versions`, `levels`, `worlds`, `skills`, `curriculum_versions`; `audit_events`, `rate_limits`.
