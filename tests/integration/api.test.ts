import { beforeEach, describe, expect, it } from 'vitest';
import worker from '../../src/worker/index.ts';
import { createD1 } from '../helpers/d1.ts';
import type { Env } from '../../src/worker/lib.ts';
import { questionFromId } from '../../src/shared/content/levels.ts';
import { correctResponse } from '../../src/shared/grading.ts';
import type { PublicQuestion, QuestionResponse } from '../../src/shared/types.ts';

const ORIGIN = 'http://localhost:8787';
let env: Env;

class Browser {
  cookie = '';
  constructor(public ip = '1.1.1.1') {}
  async req(method: string, path: string, body?: unknown, opts: { origin?: string | null; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { 'cf-connecting-ip': this.ip, ...opts.headers };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (opts.origin !== null) headers.origin = opts.origin ?? ORIGIN;
    if (this.cookie) headers.cookie = this.cookie;
    const res = await worker.fetch(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, {} as ExecutionContext);
    const set = res.headers.get('set-cookie');
    if (set) {
      const m = /mfm_s=([^;]*)/.exec(set);
      if (m) this.cookie = m[1] ? `mfm_s=${m[1]}` : '';
    }
    const ct = res.headers.get('content-type') ?? '';
    const data = ct.includes('json') ? await res.json() : await res.arrayBuffer();
    return { status: res.status, data: data as any, headers: res.headers };
  }
  get = (p: string) => this.req('GET', p);
  post = (p: string, b: unknown = {}) => this.req('POST', p, b);
}

async function login(b: Browser, email: string, pin = '2468') {
  const r = await b.post('/api/auth/register', { accessCode: 'DEV-MFM', email, pin, consent: true });
  expect(r.status, JSON.stringify(r.data)).toBe(200);
}

async function makeProfile(b: Browser, nickname = 'Adik', grade = 1) {
  const r = await b.post('/api/profiles', { nickname, grade, avatar: 'arnab' });
  expect(r.status).toBe(200);
  return r.data.id as string;
}

function answerFor(q: PublicQuestion, correct: boolean): QuestionResponse {
  const full = questionFromId(q.id)!;
  const r = correctResponse(full);
  if (correct) return r;
  if (r.type === 'mcq') return { type: 'mcq', choice: q.options!.find((o) => o.id !== r.choice)!.id };
  if (r.type === 'sequence') return { type: 'sequence', order: r.order.slice().reverse() };
  if (r.type === 'match') {
    const ids = Object.keys(r.pairs);
    const vals = ids.map((k) => r.pairs[k]);
    return { type: 'match', pairs: Object.fromEntries(ids.map((k, i) => [k, vals[(i + 1) % vals.length]])) };
  }
  return { type: 'dnd', placements: {} };
}

async function playLevel(b: Browser, pid: string, levelKey: string, correctCount: number, cid = `cid-${Math.random().toString(36).slice(2, 12)}`) {
  const s = await b.post(`/api/profiles/${pid}/attempts`, { levelKey, clientAttemptId: cid });
  expect(s.status, JSON.stringify(s.data)).toBe(200);
  const qs: PublicQuestion[] = s.data.questions;
  expect(qs).toHaveLength(5);
  for (let i = 0; i < 5; i++) {
    const ok = i < correctCount;
    const a1 = await b.post(`/api/attempts/${s.data.attemptId}/answer`, { qIndex: i, tryNo: 1, response: answerFor(qs[i], ok), activeMs: 20000 });
    expect(a1.status).toBe(200);
    expect(a1.data.correct).toBe(ok);
    if (!ok) {
      const a2 = await b.post(`/api/attempts/${s.data.attemptId}/answer`, { qIndex: i, tryNo: 2, response: answerFor(qs[i], true) });
      expect(a2.data.correct).toBe(true);
    }
  }
  const f = await b.post(`/api/attempts/${s.data.attemptId}/finish`);
  expect(f.status).toBe(200);
  return { attemptId: s.data.attemptId as string, result: f.data, questions: qs };
}

beforeEach(() => {
  env = { DB: createD1(), ENVIRONMENT: 'development', EMBED_ALLOWED_ORIGINS: 'https://sekolah-contoh.my' };
});

describe('auth & parent gate', () => {
  it('daftar dengan kod akses → sesi terbuka; kod salah/tiada persetujuan/e-mel wujud ditolak', async () => {
    const b = new Browser();
    expect((await b.post('/api/auth/register', { accessCode: 'SALAH', email: 'ibu@contoh.my', pin: '1357', consent: true })).data.error).toBe('kod_akses_salah');
    expect((await b.post('/api/auth/register', { accessCode: 'DEV-MFM', email: 'ibu@contoh.my', pin: '1357', consent: false })).data.error).toBe('perlu_persetujuan');
    expect((await b.post('/api/auth/register', { accessCode: 'DEV-MFM', email: 'ibu@contoh.my', pin: '12', consent: true })).status).toBe(400);
    const ok = await b.post('/api/auth/register', { accessCode: ' dev-mfm ', email: 'Ibu@Contoh.my', pin: '1357', consent: true });
    expect(ok.status).toBe(200);
    // baru daftar: ruang penjaga terus terbuka (PIN baru sahaja dicipta)
    expect((await b.get('/api/parent/overview')).status).toBe(200);
    await b.post('/api/auth/lock');
    expect((await b.get('/api/parent/overview')).status).toBe(403);
    expect((await b.post('/api/auth/pin', { pin: '9999' })).status).toBe(400);
    expect((await b.post('/api/auth/pin', { pin: '1357' })).status).toBe(200);
    expect((await b.get('/api/parent/overview')).status).toBe(200);
    const dup = await new Browser('3.3.3.3').post('/api/auth/register', { accessCode: 'DEV-MFM', email: 'ibu@contoh.my', pin: '1111', consent: true });
    expect(dup.status).toBe(409);
  });

  it('log masuk e-mel + PIN di peranti lain; ralat generik; had cubaan', async () => {
    await login(new Browser(), 'ayah@contoh.my', '2468');
    const other = new Browser('4.4.4.4');
    expect((await other.post('/api/auth/login', { email: 'ayah@contoh.my', pin: '0000' })).data.error).toBe('log_masuk_gagal');
    expect((await other.post('/api/auth/login', { email: 'tiada@contoh.my', pin: '2468' })).data.error).toBe('log_masuk_gagal');
    const ok = await other.post('/api/auth/login', { email: 'AYAH@contoh.my', pin: '2468' });
    expect(ok.status).toBe(200);
    expect((await other.get('/api/auth/me')).data.authenticated).toBe(true);
    const spam = new Browser('5.5.5.5');
    let last = 0;
    for (let i = 0; i < 9; i++) last = (await spam.post('/api/auth/login', { email: 'ayah@contoh.my', pin: '0000' })).status;
    expect(last).toBe(429);
  });

  it('production: tanpa rahsia ACCESS_CODE pendaftaran ditutup; dengan rahsia, kod dev tidak diterima; boleh lebih satu kod', async () => {
    env.ENVIRONMENT = 'production';
    const b = new Browser();
    expect((await b.post('/api/auth/register', { accessCode: 'DEV-MFM', email: 'x@contoh.my', pin: '1357', consent: true })).status).toBe(503);
    env.ACCESS_CODE = 'MFM-LAMA1, MFM-BARU2';
    expect((await b.post('/api/auth/register', { accessCode: 'DEV-MFM', email: 'x@contoh.my', pin: '1357', consent: true })).data.error).toBe('kod_akses_salah');
    expect((await b.post('/api/auth/register', { accessCode: 'mfm-baru2', email: 'x@contoh.my', pin: '1357', consent: true })).status).toBe(200);
    expect((await new Browser('6.6.6.6').post('/api/auth/register', { accessCode: 'MFM-LAMA1', email: 'y@contoh.my', pin: '1357', consent: true })).status).toBe(200);
  });

  it('CSRF: origin asing atau tiada origin ditolak', async () => {
    const b = new Browser();
    const body = { email: 'a@b.my', pin: '1234' };
    expect((await b.req('POST', '/api/auth/login', body, { origin: 'https://jahat.example' })).status).toBe(403);
    expect((await b.req('POST', '/api/auth/login', body, { origin: null })).status).toBe(403);
  });
});

describe('profil & pengasingan akaun (IDOR)', () => {
  it('akaun B tidak boleh baca/ubah/main profil akaun A', async () => {
    const a = new Browser('1.1.1.1');
    const b = new Browser('2.2.2.2');
    await login(a, 'a@contoh.my');
    await login(b, 'b@contoh.my');
    const pa = await makeProfile(a, 'Aiman');
    const pb = await makeProfile(b, 'Bella');
    expect((await b.get(`/api/profiles/${pa}/map`)).status).toBe(404);
    expect((await b.req('PATCH', `/api/profiles/${pa}`, { nickname: 'Hack' })).status).toBe(404);
    expect((await b.post(`/api/profiles/${pa}/attempts`, { levelKey: 'g1-w1-l1', clientAttemptId: 'abcdefgh1' })).status).toBe(404);
    expect((await b.get(`/api/parent/report/${pa}`)).status).toBe(404);
    const list = await b.get('/api/profiles');
    expect(list.data.profiles.map((p: any) => p.id)).toEqual([pb]);
    // percubaan A tidak boleh dijawab oleh B
    const { attemptId } = await playLevel(a, pa, 'g1-w1-l1', 5);
    expect((await b.post(`/api/attempts/${attemptId}/finish`)).status).toBe(404);
  });

  it('had profil boleh dikonfigurasi', async () => {
    env.MAX_PROFILES = '2';
    const a = new Browser();
    await login(a, 'c@contoh.my');
    await makeProfile(a, 'Satu');
    await makeProfile(a, 'Dua');
    expect((await a.post('/api/profiles', { nickname: 'Tiga', grade: 1, avatar: 'arnab' })).status).toBe(400);
  });
});

describe('gelung permainan: 5 soalan → kad markah → ganjaran (idempotent)', () => {
  it('skor, bintang, XP, sticker tepat & tidak berganda apabila diulang', async () => {
    const a = new Browser();
    await login(a, 'd@contoh.my');
    const pid = await makeProfile(a);
    // level 2 berkunci sebelum level 1 lulus
    expect((await a.post(`/api/profiles/${pid}/attempts`, { levelKey: 'g1-w1-l2', clientAttemptId: 'lock-test-1' })).status).toBe(403);
    const { attemptId, result } = await playLevel(a, pid, 'g1-w1-l1', 4);
    expect(result.score).toBe(4);
    expect(result.stars).toBe(2);
    expect(result.passed).toBe(true);
    expect(result.unlockedNext).toBe('g1-w1-l2');
    expect(result.xpGained).toBe(30 + 40);
    expect(result.rewards.map((r: any) => r.id)).toContain('st-1');
    // finish berulang → keputusan sama, tiada ganjaran tambahan
    const again = await a.post(`/api/attempts/${attemptId}/finish`);
    expect(again.data.replay).toBe(true);
    expect(again.data.xpGained).toBe(result.xpGained);
    const map = await a.get(`/api/profiles/${pid}/map`);
    expect(map.data.totals.xp).toBe(70);
    expect(map.data.totals.stars).toBe(2);
    expect(map.data.worlds[0].levels[1].status).toBe('current');
    // jawapan berulang (retry rangkaian) idempotent
    const replay = await a.post(`/api/attempts/${attemptId}/answer`, { qIndex: 0, tryNo: 1, response: { type: 'dnd', placements: {} } });
    expect(replay.data.replay).toBe(true);
    // main semula 5/5 → bintang terbaik 3, XP hanya bagi tier bintang baharu, ranking +1 bintang
    const r2 = await playLevel(a, pid, 'g1-w1-l1', 5);
    expect(r2.result.stars).toBe(3);
    expect(r2.result.xpGained).toBe(20);
    expect(r2.result.rewards.map((r: any) => r.id)).toContain('perfect-w1');
    expect(r2.result.rewards.map((r: any) => r.id)).not.toContain('st-2'); // bukan penyelesaian kali pertama
    // main semula 2/5 → bintang terbaik kekal 3
    const r3 = await playLevel(a, pid, 'g1-w1-l1', 2);
    expect(r3.result.stars).toBe(0);
    expect(r3.result.bestStars).toBe(3);
    expect(r3.result.xpGained).toBe(0);
    const map2 = await a.get(`/api/profiles/${pid}/map`);
    expect(map2.data.totals.stars).toBe(3);
    expect(map2.data.totals.xp).toBe(90);
  });

  it('skor 0–2 tidak membuka level seterusnya tetapi diraikan (sticker usaha) & masuk baris ulang kaji', async () => {
    const a = new Browser();
    await login(a, 'e@contoh.my');
    const pid = await makeProfile(a);
    const { result } = await playLevel(a, pid, 'g1-w2-l1', 1);
    expect(result.passed).toBe(false);
    expect(result.unlockedNext).toBeNull();
    expect(result.rewards.map((r: any) => r.id)).toContain('usaha');
    const rv = await a.get(`/api/profiles/${pid}/review`);
    expect(rv.data.items.length).toBeGreaterThan(0);
    const pr = await a.post(`/api/profiles/${pid}/practice`, { mode: 'mistakes', clientAttemptId: 'practice-001' });
    expect(pr.status).toBe(200);
    expect(pr.data.questions).toHaveLength(5);
  });

  it('cubaan kedua hanya selepas salah; finish ditolak sebelum semua soalan dijawab', async () => {
    const a = new Browser();
    await login(a, 'f@contoh.my');
    const pid = await makeProfile(a);
    const s = await a.post(`/api/profiles/${pid}/attempts`, { levelKey: 'g1-w1-l1', clientAttemptId: 'partial-01' });
    const q0 = s.data.questions[0];
    await a.post(`/api/attempts/${s.data.attemptId}/answer`, { qIndex: 0, tryNo: 1, response: answerFor(q0, true) });
    expect((await a.post(`/api/attempts/${s.data.attemptId}/answer`, { qIndex: 0, tryNo: 2, response: answerFor(q0, true) })).status).toBe(400);
    expect((await a.post(`/api/attempts/${s.data.attemptId}/finish`)).status).toBe(400);
    // clientAttemptId sama → percubaan sama (dua tab / retry)
    const s2 = await a.post(`/api/profiles/${pid}/attempts`, { levelKey: 'g1-w1-l1', clientAttemptId: 'partial-01' });
    expect(s2.data.attemptId).toBe(s.data.attemptId);
    // petunjuk berperingkat; tahap 3 mendedahkan & membatalkan kredit
    expect((await a.post(`/api/attempts/${s.data.attemptId}/hint`, { qIndex: 1, level: 2 })).status).toBe(400);
    expect((await a.post(`/api/attempts/${s.data.attemptId}/hint`, { qIndex: 1, level: 1 })).status).toBe(200);
    await a.post(`/api/attempts/${s.data.attemptId}/hint`, { qIndex: 1, level: 2 });
    const h3 = await a.post(`/api/attempts/${s.data.attemptId}/hint`, { qIndex: 1, level: 3 });
    expect(h3.data.reveals).toBe(true);
    for (let i = 1; i < 5; i++) await a.post(`/api/attempts/${s.data.attemptId}/answer`, { qIndex: i, tryNo: 1, response: answerFor(s.data.questions[i], true) });
    const f = await a.post(`/api/attempts/${s.data.attemptId}/finish`);
    expect(f.data.score).toBe(4); // soalan 2 tidak dikira kerana jawapan didedahkan
  });

  it('respons tidak mempercayai klien: skor/betul/profil palsu diabaikan', async () => {
    const a = new Browser();
    await login(a, 'g@contoh.my');
    const pid = await makeProfile(a);
    const s = await a.post(`/api/profiles/${pid}/attempts`, { levelKey: 'g1-w1-l1', clientAttemptId: 'fake-0001' });
    const r = await a.post(`/api/attempts/${s.data.attemptId}/answer`, { qIndex: 0, tryNo: 1, response: { type: 'dnd', placements: { ask: ['tokenpalsu'] } }, correct: true, score: 5 });
    expect(r.data.correct).toBe(false);
  });
});

describe('sambung peranti (pairing)', () => {
  it('link+kod → penjaga sahkan → sesi anak berskop; tamat/ulang/batal ditolak', async () => {
    const parent = new Browser('3.3.3.3');
    await login(parent, 'h@contoh.my');
    const p1 = await makeProfile(parent, 'Kakak');
    const p2 = await makeProfile(parent, 'Adik');
    const pr = await parent.post('/api/parent/pairing', { profileIds: [p1] });
    expect(pr.data.code).toMatch(/^[A-Z0-9]{8}$/);
    const linkToken = new URL(pr.data.link).hash.slice(3);
    const tablet = new Browser('4.4.4.4');
    expect((await tablet.post('/api/pair/claim', { linkToken, code: 'AAAAAAAA', deviceName: 'Tablet' })).status).toBe(400);
    const claim = await tablet.post('/api/pair/claim', { linkToken, code: pr.data.code, deviceName: 'Tablet' });
    expect(claim.status).toBe(200);
    // tuntutan kedua (replay) ditolak
    expect((await new Browser('5.5.5.5').post('/api/pair/claim', { linkToken, code: pr.data.code, deviceName: 'Lain' })).status).toBe(400);
    expect((await tablet.post('/api/pair/complete', { claimToken: claim.data.claimToken })).data.status).toBe('pending');
    expect((await parent.post(`/api/parent/pairing/${pr.data.id}/decision`, { approve: true })).status).toBe(200);
    const done = await tablet.post('/api/pair/complete', { claimToken: claim.data.claimToken });
    expect(done.data.status).toBe('connected');
    expect((await tablet.post('/api/pair/complete', { claimToken: claim.data.claimToken })).status).toBe(400);
    // skop: hanya Kakak
    const list = await tablet.get('/api/profiles');
    expect(list.data.profiles.map((p: any) => p.id)).toEqual([p1]);
    expect((await tablet.get(`/api/profiles/${p2}/map`)).status).toBe(404);
    // peranti anak tidak boleh buka kawasan penjaga walaupun dengan PIN
    expect((await tablet.post('/api/auth/pin', { pin: '2468' })).status).toBe(403);
    expect((await tablet.get('/api/parent/overview')).status).toBe(403);
    // sync: main di tablet, nampak di peranti penjaga
    await playLevel(tablet, p1, 'g1-w1-l1', 5);
    const pm = await parent.get(`/api/profiles/${p1}/map`);
    expect(pm.data.totals.stars).toBe(3);
    // batal peranti
    const devs = await parent.get('/api/parent/devices');
    const dev = devs.data.devices[0];
    expect((await parent.req('DELETE', `/api/parent/devices/${dev.id}`)).status).toBe(200);
    expect((await tablet.get(`/api/profiles/${p1}/map`)).status).toBe(401);
  });

  it('kod tamat tempoh ditolak', async () => {
    const parent = new Browser();
    await login(parent, 'i@contoh.my');
    const p1 = await makeProfile(parent);
    const pr = await parent.post('/api/parent/pairing', { profileIds: [p1] });
    await (env.DB as any).raw.exec(`UPDATE pairing_tokens SET expires_at = 1`);
    const linkToken = new URL(pr.data.link).hash.slice(3);
    expect((await new Browser('6.6.6.6').post('/api/pair/claim', { linkToken, code: pr.data.code, deviceName: 'X' })).status).toBe(400);
  });

  it('dua peranti serentak: percubaan berasingan, skor terbaik di server', async () => {
    const parent = new Browser('7.7.7.7');
    await login(parent, 'j@contoh.my');
    const p1 = await makeProfile(parent);
    const r1 = await playLevel(parent, p1, 'g1-w3-l1', 3, 'devA-attempt-1');
    const r2 = await playLevel(parent, p1, 'g1-w3-l1', 5, 'devB-attempt-1');
    expect(r1.attemptId).not.toBe(r2.attemptId);
    const map = await parent.get(`/api/profiles/${p1}/map`);
    expect(map.data.worlds[2].levels[0].stars).toBe(3);
  });
});

describe('laporan, ranking, sijil, eksport', () => {
  it('laporan guna rekod sebenar; PDF laporan & sijil dijana', async () => {
    const a = new Browser();
    await login(a, 'k@contoh.my');
    const pid = await makeProfile(a);
    for (let l = 1; l <= 10; l++) await playLevel(a, pid, `g1-w1-l${l}`, 5);
    const rep = await a.get(`/api/parent/report/${pid}?days=7`);
    expect(rep.data.summary.questions).toBe(50);
    expect(rep.data.summary.uniqueStars).toBe(30);
    expect(rep.data.summary.activeMin).toBeGreaterThan(0);
    expect(rep.data.certificates).toHaveLength(1);
    const pdf = await a.get(`/api/parent/certificates/${rep.data.certificates[0].id}/pdf`);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(new TextDecoder().decode((pdf.data as ArrayBuffer).slice(0, 5))).toBe('%PDF-');
    const rp = await a.get(`/api/parent/report/${pid}/pdf`);
    expect(new TextDecoder().decode((rp.data as ArrayBuffer).slice(0, 5))).toBe('%PDF-');
    const col = await a.get(`/api/profiles/${pid}/collection`);
    expect(col.data.rewards.find((r: any) => r.id === 'trophy-w1').owned).toBe(true);
  });

  it('ranking komuniti hanya opt-in; ikatan skor kedudukan sama; tiada nama sebenar', async () => {
    const a = new Browser('8.8.8.8');
    const b = new Browser('9.9.9.9');
    await login(a, 'l@contoh.my');
    await login(b, 'm@contoh.my');
    const pa = await makeProfile(a, 'NamaSebenarA');
    const pb = await makeProfile(b, 'NamaSebenarB');
    await playLevel(a, pa, 'g1-w1-l1', 5);
    await playLevel(b, pb, 'g1-w1-l1', 5);
    let lb = await a.get(`/api/profiles/${pa}/leaderboard?period=week`);
    expect(lb.data.communityEnabled).toBe(false);
    for (const [br, pid] of [[a, pa], [b, pb]] as const) {
      await br.req('PUT', '/api/parent/settings', { leaderboardEnabled: true, dailyLimitMin: 0, breakReminderMin: 20, familyRanking: true });
      await br.req('PATCH', `/api/profiles/${pid}`, { leaderboardOptIn: true });
    }
    lb = await a.get(`/api/profiles/${pa}/leaderboard?period=week`);
    expect(lb.data.community).toHaveLength(2);
    expect(lb.data.community.every((r: any) => r.rank === 1)).toBe(true);
    expect(JSON.stringify(lb.data.community)).not.toContain('NamaSebenar');
  });

  it('eksport & padam akaun', async () => {
    const a = new Browser();
    await login(a, 'n@contoh.my');
    const pid = await makeProfile(a);
    await playLevel(a, pid, 'g1-w1-l1', 5);
    const ex = await a.get('/api/parent/export');
    const json = ex.data;
    expect(json.attempts).toHaveLength(1);
    expect((await a.post('/api/parent/delete-account', { confirm: 'PADAM' })).status).toBe(200);
    const left = await (env.DB as any).raw.prepare('SELECT COUNT(*) AS n FROM answer_events').get();
    expect(left.n).toBe(0);
    expect((await a.get('/api/parent/overview')).status).toBe(401);
  });
});

describe('admin, demo & header keselamatan', () => {
  it('admin terasing; nyahaktif soalan menjana varian pengganti', async () => {
    const a = new Browser();
    await login(a, 'admin@contoh.my');
    expect((await a.get('/api/admin/questions?grade=1&world=1&level=1')).status).toBe(403);
    await (env.DB as any).raw.exec(`UPDATE accounts SET role = 'admin' WHERE email = 'admin@contoh.my'`);
    const qs = await a.get('/api/admin/questions?grade=1&world=1&level=1');
    expect(qs.data.questions).toHaveLength(5);
    const id = qs.data.questions[0].id;
    expect((await a.req('PATCH', `/api/admin/questions/${encodeURIComponent(id)}`, { disabled: true })).status).toBe(200);
    const pid = await makeProfile(a);
    const s = await a.post(`/api/profiles/${pid}/attempts`, { levelKey: 'g1-w1-l1', clientAttemptId: 'admin-test1' });
    expect(s.data.questions[0].id).toBe(`${id}|v1`);
    expect(s.data.questions).toHaveLength(5);
  });

  it('demo tanpa akaun: gred di server, hanya level 1–3', async () => {
    const b = new Browser();
    const lv = await b.get('/api/demo/level?grade=2&world=3&level=1');
    expect(lv.data.questions).toHaveLength(5);
    const q = lv.data.questions[0];
    const ok = await b.post('/api/demo/check', { questionId: q.id, tryNo: 1, response: answerFor(q, true) });
    expect(ok.data.correct).toBe(true);
    expect((await b.get('/api/demo/level?grade=2&world=3&level=7')).status).toBe(400);
  });

  it('CSP frame-ancestors: /embed dibenarkan untuk allowlist sahaja; halaman lain tidak boleh dibingkai', async () => {
    const b = new Browser();
    const embed = await worker.fetch(new Request(ORIGIN + '/embed/game'), env, {} as ExecutionContext);
    expect(embed.headers.get('content-security-policy')).toContain("frame-ancestors 'self' https://sekolah-contoh.my");
    expect(embed.headers.get('x-frame-options')).toBeNull();
    const parent = await worker.fetch(new Request(ORIGIN + '/parent'), env, {} as ExecutionContext);
    expect(parent.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(parent.headers.get('x-frame-options')).toBe('DENY');
    const api = await b.get('/api/health');
    expect(api.headers.get('referrer-policy')).toBe('no-referrer');
    env.EMBED_ALLOWED_ORIGINS = '*, https://ok.my';
    const wild = await worker.fetch(new Request(ORIGIN + '/embed/game'), env, {} as ExecutionContext);
    expect(wild.headers.get('content-security-policy')).not.toContain('*');
  });
});
