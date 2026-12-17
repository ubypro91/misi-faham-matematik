// Katalog ganjaran kosmetik. Tiada pembelian, tiada rawak: setiap item ada kriteria jelas.
export interface RewardDef { id: string; kind: 'sticker' | 'accessory' | 'trophy'; name: string; criteria: string; art: string; sort: number }

const STICKER_NAMES = [
  'Bintang Pagi', 'Kancil Cerdik', 'Pelangi Nombor', 'Roket Kecil', 'Bunga Raya', 'Penyu Comel', 'Wau Bulan', 'Ketupat Ceria',
  'Burung Kenyalang', 'Gajah Pintar', 'Awan Gembira', 'Durian Berani', 'Bulan Sabit', 'Kapal Layar', 'Rama-rama', 'Pokok Ajaib',
  'Ikan Emas', 'Kucing Detektif', 'Matahari', 'Mahkota Kertas', 'Teropong', 'Kompas', 'Peta Harta', 'Lampu Idea',
];

export const REWARDS: RewardDef[] = [
  ...STICKER_NAMES.map((name, i) => ({
    id: `st-${i + 1}`, kind: 'sticker' as const, name,
    criteria: `Diberi mengikut turutan apabila menamatkan level baharu buat kali pertama (milestone ke-${i + 1}).`,
    art: `sticker${(i % 12) + 1}`, sort: i + 1,
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    id: `perfect-w${i + 1}`, kind: 'sticker' as const, name: `Sempurna Dunia ${i + 1}`,
    criteria: `Dapatkan 5/5 pada percubaan pertama tanpa melihat contoh jawapan dalam Dunia ${i + 1}.`, art: 'perfect', sort: 100 + i,
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    id: `trophy-w${i + 1}`, kind: 'trophy' as const, name: `Trofi Checkpoint Dunia ${i + 1}`,
    criteria: `Lulus checkpoint (level 10) Dunia ${i + 1} dengan sekurang-kurangnya 3/5.`, art: 'trophy', sort: 200 + i,
  })),
  { id: 'acc-topi', kind: 'accessory', name: 'Topi Detektif', criteria: 'Kumpul 10 bintang unik.', art: 'hat', sort: 300 },
  { id: 'acc-cermin', kind: 'accessory', name: 'Cermin Mata Bulat', criteria: 'Kumpul 25 bintang unik.', art: 'glasses', sort: 301 },
  { id: 'acc-jubah', kind: 'accessory', name: 'Jubah Juara', criteria: 'Kumpul 50 bintang unik.', art: 'cape', sort: 302 },
  { id: 'acc-mahkota', kind: 'accessory', name: 'Mahkota Matematik', criteria: 'Kumpul 100 bintang unik.', art: 'crown', sort: 303 },
  { id: 'usaha', kind: 'sticker', name: 'Pejuang Usaha', criteria: 'Tamatkan satu level walaupun belum dapat bintang. Usaha itu hebat!', art: 'effort', sort: 400 },
  { id: 'konsisten', kind: 'sticker', name: 'Rajin Berlatih', criteria: 'Berlatih pada 3 hari yang berbeza.', art: 'calendar', sort: 401 },
];

export const STAR_ACCESSORIES: [number, string][] = [[10, 'acc-topi'], [25, 'acc-cermin'], [50, 'acc-jubah'], [100, 'acc-mahkota']];
