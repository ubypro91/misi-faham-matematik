// Jenis data kongsi antara klien dan server.
// PENTING: fail ini TIDAK mengandungi jawapan. Klien hanya mengimport jenis "Public*".

export type Grade = 1 | 2 | 3 | 4;
export type QType = 'dnd' | 'sequence' | 'match' | 'mcq';
export type ErrorTag =
  | 'wrong_operation'
  | 'irrelevant_data'
  | 'quantity_role'
  | 'model_mismatch'
  | 'arithmetic_error'
  | 'unit_error'
  | 'sequence_error'
  | 'unknown';

/** Bidang kemahiran yang dijejak per anak (bukan kod KPM). */
export type SkillArea =
  | 'comprehension'
  | 'data_selection'
  | 'operation'
  | 'model'
  | 'computation'
  | 'unit'
  | 'checking';

export type IconKey =
  | 'apple' | 'orange' | 'marble' | 'ball' | 'cake' | 'book' | 'pencil' | 'eraser'
  | 'fish' | 'bird' | 'flower' | 'balloon' | 'stamp' | 'card' | 'candy' | 'car'
  | 'cup' | 'egg' | 'coin' | 'note' | 'chair' | 'clip' | 'star';

export interface PublicToken {
  id: string;
  label: string;
  /** Ikon SVG jika token ialah objek konkrit. */
  icon?: IconKey;
  kind?: 'object' | 'number' | 'operator' | 'text' | 'unit';
}

export interface PublicTarget {
  id: string;
  label: string;
  capacity: number;
  /** Paparan: 'slot' kecil, 'bin' bakul/pinggan besar, 'bar' bahagian bar model. */
  display: 'slot' | 'bin' | 'bar';
  /** Lebar relatif untuk bar model (0-1). */
  barWidth?: number;
  barRow?: number;
  /** Objek yang sedia ada (tidak boleh diseret), cth. epal yang sudah dalam bakul. */
  preset?: { icon: IconKey; count: number };
}

export type VisualSpec =
  | { kind: 'none' }
  | { kind: 'objects'; groups: { label: string; icon: IconKey; count: number; crossed?: number }[] }
  | { kind: 'clock'; hour: number; minute: number }
  | { kind: 'money'; ringgit: number[]; sen: number[] };

export interface PublicQuestion {
  id: string;
  type: QType;
  kind: string;
  skillId: string;
  areas: SkillArea[];
  title: string;
  story: string;
  instruction: string;
  visual: VisualSpec;
  /** dnd */
  tokens?: PublicToken[];
  targets?: PublicTarget[];
  /** Susun atur ayat: teks tetap & rujukan sasaran, cth. [{target:'s0'}, '=', {target:'s1'}] */
  frame?: (string | { target: string })[];
  /** Label kawasan token sumber, cth. 'Bakul Aiman'. */
  poolLabel?: string;
  /** Susunan: token disusun dalam satu baris. */
  items?: PublicToken[];
  /** Padanan */
  left?: PublicToken[];
  right?: PublicToken[];
  /** Objektif */
  options?: PublicToken[];
  /** Teks untuk dibaca oleh audio (TTS peranti). */
  audioText: string;
  hintCount: number;
}

/** Respons murid yang dihantar ke server. Hanya ID token; server memetakan ke nilai. */
export type QuestionResponse =
  | { type: 'dnd'; placements: Record<string, string[]> }
  | { type: 'sequence'; order: string[] }
  | { type: 'match'; pairs: Record<string, string> }
  | { type: 'mcq'; choice: string };

export interface GradeResult {
  correct: boolean;
  errorTag: ErrorTag | null;
  /** ID sasaran/item yang perlu disemak semula (untuk highlight). */
  wrongIds: string[];
  explain: string;
}

export interface WorldInfo {
  id: number;
  name: string;
  short: string;
  focus: string;
  color: string;
  accent: string;
}

export interface LevelSummary {
  key: string;
  grade: Grade;
  world: number;
  level: number;
  skillId: string;
  skillName: string;
  isCheckpoint: boolean;
  track: 'kurikulum' | 'prasyarat' | 'pengayaan';
}
