import type { IconKey } from '../types.ts';

// Nama watak pelbagai kaum Malaysia (nama panggilan rekaan, tiada individu sebenar).
export const NAMES = [
  'Aiman', 'Mei Ling', 'Kavitha', 'Farah', 'Arjun', 'Siti', 'Wei Jie', 'Nurul', 'Daniel',
  'Priya', 'Hafiz', 'Aishah', 'Jia Hui', 'Ravi', 'Zara', 'Imran', 'Li Wen', 'Sofea', 'Kumar', 'Iqbal',
] as const;

export interface ObjectNoun {
  noun: string;
  cl: string; // penjodoh bilangan
  icon: IconKey;
  container: string; // bekas yang sesuai
  colorPair?: [string, string];
}

export const OBJECTS: ObjectNoun[] = [
  { noun: 'epal', cl: 'biji', icon: 'apple', container: 'bakul', colorPair: ['merah', 'hijau'] },
  { noun: 'oren', cl: 'biji', icon: 'orange', container: 'bakul' },
  { noun: 'guli', cl: 'biji', icon: 'marble', container: 'bekas', colorPair: ['biru', 'kuning'] },
  { noun: 'bola', cl: 'biji', icon: 'ball', container: 'kotak', colorPair: ['merah', 'biru'] },
  { noun: 'kuih', cl: 'keping', icon: 'cake', container: 'pinggan' },
  { noun: 'buku', cl: 'buah', icon: 'book', container: 'rak' },
  { noun: 'pensel', cl: 'batang', icon: 'pencil', container: 'bekas pensel', colorPair: ['merah', 'biru'] },
  { noun: 'pemadam', cl: 'biji', icon: 'eraser', container: 'kotak' },
  { noun: 'ikan', cl: 'ekor', icon: 'fish', container: 'akuarium' },
  { noun: 'burung', cl: 'ekor', icon: 'bird', container: 'sangkar' },
  { noun: 'bunga', cl: 'kuntum', icon: 'flower', container: 'pasu', colorPair: ['merah', 'kuning'] },
  { noun: 'belon', cl: 'biji', icon: 'balloon', container: 'ikatan', colorPair: ['merah', 'biru'] },
  { noun: 'setem', cl: 'keping', icon: 'stamp', container: 'album' },
  { noun: 'kad', cl: 'keping', icon: 'card', container: 'sampul', colorPair: ['merah', 'hijau'] },
  { noun: 'gula-gula', cl: 'biji', icon: 'candy', container: 'balang', colorPair: ['merah', 'kuning'] },
  { noun: 'kereta mainan', cl: 'buah', icon: 'car', container: 'kotak' },
  { noun: 'cawan', cl: 'biji', icon: 'cup', container: 'dulang' },
  { noun: 'telur', cl: 'biji', icon: 'egg', container: 'bekas telur' },
];

export const PLACES = [
  'kantin sekolah', 'pasar pagi', 'kedai buku', 'taman permainan', 'kelas', 'rumah nenek', 'kebun', 'perpustakaan',
] as const;

export const GIVERS = ['ibu', 'ayah', 'nenek', 'abang', 'kakak', 'cikgu', 'pak cik', 'mak cik'] as const;

/** Item kedai dengan harga asas (ringgit) – konteks wang Malaysia. */
export const SHOP_ITEMS = [
  { name: 'sebatang pensel', short: 'pensel', base: 1 },
  { name: 'sebuah buku latihan', short: 'buku latihan', base: 3 },
  { name: 'sebotol air', short: 'air', base: 2 },
  { name: 'sebungkus nasi lemak', short: 'nasi lemak', base: 3 },
  { name: 'sebiji bola', short: 'bola', base: 8 },
  { name: 'sebuah beg sekolah', short: 'beg', base: 25 },
  { name: 'sepasang kasut sukan', short: 'kasut', base: 40 },
  { name: 'sebuah kamus', short: 'kamus', base: 15 },
  { name: 'sekotak krayon', short: 'krayon', base: 5 },
  { name: 'seikat sayur', short: 'sayur', base: 2 },
] as const;

export const MEASURE_THINGS = {
  length: [
    { a: 'reben merah', b: 'reben biru', q: 'panjang' },
    { a: 'tali Aiman', b: 'tali Siti', q: 'panjang' },
    { a: 'jalan ke kantin', b: 'jalan ke perpustakaan', q: 'jarak' },
  ],
  mass: [
    { a: 'beg beras', b: 'beg gula', q: 'jisim' },
    { a: 'tembikai', b: 'nanas', q: 'jisim' },
  ],
  volume: [
    { a: 'botol jus oren', b: 'botol air sirap', q: 'isi padu' },
    { a: 'baldi biru', b: 'baldi merah', q: 'isi padu' },
  ],
} as const;

export const IRRELEVANT_FACTS = [
  (n: number, who: string) => `${who} berumur ${n} tahun.`,
  (n: number) => `Kelas mereka mempunyai ${n} buah kerusi.`,
  (n: number, who: string) => `${who} tinggal di rumah nombor ${n}.`,
  (n: number) => `Hari itu ialah hari ke-${n} cuti sekolah.`,
] as const;
