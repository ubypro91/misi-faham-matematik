import { useEffect, useState } from 'react';
import { api, errMsg } from '../api.ts';
import { Avatar } from '../art/Characters.tsx';
import { WORLDS } from '../../shared/config.ts';
import { useSession } from '../session.tsx';
import { ParentGate } from './ParentGate.tsx';
import { ProfileForm, type ProfileLite } from './Profiles.tsx';

type Tab = 'ringkasan' | 'laporan' | 'profil' | 'peranti' | 'tetapan' | 'sijil' | 'data';
const TABS: [Tab, string][] = [['ringkasan', 'Ringkasan'], ['laporan', 'Laporan'], ['profil', 'Profil anak'], ['peranti', 'Peranti'], ['tetapan', 'Tetapan'], ['sijil', 'Sijil'], ['data', 'Data & privasi']];

interface Child { id: string; nickname: string; grade: number; avatar: string; stars: number; levels_passed: number; last_active: number | null; leaderboard_opt_in: number; rank_name: string }

export function ParentDashboard() {
  return (
    <div className="parent">
      <ParentGate>
        <Dashboard />
      </ParentGate>
    </div>
  );
}

function Dashboard() {
  const [tab, setTab] = useState<Tab>('ringkasan');
  const [ov, setOv] = useState<{ children: Child[]; settings: any } | null>(null);
  const [child, setChild] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { me, refresh } = useSession();
  const load = () => api('/api/parent/overview').then((d) => { setOv(d); setChild((c) => c ?? d.children[0]?.id ?? null); }).catch((e) => setErr(errMsg(e)));
  useEffect(() => {
    void load();
  }, []);
  return (
    <div className="page stack">
      <div className="row spread no-print">
        <div>
          <h1 style={{ margin: 0 }}>Ruang Ibu Bapa</h1>
          <span className="muted" style={{ fontSize: '0.85rem' }}>{me?.emailMasked}</span>
        </div>
        <div className="row">
          {me?.role === 'admin' && <a className="btn secondary small" href="/admin">Admin kandungan</a>}
          <a className="btn secondary small" href="/profiles">Ke mod anak</a>
          <button className="btn ghost small" onClick={async () => { await api('/api/auth/lock', { body: {} }); await refresh(); location.href = '/profiles'; }}>Kunci</button>
          <button className="btn ghost small" onClick={async () => { await api('/api/auth/logout', { body: {} }); location.href = '/'; }}>Log keluar</button>
        </div>
      </div>
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {err && <p className="error">{err}</p>}
      {ov && tab === 'ringkasan' && <Summary ov={ov} onOpen={(id) => { setChild(id); setTab('laporan'); }} />}
      {ov && tab === 'laporan' && <Report kids={ov.children} child={child} setChild={setChild} />}
      {ov && tab === 'profil' && <ProfilesAdmin kids={ov.children} reload={load} />}
      {ov && tab === 'peranti' && <Devices kids={ov.children} />}
      {ov && tab === 'tetapan' && <Settings ov={ov} reload={load} />}
      {tab === 'sijil' && <Certificates />}
      {tab === 'data' && <DataPrivacy />}
    </div>
  );
}

function Summary({ ov, onOpen }: { ov: { children: Child[] }; onOpen: (id: string) => void }) {
  if (!ov.children.length) return <div className="card">Belum ada profil anak. Tambah di tab “Profil anak”.</div>;
  return (
    <div className="grid-2">
      {ov.children.map((c) => (
        <div className="card stack" key={c.id}>
          <div className="row"><Avatar kind={c.avatar} size={52} /><div><strong>{c.nickname}</strong><div className="muted">Tahun {c.grade}</div></div></div>
          <div className="kpis">
            <div className="kpi"><div className="v">{c.levels_passed}</div><div className="l">Level lulus (daripada 80)</div></div>
            <div className="kpi"><div className="v">{c.stars}</div><div className="l">Bintang unik</div></div>
          </div>
          <div className="muted" style={{ fontSize: '0.85rem' }}>Aktif terakhir: {c.last_active ? new Date(c.last_active).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' }) : '–'}</div>
          <button className="btn small" onClick={() => onOpen(c.id)}>Lihat laporan</button>
        </div>
      ))}
    </div>
  );
}

function Chart({ data }: { data: { day: string; questions: number; firstTryCorrect: number; activeMin: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.questions));
  const w = 640;
  const h = 180;
  const bw = (w - 40) / data.length;
  return (
    <svg viewBox={`0 0 ${w} ${h + 30}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="Carta soalan dijawab setiap hari">
      {[0, 0.5, 1].map((f) => <line key={f} x1="30" x2={w} y1={h - f * (h - 10)} y2={h - f * (h - 10)} stroke="#e6e8f0" />)}
      <text x="0" y="14" fontSize="11" fill="#666">{max}</text>
      {data.map((d, i) => {
        const x = 34 + i * bw;
        const th = (d.questions / max) * (h - 10);
        const ch = (d.firstTryCorrect / max) * (h - 10);
        return (
          <g key={d.day}>
            <title>{`${d.day}: ${d.questions} soalan, ${d.firstTryCorrect} betul percubaan pertama, ${d.activeMin} minit aktif`}</title>
            <rect x={x} y={h - th} width={Math.max(2, bw - 4)} height={th} fill="#d9d1fb" rx="3" />
            <rect x={x} y={h - ch} width={Math.max(2, bw - 4)} height={ch} fill="#7454e8" rx="3" />
            {(data.length <= 7 || i % 5 === 0) && <text x={x + bw / 2 - 2} y={h + 16} fontSize="10" textAnchor="middle" fill="#666">{d.day.slice(5)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function Report({ kids, child, setChild }: { kids: Child[]; child: string | null; setChild: (id: string) => void }) {
  const [days, setDays] = useState<7 | 30>(7);
  const [world, setWorld] = useState(0);
  const [r, setR] = useState<any>(null);
  useEffect(() => {
    if (child) api(`/api/parent/report/${child}?days=${days}&world=${world}`).then(setR).catch(() => setR(null));
  }, [child, days, world]);
  if (!kids.length) return <div className="card">Tiada profil.</div>;
  return (
    <div className="stack">
      <div className="card row no-print">
        <label className="field">Anak<select value={child ?? ''} onChange={(e) => setChild(e.target.value)}>{kids.map((k) => <option key={k.id} value={k.id}>{k.nickname}</option>)}</select></label>
        <label className="field">Tempoh<select value={days} onChange={(e) => setDays(Number(e.target.value) as 7 | 30)}><option value={7}>7 hari</option><option value={30}>30 hari</option></select></label>
        <label className="field">Dunia<select value={world} onChange={(e) => setWorld(Number(e.target.value))}><option value={0}>Semua</option>{WORLDS.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
        <span style={{ flex: 1 }} />
        <button className="btn secondary small" onClick={() => window.print()}>Cetak</button>
        {child && <a className="btn small" href={`/api/parent/report/${child}/pdf?days=${days}`}>Muat turun PDF</a>}
      </div>
      {r && (
        <>
          <div className="card stack">
            <h2>{r.child.nickname} · Tahun {r.child.grade}</h2>
            <p className="muted" style={{ margin: 0 }}>{r.period.from} hingga {r.period.to} ({r.period.timezone})</p>
            <div className="kpis">
              <div className="kpi"><div className="v">{r.summary.questions}</div><div className="l">Soalan dijawab</div></div>
              <div className="kpi"><div className="v">{r.summary.firstTryPct ?? '–'}{r.summary.firstTryPct !== null ? '%' : ''}</div><div className="l">Betul percubaan pertama</div></div>
              <div className="kpi"><div className="v">{r.summary.independent}</div><div className="l">Betul tanpa bantuan</div></div>
              <div className="kpi"><div className="v">{r.summary.activeMin}</div><div className="l">Minit aktif (bukan masa tab dibuka)</div></div>
              <div className="kpi"><div className="v">{r.summary.levelsPassed}</div><div className="l">Level lulus</div></div>
              <div className="kpi"><div className="v">{r.summary.uniqueStars}</div><div className="l">Bintang unik</div></div>
            </div>
          </div>
          <div className="card stack">
            <h3>Aktiviti harian</h3>
            <Chart data={r.chart} />
            <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>Ungu gelap: betul pada percubaan pertama · Ungu cair: jumlah soalan.</p>
            <p style={{ margin: 0 }}>Perbandingan separuh tempoh: awal {r.compare.earlier.pct ?? '–'}% (n={r.compare.earlier.n}) → akhir {r.compare.later.pct ?? '–'}% (n={r.compare.later.n}). {Math.min(r.compare.earlier.n, r.compare.later.n) < 10 && <span className="muted">Saiz sampel kecil – tafsir dengan berhati-hati.</span>}</p>
          </div>
          <div className="grid-2">
            <div className="card stack">
              <h3>Kemahiran</h3>
              <table className="simple">
                <thead><tr><th>Bidang</th><th>Status</th><th>Tempoh ini</th></tr></thead>
                <tbody>
                  {r.areas.map((a: any) => (
                    <tr key={a.area}><td>{a.label}</td><td><span className={`status-chip st-${a.status}`}>{a.statusLabel}</span></td><td>{a.periodIndependent}/{a.periodItems}</td></tr>
                  ))}
                </tbody>
              </table>
              <p className="muted" style={{ margin: 0, fontSize: '0.8rem' }}>“Dikuasai sementara” = ≥80% betul tanpa bantuan pada ≥10 soalan unik merentas ≥2 sesi termasuk soalan transfer (definisi produk, boleh ditentukur – bukan standard KPM).</p>
            </div>
            <div className="card stack">
              <h3>Pemerhatian</h3>
              <ul style={{ margin: 0, paddingLeft: 18 }}>{r.insights.map((i: string, k: number) => <li key={k}>{i}</li>)}</ul>
              <h3>Perlu latihan</h3>
              {r.needsPractice.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{r.needsPractice.map((n: any, k: number) => <li key={k}>{n.label}{n.world ? ` – cuba ${n.world}` : ''}</li>)}</ul> : <p className="muted" style={{ margin: 0 }}>Tiada buat masa ini.</p>}
              <h3>Aktiviti di rumah</h3>
              <ul style={{ margin: 0, paddingLeft: 18 }}>{r.homeTips.map((t: string, k: number) => <li key={k}>{t}</li>)}</ul>
            </div>
          </div>
          <div className="grid-2">
            <div className="card stack">
              <h3>Kemajuan dunia</h3>
              <table className="simple"><tbody>{r.worldProgress.map((w: any) => <tr key={w.world}><td>{w.name}</td><td>{w.passed}/10</td><td>{w.stars}★</td></tr>)}</tbody></table>
            </div>
            <div className="card stack">
              <h3>Sejarah terkini</h3>
              {!r.history.length && <p className="muted" style={{ margin: 0 }}>Belum ada misi selesai.</p>}
              <table className="simple">
                <tbody>
                  {r.history.map((h: any, k: number) => (
                    <tr key={k}><td>{new Date(h.finishedAt).toLocaleDateString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' })}</td><td>{h.mode === 'level' ? h.levelKey : h.mode === 'practice' ? 'Latihan' : 'Ujian permulaan'}</td><td>{h.score}/{h.total}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="muted" style={{ fontSize: '0.85rem' }}>{r.caveat}</p>
        </>
      )}
    </div>
  );
}

function ProfilesAdmin({ kids, reload }: { kids: Child[]; reload: () => void }) {
  const [edit, setEdit] = useState<Partial<ProfileLite> | null>(null);
  const [confirmDel, setConfirmDel] = useState<Child | null>(null);
  return (
    <div className="stack">
      <div className="grid-2">
        {kids.map((k) => (
          <div className="card row" key={k.id}>
            <Avatar kind={k.avatar} size={48} />
            <div style={{ flex: 1 }}><strong>{k.nickname}</strong><div className="muted">Tahun {k.grade} · nama ranking: {k.rank_name}</div></div>
            <button className="btn secondary small" onClick={() => setEdit(k)}>Ubah</button>
            <button className="btn coral small" onClick={() => setConfirmDel(k)}>Padam</button>
          </div>
        ))}
      </div>
      <button className="btn" onClick={() => setEdit({})}>+ Tambah profil</button>
      {edit && <div className="modal-back" role="dialog" aria-modal="true"><div className="modal stack"><h2>{edit.id ? 'Ubah profil' : 'Profil baharu'}</h2><ProfileForm initial={edit} onSaved={() => { setEdit(null); reload(); }} onCancel={() => setEdit(null)} /></div></div>}
      {confirmDel && (
        <div className="modal-back" role="dialog" aria-modal="true">
          <div className="modal stack">
            <h2>Padam profil {confirmDel.nickname}?</h2>
            <p>Semua kemajuan, sticker dan sijil profil ini akan dipadam secara kekal.</p>
            <div className="row">
              <button className="btn coral" onClick={async () => { await api(`/api/profiles/${confirmDel.id}`, { method: 'DELETE' }); setConfirmDel(null); reload(); }}>Padam</button>
              <button className="btn secondary" onClick={() => setConfirmDel(null)}>Batal</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Devices({ kids }: { kids: Child[] }) {
  const [d, setD] = useState<any>(null);
  const [scope, setScope] = useState<string[]>(kids.map((k) => k.id));
  const [pair, setPair] = useState<{ id: string; code: string; link: string; expiresAt: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState<string | null>(null);
  const load = () => api('/api/parent/devices', { track: false }).then(setD).catch(() => undefined);
  useEffect(() => {
    void load();
    const t = setInterval(() => { setNow(Date.now()); void load(); }, 3000);
    return () => clearInterval(t);
  }, []);
  async function create() {
    setErr(null);
    try {
      setPair(await api('/api/parent/pairing', { body: { profileIds: scope } }));
    } catch (e) {
      setErr(errMsg(e));
    }
  }
  const pending = (d?.pairings ?? []).filter((p: any) => p.status === 'pending');
  return (
    <div className="stack">
      <div className="card stack">
        <h2>Sambung Peranti</h2>
        <p className="muted" style={{ margin: 0 }}>Pilih profil yang boleh digunakan di peranti baharu. Peranti itu hanya boleh bermain – tidak boleh membuka ruang ibu bapa.</p>
        <div className="row">
          {kids.map((k) => (
            <label key={k.id} className="pill" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={scope.includes(k.id)} onChange={(e) => setScope((s) => (e.target.checked ? [...s, k.id] : s.filter((x) => x !== k.id)))} /> {k.nickname}
            </label>
          ))}
        </div>
        <button className="btn" disabled={!scope.length} onClick={create}>Jana pautan + kod</button>
        {err && <p className="error">{err}</p>}
        {pair && pair.expiresAt > now && (
          <div className="stack">
            <p style={{ margin: 0 }}>1. Buka pautan ini pada peranti baharu (salin & hantar secara peribadi):</p>
            <input readOnly value={pair.link} onFocus={(e) => e.target.select()} style={{ width: '100%', minHeight: 44, borderRadius: 10, border: '1px solid #ccc', padding: 8 }} aria-label="Pautan sambungan" />
            <button className="btn secondary small" onClick={() => navigator.clipboard?.writeText(pair.link)}>Salin pautan</button>
            <p style={{ margin: 0 }}>2. Masukkan kod ini:</p>
            <div className="code-big" data-testid="pair-code">{pair.code}</div>
            <p className="muted" style={{ margin: 0 }}>Tamat dalam {Math.max(0, Math.round((pair.expiresAt - now) / 1000))} saat · sekali guna</p>
          </div>
        )}
      </div>
      {pending.map((p: any) => (
        <div className="card row" key={p.id} style={{ borderLeft: '6px solid var(--yellow)' }}>
          <div style={{ flex: 1 }}><strong>Permintaan sambungan:</strong> “{p.device_name}”</div>
          <button className="btn mint small" onClick={async () => { await api(`/api/parent/pairing/${p.id}/decision`, { body: { approve: true } }); setPair(null); void load(); }}>Benarkan</button>
          <button className="btn coral small" onClick={async () => { await api(`/api/parent/pairing/${p.id}/decision`, { body: { approve: false } }); void load(); }}>Tolak</button>
        </div>
      ))}
      <div className="card stack">
        <h2>Peranti disambungkan</h2>
        {!d?.devices?.length && <p className="muted" style={{ margin: 0 }}>Tiada.</p>}
        {d?.devices?.map((x: any) => (
          <div className="row" key={x.id}>
            <div style={{ flex: 1 }}><strong>{x.name}</strong> <span className="muted">· {x.profileIds.length} profil · {x.revoked_at ? 'dibatalkan' : 'aktif'}</span></div>
            {!x.revoked_at && <button className="btn coral small" onClick={async () => { await api(`/api/parent/devices/${x.id}`, { method: 'DELETE' }); void load(); }}>Batal akses</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Settings({ ov, reload }: { ov: { children: Child[]; settings: any }; reload: () => void }) {
  const [s, setS] = useState(ov.settings);
  const [saved, setSaved] = useState(false);
  async function save(next: any) {
    setS(next);
    await api('/api/parent/settings', { method: 'PUT', body: next });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }
  return (
    <div className="grid-2">
      <div className="card stack">
        <h2>Masa bermain</h2>
        <label className="field">Had harian (minit, 0 = tiada had)<input type="number" min={0} max={240} value={s.dailyLimitMin} onChange={(e) => save({ ...s, dailyLimitMin: Number(e.target.value) })} /></label>
        <label className="field">Peringatan rehat setiap (minit, 0 = tutup)<input type="number" min={0} max={120} value={s.breakReminderMin} onChange={(e) => save({ ...s, breakReminderMin: Number(e.target.value) })} /></label>
        {saved && <span className="sync">✓ Disimpan</span>}
      </div>
      <div className="card stack">
        <h2>Ranking</h2>
        <label className="toggle"><span>Ranking keluarga (adik-beradik)</span><input type="checkbox" checked={s.familyRanking} onChange={(e) => save({ ...s, familyRanking: e.target.checked })} /></label>
        <label className="toggle"><span>Papan ranking komuniti (lalai: tutup)</span><input type="checkbox" checked={s.leaderboardEnabled} onChange={(e) => save({ ...s, leaderboardEnabled: e.target.checked })} /></label>
        {s.leaderboardEnabled && ov.children.map((c) => (
          <label className="toggle" key={c.id}><span>Benarkan {c.nickname} (dipapar sebagai “{c.rank_name}”)</span>
            <input type="checkbox" defaultChecked={!!c.leaderboard_opt_in} onChange={async (e) => { await api(`/api/profiles/${c.id}`, { method: 'PATCH', body: { leaderboardOptIn: e.target.checked } }); reload(); }} />
          </label>
        ))}
        <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>Ranking menggunakan nama samaran sistem dan avatar sahaja – tiada nama sebenar, sekolah, lokasi, chat atau mesej. Ranking tidak menyekat akses pembelajaran.</p>
      </div>
    </div>
  );
}

function Certificates() {
  const [list, setList] = useState<any[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    api('/api/parent/certificates').then((d) => setList(d.certificates)).catch(() => undefined);
  }, []);
  return (
    <div className="card stack">
      <h2>Sijil</h2>
      <p className="muted" style={{ margin: 0 }}>Sijil Pencapaian dalam Game – bukan sijil rasmi KPM. Sijil dunia diberi apabila 10 level sesebuah dunia lulus; sijil juara apabila semua 8 dunia selesai.</p>
      {!list.length && <p>Belum ada sijil.</p>}
      {list.map((c) => (
        <div className="row" key={c.id}>
          <div style={{ flex: 1 }}><strong>{c.nickname}</strong> · {c.kind === 'champion' ? 'Juara laluan' : `Dunia ${c.scope.split('-w')[1]}`} · <span className="muted">{c.serial}</span></div>
          <input placeholder="Nama paparan (pilihan)" aria-label="Nama paparan pada sijil" value={names[c.id] ?? ''} onChange={(e) => setNames({ ...names, [c.id]: e.target.value })} style={{ minHeight: 44, borderRadius: 10, border: '1px solid #ccc', padding: '0 10px' }} />
          <a className="btn small" href={`/api/parent/certificates/${c.id}/pdf${names[c.id] ? `?name=${encodeURIComponent(names[c.id])}` : ''}`}>Muat turun PDF</a>
        </div>
      ))}
    </div>
  );
}

function DataPrivacy() {
  const [confirm, setConfirm] = useState('');
  return (
    <div className="grid-2">
      <div className="card stack">
        <h2>Eksport data</h2>
        <p className="muted" style={{ margin: 0 }}>Muat turun semua data akaun dan anak dalam format JSON.</p>
        <a className="btn secondary" href="/api/parent/export">Eksport JSON</a>
      </div>
      <div className="card stack">
        <h2>Padam akaun</h2>
        <p className="muted" style={{ margin: 0 }}>Memadam akaun, semua profil anak, kemajuan, sijil dan peranti secara kekal.</p>
        <label className="field">Taip PADAM untuk sahkan<input value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
        <button className="btn coral" disabled={confirm !== 'PADAM'} onClick={async () => { await api('/api/parent/delete-account', { body: { confirm } }); location.href = '/'; }}>Padam akaun</button>
      </div>
      <div className="card stack">
        <h2>Privasi</h2>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          <li>Tiada iklan atau penjejak pihak ketiga dalam mod anak.</li>
          <li>Data minimum: nama panggilan, tahun, avatar, jawapan latihan.</li>
          <li>Kod pautan peranti disimpan dalam bentuk hash, tamat 10 minit, sekali guna.</li>
          <li>Polisi penyimpanan & semakan PDPA perlu dimuktamadkan oleh pemilik sebelum pelancaran awam.</li>
        </ul>
      </div>
    </div>
  );
}
