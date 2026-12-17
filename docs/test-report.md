# Laporan ujian (dijalankan secara lokal, 17 Dis 2026)

| Semakan | Arahan | Keputusan |
|---|---|---|
| TypeScript ketat | `npm run typecheck` | ✅ 0 ralat |
| ESLint | `npm run lint` | ✅ 0 ralat, 0 amaran |
| Unit + integrasi | `npm test` | ✅ 26/26 (8 unit, 18 integrasi API dengan D1 sebenar-SQLite) |
| E2E pelayar | `npm run test:e2e` | ✅ 13/13 (Chromium) – 2.3 minit |
| Bina production | `npm run build` | ✅ JS utama 126.5 KB gzip (bajet ≤ 250 KB); ruang ibu bapa 5.5 KB & admin 1.6 KB dimuat malas; CSS 4.6 KB |

## Liputan e2e
1. Landing pada 320 / 375 / 768 / 1024 / 1440 px – tiada limpahan mendatar, tiada ralat konsol.
2. Pengepala keselamatan: CSP, `frame-ancestors 'none'` + `X-Frame-Options: DENY` di luar embed; embed guna allowlist (tiada `*`).
3. `/parent` tanpa sesi → `/login`.
4. Demo embed 375 px: 1 level penuh 5/5 → kad markah.
5. Jawapan salah → “Semak semula” → salah lagi → jawapan & penyelesaian ditunjukkan → boleh teruskan.
6. **Semua 13 jenis aktiviti** dijawab melalui UI sebenar (ketik kad→kotak, garis padanan, pilihan) – 48 level / 240 soalan merentas Tahun 1–4 dan 8 dunia pada 360 px; pelayan menerima setiap jawapan betul.
7. Ibu bapa: OTP + PIN → pilih profil → level 1 penuh → 5/5, 3 bintang → level 2 dibuka → koleksi → laporan mengandungi data sebenar.
8. Pairing: pautan + kod → menunggu → ibu bapa “Benarkan” → tablet (sentuh, 768 px) masuk ke profil; `/parent` disekat (API 403); ketik untuk main; “Batal akses” menamatkan sesi peranti.
9. Reduced motion + papan kekunci sahaja: pilih profil & buka level dengan Enter; fokus berpindah ke butang mula.

## Liputan integrasi (API)
OTP/PIN/kod diguna semula; OTP tidak didedahkan di production; CSRF; IDOR antara akaun; had profil; skor/bintang/XP/sticker idempotent; skor 0–2 tidak membuka level tetapi diraikan + baris ulang kaji; cubaan kedua hanya selepas salah; medan klien palsu diabaikan; pairing (tamat, ulang, batal, dua peranti serentak); laporan + PDF laporan + PDF sijil; ranking opt-in & seri; eksport & padam akaun; admin terasing + varian pengganti; demo hanya level 1–3; CSP embed.

## Pepijat ditemui & dibaiki semasa ujian
- Ketik kad yang sudah berada dalam kotak semasa kad lain dipilih mengeluarkan kad itu (bukan meletakkan kad dipilih). Dibaiki dalam `DndBoard.tsx`; dilindungi oleh ujian #6.
- Slot susunan terlalu sempit untuk kad langkah panjang (CSS).
- Peta terlalu besar pada desktop (kini maks 560 px).

## Tidak diuji / had
- **Safari / iPad / WebKit**: enjin WebKit tidak tersedia dalam persekitaran ini. Perlu ujian manual pada iPad sebenar (seret & lepas sentuhan, TTS, audio).
- Pembaca skrin sebenar (VoiceOver/TalkBack) – hanya label ARIA & aliran papan kekunci disemak.
- Seret dengan tetikus/jari (ujian memandu laluan ketik; seret dnd-kit tidak diautomasi).
- Penghantaran e-mel OTP sebenar & Turnstile (memerlukan rahsia production).
- Prestasi pada peranti bajet sebenar (Lighthouse tidak dijalankan).
