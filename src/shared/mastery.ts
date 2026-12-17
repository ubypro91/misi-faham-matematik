import type { SkillArea } from './types.ts';

/**
 * Definisi produk (boleh ditentukur, BUKAN standard KPM):
 * "Dikuasai sementara" = >=80% betul tanpa bantuan pada percubaan pertama, merentas >=10 soalan unik,
 * >=2 sesi (hari berbeza), termasuk sekurang-kurangnya satu soalan transfer.
 */
export const MASTERY_RULE = { minItems: 10, minAccuracy: 0.8, minSessions: 2, needTransfer: true, practiceBelow: 0.6, practiceMinItems: 5 };

export type MasteryStatus = 'belum_dinilai' | 'sedang_belajar' | 'perlu_latihan' | 'dikuasai_sementara';

export const STATUS_LABEL: Record<MasteryStatus, string> = {
  belum_dinilai: 'Belum dinilai',
  sedang_belajar: 'Sedang belajar',
  perlu_latihan: 'Perlu latihan',
  dikuasai_sementara: 'Dikuasai sementara',
};

export const AREA_LABEL: Record<SkillArea, string> = {
  comprehension: 'Faham kehendak soalan',
  data_selection: 'Pilih maklumat',
  operation: 'Pilih operasi',
  model: 'Bina model',
  computation: 'Pengiraan',
  unit: 'Unit',
  checking: 'Semak jawapan',
};

export interface MasteryEvent {
  questionId: string;
  areas: SkillArea[];
  correct: boolean; // percubaan pertama
  hinted: boolean; // guna sebarang petunjuk
  day: string;
  transfer: boolean;
}

export interface AreaMastery {
  area: SkillArea;
  status: MasteryStatus;
  items: number;
  independentCorrect: number;
  accuracy: number;
  sessions: number;
  transfer: boolean;
}

export function computeMastery(events: MasteryEvent[]): AreaMastery[] {
  const areas = Object.keys(AREA_LABEL) as SkillArea[];
  return areas.map((area) => {
    // soalan unik: ambil percubaan pertama terkini bagi setiap ID soalan
    const byQ = new Map<string, MasteryEvent>();
    for (const e of events) if (e.areas.includes(area)) byQ.set(e.questionId, e);
    const list = [...byQ.values()];
    const items = list.length;
    const indep = list.filter((e) => e.correct && !e.hinted).length;
    const accuracy = items ? indep / items : 0;
    const sessions = new Set(list.map((e) => e.day)).size;
    const transfer = list.some((e) => e.transfer && e.correct && !e.hinted);
    let status: MasteryStatus = 'belum_dinilai';
    if (items > 0) {
      if (items >= MASTERY_RULE.minItems && accuracy >= MASTERY_RULE.minAccuracy && sessions >= MASTERY_RULE.minSessions && (!MASTERY_RULE.needTransfer || transfer)) {
        status = 'dikuasai_sementara';
      } else if (items >= MASTERY_RULE.practiceMinItems && accuracy < MASTERY_RULE.practiceBelow) {
        status = 'perlu_latihan';
      } else {
        status = 'sedang_belajar';
      }
    }
    return { area, status, items, independentCorrect: indep, accuracy, sessions, transfer };
  });
}

/** Selang ulang kaji berjarak (hari). */
export const REVIEW_INTERVALS = [1, 3, 7, 14];
