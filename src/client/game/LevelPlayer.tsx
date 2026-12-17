import { useEffect, useRef, useState } from 'react';
import type { PublicQuestion, QuestionResponse } from '../../shared/types.ts';
import { Riko, Sticker, StarIcon, Chest } from '../art/Characters.tsx';
import { sfx, speak } from '../audio.ts';
import { bigCelebrate, smallCelebrate } from '../fx.ts';
import { errMsg } from '../api.ts';
import { QuestionBody, Visual } from './QuestionView.tsx';

export interface AnswerResult {
  correct: boolean;
  errorTag: string | null;
  wrongIds: string[];
  explain: string;
  done: boolean;
  answerText?: string;
  worked?: string;
  solution?: QuestionResponse;
}

export interface RewardInfo { id: string; name: string; kind: string; art: string; criteria: string }

export interface FinishResult {
  mode?: string;
  score: number;
  total: number;
  firstTryPct: number;
  hintedCorrect?: number;
  corrected?: number;
  stars?: number;
  bestStars?: number;
  previousBestStars?: number;
  passed?: boolean;
  xpGained?: number;
  rewards?: RewardInfo[];
  unlockedNext?: string | null;
  skillName?: string;
  reviewSuggestion?: { errorTag: string } | null;
  placement?: { recommendedWorld: number; score: number; total: number };
  worldCertificate?: string[] | null;
}

export interface PlayAdapter {
  answer(i: number, tryNo: 1 | 2, r: QuestionResponse, activeMs: number): Promise<AnswerResult>;
  hint(i: number, level: number): Promise<{ text: string; reveals: boolean }>;
  finish(): Promise<FinishResult>;
}

const PRAISE = ['Tahniah!', 'Hebat!', 'Betul!', 'Bijaknya!'];

export function LevelPlayer({ questions, adapter, title, kind, onExit, onDone, onPractice }: {
  questions: PublicQuestion[];
  adapter: PlayAdapter;
  title: string;
  kind: 'level' | 'practice' | 'placement' | 'demo';
  onExit: () => void;
  onDone: (r: FinishResult | null) => void;
  onPractice?: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const [tryNo, setTryNo] = useState<1 | 2>(1);
  const [resp, setResp] = useState<QuestionResponse | null>(null);
  const [res, setRes] = useState<AnswerResult | null>(null);
  const [hints, setHints] = useState<string[][]>(() => questions.map(() => []));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [praiseN, setPraiseN] = useState(0);
  const [final, setFinal] = useState<FinishResult | null>(null);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [mood, setMood] = useState<'idle' | 'happy' | 'think' | 'cheer'>('idle');
  const active = useRef({ ms: 0, since: Date.now() });
  const headRef = useRef<HTMLHeadingElement>(null);
  const q = questions[idx];
  const phase: 'answer' | 'retry' | 'done' = res ? (res.done ? 'done' : 'retry') : 'answer';

  useEffect(() => {
    active.current = { ms: 0, since: Date.now() };
    headRef.current?.focus();
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        active.current.ms += Date.now() - active.current.since;
      } else active.current.since = Date.now();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [idx]);

  const takeActive = () => {
    const ms = active.current.ms + (document.visibilityState === 'visible' ? Date.now() - active.current.since : 0);
    active.current = { ms: 0, since: Date.now() };
    return Math.min(ms, 300_000);
  };

  async function check() {
    if (!resp || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await adapter.answer(idx, tryNo, resp, takeActive());
      setRes(r);
      if (r.correct) {
        sfx.correct();
        setPraiseN((n) => n + 1);
        setMood('happy');
        smallCelebrate();
      } else {
        sfx.tryAgain();
        setMood('think');
        if (!r.done) setTryNo(2);
      }
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function next() {
    if (idx < questions.length - 1) {
      setIdx(idx + 1);
      setTryNo(1);
      setRes(null);
      setResp(null);
      setMood('idle');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setBusy(true);
    try {
      const f = await adapter.finish();
      setFinal(f);
      sfx.cheer();
      setTimeout(() => sfx.clap(), 500);
      bigCelebrate();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function askHint(force = false) {
    const level = hints[idx].length + 1;
    if (level > 3) return;
    if (level === 3 && !force) {
      setConfirmReveal(true);
      return;
    }
    setConfirmReveal(false);
    try {
      const h = await adapter.hint(idx, level);
      setHints((all) => all.map((l, i) => (i === idx ? [...l, h.text] : l)));
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  if (final) return <ScoreCard result={final} kind={kind} title={title} onDone={() => onDone(final)} onPractice={onPractice} />;

  const pct = ((idx + (phase === 'done' ? 1 : 0)) / questions.length) * 100;
  return (
    <div className="game">
      <div className="game-head">
        <button type="button" className="btn secondary icon-btn" aria-label="Keluar" onClick={() => setConfirmExit(true)}>✕</button>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={idx + 1} aria-label={`Soalan ${idx + 1} daripada ${questions.length}`}>
          <div style={{ width: `${pct}%` }} />
        </div>
        <span className="pill">{idx + 1}/{questions.length}</span>
      </div>
      <div className="stack">
        <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          <div className={mood === 'happy' ? 'jump' : mood === 'think' ? 'wiggle' : 'bob'} style={{ flex: '0 0 auto' }}>
            <Riko size={64} mood={mood} />
          </div>
          <div className="card stack" style={{ flex: 1, padding: 14 }} data-qid={q.id}>
            <h1 ref={headRef} tabIndex={-1} className="sr-only">Soalan {idx + 1}: {q.title}</h1>
            <span className="muted" style={{ fontSize: '0.8rem' }}>{title}</span>
            <p className="q-story" style={{ margin: 0 }}>{q.story}</p>
            <div className="q-instr">
              <span aria-hidden>👉</span>
              <span>{q.instruction}</span>
            </div>
            <div className="row">
              <button type="button" className="btn secondary small" onClick={() => { if (!speak(`${q.story} ${q.instruction}`)) setErr('Audio dimatikan atau tidak disokong oleh peranti ini.'); }} aria-label="Dengar soalan">
                🔊 Dengar
              </button>
              <button type="button" className="btn secondary small" disabled={hints[idx].length >= 3 || phase === 'done'} onClick={() => askHint()}>
                💡 Petunjuk {hints[idx].length ? `(${hints[idx].length}/3)` : ''}
              </button>
            </div>
          </div>
        </div>
        <Visual v={q.visual} />
        {hints[idx].map((h, i) => (
          <div className="hint-box" key={i} role="note">
            <strong>{i === 0 ? 'Faham:' : i === 1 ? 'Rancang:' : 'Contoh:'}</strong> {h}
          </div>
        ))}
        <QuestionBody
          key={q.id}
          q={q}
          disabled={phase === 'done' || busy}
          wrongIds={phase === 'retry' || (phase === 'done' && !res?.correct) ? res?.wrongIds ?? [] : []}
          rightAll={phase === 'done' && !!res?.correct}
          solution={phase === 'done' && !res?.correct ? res?.solution : null}
          onChange={setResp}
        />
        {res && (
          <div className={`feedback ${res.correct ? 'ok' : 'bad'}`} role="status" aria-live="polite">
            <span aria-hidden style={{ fontSize: '1.8rem' }}>{res.correct ? '✅' : '🤔'}</span>
            <div>
              {res.correct ? (
                <>
                  <div className="big">{PRAISE[(praiseN - 1 + PRAISE.length) % PRAISE.length]}</div>
                  <div>{res.explain}</div>
                </>
              ) : res.done ? (
                <>
                  <div className="big">Jom lihat bersama</div>
                  <div>Jawapan yang betul: <strong>{res.answerText}</strong></div>
                  <div>{res.worked}</div>
                  <div className="muted">Tidak mengapa! Kita belajar daripada contoh ini.</div>
                </>
              ) : (
                <>
                  <div className="big">Cuba lagi, jom lihat bersama</div>
                  <div>Bahagian bertanda merah perlu disemak. {hints[idx].length === 0 ? 'Tekan 💡 Petunjuk jika perlu bantuan.' : ''}</div>
                </>
              )}
            </div>
          </div>
        )}
        {err && <p className="error" role="alert">{err}</p>}
      </div>
      <div className="actions">
        <div className="actions-in">
          {phase === 'done' ? (
            <button type="button" className="btn mint block" onClick={next} disabled={busy} autoFocus>
              {idx < questions.length - 1 ? 'Seterusnya →' : busy ? 'Menyimpan…' : 'Lihat keputusan 🎉'}
            </button>
          ) : (
            <button type="button" className="btn block" onClick={check} disabled={!resp || busy}>
              {busy ? 'Menyemak…' : phase === 'retry' ? 'Semak semula' : 'Semak'}
            </button>
          )}
        </div>
      </div>
      {confirmReveal && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Lihat contoh">
          <div className="modal stack">
            <h2>Lihat contoh penyelesaian?</h2>
            <p>Contoh ini akan menunjukkan cara menjawab. Soalan ini tidak dikira sebagai “betul tanpa bantuan”, tetapi kamu masih belajar!</p>
            <div className="row">
              <button type="button" className="btn" onClick={() => askHint(true)}>Ya, tunjuk</button>
              <button type="button" className="btn secondary" onClick={() => setConfirmReveal(false)}>Saya cuba dulu</button>
            </div>
          </div>
        </div>
      )}
      {confirmExit && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Keluar">
          <div className="modal stack">
            <h2>Keluar dari misi?</h2>
            <p>Jawapan yang sudah disemak telah disimpan. Kamu boleh sambung kemudian.</p>
            <div className="row">
              <button type="button" className="btn coral" onClick={onExit}>Keluar</button>
              <button type="button" className="btn secondary" onClick={() => setConfirmExit(false)}>Teruskan bermain</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const ERROR_NAME: Record<string, string> = {
  wrong_operation: 'memilih operasi', irrelevant_data: 'memilih maklumat penting', quantity_role: 'memahami kuantiti',
  model_mismatch: 'membina model', arithmetic_error: 'mengira', unit_error: 'unit', sequence_error: 'menyusun langkah',
};

export function ScoreCard({ result, kind, title, onDone, onPractice }: { result: FinishResult; kind: string; title: string; onDone: () => void; onPractice?: () => void }) {
  const [opened, setOpened] = useState(false);
  const rewards = result.rewards ?? [];
  const stars = result.stars ?? 0;
  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => btnRef.current?.focus(), []);
  return (
    <div className="overlay-full" role="dialog" aria-modal="true" aria-label="Keputusan misi">
      <div className="score-card">
        <div className="jump"><Riko size={110} mood="cheer" /></div>
        <div className="title">MISI SELESAI!</div>
        <div className="muted" style={{ color: '#e9e2ff' }}>{title}</div>
        <div className="white-card stack">
          <div className="score-big" aria-label={`Markah ${result.score} daripada ${result.total}`}>{result.score}/{result.total}</div>
          <div className="muted">Betul pada percubaan pertama: {result.firstTryPct}%</div>
          {kind === 'level' && (
            <div className="stars-row" aria-label={`${stars} bintang`}>
              {[1, 2, 3].map((n) => (
                <span key={n} className="star-pop" style={{ animationDelay: `${n * 0.25}s` }}><StarIcon size={56} filled={n <= stars} /></span>
              ))}
            </div>
          )}
          {kind === 'level' && stars === 0 && <p style={{ margin: 0 }}><strong>Usaha hebat!</strong> Kamu sudah mencuba semua soalan. Jom ulang kaji sedikit lagi untuk dapat bintang.</p>}
          {result.skillName && <p style={{ margin: 0 }}>Kemahiran: <strong>{result.skillName}</strong></p>}
          {(result.hintedCorrect ?? 0) > 0 && <p className="muted" style={{ margin: 0 }}>{result.hintedCorrect} soalan betul dengan petunjuk.</p>}
          {(result.corrected ?? 0) > 0 && <p className="muted" style={{ margin: 0 }}>{result.corrected} soalan dibetulkan pada cubaan kedua.</p>}
          {typeof result.xpGained === 'number' && <p style={{ margin: 0 }}><span className="pill">+{result.xpGained} XP</span>{result.xpGained === 0 && kind === 'level' ? <span className="muted"> (XP diberi untuk bintang baharu sahaja)</span> : null}</p>}
          {result.unlockedNext && <p style={{ margin: 0, fontWeight: 900, color: '#1f8a5b' }}>🔓 Level baharu dibuka!</p>}
          {result.passed === false && <p className="muted" style={{ margin: 0 }}>Dapatkan sekurang-kurangnya 3/5 untuk membuka level seterusnya.</p>}
          {result.placement && <p style={{ margin: 0 }}>Cadangan: mulakan di <strong>Dunia {result.placement.recommendedWorld}</strong>. Ini cadangan sahaja, bukan peperiksaan.</p>}
          {result.reviewSuggestion && ERROR_NAME[result.reviewSuggestion.errorTag] && <p className="muted" style={{ margin: 0 }}>Cadangan ulang kaji: {ERROR_NAME[result.reviewSuggestion.errorTag]}.</p>}
          {result.worldCertificate && <p style={{ margin: 0, fontWeight: 900 }}>🏅 Sijil baharu! Minta ibu bapa muat turun di ruang penjaga.</p>}
        </div>
        {rewards.length > 0 && !opened && (
          <button type="button" className="btn yellow block" onClick={() => { setOpened(true); sfx.cheer(); smallCelebrate({ x: 0.5, y: 0.5 }); }}>
            <span className="chest"><Chest size={36} /></span> Buka Hadiah
          </button>
        )}
        {opened && (
          <div className="white-card stack" aria-live="polite">
            {rewards.map((r) => (
              <div className="reward-box star-pop" key={r.id}>
                <Sticker art={r.art} size={72} label={r.name} />
                <div>
                  <strong>{r.name}</strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>{r.criteria}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {onPractice && result.reviewSuggestion && (
          <button type="button" className="btn secondary block" onClick={onPractice}>Ulang kaji sekarang</button>
        )}
        <button ref={btnRef} type="button" className="btn mint block" onClick={onDone}>
          {kind === 'demo' ? 'Main lagi' : kind === 'placement' ? 'Ke Peta' : 'Kembali ke Peta'}
        </button>
      </div>
    </div>
  );
}
