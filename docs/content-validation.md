# Validasi kandungan

## Bilangan (dijana dan disahkan oleh `tests/unit/content.test.ts`)

| | Jumlah |
|---|---|
| Soalan teras | **1,600** (4 tahun × 8 dunia × 10 level × 5) |
| Seret & lepas | 1,043 (65.2%) |
| Susunan | 240 (15.0%) |
| Padanan | 240 (15.0%) |
| Objektif | 77 (4.8%) |

Mengikut jenis aktiviti: roles 220, answer_dnd 252, sentence_dnd 216, bar 193, ask 100, model_objects 62, steps_seq 124, sentence_seq 116, match_op 152, match_model 56, match_unit 32, mcq_sentence 51, mcq_check 26.

Latihan (practice) dan ujian permulaan (placement) dijana daripada seed tanpa had; 200 seed setiap jenis diuji.

## Semakan automatik bagi setiap soalan
- Tepat 5 soalan setiap level; ID unik; deterministik.
- Kunci jawapan menggred dirinya sendiri sebagai betul (`correctResponse` → `gradeResponse`).
- Setiap token yang dirujuk wujud; kapasiti sasaran dipatuhi; tiada token jawapan berganda.
- Tiada `undefined`/`NaN`/`null`/teks pemegang tempat dalam teks yang dipaparkan.
- Jawapan salah biasa (operasi salah, data tidak relevan, unit salah, susunan salah) menghasilkan `errorTag` yang betul.
- Julat nombor ikut konfigurasi tahun (cth. Tahun 1 tambah/tolak ≤ 20; tiada darab/bahagi wajib Tahun 1).
- E2E: 240 soalan (48 level demo, semua 13 jenis aktiviti, semua tahun & dunia) dijawab melalui UI sebenar dan diterima pelayan.

## Belum dibuat (perlu manusia)
- **Semakan pedagogi & bahasa oleh guru** – semua soalan berstatus `review` dalam `question_versions`. Gunakan `/admin` untuk pratonton, lulus (`published`) atau nyahaktif (varian pengganti dijana automatik).
- **Pengesahan kurikulum** terhadap KP2027 (Tahun 1) dan DSKP KSSR Semakan 2017 (Tahun 2–4): sumber `bpk.moe.gov.my` / `www.moe.gov.my` tidak boleh dicapai dari persekitaran ini. Semua baris `docs/curriculum-map.csv` bertanda `belum_disahkan`, lajur kod SK/SP sengaja kosong.
- Semakan kepelbagaian nama/budaya dan kesesuaian konteks oleh penyemak tempatan.
- Rakaman suara manusia (kini TTS peranti sahaja, jika ada).

## Percubaan capaian sumber rasmi (17 Dis 2026)
- Hos `bpk.moe.gov.my` dan `www.moe.gov.my` dibenarkan dalam rangkaian persekitaran.
- `bpk.moe.gov.my`: sambungan tiada respons (tamat masa).
- `www.moe.gov.my`: dilindungi halaman cabaran anti-bot (Incapsula), dokumen tidak boleh dimuat turun secara automatik.
- Keputusan: status kekal **belum disahkan**. Pemilik/guru perlu memuat turun DSKP/KP2027 secara manual dan memadankan `docs/curriculum-map.csv` (lajur kod_SK/kod_SP).
