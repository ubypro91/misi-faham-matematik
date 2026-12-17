import { Link, Navigate } from 'react-router-dom';
import { Riko } from '../art/Characters.tsx';
import { ObjectIcon } from '../art/ObjectIcon.tsx';
import { useSession } from '../session.tsx';

export function Landing() {
  const { me } = useSession();
  if (me?.authenticated) return <Navigate to="/profiles" replace />;
  return (
    <div className="page" style={{ paddingBottom: 40 }}>
      <div className="stack center" style={{ alignItems: 'center', paddingTop: 20 }}>
        <div className="bob"><Riko size={150} /></div>
        <h1 style={{ fontSize: '2rem', color: 'var(--purple-d)' }}>Misi Faham Matematik</h1>
        <p style={{ fontSize: '1.15rem', maxWidth: 520, margin: 0 }}>Bukan Sekadar Pandai Mengira, Tetapi Pandai Memahami Soalan Matematik!</p>
        <div className="row" aria-hidden style={{ justifyContent: 'center' }}>
          {(['apple', 'book', 'coin', 'flower', 'balloon'] as const).map((i) => <ObjectIcon key={i} icon={i} size={44} />)}
        </div>
        <div className="stack" style={{ width: '100%', maxWidth: 380 }}>
          <Link to="/login" className="btn block">Log masuk ibu bapa</Link>
          <Link to="/pair" className="btn secondary block">Sambung peranti dengan kod</Link>
          <Link to="/embed/game" className="btn ghost block">Cuba demo (tanpa akaun)</Link>
        </div>
        <div className="card" style={{ maxWidth: 620, textAlign: 'left' }}>
          <h2 style={{ fontSize: '1.1rem' }}>Untuk murid Tahun 1–4</h2>
          <p className="muted" style={{ margin: 0 }}>Latihan penyelesaian masalah berayat langkah demi langkah: Faham → Rancang → Selesaikan → Semak. Akaun utama ialah akaun ibu bapa; anak bermain melalui profil tanpa e-mel atau maklumat peribadi.</p>
          <p className="muted" style={{ marginBottom: 0, fontSize: '0.85rem' }}>Penjajaran dengan dokumen kurikulum KPM/BPK <strong>belum disahkan</strong>. Produk ini tidak diperakui oleh KPM.</p>
        </div>
      </div>
    </div>
  );
}
