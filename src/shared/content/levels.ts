import { CONTENT_VERSION, GRADE_CONFIG, LEVELS_PER_WORLD, WORLDS, levelKey, parseLevelKey } from '../config.ts';
import { Rng } from '../rng.ts';
import type { ErrorTag, Grade, LevelSummary, QType } from '../types.ts';
import { buildQuestion, KIND_TYPE, type BuildCtx, type FullQuestion, type Kind } from './builders.ts';
import type { Structure } from './stories.ts';

/** Corak jenis interaksi. Setiap 4 level berturut-turut: 13 DnD, 3 susunan, 3 padanan, 1 objektif (65/15/15/5). */
const PATTERNS: QType[][] = [
  ['dnd', 'dnd', 'dnd', 'sequence', 'match'],
  ['dnd', 'dnd', 'match', 'dnd', 'dnd'],
  ['dnd', 'dnd', 'dnd', 'sequence', 'mcq'],
  ['dnd', 'dnd', 'sequence', 'match', 'dnd'],
];

const POOLS: Record<number, Record<QType, Kind[]>> = {
  1: { dnd: ['ask', 'roles', 'answer_dnd', 'ask'], sequence: ['steps_seq'], match: ['match_op'], mcq: ['mcq_sentence'] },
  2: { dnd: ['roles', 'ask', 'roles', 'answer_dnd'], sequence: ['steps_seq'], match: ['match_op'], mcq: ['mcq_sentence'] },
  3: { dnd: ['sentence_dnd', 'roles', 'sentence_dnd', 'answer_dnd'], sequence: ['sentence_seq'], match: ['match_op'], mcq: ['mcq_sentence'] },
  4: { dnd: ['model_objects', 'bar', 'bar', 'sentence_dnd'], sequence: ['sentence_seq'], match: ['match_model'], mcq: ['mcq_sentence'] },
  5: { dnd: ['bar', 'sentence_dnd', 'answer_dnd', 'roles'], sequence: ['sentence_seq'], match: ['match_op'], mcq: ['mcq_check'] },
  6: { dnd: ['model_objects', 'sentence_dnd', 'bar', 'answer_dnd'], sequence: ['sentence_seq'], match: ['match_model'], mcq: ['mcq_sentence'] },
  7: { dnd: ['answer_dnd', 'roles', 'sentence_dnd', 'answer_dnd'], sequence: ['steps_seq'], match: ['match_unit'], mcq: ['mcq_check'] },
  8: { dnd: ['sentence_dnd', 'answer_dnd', 'bar', 'roles'], sequence: ['steps_seq'], match: ['match_op'], mcq: ['mcq_check'] },
};

const STAGES = ['asas', 'asas', 'manipulasi', 'manipulasi', 'rutin', 'rutin', 'variasi', 'variasi', 'transfer', 'checkpoint'] as const;
const STAGE_NAME: Record<(typeof STAGES)[number], string> = {
  asas: 'Demonstrasi berpandu',
  manipulasi: 'Manipulasi & model',
  rutin: 'Soalan rutin',
  variasi: 'Variasi situasi',
  transfer: 'Pemindahan kemahiran',
  checkpoint: 'Checkpoint bebas',
};

function addSub(grade: Grade, level: number): Structure[] {
  const g2 = grade >= 2;
  if (level <= 2) return ['join', 'separate'];
  if (level <= 4) return ['join', 'separate', 'ppw_whole', 'ppw_part'];
  if (level <= 6) return ['ppw_whole', 'ppw_part', 'compare_diff', 'separate'];
  if (level <= 8) return ['compare_diff', 'change_unknown', 'start_unknown', ...(g2 ? (['compare_smaller', 'compare_larger'] as Structure[]) : [])];
  if (level === 9) return ['money_total', 'money_change', 'measure_total', 'change_unknown', 'compare_diff'];
  return ['join', 'separate', 'ppw_part', 'compare_diff', 'change_unknown', 'start_unknown', ...(g2 ? (['compare_smaller'] as Structure[]) : [])];
}

function mulDiv(grade: Grade): Structure[] {
  if (grade === 1) return [];
  return grade === 2 ? ['equal_groups', 'sharing'] : ['equal_groups', 'sharing', 'grouping', 'array'];
}

export function structuresFor(grade: Grade, world: number, level: number): Structure[] {
  const cfg = GRADE_CONFIG[grade];
  switch (world) {
    case 5: {
      const base = addSub(grade, level);
      if (cfg.twoStep && level >= 7) base.push('two_step');
      if (level >= 9) base.push('think_number');
      return base;
    }
    case 6: {
      const md: Structure[] = level <= 2 ? ['equal_groups'] : level <= 4 ? ['sharing'] : level <= 6 ? ['grouping', 'array'] : ['equal_groups', 'sharing', 'grouping'];
      if (grade === 4 && level >= 7) md.push('two_step_md');
      if (level >= 9) md.push('array');
      return md;
    }
    case 7: {
      const time: Structure[] = cfg.time !== 'none' ? ['time_end'] : ['measure_total'];
      if (level <= 2) return ['money_total'];
      if (level <= 4) return ['money_change'];
      if (level <= 6) return ['measure_total', 'measure_diff'];
      if (level <= 8) return [...time, 'measure_diff'];
      return ['money_total', 'money_change', 'measure_total', 'measure_diff', ...time];
    }
    case 8: {
      const two: Structure[] = cfg.twoStep ? ['two_step'] : ['ppw_part'];
      if (level <= 2) return grade >= 2 ? ['compare_smaller', 'compare_larger'] : ['compare_diff', 'change_unknown'];
      if (level <= 4) return ['start_unknown', 'think_number'];
      if (level <= 6) return [...two, 'change_unknown'];
      if (level <= 8) return [...two, ...(grade === 4 ? (['two_step_md'] as Structure[]) : []), ...mulDiv(grade), 'start_unknown'];
      return ([...two, 'think_number', 'compare_smaller', 'money_change', ...mulDiv(grade)] as Structure[]).filter((s) => grade >= 2 || s !== 'compare_smaller');
    }
    default: {
      const base = addSub(grade, level);
      if (level >= 5 && level !== 9) base.push(...mulDiv(grade));
      return base;
    }
  }
}

export function levelSummary(grade: Grade, world: number, level: number): LevelSummary {
  const stage = STAGES[level - 1];
  const w = WORLDS[world - 1];
  const track: LevelSummary['track'] = world === 6 && grade === 1 ? 'pengayaan' : 'kurikulum';
  return {
    key: levelKey(grade, world, level),
    grade,
    world,
    level,
    skillId: `w${world}-${stage}`,
    skillName: `${w.focus} · ${STAGE_NAME[stage]}`,
    isCheckpoint: level === LEVELS_PER_WORLD,
    track,
  };
}

export function levelKinds(world: number, level: number): Kind[] {
  const pattern = PATTERNS[((world - 1) * LEVELS_PER_WORLD + (level - 1)) % 4];
  const pool = POOLS[world];
  const counters: Record<QType, number> = { dnd: level - 1, sequence: 0, match: 0, mcq: 0 };
  const kinds = pattern.map((t) => {
    const list = pool[t];
    const k = list[counters[t] % list.length];
    counters[t]++;
    return k;
  });
  // Level awal dunia model: mulakan dengan manipulasi objek konkrit.
  if ((world === 4 || world === 6) && level <= 4 && kinds[0] !== 'model_objects') kinds[0] = 'model_objects';
  return kinds;
}

function ctxFor(grade: Grade, world: number, level: number, id: string): BuildCtx {
  const sum = levelSummary(grade, world, level);
  return {
    id,
    grade,
    world,
    level,
    skillId: sum.skillId,
    title: sum.skillName,
    structures: structuresFor(grade, world, level),
    withDistractor: world === 2 || level >= 7 || world === 8,
    visualSupport: level <= 2 ? 'full' : level <= 4 ? 'light' : 'none',
  };
}

export function coreQuestionId(grade: Grade, world: number, level: number, idx: number, variant = 0): string {
  return `${CONTENT_VERSION}|${levelKey(grade, world, level)}|q${idx}${variant ? `|v${variant}` : ''}`;
}

export function generateLevel(grade: Grade, world: number, level: number, variants: Record<number, number> = {}): FullQuestion[] {
  return levelKinds(world, level).map((kind, i) => buildCore(grade, world, level, i + 1, kind, variants[i + 1] ?? 0));
}

function buildCore(grade: Grade, world: number, level: number, idx: number, kind: Kind, variant: number): FullQuestion {
  const id = coreQuestionId(grade, world, level, idx, variant);
  return buildQuestion(ctxFor(grade, world, level, id), kind, id);
}

/** Kemahiran latihan yang menyasarkan jenis kesalahan tertentu. */
export const ERROR_KINDS: Record<ErrorTag, Kind[]> = {
  wrong_operation: ['sentence_dnd', 'match_op', 'sentence_dnd', 'mcq_sentence', 'answer_dnd'],
  irrelevant_data: ['roles', 'roles', 'answer_dnd', 'sentence_dnd', 'roles'],
  quantity_role: ['ask', 'roles', 'roles', 'bar', 'sentence_dnd'],
  model_mismatch: ['model_objects', 'bar', 'bar', 'match_model', 'bar'],
  arithmetic_error: ['model_objects', 'answer_dnd', 'answer_dnd', 'sentence_dnd', 'answer_dnd'],
  unit_error: ['match_unit', 'answer_dnd', 'answer_dnd', 'match_unit', 'answer_dnd'],
  sequence_error: ['steps_seq', 'sentence_seq', 'sentence_seq', 'steps_seq', 'sentence_dnd'],
  unknown: ['ask', 'roles', 'sentence_dnd', 'bar', 'answer_dnd'],
};

const ERROR_WORLD: Record<ErrorTag, number> = {
  wrong_operation: 3, irrelevant_data: 2, quantity_role: 1, model_mismatch: 4, arithmetic_error: 5, unit_error: 7, sequence_error: 3, unknown: 1,
};

/** ID latihan: p|g|w|l|kind|seed – dikeluarkan oleh server sahaja. */
export function practiceQuestionId(grade: Grade, world: number, level: number, kind: Kind, seed: string): string {
  return `p|${grade}|${world}|${level}|${kind}|${seed}`;
}

export function practiceSet(grade: Grade, mode: 'mistakes' | 'skill' | 'mixed', opts: { errorTag?: ErrorTag; world?: number; seed: string; maxLevel?: number }): string[] {
  const rng = new Rng(opts.seed);
  const out: string[] = [];
  const levels = [2, 4, 6, 7, 9].map((l) => Math.min(l, opts.maxLevel ?? 9));
  for (let i = 0; i < 5; i++) {
    let world: number;
    let kind: Kind;
    if (mode === 'mistakes') {
      const tag = opts.errorTag ?? 'unknown';
      kind = ERROR_KINDS[tag][i];
      world = ERROR_WORLD[tag];
    } else if (mode === 'skill') {
      world = opts.world ?? 1;
      kind = levelKinds(world, levels[i])[i];
    } else {
      world = rng.int(1, 8);
      kind = levelKinds(world, levels[i])[rng.int(0, 4)];
    }
    out.push(practiceQuestionId(grade, world, Math.max(1, levels[i]), kind, `${opts.seed}-${i}`));
  }
  return out;
}

export function placementIds(grade: Grade): string[] {
  return Array.from({ length: 10 }, (_, i) => `pl|${grade}|${i + 1}`);
}

/** Bina semula soalan daripada ID. Server sahaja. */
export function questionFromId(id: string): FullQuestion | null {
  const parts = id.split('|');
  try {
    if (parts[0] === 'p' && parts.length === 6) {
      const [, g, w, l, kind, seed] = parts;
      const grade = Number(g) as Grade;
      const world = Number(w);
      const level = Number(l);
      if (!(grade >= 1 && grade <= 4) || !(world >= 1 && world <= 8) || !(level >= 1 && level <= 10) || !(kind in KIND_TYPE)) return null;
      return buildQuestion(ctxFor(grade, world, level, id), kind as Kind, id + seed);
    }
    if (parts[0] === 'pl' && parts.length === 3) {
      const grade = Number(parts[1]) as Grade;
      const n = Number(parts[2]);
      if (!(grade >= 1 && grade <= 4) || !(n >= 1 && n <= 10)) return null;
      const world = ((n - 1) % 8) + 1;
      const level = Math.min(9, 1 + Math.floor((n - 1) * 0.9));
      const kinds = levelKinds(world, level);
      const kind = kinds.find((k) => KIND_TYPE[k] === 'dnd') ?? kinds[0];
      return buildQuestion(ctxFor(grade, world, level, id), kind, id);
    }
    if (parts[0] === CONTENT_VERSION && (parts.length === 3 || parts.length === 4)) {
      const lk = parseLevelKey(parts[1]);
      const m = /^q([1-5])$/.exec(parts[2]);
      if (!lk || !m) return null;
      const variant = parts[3] ? Number(parts[3].slice(1)) : 0;
      if (!Number.isInteger(variant) || variant < 0 || variant > 99) return null;
      const idx = Number(m[1]);
      const kind = levelKinds(lk.world, lk.level)[idx - 1];
      return buildCore(lk.grade, lk.world, lk.level, idx, kind, variant);
    }
  } catch {
    return null;
  }
  return null;
}

export function allLevelSummaries(grade: Grade): LevelSummary[] {
  const out: LevelSummary[] = [];
  for (let w = 1; w <= 8; w++) for (let l = 1; l <= LEVELS_PER_WORLD; l++) out.push(levelSummary(grade, w, l));
  return out;
}
