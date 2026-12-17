import type { Grade, WorldInfo } from './types.ts';

/**
 * Konfigurasi kurikulum. Versi & tahun kuat kuasa disimpan sebagai konfigurasi supaya boleh
 * ditukar apabila kohort beralih kepada KP2027.
 *
 * STATUS: BELUM DISAHKAN. Dokumen rasmi BPK/KPM tidak dapat dicapai semasa pembinaan
 * (rangkaian disekat). Julat nombor & operasi di bawah ialah ANDAIAN REKA BENTUK konservatif
 * yang perlu disemak oleh guru Matematik dan dokumen DSKP/KP2027 sebelum penerbitan awam.
 * Tiada kod SK/SP direka.
 */
export const CURRICULUM = {
  session: 2027,
  verified: false,
  byGrade: {
    1: { version: 'KP2027-Matematik-Tahun1', effectiveYear: 2027 },
    2: { version: 'KSSR-Semakan-2017-DSKP-Matematik-Tahun2', effectiveYear: 2017 },
    3: { version: 'KSSR-Semakan-2017-DSKP-Matematik-Tahun3', effectiveYear: 2017 },
    4: { version: 'KSSR-Semakan-2017-DSKP-Matematik-Tahun4', effectiveYear: 2017 },
  } as Record<Grade, { version: string; effectiveYear: number }>,
} as const;

export const CONTENT_VERSION = '1.0.0';

export interface GradeConfig {
  /** Had nombor bagi masalah tambah/tolak: [aras awal, aras lanjut] */
  addSubMax: [number, number];
  /** Operasi darab/bahagi diperkenalkan? (false = prasyarat/pengayaan sahaja) */
  mulDiv: boolean;
  tables: number[];
  /** Had hasil darab / dividen */
  mulMax: number;
  moneyMaxRinggit: number;
  useSen: boolean;
  time: 'none' | 'hours' | 'five-minutes';
  twoStep: boolean;
  lengthUnits: string[];
  massUnits: string[];
  volumeUnits: string[];
}

export const GRADE_CONFIG: Record<Grade, GradeConfig> = {
  1: {
    addSubMax: [10, 20],
    mulDiv: false,
    tables: [2, 5],
    mulMax: 20,
    moneyMaxRinggit: 10,
    useSen: false,
    time: 'none',
    twoStep: false,
    lengthUnits: ['klip kertas'],
    massUnits: [],
    volumeUnits: [],
  },
  2: {
    addSubMax: [100, 1000],
    mulDiv: true,
    tables: [2, 3, 4, 5, 10],
    mulMax: 50,
    moneyMaxRinggit: 100,
    useSen: true,
    time: 'hours',
    twoStep: false,
    lengthUnits: ['cm', 'm'],
    massUnits: ['kg'],
    volumeUnits: ['l'],
  },
  3: {
    addSubMax: [1000, 10000],
    mulDiv: true,
    tables: [2, 3, 4, 5, 6, 7, 8, 9, 10],
    mulMax: 100,
    moneyMaxRinggit: 1000,
    useSen: true,
    time: 'five-minutes',
    twoStep: true,
    lengthUnits: ['cm', 'm'],
    massUnits: ['g', 'kg'],
    volumeUnits: ['ml', 'l'],
  },
  4: {
    addSubMax: [10000, 100000],
    mulDiv: true,
    tables: [2, 3, 4, 5, 6, 7, 8, 9, 10],
    mulMax: 1000,
    moneyMaxRinggit: 10000,
    useSen: true,
    time: 'five-minutes',
    twoStep: true,
    lengthUnits: ['mm', 'cm', 'm', 'km'],
    massUnits: ['g', 'kg'],
    volumeUnits: ['ml', 'l'],
  },
};

export const WORLDS: WorldInfo[] = [
  { id: 1, name: 'Kampung Detektif Soalan', short: 'Kampung Detektif', focus: 'Faham cerita & kehendak soalan', color: '#7454E8', accent: '#B9A8FF' },
  { id: 2, name: 'Hutan Maklumat', short: 'Hutan Maklumat', focus: 'Pilih maklumat penting', color: '#2FA97A', accent: '#6ED6A7' },
  { id: 3, name: 'Kota Operasi', short: 'Kota Operasi', focus: 'Pilih operasi & ayat matematik', color: '#E0644F', accent: '#FF8C78' },
  { id: 4, name: 'Pulau Model Visual', short: 'Pulau Model', focus: 'Objek, bar model & kumpulan', color: '#2B9ED6', accent: '#58C7F3' },
  { id: 5, name: 'Lembah Tambah & Tolak', short: 'Lembah Tambah Tolak', focus: 'Gabung, ubah, banding', color: '#C99A12', accent: '#FFD66B' },
  { id: 6, name: 'Gunung Darab & Bahagi', short: 'Gunung Darab Bahagi', focus: 'Kumpulan sama banyak & kongsi', color: '#8A5CD6', accent: '#CDB6FF' },
  { id: 7, name: 'Bandar Matematik Harian', short: 'Bandar Harian', focus: 'Wang, masa & ukuran', color: '#1E8C8C', accent: '#7FDCDC' },
  { id: 8, name: 'Istana Juara KBAT', short: 'Istana KBAT', focus: 'Strategi, semak & cabaran', color: '#C2477A', accent: '#FF9CC4' },
];

export const LEVELS_PER_WORLD = 10;
export const QUESTIONS_PER_LEVEL = 5;
export const MAX_PROFILES_DEFAULT = 5;

export function levelKey(grade: Grade, world: number, level: number): string {
  return `g${grade}-w${world}-l${level}`;
}

export function parseLevelKey(key: string): { grade: Grade; world: number; level: number } | null {
  const m = /^g([1-4])-w([1-8])-l(10|[1-9])$/.exec(key);
  if (!m) return null;
  return { grade: Number(m[1]) as Grade, world: Number(m[2]), level: Number(m[3]) };
}

export function starsFor(score: number): number {
  return score >= 5 ? 3 : score === 4 ? 2 : score === 3 ? 1 : 0;
}

export const UNLOCK_MIN_SCORE = 3;
