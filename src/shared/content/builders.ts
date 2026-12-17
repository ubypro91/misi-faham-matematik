import { GRADE_CONFIG } from '../config.ts';
import { Rng } from '../rng.ts';
import type {
  ErrorTag, Grade, IconKey, PublicQuestion, PublicTarget, PublicToken, QType, SkillArea, VisualSpec,
} from '../types.ts';
import { capital, makeStory, storyText, type Story, type Structure } from './stories.ts';

/** Soalan penuh (server sahaja) – mengandungi jawapan. */
export interface FullQuestion {
  pub: PublicQuestion;
  values: Record<string, string>;
  expected?: Record<string, string[]>;
  altExpected?: Record<string, string[]>[];
  /** Sasaran yang dinilai tanpa mengira susunan bekas (cth. pinggan dalam perkongsian). */
  unorderedBins?: string[];
  targetErr?: Record<string, ErrorTag>;
  valueErr?: Record<string, ErrorTag>;
  order?: string[];
  altOrders?: string[][];
  pairs?: Record<string, string>;
  answer?: string;
  optionErr?: Record<string, ErrorTag>;
  hints: [string, string, string];
  explain: string;
  answerText: string;
}

export type Kind =
  | 'ask' | 'roles' | 'model_objects' | 'bar' | 'sentence_dnd' | 'answer_dnd'
  | 'sentence_seq' | 'steps_seq'
  | 'match_op' | 'match_unit' | 'match_model'
  | 'mcq_sentence' | 'mcq_check';

export const KIND_TYPE: Record<Kind, QType> = {
  ask: 'dnd', roles: 'dnd', model_objects: 'dnd', bar: 'dnd', sentence_dnd: 'dnd', answer_dnd: 'dnd',
  sentence_seq: 'sequence', steps_seq: 'sequence',
  match_op: 'match', match_unit: 'match', match_model: 'match',
  mcq_sentence: 'mcq', mcq_check: 'mcq',
};

const KIND_AREAS: Record<Kind, SkillArea[]> = {
  ask: ['comprehension'],
  roles: ['data_selection'],
  model_objects: ['model', 'computation'],
  bar: ['model'],
  sentence_dnd: ['operation'],
  answer_dnd: ['computation', 'unit'],
  sentence_seq: ['operation'],
  steps_seq: ['checking'],
  match_op: ['operation'],
  match_unit: ['unit'],
  match_model: ['model'],
  mcq_sentence: ['operation'],
  mcq_check: ['checking'],
};

const RELATION: Record<Structure, string> = {
  join: 'kuantiti bertambah apabila diberi lagi',
  separate: 'kuantiti asal berkurang apabila sebahagian diberi',
  ppw_whole: 'dua bahagian digabungkan menjadi keseluruhan',
  ppw_part: 'keseluruhan diketahui, satu bahagian dicari',
  compare_diff: 'dua kuantiti dibandingkan untuk mencari beza',
  compare_smaller: "perkataan 'lebih' menerangkan kuantiti yang besar; kita cari kuantiti yang lebih kecil",
  compare_larger: "perkataan 'kurang' menerangkan kuantiti yang kecil; kita cari kuantiti yang lebih besar",
  change_unknown: 'kita tahu kuantiti awal dan akhir; perubahan yang dicari',
  start_unknown: 'kita tahu perubahan dan kuantiti akhir; kuantiti awal yang dicari',
  equal_groups: 'beberapa kumpulan yang sama banyak digabungkan',
  array: 'baris yang sama banyak digabungkan',
  sharing: 'jumlah dikongsi sama rata kepada beberapa orang',
  grouping: 'jumlah dimasukkan ke dalam kumpulan yang sama banyak',
  money_total: 'harga dua barang digabungkan',
  money_change: 'baki ialah wang dibayar tolak harga',
  measure_total: 'dua ukuran digabungkan',
  measure_diff: 'dua ukuran dibandingkan untuk mencari beza',
  time_end: 'kira ke depan dari waktu mula mengikut tempoh',
  two_step: 'ada dua perubahan: bertambah kemudian berkurang',
  two_step_md: 'kumpulan sama banyak, kemudian ditambah baki di luar kumpulan',
  think_number: 'kerja ke belakang daripada hasil',
};

export interface BuildCtx {
  id: string;
  grade: Grade;
  world: number;
  level: number;
  skillId: string;
  title: string;
  structures: Structure[];
  withDistractor: boolean;
  visualSupport: 'full' | 'light' | 'none';
}

const opsFor = (g: Grade) => (GRADE_CONFIG[g].mulDiv ? ['+', '−', '×', '÷'] : ['+', '−']);

function numVal(v: string): number {
  const m = /^RM(\d+)(?:\.(\d{2}))?$/.exec(v);
  if (m) return Number(m[1]) * 100 + Number(m[2] ?? 0);
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

function tokenKind(v: string): PublicToken['kind'] {
  if (['+', '−', '×', '÷', '='].includes(v)) return 'operator';
  if (/^(RM)?\d/.test(v)) return 'number';
  return 'text';
}

class TB {
  tokens: PublicToken[] = [];
  values: Record<string, string> = {};
  private rng: Rng;
  constructor(rng: Rng) {
    this.rng = rng;
  }
  add(value: string, label = value, icon?: IconKey, kind?: PublicToken['kind']): string {
    const id = this.rng.id('k');
    this.tokens.push({ id, label, icon, kind: kind ?? (icon ? 'object' : tokenKind(value)) });
    this.values[id] = value;
    return id;
  }
  shuffled(): PublicToken[] {
    return this.rng.shuffle(this.tokens);
  }
}

function hintsFor(s: Story, kindHint: string): [string, string, string] {
  const sent = s.sentence ? s.sentence.join(' ') : `Jawapan: ${s.answer}`;
  return [
    `Baca semula soalan: "${s.question}" Apa yang dicari ialah ${s.askPhrase}.`,
    `${capital(RELATION[s.structure])}. ${kindHint}`,
    `Contoh penyelesaian: ${sent}. Jawapan: ${s.answer}${s.unit ? ' ' + s.unit : ''}. Semak: ${s.check}.`,
  ];
}

function visualFor(s: Story, support: BuildCtx['visualSupport']): VisualSpec {
  if (s.clock) return { kind: 'clock', hour: s.clock.hour, minute: s.clock.minute };
  if (support === 'none' || !s.concrete) return { kind: 'none' };
  const c = s.concrete;
  const icon = c.obj.icon;
  const crossed = support === 'full';
  switch (s.structure) {
    case 'join':
      return { kind: 'objects', groups: [{ label: c.nameA, icon, count: c.a }, { label: 'Dapat lagi', icon, count: c.b }] };
    case 'separate':
      return { kind: 'objects', groups: [{ label: c.nameA, icon, count: c.a, crossed: crossed ? c.b : undefined }] };
    case 'ppw_whole':
      return { kind: 'objects', groups: [{ label: s.knowns[0].role, icon, count: c.a }, { label: s.knowns[1].role, icon, count: c.b }] };
    case 'compare_diff':
      return { kind: 'objects', groups: [{ label: c.nameA, icon, count: c.a }, { label: c.nameB, icon, count: c.b }] };
    case 'equal_groups':
    case 'array':
      return { kind: 'objects', groups: Array.from({ length: c.a }, (_, i) => ({ label: `${i + 1}`, icon, count: c.b })) };
    case 'sharing':
    case 'grouping':
      return { kind: 'objects', groups: [{ label: 'Semua', icon, count: c.a }] };
    default:
      return { kind: 'none' };
  }
}

function pub(ctx: BuildCtx, kind: Kind, s: Story, over: Partial<PublicQuestion>): PublicQuestion {
  const story = storyText(s);
  return {
    id: ctx.id,
    type: KIND_TYPE[kind],
    kind,
    skillId: ctx.skillId,
    areas: KIND_AREAS[kind],
    title: ctx.title,
    story,
    instruction: '',
    visual: visualFor(s, ctx.visualSupport),
    audioText: story,
    hintCount: 3,
    ...over,
  };
}

function finish(q: Omit<FullQuestion, 'answerText'> & { answerText?: string }, s: Story): FullQuestion {
  return { answerText: `${s.answer}${s.unit ? ' ' + s.unit : ''}`, ...q };
}

// ---------------------------------------------------------------- DnD builders

function buildAsk(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  const tb = new TB(rng);
  tb.add(s.askPhrase, capital(s.askPhrase), undefined, 'text');
  for (const d of s.askDistractors.slice(0, 3)) tb.add(d, capital(d), undefined, 'text');
  const target: PublicTarget = { id: 'ask', label: 'Apa yang dicari?', capacity: 1, display: 'slot' };
  return finish({
    pub: pub(ctx, 'ask', s, {
      instruction: "Seret kad yang menunjukkan apa yang dicari ke kotak 'Apa yang dicari?'.",
      tokens: tb.shuffled(),
      targets: [target],
    }),
    values: tb.values,
    expected: { ask: [s.askPhrase] },
    targetErr: { ask: 'quantity_role' },
    hints: hintsFor(s, 'Cari ayat yang bermula dengan "Berapakah".'),
    explain: `Soalan bertanya tentang ${s.askPhrase}.`,
    answerText: capital(s.askPhrase),
  }, s);
}

function buildRoles(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  const tb = new TB(rng);
  const targets: PublicTarget[] = s.knowns.map((k, i) => ({ id: `r${i}`, label: k.role, capacity: 1, display: 'slot' }));
  const expected: Record<string, string[]> = {};
  s.knowns.forEach((k, i) => {
    tb.add(k.value);
    expected[`r${i}`] = [k.value];
  });
  const valueErr: Record<string, ErrorTag> = {};
  if (s.distractor) {
    tb.add(s.distractor.value);
    valueErr[s.distractor.value] = 'irrelevant_data';
  }
  const alts: Record<string, string[]>[] = [];
  if (['ppw_whole', 'measure_total', 'money_total'].includes(s.structure) && s.knowns.length === 2) {
    alts.push({ r0: [s.knowns[1].value], r1: [s.knowns[0].value] });
  }
  const targetErr = Object.fromEntries(targets.map((t) => [t.id, 'quantity_role' as ErrorTag]));
  return finish({
    pub: pub(ctx, 'roles', s, {
      instruction: s.distractor
        ? 'Seret setiap maklumat penting ke ruangan yang betul. Ada satu maklumat yang tidak diperlukan!'
        : 'Seret setiap nombor ke ruangan yang betul.',
      tokens: tb.shuffled(),
      targets,
    }),
    values: tb.values,
    expected,
    altExpected: alts,
    targetErr,
    valueErr,
    hints: hintsFor(s, s.distractor ? `Maklumat "${s.distractor.sentence}" tidak membantu menjawab soalan.` : 'Padankan setiap nombor dengan maksudnya dalam cerita.'),
    explain: `Maklumat penting: ${s.knowns.map((k) => `${k.role} = ${k.value}`).join(', ')}.`,
    answerText: s.knowns.map((k) => `${k.role}: ${k.value}`).join(' · '),
  }, s);
}

function answerTokens(tb: TB, s: Story, valueErr: Record<string, ErrorTag>): void {
  tb.add(s.answer);
  const seen = new Set([s.answer]);
  const push = (v: string | undefined, tag: ErrorTag) => {
    if (!v || seen.has(v)) return;
    seen.add(v);
    tb.add(v);
    valueErr[v] = tag;
  };
  push(s.wrongOpAnswer, 'wrong_operation');
  if (s.distractor) push(s.distractor.value, 'irrelevant_data');
  for (const n of s.nearMisses) push(n, 'arithmetic_error');
  for (const k of s.knowns) if (seen.size < 5) push(k.value.split(' ')[0], 'quantity_role');
}

function buildAnswer(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  const tb = new TB(rng);
  const valueErr: Record<string, ErrorTag> = {};
  answerTokens(tb, s, valueErr);
  const targets: PublicTarget[] = [{ id: 'ans', label: 'Jawapan', capacity: 1, display: 'slot' }];
  const expected: Record<string, string[]> = { ans: [s.answer] };
  const targetErr: Record<string, ErrorTag> = { ans: 'arithmetic_error' };
  const frame: PublicQuestion['frame'] = ['Jawapan:', { target: 'ans' }];
  if (s.unit) {
    tb.add(s.unit, s.unit, undefined, 'unit');
    for (const u of s.unitDistractors) {
      tb.add(u, u, undefined, 'unit');
      valueErr[u] = 'unit_error';
    }
    targets.push({ id: 'unit', label: 'Unit', capacity: 1, display: 'slot' });
    expected.unit = [s.unit];
    targetErr.unit = 'unit_error';
    frame.push({ target: 'unit' });
  }
  return finish({
    pub: pub(ctx, 'answer_dnd', s, {
      instruction: s.unit ? 'Selesaikan, kemudian seret jawapan dan unit yang betul ke kotak.' : 'Selesaikan, kemudian seret jawapan yang betul ke kotak.',
      tokens: tb.shuffled(),
      targets,
      frame,
    }),
    values: tb.values,
    expected,
    targetErr,
    valueErr,
    hints: hintsFor(s, 'Tulis ayat matematik dahulu, kemudian kira.'),
    explain: s.sentence ? `${s.sentence.join(' ')}. ${capital(RELATION[s.structure])}.` : `${capital(RELATION[s.structure])}.`,
  }, s);
}

function buildSentenceDnd(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  if (!s.sentence) return buildAnswer(ctx, s, rng);
  const tb = new TB(rng);
  const sent = s.sentence;
  const targets: PublicTarget[] = [];
  const frame: PublicQuestion['frame'] = [];
  const expected: Record<string, string[]> = {};
  const targetErr: Record<string, ErrorTag> = {};
  const eqIdx = sent.indexOf('=');
  sent.forEach((v, i) => {
    if (v === '=') {
      frame.push('=');
      return;
    }
    const id = `s${i}`;
    const isOp = ['+', '−', '×', '÷'].includes(v);
    targets.push({ id, label: isOp ? 'operasi' : 'nombor', capacity: 1, display: 'slot' });
    frame.push({ target: id });
    expected[id] = [v];
    targetErr[id] = isOp ? 'wrong_operation' : i > eqIdx ? 'arithmetic_error' : 'quantity_role';
  });
  for (const v of sent) if (!['+', '−', '×', '÷', '='].includes(v)) tb.add(v);
  const valueErr: Record<string, ErrorTag> = {};
  if (s.distractor) {
    tb.add(s.distractor.value);
    valueErr[s.distractor.value] = 'irrelevant_data';
  } else if (s.nearMisses[0]) {
    tb.add(s.nearMisses[0]);
    valueErr[s.nearMisses[0]] = 'arithmetic_error';
  }
  for (const op of opsFor(ctx.grade)) {
    const count = sent.filter((x) => x === op).length || 1;
    for (let i = 0; i < count; i++) tb.add(op, op, undefined, 'operator');
  }
  // tambah operator yang diperlukan tetapi mungkin tiada dalam opsFor (cth. darab bagi prasyarat)
  for (const v of sent) if (['×', '÷'].includes(v) && !opsFor(ctx.grade).includes(v)) tb.add(v, v, undefined, 'operator');
  const alts = s.altSentences
    .filter((a) => a.length === sent.length && a.indexOf('=') === eqIdx)
    .map((a) => Object.fromEntries(a.map((v, i) => [`s${i}`, [v]]).filter(([k]) => k !== `s${eqIdx}`)));
  return finish({
    pub: pub(ctx, 'sentence_dnd', s, {
      instruction: 'Bina ayat matematik: seret nombor dan simbol operasi ke dalam kotak.',
      tokens: tb.shuffled(),
      targets,
      frame,
    }),
    values: tb.values,
    expected,
    altExpected: alts,
    targetErr,
    valueErr,
    hints: hintsFor(s, `Fikir: adakah kuantiti bertambah, berkurang, dibandingkan atau dibahagi sama rata?`),
    explain: `${capital(RELATION[s.structure])}, jadi kita guna ${s.operationLabel.toLowerCase()}: ${sent.join(' ')}.`,
    answerText: sent.join(' '),
  }, s);
}

function buildBar(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  const m = s.model;
  if (m.type === 'none') return buildSentenceDnd(ctx, s, rng);
  const tb = new TB(rng);
  const ans = s.answer;
  const valOf = (v: string) => (v === '?' ? numVal(ans) : numVal(v));
  let targets: PublicTarget[] = [];
  let expected: Record<string, string[]>;
  const alts: Record<string, string[]>[] = [];
  if (m.type === 'partwhole') {
    const w = valOf(m.whole) || 1;
    const p0 = valOf(m.parts[0]) / w || 0.5;
    targets = [
      { id: 'whole', label: 'Keseluruhan', capacity: 1, display: 'bar', barWidth: 1, barRow: 0 },
      { id: 'p0', label: 'Bahagian', capacity: 1, display: 'bar', barWidth: Math.min(0.85, Math.max(0.15, p0)), barRow: 1 },
      { id: 'p1', label: 'Bahagian', capacity: 1, display: 'bar', barWidth: Math.min(0.85, Math.max(0.15, 1 - p0)), barRow: 1 },
    ];
    expected = { whole: [m.whole], p0: [m.parts[0]], p1: [m.parts[1]] };
    alts.push({ whole: [m.whole], p0: [m.parts[1]], p1: [m.parts[0]] });
    [m.whole, ...m.parts].forEach((v) => tb.add(v, v === '?' ? '?' : v));
  } else if (m.type === 'compare') {
    const big = valOf(m.big) || 1;
    const sm = valOf(m.small) / big || 0.5;
    targets = [
      { id: 'big', label: `Bar ${m.bigLabel}`, capacity: 1, display: 'bar', barWidth: 1, barRow: 0 },
      { id: 'small', label: `Bar ${m.smallLabel}`, capacity: 1, display: 'bar', barWidth: Math.min(0.85, Math.max(0.15, sm)), barRow: 1 },
      { id: 'diff', label: 'Beza', capacity: 1, display: 'bar', barWidth: Math.min(0.85, Math.max(0.15, 1 - sm)), barRow: 1 },
    ];
    expected = { big: [m.big], small: [m.small], diff: [m.diff] };
    [m.big, m.small, m.diff].forEach((v) => tb.add(v));
  } else {
    targets = [
      { id: 'each', label: 'Satu bahagian', capacity: 1, display: 'slot' },
      { id: 'groups', label: 'Bilangan bahagian', capacity: 1, display: 'slot' },
      { id: 'total', label: 'Keseluruhan', capacity: 1, display: 'bar', barWidth: 1, barRow: 0 },
    ];
    expected = { each: [m.each], groups: [m.groups], total: [m.total] };
    [m.each, m.groups, m.total].forEach((v) => tb.add(v));
  }
  const valueErr: Record<string, ErrorTag> = {};
  const extra = s.distractor?.value ?? s.wrongOpAnswer;
  if (extra && extra !== '?') {
    tb.add(extra);
    valueErr[extra] = s.distractor ? 'irrelevant_data' : 'model_mismatch';
  }
  const targetErr = Object.fromEntries(targets.map((t) => [t.id, 'model_mismatch' as ErrorTag]));
  return finish({
    pub: pub(ctx, 'bar', s, {
      instruction: "Bina model: seret nombor yang diketahui dan kad '?' (yang dicari) ke tempat yang betul.",
      tokens: tb.shuffled(),
      targets,
    }),
    values: tb.values,
    expected,
    altExpected: alts,
    targetErr,
    valueErr,
    hints: hintsFor(s, m.type === 'partwhole' ? 'Bar panjang di atas ialah keseluruhan; dua bar di bawah ialah bahagiannya.' : m.type === 'compare' ? 'Bar yang lebih panjang ialah kuantiti yang lebih besar. Beza ialah bahagian yang lebih.' : 'Keseluruhan dibahagi kepada bahagian yang sama besar.'),
    explain: `Model ini menunjukkan ${RELATION[s.structure]}.`,
    answerText: Object.entries(expected).map(([k, v]) => `${targets.find((t) => t.id === k)?.label}: ${v[0]}`).join(' · '),
  }, s);
}

function buildModelObjects(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  const c = s.concrete;
  const supported = ['join', 'separate', 'ppw_part', 'change_unknown', 'start_unknown', 'equal_groups', 'array', 'sharing', 'grouping'];
  if (!c || !supported.includes(s.structure) || c.a + c.b > 24) return buildBar(ctx, s, rng);
  const tb = new TB(rng);
  const icon = c.obj.icon;
  const noun = c.obj.noun;
  const targets: PublicTarget[] = [];
  const expected: Record<string, string[]> = {};
  let unorderedBins: string[] | undefined;
  let instruction: string;
  let poolLabel: string;
  const objIds = (n: number) => {
    for (let i = 0; i < n; i++) tb.add('obj', noun, icon, 'object');
  };
  const objs = (n: number) => Array.from({ length: n }, () => 'obj');
  switch (s.structure) {
    case 'join':
      objIds(c.b + 2);
      poolLabel = 'Objek tambahan';
      targets.push({ id: 'bin', label: `Bakul ${c.nameA}`, capacity: c.a + c.b + 2, display: 'bin', preset: { icon, count: c.a } });
      expected.bin = objs(c.b);
      instruction = `${c.nameA} dapat ${c.b} lagi. Seret ${c.b} ${noun} ke dalam bakul ${c.nameA}. Kemudian kira semua dan seret jawapan.`;
      break;
    case 'equal_groups':
    case 'array':
      objIds(c.c);
      poolLabel = `${c.c} ${noun}`;
      unorderedBins = [];
      for (let i = 0; i < c.a; i++) {
        targets.push({ id: `g${i}`, label: `${capital(s.structure === 'array' ? 'baris' : c.obj.container)} ${i + 1}`, capacity: c.c, display: 'bin' });
        expected[`g${i}`] = objs(c.b);
      }
      instruction = `Agihkan ${noun}: letak ${c.b} ${noun} dalam setiap ${s.structure === 'array' ? 'baris' : c.obj.container}. Kemudian seret jumlahnya.`;
      break;
    case 'sharing':
      objIds(c.a);
      poolLabel = `${c.a} ${noun}`;
      unorderedBins = [];
      for (let i = 0; i < c.b; i++) {
        targets.push({ id: `g${i}`, label: `Murid ${i + 1}`, capacity: c.a, display: 'bin' });
        expected[`g${i}`] = objs(c.c);
        unorderedBins.push(`g${i}`);
      }
      instruction = `Kongsi ${c.a} ${noun} sama rata kepada ${c.b} orang murid. Seret satu demi satu, kemudian seret jawapan.`;
      break;
    case 'grouping': {
      objIds(c.a);
      poolLabel = `${c.a} ${noun}`;
      unorderedBins = [];
      const bins = Math.min(6, c.c + 2);
      for (let i = 0; i < bins; i++) {
        targets.push({ id: `g${i}`, label: `${capital(c.obj.container)} ${i + 1}`, capacity: c.a, display: 'bin' });
        expected[`g${i}`] = i < c.c ? objs(c.b) : [];
        unorderedBins.push(`g${i}`);
      }
      instruction = `Isi ${c.b} ${noun} dalam setiap ${c.obj.container} sehingga habis. Biarkan bekas yang tidak perlu kosong. Kemudian seret jawapan.`;
      break;
    }
    default: {
      // separate / ppw_part / change_unknown / start_unknown: a = keseluruhan, b = bahagian diketahui, c = jawapan
      objIds(c.a);
      poolLabel = s.structure === 'separate' ? `Bakul ${c.nameA}` : `${c.a} ${noun}`;
      const lbl = s.structure === 'separate' ? `Bakul ${c.nameB}` : s.knowns[1]?.role ?? 'Bahagian diketahui';
      targets.push({ id: 'bin', label: capital(lbl), capacity: c.a, display: 'bin' });
      expected.bin = objs(c.b);
      instruction = `Seret ${c.b} ${noun} ke ${lbl.toLowerCase()}. Kira yang tinggal, kemudian seret jawapan.`;
    }
  }
  const valueErr: Record<string, ErrorTag> = {};
  answerTokens(tb, s, valueErr);
  targets.push({ id: 'ans', label: 'Jawapan', capacity: 1, display: 'slot' });
  expected.ans = [s.answer];
  const targetErr: Record<string, ErrorTag> = Object.fromEntries(targets.map((t) => [t.id, t.id === 'ans' ? 'arithmetic_error' : 'model_mismatch' as ErrorTag]));
  if (unorderedBins && !unorderedBins.length) unorderedBins = undefined;
  return finish({
    pub: pub(ctx, 'model_objects', s, {
      instruction,
      // objek kekal di hadapan; kad nombor dikocok supaya jawapan tidak bocor melalui susunan
      tokens: [...tb.tokens.filter((t) => t.kind === 'object'), ...rng.shuffle(tb.tokens.filter((t) => t.kind !== 'object'))],
      targets,
      poolLabel,
      visual: { kind: 'none' },
    }),
    values: tb.values,
    expected,
    unorderedBins,
    targetErr,
    valueErr,
    hints: hintsFor(s, 'Gerakkan objek satu demi satu dan kira dengan perlahan.'),
    explain: `${capital(RELATION[s.structure])}. ${s.sentence ? s.sentence.join(' ') : ''}`.trim(),
  }, s);
}

// ---------------------------------------------------------------- Sequence

function buildSentenceSeq(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  if (!s.sentence) return buildStepsSeq(ctx, s, rng);
  const tb = new TB(rng);
  s.sentence.forEach((v) => tb.add(v));
  const ids = tb.tokens.map((t) => t.id);
  const items = rng.shuffleNotIdentity(tb.tokens, (a, b) => a.every((x, i) => tb.values[x.id] === tb.values[b[i].id]));
  void ids;
  return finish({
    pub: pub(ctx, 'sentence_seq', s, {
      instruction: 'Susun kad-kad ini menjadi ayat matematik yang betul untuk cerita.',
      items,
    }),
    values: tb.values,
    order: s.sentence,
    altOrders: s.altSentences,
    hints: hintsFor(s, 'Ayat matematik bermula dengan nombor, diikuti operasi, nombor, tanda sama dengan dan jawapan.'),
    explain: `${s.sentence.join(' ')} kerana ${RELATION[s.structure]}.`,
    answerText: s.sentence.join(' '),
  }, s);
}

function buildStepsSeq(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  const steps = [
    `Faham: cari ${s.askPhrase}`,
    `Rancang: guna ${s.operationLabel.toLowerCase()}${s.knowns.length ? ' dengan ' + s.knowns.map((k) => k.value).join(' dan ') : ''}`,
    `Selesaikan: ${s.sentence ? s.sentence.join(' ') : 'jawapan ' + s.answer}`,
    `Semak: ${s.check}`,
  ];
  const tb = new TB(rng);
  steps.forEach((v) => tb.add(v, v, undefined, 'text'));
  const items = rng.shuffleNotIdentity(tb.tokens, (a, b) => a.every((x, i) => x.id === b[i].id));
  return finish({
    pub: pub(ctx, 'steps_seq', s, {
      instruction: 'Susun langkah penyelesaian mengikut turutan: Faham → Rancang → Selesaikan → Semak.',
      items,
    }),
    values: tb.values,
    order: steps,
    hints: [
      'Langkah pertama sentiasa memahami apa yang ditanya.',
      'Selepas faham, kita rancang operasi, kemudian kira, akhir sekali semak.',
      `Turutan betul: ${steps.join(' → ')}`,
    ],
    explain: 'Penyelesai masalah yang hebat: Faham → Rancang → Selesaikan → Semak.',
    answerText: steps.join(' → '),
  }, s);
}

// ---------------------------------------------------------------- Match

function questionSentence(s: Story): string {
  if (!s.sentence) return `${s.knowns.map((k) => k.value).join(' , ')} → ?`;
  const eq = s.sentence.indexOf('=');
  return [...s.sentence.slice(0, eq), '=', '?'].join(' ');
}

function buildMatchOp(ctx: BuildCtx, stories: Story[], rng: Rng): FullQuestion {
  const tbL = new TB(rng);
  const tbR = new TB(rng);
  const pairs: Record<string, string> = {};
  for (const s of stories) {
    tbL.add(s.short, s.short, undefined, 'text');
    const qs = questionSentence(s);
    tbR.add(qs, qs, undefined, 'text');
    pairs[s.short] = qs;
  }
  const values = { ...tbL.values, ...tbR.values };
  const s0 = stories[0];
  return finish({
    pub: pub(ctx, 'match_op', s0, {
      story: 'Padankan setiap cerita dengan ayat matematik yang sesuai.',
      audioText: `Padankan setiap cerita dengan ayat matematik yang sesuai. ${stories.map((s) => s.short).join(' ')}`,
      instruction: 'Tarik garis dari cerita ke ayat matematik, atau ketik satu kad kiri dan satu kad kanan.',
      visual: { kind: 'none' },
      left: tbL.shuffled(),
      right: tbR.shuffled(),
    }),
    values,
    pairs,
    hints: [
      'Untuk setiap cerita, tanya: kuantiti bertambah, berkurang, dibanding atau dibahagi?',
      "Ingat: perkataan 'lebih' tidak semestinya bermaksud tambah.",
      stories.map((s) => `${s.short} → ${pairs[s.short]}`).join(' | '),
    ],
    explain: 'Setiap cerita dipadankan berdasarkan makna hubungan kuantiti, bukan kata kunci sahaja.',
    answerText: stories.map((s) => `${s.short} → ${pairs[s.short]}`).join(' | '),
  }, s0);
}

const UNIT_BANK: { q: string; unit: string; min: Grade }[] = [
  { q: 'Harga sebuah buku cerita', unit: 'RM', min: 1 },
  { q: 'Bilangan epal dalam bakul', unit: 'biji', min: 1 },
  { q: 'Bilangan ikan dalam kolam', unit: 'ekor', min: 1 },
  { q: 'Panjang meja diukur dengan klip kertas', unit: 'klip kertas', min: 1 },
  { q: 'Panjang sebatang pembaris', unit: 'cm', min: 2 },
  { q: 'Tinggi pintu kelas', unit: 'm', min: 2 },
  { q: 'Jisim sekampit beras', unit: 'kg', min: 2 },
  { q: 'Isi padu air dalam baldi', unit: 'l', min: 2 },
  { q: 'Tempoh menonton satu filem', unit: 'jam', min: 2 },
  { q: 'Jisim sebiji telur', unit: 'g', min: 3 },
  { q: 'Isi padu ubat dalam sudu', unit: 'ml', min: 3 },
  { q: 'Masa memberus gigi', unit: 'minit', min: 3 },
  { q: 'Jarak dari Kuala Lumpur ke Ipoh', unit: 'km', min: 4 },
  { q: 'Tebal sebuah buku nota', unit: 'mm', min: 4 },
];

function buildMatchUnit(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  const pool = UNIT_BANK.filter((u) => u.min <= ctx.grade);
  const picked: typeof UNIT_BANK = [];
  for (const u of rng.shuffle(pool)) {
    if (!picked.some((p) => p.unit === u.unit)) picked.push(u);
    if (picked.length === 3) break;
  }
  const tbL = new TB(rng);
  const tbR = new TB(rng);
  const pairs: Record<string, string> = {};
  for (const p of picked) {
    tbL.add(p.q, p.q, undefined, 'text');
    tbR.add(p.unit, p.unit, undefined, 'unit');
    pairs[p.q] = p.unit;
  }
  return finish({
    pub: pub(ctx, 'match_unit', s, {
      story: 'Setiap ukuran ada unit yang sesuai. Padankan kuantiti dengan unitnya.',
      audioText: `Padankan kuantiti dengan unitnya. ${picked.map((p) => p.q).join('. ')}`,
      instruction: 'Sambungkan setiap kuantiti dengan unit yang betul.',
      visual: { kind: 'none' },
      left: tbL.shuffled(),
      right: tbR.shuffled(),
    }),
    values: { ...tbL.values, ...tbR.values },
    pairs,
    hints: [
      'Fikir: adakah kita mengira, mengukur panjang, jisim, isi padu, masa atau wang?',
      'Benda yang kecil biasanya diukur dengan unit yang kecil.',
      picked.map((p) => `${p.q} → ${p.unit}`).join(' | '),
    ],
    explain: 'Unit yang betul menjadikan jawapan bermakna.',
    answerText: picked.map((p) => `${p.q} → ${p.unit}`).join(' | '),
  }, s);
}

function buildMatchModel(ctx: BuildCtx, stories: Story[], rng: Rng): FullQuestion {
  const modelName = (s: Story) =>
    s.model.type === 'partwhole' ? 'Model bahagian–keseluruhan' : s.model.type === 'compare' ? 'Model perbandingan (dua bar)' : 'Model kumpulan sama banyak';
  const tbL = new TB(rng);
  const tbR = new TB(rng);
  const pairs: Record<string, string> = {};
  for (const s of stories) {
    tbL.add(s.short, s.short, undefined, 'text');
    tbR.add(modelName(s), modelName(s), undefined, 'text');
    pairs[s.short] = modelName(s);
  }
  return finish({
    pub: pub(ctx, 'match_model', stories[0], {
      story: 'Setiap cerita boleh dilukis sebagai model. Padankan cerita dengan model yang sesuai.',
      audioText: `Padankan cerita dengan model. ${stories.map((s) => s.short).join(' ')}`,
      instruction: 'Sambungkan setiap cerita dengan jenis model yang sesuai.',
      visual: { kind: 'none' },
      left: tbL.shuffled(),
      right: tbR.shuffled(),
    }),
    values: { ...tbL.values, ...tbR.values },
    pairs,
    hints: [
      'Adakah cerita menggabung bahagian, membandingkan dua kuantiti atau membuat kumpulan sama banyak?',
      'Perbandingan memerlukan dua bar berasingan.',
      stories.map((s) => `${s.short} → ${modelName(s)}`).join(' | '),
    ],
    explain: 'Model membantu kita nampak hubungan antara kuantiti.',
    answerText: stories.map((s) => `${s.short} → ${modelName(s)}`).join(' | '),
  }, stories[0]);
}

// ---------------------------------------------------------------- MCQ

function buildMcqSentence(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  if (!s.sentence || s.sentence.length !== 5) return buildAnswer(ctx, s, rng);
  const [x, op, y] = s.sentence;
  const correct = `${x} ${op} ${y} = ?`;
  const tb = new TB(rng);
  const optionErr: Record<string, ErrorTag> = {};
  tb.add(correct, correct, undefined, 'text');
  const swapOp = op === '+' ? '−' : op === '−' ? '+' : op === '×' ? '+' : '×';
  const opts = new Set([correct]);
  const addOpt = (v: string, tag: ErrorTag) => {
    if (opts.has(v)) return;
    opts.add(v);
    tb.add(v, v, undefined, 'text');
    optionErr[v] = tag;
  };
  addOpt(`${x} ${swapOp} ${y} = ?`, 'wrong_operation');
  if (s.distractor) addOpt(`${x} ${op} ${s.distractor.value} = ?`, 'irrelevant_data');
  if (op === '−' || op === '÷') addOpt(`${y} ${op} ${x} = ?`, 'quantity_role');
  else addOpt(`${x} ${op} ${s.nearMisses[0] ?? Number(y) + 1} = ?`, 'quantity_role');
  return finish({
    pub: pub(ctx, 'mcq_sentence', s, {
      instruction: 'Pilih ayat matematik yang sesuai dengan cerita.',
      options: tb.shuffled(),
    }),
    values: tb.values,
    answer: correct,
    optionErr,
    hints: hintsFor(s, 'Pastikan nombor yang digunakan datang daripada maklumat penting sahaja.'),
    explain: `${correct.replace('?', s.answer)} kerana ${RELATION[s.structure]}.`,
    answerText: correct,
  }, s);
}

function buildMcqCheck(ctx: BuildCtx, s: Story, rng: Rng): FullQuestion {
  if (!s.wrongOpAnswer) return buildMcqSentence(ctx, s, rng);
  const who = s.concrete?.nameB ?? 'Kawan';
  const tb = new TB(rng);
  const correct = `Tidak munasabah. Jawapan sepatutnya ${s.answer}${s.unit ? ' ' + s.unit : ''}.`;
  const w1 = `Munasabah, kerana ${who} sudah mengira dengan teliti.`;
  const near = s.nearMisses[0] ?? String(Number(s.answer) + 1);
  const w2 = `Tidak munasabah. Jawapan sepatutnya ${near}${s.unit ? ' ' + s.unit : ''}.`;
  tb.add(correct, correct, undefined, 'text');
  tb.add(w1, w1, undefined, 'text');
  tb.add(w2, w2, undefined, 'text');
  return finish({
    pub: pub(ctx, 'mcq_check', s, {
      story: `${storyText(s)} ${who} kata jawapannya ialah ${s.wrongOpAnswer}${s.unit ? ' ' + s.unit : ''}.`,
      audioText: `${storyText(s)} ${who} kata jawapannya ialah ${s.wrongOpAnswer}.`,
      instruction: 'Adakah jawapan itu munasabah? Pilih penjelasan yang betul.',
      options: tb.shuffled(),
    }),
    values: tb.values,
    answer: correct,
    optionErr: { [w1]: 'wrong_operation', [w2]: 'arithmetic_error' },
    hints: hintsFor(s, `Semak dengan operasi songsang: ${s.check}.`),
    explain: `${s.wrongOpAnswer} terhasil jika operasi salah digunakan. ${s.sentence ? s.sentence.join(' ') : ''}`.trim(),
    answerText: correct,
  }, s);
}

// ---------------------------------------------------------------- dispatcher

export function buildQuestion(ctx: BuildCtx, kind: Kind, seed: string): FullQuestion {
  const rng = new Rng(seed);
  const structure = rng.pick(ctx.structures);
  const concrete = kind === 'model_objects' || ctx.visualSupport === 'full';
  const s = makeStory(rng, structure, { grade: ctx.grade, level: ctx.level, withDistractor: ctx.withDistractor || kind === 'roles' && ctx.world === 2, concrete });
  switch (kind) {
    case 'ask': return buildAsk(ctx, s, rng);
    case 'roles': return buildRoles(ctx, s, rng);
    case 'model_objects': return buildModelObjects(ctx, s, rng);
    case 'bar': return buildBar(ctx, s, rng);
    case 'sentence_dnd': return buildSentenceDnd(ctx, s, rng);
    case 'answer_dnd': return buildAnswer(ctx, s, rng);
    case 'sentence_seq': return buildSentenceSeq(ctx, s, rng);
    case 'steps_seq': return buildStepsSeq(ctx, s, rng);
    case 'match_unit': return buildMatchUnit(ctx, s, rng);
    case 'match_op':
    case 'match_model': {
      const stories = distinctStories(rng, ctx, kind);
      return kind === 'match_op' ? buildMatchOp(ctx, stories, rng) : buildMatchModel(ctx, stories, rng);
    }
    case 'mcq_sentence': return buildMcqSentence(ctx, s, rng);
    case 'mcq_check': return buildMcqCheck(ctx, s, rng);
  }
}

function distinctStories(rng: Rng, ctx: BuildCtx, kind: Kind): Story[] {
  const md = GRADE_CONFIG[ctx.grade].mulDiv;
  const sets: Structure[][] = kind === 'match_model'
    ? [['ppw_whole', 'join', 'separate'], ['compare_diff', 'compare_smaller'], ['equal_groups', 'sharing']]
    : md
      ? [['join', 'ppw_whole'], ['separate', 'compare_diff', 'compare_smaller'], ['equal_groups', 'sharing', 'grouping']]
      : [['join', 'ppw_whole', 'compare_larger'], ['separate', 'ppw_part'], ['compare_diff', 'change_unknown']];
  const out: Story[] = [];
  for (const set of sets) {
    for (let i = 0; i < 10; i++) {
      const s = makeStory(rng, rng.pick(set), { grade: ctx.grade, level: Math.min(ctx.level, 5) });
      const key = kind === 'match_op' ? questionSentence(s) : s.short;
      if (!out.some((o) => o.short === s.short || (kind === 'match_op' && questionSentence(o) === key))) {
        out.push(s);
        break;
      }
    }
  }
  return out;
}
