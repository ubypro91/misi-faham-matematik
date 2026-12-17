import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

// Fon standard PDF (Helvetica) – terbina dalam pembaca PDF, tiada isu lesen. Hanya WinAnsi: tukar simbol khas.
export function pdfSafe(s: string): string {
  return s
    .replace(/[−–—]/g, '-').replace(/×/g, 'x').replace(/÷/g, ':').replace(/→/g, '->').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/·/g, '-')
    .replace(/[^\x20-\x7E]/g, '');
}

const PURPLE = rgb(0x74 / 255, 0x54 / 255, 0xe8 / 255);
const YELLOW = rgb(1, 0xd6 / 255, 0x6b / 255);
const INK = rgb(0.17, 0.15, 0.3);
const GREY = rgb(0.4, 0.4, 0.45);

function centered(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK) {
  const t = pdfSafe(text);
  const w = font.widthOfTextAtSize(t, size);
  page.drawText(t, { x: (page.getWidth() - w) / 2, y, size, font, color });
}

export async function certificatePdf(c: { name: string; grade: number; title: string; date: string; serial: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(`Sijil ${c.serial}`));
  doc.setCreator('Misi Faham Matematik');
  const page = doc.addPage([841.89, 595.28]); // A4 landskap
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const W = page.getWidth();
  const H = page.getHeight();
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(0.99, 0.98, 1) });
  page.drawRectangle({ x: 24, y: 24, width: W - 48, height: H - 48, borderColor: PURPLE, borderWidth: 6 });
  page.drawRectangle({ x: 36, y: 36, width: W - 72, height: H - 72, borderColor: YELLOW, borderWidth: 2 });
  // Trofi SVG (laluan vektor asli)
  const trophy = 'M20 0 H80 V20 C80 50 65 62 55 66 V78 H70 V90 H30 V78 H45 V66 C35 62 20 50 20 20 Z M20 8 H5 C5 30 15 38 22 40 M80 8 H95 C95 30 85 38 78 40';
  page.drawSvgPath(trophy, { x: W / 2 - 50, y: H - 70, scale: 1, color: YELLOW, borderColor: PURPLE, borderWidth: 2 });
  page.drawCircle({ x: W / 2, y: H - 108, size: 9, color: rgb(1, 1, 1), borderColor: PURPLE, borderWidth: 1.5 });
  centered(page, 'SIJIL PENCAPAIAN', H - 205, bold, 38, PURPLE);
  centered(page, 'Dengan bangganya diberikan kepada', H - 245, reg, 16, GREY);
  centered(page, c.name, H - 295, bold, 40);
  centered(page, `Tahun ${c.grade}`, H - 325, reg, 16, GREY);
  centered(page, `atas kejayaan: ${c.title}`, H - 365, bold, 22);
  centered(page, `Tarikh: ${c.date}     No. Sijil: ${c.serial}`, H - 410, reg, 13, GREY);
  centered(page, 'Dikeluarkan oleh: Misi Faham Matematik', H - 435, reg, 13, GREY);
  centered(page, 'Sijil Pencapaian dalam Game - bukan sijil rasmi KPM', 56, bold, 12, rgb(0.6, 0.25, 0.3));
  return doc.save();
}

interface ReportLike {
  child: { nickname: string; grade: number };
  period: { days: number; from: string; to: string };
  summary: { questions: number; firstTryPct: number | null; independent: number; activeMin: number; levelsPassed: number; uniqueStars: number };
  areas: { label: string; statusLabel: string; periodItems: number; periodIndependent: number }[];
  insights: string[];
  homeTips: string[];
  chart: { day: string; questions: number; firstTryCorrect: number }[];
  caveat: string;
}

export async function reportPdf(r: ReportLike): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Laporan Misi Faham Matematik');
  const page = doc.addPage([595.28, 841.89]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  let y = 790;
  const line = (t: string, size = 11, f = reg, color = INK, x = 50) => {
    for (const part of wrap(pdfSafe(t), f, size, 495)) {
      page.drawText(part, { x, y, size, font: f, color });
      y -= size + 5;
    }
  };
  line('Laporan Kemajuan - Misi Faham Matematik', 18, bold, PURPLE);
  line(`${r.child.nickname} - Tahun ${r.child.grade} - ${r.period.from} hingga ${r.period.to} (${r.period.days} hari, waktu Malaysia)`, 11, reg, GREY);
  y -= 8;
  line('Ringkasan', 14, bold);
  line(`Soalan dijawab: ${r.summary.questions}  |  Ketepatan percubaan pertama: ${r.summary.firstTryPct ?? '-'}%  |  Betul tanpa bantuan: ${r.summary.independent}`);
  line(`Masa aktif: ${r.summary.activeMin} minit  |  Level lulus: ${r.summary.levelsPassed}  |  Bintang unik: ${r.summary.uniqueStars}`);
  y -= 6;
  // carta bar ringkas
  line('Soalan setiap hari', 14, bold);
  const max = Math.max(1, ...r.chart.map((c) => c.questions));
  const bw = Math.min(40, 495 / r.chart.length - 3);
  const baseY = y - 90;
  r.chart.forEach((c, i) => {
    const h = (c.questions / max) * 80;
    const hc = (c.firstTryCorrect / max) * 80;
    const x = 50 + i * (bw + 3);
    page.drawRectangle({ x, y: baseY, width: bw, height: h, color: rgb(0.85, 0.82, 0.98) });
    page.drawRectangle({ x, y: baseY, width: bw, height: hc, color: PURPLE });
  });
  y = baseY - 18;
  line('Ungu gelap: betul pada percubaan pertama. Ungu cair: jumlah soalan.', 9, reg, GREY);
  y -= 6;
  line('Kemahiran', 14, bold);
  for (const a of r.areas) line(`- ${a.label}: ${a.statusLabel} (tempoh ini: ${a.periodIndependent}/${a.periodItems} betul tanpa bantuan)`, 10);
  y -= 6;
  line('Pemerhatian', 14, bold);
  for (const i of r.insights) line(`- ${i}`, 10);
  y -= 6;
  line('Cadangan aktiviti di rumah', 14, bold);
  for (const t of r.homeTips) line(`- ${t}`, 10);
  y -= 10;
  line(r.caveat, 9, reg, GREY);
  return doc.save();
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = text.split(' ');
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > width && cur) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}
