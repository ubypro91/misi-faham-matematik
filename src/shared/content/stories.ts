import { GRADE_CONFIG } from '../config.ts';
import type { Rng } from '../rng.ts';
import type { Grade, IconKey } from '../types.ts';
import {
  GIVERS, IRRELEVANT_FACTS, MEASURE_THINGS, NAMES, OBJECTS, PLACES, SHOP_ITEMS, type ObjectNoun,
} from './lexicon.ts';

export type Structure =
  | 'join' | 'separate' | 'ppw_whole' | 'ppw_part' | 'compare_diff' | 'compare_smaller' | 'compare_larger'
  | 'change_unknown' | 'start_unknown' | 'equal_groups' | 'sharing' | 'grouping' | 'array'
  | 'money_total' | 'money_change' | 'measure_total' | 'measure_diff' | 'time_end'
  | 'two_step' | 'two_step_md' | 'think_number';

export type Op = '+' | '−' | '×' | '÷';

export interface Known { role: string; value: string }

export type Model =
  | { type: 'partwhole'; whole: string; parts: [string, string] }
  | { type: 'compare'; big: string; small: string; diff: string; bigLabel: string; smallLabel: string }
  | { type: 'groups'; each: string; groups: string; total: string }
  | { type: 'none' };

export interface Story {
  structure: Structure;
  context: string;
  /** Cerita tanpa soalan */
  body: string;
  question: string;
  short: string;
  askPhrase: string;
  askDistractors: string[];
  knowns: Known[];
  /** Maklumat tidak relevan (jika ada) */
  distractor?: { value: string; sentence: string };
  op: Op;
  sentence?: string[];
  altSentences: string[][];
  answer: string;
  /** Nilai jawapan jika operasi salah dipilih (salah faham biasa) */
  wrongOpAnswer?: string;
  nearMisses: string[];
  unit: string;
  unitDistractors: string[];
  model: Model;
  concrete?: { obj: ObjectNoun; nameA: string; nameB: string; a: number; b: number; c: number };
  clock?: { hour: number; minute: number };
  check: string;
  operationLabel: string;
}

export interface StoryOpts {
  grade: Grade;
  level: number;
  withDistractor?: boolean;
  /** Paksa nombor kecil supaya boleh dimanipulasi sebagai objek (<=20). */
  concrete?: boolean;
}

const OP_LABEL: Record<Op, string> = { '+': 'Tambah', '−': 'Tolak', '×': 'Darab', '÷': 'Bahagi' };

export function maxFor(grade: Grade, level: number): number {
  const [lo, hi] = GRADE_CONFIG[grade].addSubMax;
  return level <= 5 ? lo : hi;
}

function twoNames(rng: Rng): [string, string] {
  const a = rng.pick(NAMES);
  let b = rng.pick(NAMES);
  while (b === a) b = rng.pick(NAMES);
  return [a, b];
}

function pickObj(rng: Rng, needColor = false): ObjectNoun {
  const pool = needColor ? OBJECTS.filter((o) => o.colorPair) : OBJECTS;
  return rng.pick(pool);
}

export function fmtRM(sen: number): string {
  const r = Math.floor(sen / 100);
  const s = sen % 100;
  return s === 0 ? `RM${r}` : `RM${r}.${String(s).padStart(2, '0')}`;
}

function fmtTime(h: number, m: number): string {
  const hh = ((h - 1) % 12) + 1;
  return `${hh}:${String(m).padStart(2, '0')}`;
}

function periodOf(h: number): string {
  if (h < 12) return 'pagi';
  if (h < 14) return 'tengah hari';
  if (h < 19) return 'petang';
  return 'malam';
}

/** Hasil nilai berhampiran (untuk distractor kiraan) – sentiasa positif & unik. */
function near(n: number, rng: Rng, exclude: number[]): number[] {
  const step = n >= 1000 ? rng.pick([10, 100]) : n >= 100 ? rng.pick([1, 10]) : 1;
  const cands = [n + step, n - step, n + 2 * step, n - 2 * step].filter((x) => x > 0 && !exclude.includes(x));
  return cands.slice(0, 2);
}

function addDistractor(rng: Rng, s: Story, nameB: string, avoid: number[]): void {
  let v = rng.int(3, 12);
  while (avoid.includes(v)) v++;
  const f = rng.pick(IRRELEVANT_FACTS);
  const sentence = f(v, nameB);
  s.distractor = { value: String(v), sentence };
  s.body = `${s.body} ${sentence}`;
}

interface Num3 { a: number; b: number; c: number }

/** a + b = c dengan c <= max, a,b >= 1 */
function sumNums(rng: Rng, max: number): Num3 {
  const lo = max >= 100 ? Math.floor(max / 10) : 2;
  const c = rng.int(Math.max(lo, 3), max);
  const a = rng.int(Math.max(1, Math.floor(c * 0.3)), c - 1);
  return { a, b: c - a, c };
}

export function makeStory(rng: Rng, structure: Structure, opts: StoryOpts): Story {
  const g = opts.grade;
  const cfg = GRADE_CONFIG[g];
  const max = opts.concrete ? Math.min(maxFor(g, opts.level), 20) : maxFor(g, opts.level);
  const [A, B] = twoNames(rng);
  const place = rng.pick(PLACES);
  const base = (over: Partial<Story>): Story => ({
    structure,
    context: place,
    body: '',
    question: '',
    short: '',
    askPhrase: '',
    askDistractors: [],
    knowns: [],
    op: '+',
    altSentences: [],
    answer: '',
    nearMisses: [],
    unit: '',
    unitDistractors: [],
    model: { type: 'none' },
    check: '',
    operationLabel: '',
    ...over,
  });

  let s: Story;
  switch (structure) {
    case 'join': {
      const o = pickObj(rng);
      const { a, b, c } = sumNums(rng, max);
      const giver = rng.pick(GIVERS);
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `${A} ada ${a} ${u}. ${capital(giver)} memberi ${A} ${b} ${u} lagi.`,
        question: `Berapakah jumlah ${o.noun} ${A} sekarang?`,
        short: `${A} ada ${a} ${o.noun}, dapat ${b} lagi.`,
        askPhrase: `jumlah ${o.noun} ${A} sekarang`,
        askDistractors: [`${o.noun} yang ${giver} beri`, `${o.noun} ${A} pada mulanya`, `beza ${o.noun} ${A} dan ${giver}`],
        knowns: [{ role: 'Ada pada mulanya', value: String(a) }, { role: 'Dapat lagi', value: String(b) }],
        op: '+',
        sentence: [String(a), '+', String(b), '=', String(c)],
        altSentences: [[String(b), '+', String(a), '=', String(c)]],
        answer: String(c),
        wrongOpAnswer: a > b ? String(a - b) : undefined,
        unit: u,
        model: { type: 'partwhole', whole: '?', parts: [String(a), String(b)] },
        concrete: { obj: o, nameA: A, nameB: B, a, b, c },
        check: `${c} − ${b} = ${a}`,
      });
      s.nearMisses = near(c, rng, [a, b]).map(String);
      break;
    }
    case 'separate': {
      const o = pickObj(rng);
      const { a: c, b, c: a } = sumNums(rng, max); // a = c + b
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `${A} ada ${a} ${u}. ${A} memberi ${b} ${u} kepada ${B}.`,
        question: `Berapakah baki ${o.noun} ${A}?`,
        short: `${A} ada ${a} ${o.noun}, beri ${b} kepada ${B}.`,
        askPhrase: `baki ${o.noun} ${A}`,
        askDistractors: [`jumlah ${o.noun} ${A} dan ${B}`, `${o.noun} yang diberi kepada ${B}`, `${o.noun} ${A} pada mulanya`],
        knowns: [{ role: 'Kuantiti asal', value: String(a) }, { role: 'Kuantiti diberi', value: String(b) }],
        op: '−',
        sentence: [String(a), '−', String(b), '=', String(c)],
        altSentences: [[String(b), '+', String(c), '=', String(a)], [String(c), '+', String(b), '=', String(a)]],
        answer: String(c),
        wrongOpAnswer: String(a + b),
        unit: u,
        model: { type: 'partwhole', whole: String(a), parts: [String(b), '?'] },
        concrete: { obj: o, nameA: A, nameB: B, a, b, c },
        check: `${c} + ${b} = ${a}`,
      });
      s.nearMisses = near(c, rng, [a, b]).map(String);
      break;
    }
    case 'ppw_whole': {
      const o = pickObj(rng, true);
      const [c1, c2] = o.colorPair!;
      const { a, b, c } = sumNums(rng, max);
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `Di ${place}, terdapat ${a} ${u} ${c1} dan ${b} ${u} ${c2}.`,
        question: `Berapakah jumlah semua ${o.noun} itu?`,
        short: `${a} ${o.noun} ${c1} dan ${b} ${o.noun} ${c2}.`,
        askPhrase: `jumlah semua ${o.noun}`,
        askDistractors: [`bilangan ${o.noun} ${c1}`, `beza ${o.noun} ${c1} dan ${c2}`, `bilangan ${o.noun} ${c2}`],
        knowns: [{ role: `Bahagian ${c1}`, value: String(a) }, { role: `Bahagian ${c2}`, value: String(b) }],
        op: '+',
        sentence: [String(a), '+', String(b), '=', String(c)],
        altSentences: [[String(b), '+', String(a), '=', String(c)]],
        answer: String(c),
        wrongOpAnswer: a > b ? String(a - b) : b > a ? String(b - a) : undefined,
        unit: u,
        model: { type: 'partwhole', whole: '?', parts: [String(a), String(b)] },
        concrete: { obj: o, nameA: A, nameB: B, a, b, c },
        check: `${c} − ${a} = ${b}`,
      });
      s.nearMisses = near(c, rng, [a, b]).map(String);
      break;
    }
    case 'ppw_part': {
      const o = pickObj(rng, true);
      const [c1, c2] = o.colorPair!;
      const { a, b, c } = sumNums(rng, max);
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `${A} ada ${c} ${u} ${c1} dan ${c2}. Sebanyak ${a} ${u} berwarna ${c1}.`,
        question: `Berapakah ${o.noun} ${c2}?`,
        short: `${c} ${o.noun} semuanya, ${a} berwarna ${c1}.`,
        askPhrase: `bilangan ${o.noun} ${c2}`,
        askDistractors: [`jumlah semua ${o.noun}`, `bilangan ${o.noun} ${c1}`, `${o.noun} yang diberi kepada ${B}`],
        knowns: [{ role: 'Jumlah semua', value: String(c) }, { role: `Bahagian ${c1}`, value: String(a) }],
        op: '−',
        sentence: [String(c), '−', String(a), '=', String(b)],
        altSentences: [[String(a), '+', String(b), '=', String(c)], [String(b), '+', String(a), '=', String(c)]],
        answer: String(b),
        wrongOpAnswer: String(a + c),
        unit: u,
        model: { type: 'partwhole', whole: String(c), parts: [String(a), '?'] },
        concrete: { obj: o, nameA: A, nameB: B, a: c, b: a, c: b },
        check: `${a} + ${b} = ${c}`,
      });
      s.nearMisses = near(b, rng, [a, c]).map(String);
      break;
    }
    case 'compare_diff': {
      const o = pickObj(rng);
      const { a: d, b: small, c: big } = sumNums(rng, max);
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `${A} ada ${big} ${u}. ${B} ada ${small} ${u}.`,
        question: `Berapakah lebih banyak ${o.noun} ${A} daripada ${B}?`,
        short: `${A} ada ${big}, ${B} ada ${small} ${o.noun}. Beza?`,
        askPhrase: `beza ${o.noun} ${A} dan ${B}`,
        askDistractors: [`jumlah ${o.noun} ${A} dan ${B}`, `${o.noun} ${A}`, `${o.noun} ${B}`],
        knowns: [{ role: 'Kuantiti lebih besar', value: String(big) }, { role: 'Kuantiti lebih kecil', value: String(small) }],
        op: '−',
        sentence: [String(big), '−', String(small), '=', String(d)],
        altSentences: [[String(small), '+', String(d), '=', String(big)], [String(d), '+', String(small), '=', String(big)]],
        answer: String(d),
        wrongOpAnswer: String(big + small),
        unit: u,
        model: { type: 'compare', big: String(big), small: String(small), diff: '?', bigLabel: A, smallLabel: B },
        concrete: { obj: o, nameA: A, nameB: B, a: big, b: small, c: d },
        check: `${small} + ${d} = ${big}`,
      });
      s.nearMisses = near(d, rng, [big, small]).map(String);
      break;
    }
    case 'compare_smaller': {
      // "lebih" tetapi operasi TOLAK
      const o = pickObj(rng);
      const { a: d, b: small, c: big } = sumNums(rng, max);
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `${A} ada ${big} ${u}. ${A} ada ${d} ${u} lebih banyak daripada ${B}.`,
        question: `Berapakah ${o.noun} ${B}?`,
        short: `${A} ada ${big}, iaitu ${d} lebih daripada ${B}.`,
        askPhrase: `bilangan ${o.noun} ${B}`,
        askDistractors: [`bilangan ${o.noun} ${A}`, `jumlah ${o.noun} ${A} dan ${B}`, `beza ${o.noun} mereka`],
        knowns: [{ role: `${o.noun} ${A}`, value: String(big) }, { role: 'Beza', value: String(d) }],
        op: '−',
        sentence: [String(big), '−', String(d), '=', String(small)],
        altSentences: [[String(small), '+', String(d), '=', String(big)], [String(d), '+', String(small), '=', String(big)]],
        answer: String(small),
        wrongOpAnswer: String(big + d),
        unit: u,
        model: { type: 'compare', big: String(big), small: '?', diff: String(d), bigLabel: A, smallLabel: B },
        concrete: { obj: o, nameA: A, nameB: B, a: big, b: d, c: small },
        check: `${small} + ${d} = ${big}`,
      });
      s.nearMisses = near(small, rng, [big, d]).map(String);
      break;
    }
    case 'compare_larger': {
      // "kurang" tetapi operasi TAMBAH
      const o = pickObj(rng);
      const { a: d, b: small, c: big } = sumNums(rng, max);
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `${B} ada ${small} ${u}. ${B} ada ${d} ${u} kurang daripada ${A}.`,
        question: `Berapakah ${o.noun} ${A}?`,
        short: `${B} ada ${small}, iaitu ${d} kurang daripada ${A}.`,
        askPhrase: `bilangan ${o.noun} ${A}`,
        askDistractors: [`bilangan ${o.noun} ${B}`, `beza ${o.noun} mereka`, `baki ${o.noun} ${B}`],
        knowns: [{ role: `${o.noun} ${B}`, value: String(small) }, { role: 'Beza', value: String(d) }],
        op: '+',
        sentence: [String(small), '+', String(d), '=', String(big)],
        altSentences: [[String(d), '+', String(small), '=', String(big)]],
        answer: String(big),
        wrongOpAnswer: small > d ? String(small - d) : undefined,
        unit: u,
        model: { type: 'compare', big: '?', small: String(small), diff: String(d), bigLabel: A, smallLabel: B },
        concrete: { obj: o, nameA: A, nameB: B, a: small, b: d, c: big },
        check: `${big} − ${d} = ${small}`,
      });
      s.nearMisses = near(big, rng, [small, d]).map(String);
      break;
    }
    case 'change_unknown': {
      const o = pickObj(rng);
      const { a, b, c } = sumNums(rng, max);
      const giver = rng.pick(GIVERS);
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `${A} ada ${a} ${u}. Selepas ${giver} memberi beberapa ${o.cl} lagi, ${A} ada ${c} ${u}.`,
        question: `Berapakah ${o.noun} yang ${giver} beri?`,
        short: `${A} ada ${a}, kemudian jadi ${c} ${o.noun}.`,
        askPhrase: `${o.noun} yang ${giver} beri`,
        askDistractors: [`jumlah ${o.noun} ${A} sekarang`, `${o.noun} ${A} pada mulanya`, `baki ${o.noun} ${giver}`],
        knowns: [{ role: 'Ada pada mulanya', value: String(a) }, { role: 'Ada pada akhirnya', value: String(c) }],
        op: '−',
        sentence: [String(c), '−', String(a), '=', String(b)],
        altSentences: [[String(a), '+', String(b), '=', String(c)], [String(b), '+', String(a), '=', String(c)]],
        answer: String(b),
        wrongOpAnswer: String(a + c),
        unit: u,
        model: { type: 'partwhole', whole: String(c), parts: [String(a), '?'] },
        concrete: { obj: o, nameA: A, nameB: B, a: c, b: a, c: b },
        check: `${a} + ${b} = ${c}`,
      });
      s.nearMisses = near(b, rng, [a, c]).map(String);
      break;
    }
    case 'start_unknown': {
      const o = pickObj(rng);
      const { a, b, c } = sumNums(rng, max);
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `${A} ada beberapa ${u}. Dia membeli ${b} ${u} lagi di ${place}. Sekarang ${A} ada ${c} ${u}.`,
        question: `Berapakah ${o.noun} ${A} pada mulanya?`,
        short: `Beli ${b} lagi, sekarang ada ${c} ${o.noun}. Asal?`,
        askPhrase: `${o.noun} ${A} pada mulanya`,
        askDistractors: [`jumlah ${o.noun} ${A} sekarang`, `${o.noun} yang dibeli`, `beza ${o.noun} ${A} dan ${B}`],
        knowns: [{ role: 'Dibeli lagi', value: String(b) }, { role: 'Ada pada akhirnya', value: String(c) }],
        op: '−',
        sentence: [String(c), '−', String(b), '=', String(a)],
        altSentences: [[String(a), '+', String(b), '=', String(c)], [String(b), '+', String(a), '=', String(c)]],
        answer: String(a),
        wrongOpAnswer: String(b + c),
        unit: u,
        model: { type: 'partwhole', whole: String(c), parts: ['?', String(b)] },
        concrete: { obj: o, nameA: A, nameB: B, a: c, b, c: a },
        check: `${a} + ${b} = ${c}`,
      });
      s.nearMisses = near(a, rng, [b, c]).map(String);
      break;
    }
    case 'equal_groups':
    case 'array': {
      const o = pickObj(rng);
      const small = !cfg.mulDiv || opts.concrete;
      const n = small ? rng.int(2, 3) : rng.int(2, g >= 4 ? 12 : 9);
      const tableMax = small ? 15 : cfg.mulMax;
      const tables = small ? [2, 3, 4, 5] : cfg.tables;
      let m = rng.pick(tables);
      if (g >= 4 && !opts.concrete && rng.next() < 0.5) m = rng.int(11, 99);
      while (n * m > Math.max(tableMax, n * 2)) m = Math.max(2, m - 1);
      const t = n * m;
      const isArray = structure === 'array';
      const cont = isArray ? 'baris' : o.container;
      const u = `${o.cl} ${o.noun}`;
      const body = isArray
        ? `Cikgu menyusun ${o.noun} dalam ${n} baris di ${place}. Setiap baris ada ${m} ${u}.`
        : `Terdapat ${n} ${cont}. Setiap ${cont} ada ${m} ${u}.`;
      const sentence = cfg.mulDiv
        ? [String(n), '×', String(m), '=', String(t)]
        : [...Array.from({ length: n }, (_, i) => (i === 0 ? [String(m)] : ['+', String(m)])).flat(), '=', String(t)];
      s = base({
        body,
        question: `Berapakah jumlah ${o.noun} semuanya?`,
        short: isArray ? `${n} baris, setiap baris ${m} ${o.noun}.` : `${n} ${cont}, setiap satu ${m} ${o.noun}.`,
        askPhrase: `jumlah semua ${o.noun}`,
        askDistractors: [`bilangan ${cont}`, `${o.noun} dalam satu ${cont}`, `${o.noun} yang tinggal`],
        knowns: [{ role: `Bilangan ${cont}`, value: String(n) }, { role: `Bilangan dalam setiap ${cont}`, value: String(m) }],
        op: cfg.mulDiv ? '×' : '+',
        sentence,
        altSentences: cfg.mulDiv ? [[String(m), '×', String(n), '=', String(t)]] : [],
        answer: String(t),
        wrongOpAnswer: n !== m ? String(n + m) : undefined,
        unit: u,
        model: { type: 'groups', each: String(m), groups: String(n), total: '?' },
        concrete: t <= 20 ? { obj: o, nameA: A, nameB: B, a: n, b: m, c: t } : undefined,
        check: cfg.mulDiv ? `${t} ÷ ${n} = ${m}` : `${t} = ${n} kumpulan ${m}`,
      });
      s.nearMisses = near(t, rng, [n, m]).map(String);
      break;
    }
    case 'sharing':
    case 'grouping': {
      const o = pickObj(rng);
      const small = !cfg.mulDiv || opts.concrete;
      const n = small ? rng.int(2, 3) : rng.int(2, g >= 4 ? 9 : 9);
      let m = small ? rng.int(2, 5) : rng.pick(cfg.tables);
      if (g >= 4 && !opts.concrete && rng.next() < 0.4) m = rng.int(11, 40);
      const t = n * m;
      const u = `${o.cl} ${o.noun}`;
      if (structure === 'sharing') {
        s = base({
          body: `${t} ${u} dikongsi sama rata oleh ${n} orang murid.`,
          question: `Berapakah ${o.noun} yang diterima oleh setiap murid?`,
          short: `${t} ${o.noun} dikongsi sama rata oleh ${n} orang.`,
          askPhrase: `${o.noun} untuk setiap murid`,
          askDistractors: [`bilangan murid`, `jumlah semua ${o.noun}`, `${o.noun} yang tinggal`],
          knowns: [{ role: 'Jumlah semua', value: String(t) }, { role: 'Bilangan orang', value: String(n) }],
          op: '÷',
          sentence: cfg.mulDiv ? [String(t), '÷', String(n), '=', String(m)] : undefined,
          altSentences: cfg.mulDiv ? [[String(n), '×', String(m), '=', String(t)], [String(m), '×', String(n), '=', String(t)]] : [],
          answer: String(m),
          wrongOpAnswer: String(t - n),
          unit: u,
          model: { type: 'groups', each: '?', groups: String(n), total: String(t) },
          concrete: t <= 20 ? { obj: o, nameA: A, nameB: B, a: t, b: n, c: m } : undefined,
          check: cfg.mulDiv ? `${n} × ${m} = ${t}` : `${n} orang, setiap orang ${m}`,
        });
      } else {
        const cont = o.container;
        s = base({
          body: `${A} memasukkan ${t} ${u} ke dalam beberapa ${cont}. Setiap ${cont} diisi ${m} ${u}.`,
          question: `Berapakah ${cont} yang diperlukan?`,
          short: `${t} ${o.noun}, ${m} setiap ${cont}. Berapa ${cont}?`,
          askPhrase: `bilangan ${cont}`,
          askDistractors: [`${o.noun} dalam setiap ${cont}`, `jumlah semua ${o.noun}`, `${o.noun} yang tinggal`],
          knowns: [{ role: 'Jumlah semua', value: String(t) }, { role: `Bilangan dalam setiap ${cont}`, value: String(m) }],
          op: '÷',
          sentence: cfg.mulDiv ? [String(t), '÷', String(m), '=', String(n)] : undefined,
          altSentences: cfg.mulDiv ? [[String(n), '×', String(m), '=', String(t)], [String(m), '×', String(n), '=', String(t)]] : [],
          answer: String(n),
          wrongOpAnswer: String(t - m),
          unit: `buah ${cont}`,
          model: { type: 'groups', each: String(m), groups: '?', total: String(t) },
          concrete: t <= 20 ? { obj: o, nameA: A, nameB: B, a: t, b: m, c: n } : undefined,
          check: cfg.mulDiv ? `${n} × ${m} = ${t}` : `${n} ${cont}, setiap satu ${m}`,
        });
      }
      s.nearMisses = near(Number(s.answer), rng, [t, n, m]).map(String);
      break;
    }
    case 'money_total':
    case 'money_change': {
      const shop = rng.pick(['kedai buku', 'pasar pagi', 'kantin sekolah', 'kedai runcit']);
      const [i1, i2] = rng.shuffle(SHOP_ITEMS.filter((it) => it.base * 100 <= cfg.moneyMaxRinggit * 100 / 2)).slice(0, 2);
      const senStep = !cfg.useSen ? 100 : g === 2 ? 10 : 5;
      const price = (b: number) => {
        const scale = g >= 4 ? rng.int(1, 3) : 1;
        const r = Math.max(1, Math.min(cfg.moneyMaxRinggit / 2, b * scale + rng.int(0, b)));
        const s2 = cfg.useSen ? rng.int(0, 99 / senStep) * senStep : 0;
        return Math.round(r * 100 + s2);
      };
      if (structure === 'money_total') {
        const p1 = price(i1.base);
        const p2 = price(i2.base);
        const t = p1 + p2;
        s = base({
          body: `Di ${shop}, ${A} membeli ${i1.name} berharga ${fmtRM(p1)} dan ${i2.name} berharga ${fmtRM(p2)}.`,
          question: `Berapakah jumlah wang yang perlu dibayar oleh ${A}?`,
          short: `Beli ${i1.short} ${fmtRM(p1)} dan ${i2.short} ${fmtRM(p2)}.`,
          askPhrase: `jumlah harga yang perlu dibayar`,
          askDistractors: [`harga ${i1.short}`, `baki wang ${A}`, `beza harga dua barang`],
          knowns: [{ role: `Harga ${i1.short}`, value: fmtRM(p1) }, { role: `Harga ${i2.short}`, value: fmtRM(p2) }],
          op: '+',
          sentence: [fmtRM(p1), '+', fmtRM(p2), '=', fmtRM(t)],
          altSentences: [[fmtRM(p2), '+', fmtRM(p1), '=', fmtRM(t)]],
          answer: fmtRM(t),
          wrongOpAnswer: p1 !== p2 ? fmtRM(Math.abs(p1 - p2)) : undefined,
          unit: '',
          model: { type: 'partwhole', whole: '?', parts: [fmtRM(p1), fmtRM(p2)] },
          check: `${fmtRM(t)} − ${fmtRM(p2)} = ${fmtRM(p1)}`,
        });
        s.nearMisses = [fmtRM(t + senStep), fmtRM(t + 100)].filter((x) => x !== s.answer);
      } else {
        const p = price(i1.base);
        const notes = [1, 5, 10, 20, 50, 100].map((n) => n * 100).filter((n) => n > p);
        const paid = notes.length ? notes[0] : (Math.floor(p / 10000) + 1) * 10000;
        const ch = paid - p;
        s = base({
          body: `${A} membeli ${i1.name} berharga ${fmtRM(p)} di ${shop}. Dia membayar ${fmtRM(paid)}.`,
          question: `Berapakah baki wang yang ${A} terima?`,
          short: `Harga ${fmtRM(p)}, bayar ${fmtRM(paid)}.`,
          askPhrase: `baki wang ${A}`,
          askDistractors: [`harga ${i1.short}`, `wang yang dibayar`, `jumlah harga semua barang`],
          knowns: [{ role: 'Wang dibayar', value: fmtRM(paid) }, { role: 'Harga barang', value: fmtRM(p) }],
          op: '−',
          sentence: [fmtRM(paid), '−', fmtRM(p), '=', fmtRM(ch)],
          altSentences: [[fmtRM(p), '+', fmtRM(ch), '=', fmtRM(paid)], [fmtRM(ch), '+', fmtRM(p), '=', fmtRM(paid)]],
          answer: fmtRM(ch),
          wrongOpAnswer: fmtRM(paid + p),
          unit: '',
          model: { type: 'partwhole', whole: fmtRM(paid), parts: [fmtRM(p), '?'] },
          check: `${fmtRM(ch)} + ${fmtRM(p)} = ${fmtRM(paid)}`,
        });
        s.nearMisses = [fmtRM(ch + senStep), ch > senStep ? fmtRM(ch - senStep) : fmtRM(ch + 2 * senStep)];
      }
      s.unitDistractors = [];
      break;
    }
    case 'measure_total':
    case 'measure_diff': {
      const dims: ('length' | 'mass' | 'volume')[] = ['length'];
      if (cfg.massUnits.length) dims.push('mass');
      if (cfg.volumeUnits.length) dims.push('volume');
      const dim = rng.pick(dims);
      const unitPool = dim === 'length' ? cfg.lengthUnits : dim === 'mass' ? cfg.massUnits : cfg.volumeUnits;
      const unit = rng.pick(unitPool);
      const thing: { a: string; b: string; q: string } = rng.pick<{ a: string; b: string; q: string }>(MEASURE_THINGS[dim]);
      const lim = unit === 'km' || unit === 'kg' || unit === 'l' || unit === 'm' ? Math.min(max, 100) : unit === 'klip kertas' ? 20 : Math.min(max, 1000);
      const { a, b, c } = sumNums(rng, lim);
      const allUnits = ['cm', 'm', 'kg', 'g', 'ml', 'l', 'km', 'mm', 'klip kertas'];
      if (structure === 'measure_total') {
        s = base({
          body: dim === 'length' && unit === 'klip kertas'
            ? `Panjang ${thing.a} ialah ${a} klip kertas. Panjang ${thing.b} ialah ${b} klip kertas.`
            : `${capital(thing.q)} ${thing.a} ialah ${a} ${unit}. ${capital(thing.q)} ${thing.b} ialah ${b} ${unit}.`,
          question: `Berapakah jumlah ${thing.q} kedua-duanya?`,
          short: `${capital(thing.q)} ${a} ${unit} dan ${b} ${unit}. Jumlah?`,
          askPhrase: `jumlah ${thing.q}`,
          askDistractors: [`beza ${thing.q}`, `${thing.q} ${thing.a}`, `${thing.q} ${thing.b}`],
          knowns: [{ role: `${capital(thing.q)} ${thing.a}`, value: `${a} ${unit}` }, { role: `${capital(thing.q)} ${thing.b}`, value: `${b} ${unit}` }],
          op: '+',
          sentence: [`${a}`, '+', `${b}`, '=', `${c}`],
          altSentences: [[`${b}`, '+', `${a}`, '=', `${c}`]],
          answer: String(c),
          wrongOpAnswer: a !== b ? String(Math.abs(a - b)) : undefined,
          unit,
          model: { type: 'partwhole', whole: '?', parts: [String(a), String(b)] },
          check: `${c} − ${b} = ${a}`,
        });
        s.nearMisses = near(c, rng, [a, b]).map(String);
      } else {
        s = base({
          body: `${capital(thing.q)} ${thing.a} ialah ${c} ${unit}. ${capital(thing.q)} ${thing.b} ialah ${a} ${unit}.`,
          question: `Berapakah beza ${thing.q} antara kedua-duanya?`,
          short: `${capital(thing.q)} ${c} ${unit} dan ${a} ${unit}. Beza?`,
          askPhrase: `beza ${thing.q}`,
          askDistractors: [`jumlah ${thing.q}`, `${thing.q} ${thing.a}`, `${thing.q} ${thing.b}`],
          knowns: [{ role: 'Lebih besar', value: `${c} ${unit}` }, { role: 'Lebih kecil', value: `${a} ${unit}` }],
          op: '−',
          sentence: [`${c}`, '−', `${a}`, '=', `${b}`],
          altSentences: [[`${a}`, '+', `${b}`, '=', `${c}`], [`${b}`, '+', `${a}`, '=', `${c}`]],
          answer: String(b),
          wrongOpAnswer: String(a + c),
          unit,
          model: { type: 'compare', big: String(c), small: String(a), diff: '?', bigLabel: thing.a, smallLabel: thing.b },
          check: `${a} + ${b} = ${c}`,
        });
        s.nearMisses = near(b, rng, [a, c]).map(String);
      }
      s.unitDistractors = rng.shuffle(allUnits.filter((u) => u !== unit)).slice(0, 2);
      break;
    }
    case 'time_end': {
      const fiveMin = cfg.time === 'five-minutes';
      const h = rng.int(7, 15);
      const m = fiveMin ? rng.int(0, 5) * 5 : 0;
      const dh = rng.int(1, fiveMin ? 2 : 3);
      const dm = fiveMin ? rng.int(1, 5) * 5 : 0;
      let eh = h + dh;
      let em = m + dm;
      if (em >= 60) { eh += 1; em -= 60; }
      const act = rng.pick(['membaca buku', 'bermain di taman', 'menolong ibu di dapur', 'berlatih bola sepak', 'melukis']);
      const dur = dm ? `${dh} jam ${dm} minit` : `${dh} jam`;
      const startTxt = `${fmtTime(h, m)} ${periodOf(h)}`;
      const endTxt = `${fmtTime(eh, em)} ${periodOf(eh)}`;
      s = base({
        body: `${A} mula ${act} pada pukul ${startTxt}. Dia ${act} selama ${dur}.`,
        question: `Pukul berapakah ${A} berhenti ${act}?`,
        short: `Mula ${startTxt}, selama ${dur}.`,
        askPhrase: `waktu ${A} berhenti`,
        askDistractors: [`waktu ${A} mula`, `tempoh masa ${act}`, `jumlah hari`],
        knowns: [{ role: 'Waktu mula', value: startTxt }, { role: 'Tempoh', value: dur }],
        op: '+',
        sentence: undefined,
        altSentences: [],
        answer: endTxt,
        wrongOpAnswer: h - dh > 0 ? `${fmtTime(h - dh, m)} ${periodOf(h - dh)}` : undefined,
        unit: '',
        model: { type: 'none' },
        clock: { hour: h, minute: m },
        check: `Dari ${startTxt}, kira ke depan ${dur}.`,
      });
      s.nearMisses = [`${fmtTime(eh + 1, em)} ${periodOf(eh + 1)}`, `${fmtTime(eh, (em + 30) % 60)} ${periodOf(eh)}`].filter((x) => x !== s.answer);
      break;
    }
    case 'two_step': {
      const o = pickObj(rng);
      const lim = max;
      const a = rng.int(Math.max(5, Math.floor(lim * 0.2)), Math.floor(lim * 0.5));
      const b = rng.int(2, Math.floor(lim * 0.3));
      const d = rng.int(1, a + b - 1);
      const r = a + b - d;
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `${A} ada ${a} ${u}. Dia membeli ${b} ${u} lagi. Kemudian, dia memberi ${d} ${u} kepada ${B}.`,
        question: `Berapakah baki ${o.noun} ${A}?`,
        short: `${a} tambah ${b}, kemudian beri ${d}.`,
        askPhrase: `baki ${o.noun} ${A} akhirnya`,
        askDistractors: [`jumlah ${o.noun} selepas membeli`, `${o.noun} yang diberi kepada ${B}`, `${o.noun} ${A} pada mulanya`],
        knowns: [{ role: 'Ada pada mulanya', value: String(a) }, { role: 'Dibeli lagi', value: String(b) }, { role: 'Diberi', value: String(d) }],
        op: '−',
        sentence: [String(a), '+', String(b), '−', String(d), '=', String(r)],
        altSentences: [[String(b), '+', String(a), '−', String(d), '=', String(r)], [String(a), '−', String(d), '+', String(b), '=', String(r)]],
        answer: String(r),
        wrongOpAnswer: String(a + b + d),
        unit: u,
        model: { type: 'none' },
        check: `${r} + ${d} − ${b} = ${a}`,
      });
      s.nearMisses = [String(a + b), String(r + 1)].filter((x) => x !== s.answer);
      break;
    }
    case 'two_step_md': {
      const o = pickObj(rng);
      const n = rng.int(3, 9);
      const m = rng.int(12, 60);
      const k = rng.int(5, 40);
      const t = n * m + k;
      const u = `${o.cl} ${o.noun}`;
      s = base({
        body: `Sebuah kedai ada ${n} ${o.container}. Setiap ${o.container} mengandungi ${m} ${u}. Ada ${k} ${u} lagi di atas meja.`,
        question: `Berapakah jumlah ${o.noun} di kedai itu?`,
        short: `${n} × ${m}, tambah ${k} lagi.`,
        askPhrase: `jumlah semua ${o.noun}`,
        askDistractors: [`${o.noun} dalam satu ${o.container}`, `bilangan ${o.container}`, `${o.noun} di atas meja`],
        knowns: [{ role: `Bilangan ${o.container}`, value: String(n) }, { role: `Dalam setiap ${o.container}`, value: String(m) }, { role: 'Lagi di atas meja', value: String(k) }],
        op: '×',
        sentence: [String(n), '×', String(m), '+', String(k), '=', String(t)],
        altSentences: [[String(m), '×', String(n), '+', String(k), '=', String(t)], [String(k), '+', String(n), '×', String(m), '=', String(t)], [String(k), '+', String(m), '×', String(n), '=', String(t)]],
        answer: String(t),
        wrongOpAnswer: String(n + m + k),
        unit: u,
        model: { type: 'none' },
        check: `${t} − ${k} = ${n * m}, dan ${n * m} ÷ ${n} = ${m}`,
      });
      s.nearMisses = [String(n * m), String(t + 10)];
      break;
    }
    case 'think_number': {
      const { a, b, c } = sumNums(rng, max);
      s = base({
        body: `${A} memikirkan satu nombor. Dia menambah ${b} kepada nombor itu dan mendapat ${c}.`,
        question: `Apakah nombor yang difikirkan oleh ${A}?`,
        short: `Nombor + ${b} = ${c}.`,
        askPhrase: `nombor asal yang difikirkan`,
        askDistractors: [`hasil tambah`, `nombor yang ditambah`, `beza dua nombor`],
        knowns: [{ role: 'Nombor ditambah', value: String(b) }, { role: 'Hasil', value: String(c) }],
        op: '−',
        sentence: [String(c), '−', String(b), '=', String(a)],
        altSentences: [[String(a), '+', String(b), '=', String(c)], [String(b), '+', String(a), '=', String(c)]],
        answer: String(a),
        wrongOpAnswer: String(b + c),
        unit: '',
        model: { type: 'partwhole', whole: String(c), parts: ['?', String(b)] },
        check: `${a} + ${b} = ${c}`,
      });
      s.nearMisses = near(a, rng, [b, c]).map(String);
      break;
    }
  }

  s.operationLabel = structure === 'two_step' ? 'Tambah dan tolak' : structure === 'two_step_md' ? 'Darab dan tambah' : OP_LABEL[s.op];
  if (!s.unitDistractors.length && s.unit) {
    const others = OBJECTS.filter((o) => !s.unit.endsWith(o.noun));
    const o1 = rng.pick(others);
    s.unitDistractors = [`${o1.cl} ${o1.noun}`, rng.pick(['cm', 'RM', 'kg'])];
  }
  if (opts.withDistractor) {
    const nums = [s.answer, ...s.knowns.map((k) => k.value)].map((x) => Number(x)).filter((x) => !Number.isNaN(x));
    addDistractor(rng, s, B, nums);
  }
  // nilai unik untuk near misses
  s.nearMisses = Array.from(new Set(s.nearMisses)).filter((x) => x !== s.answer && x !== s.wrongOpAnswer);
  return s;
}

export function capital(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function storyText(s: Story): string {
  return `${s.body} ${s.question}`;
}

export const ICON_OF = (s: Story): IconKey => s.concrete?.obj.icon ?? 'star';
