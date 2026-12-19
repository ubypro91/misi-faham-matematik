// Klien API: kuki sesi HttpOnly (tiada token dalam JS), cubaan semula dengan backoff untuk permintaan idempotent,
// dan status penyegerakan yang jujur ("Disimpan" hanya selepas server mengesahkan).

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

export type SyncState = 'saved' | 'pending' | 'offline';
let pending = 0;
let offline = false;
const listeners = new Set<(s: SyncState) => void>();
function emit() {
  const s: SyncState = offline ? 'offline' : pending > 0 ? 'pending' : 'saved';
  listeners.forEach((l) => l(s));
}
export function onSync(l: (s: SyncState) => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; retry?: boolean; track?: boolean } = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined ? 'POST' : 'GET');
  const track = opts.track ?? method !== 'GET';
  if (track) {
    pending++;
    emit();
  }
  try {
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(path, {
          method,
          credentials: 'same-origin',
          headers: opts.body !== undefined ? { 'content-type': 'application/json' } : undefined,
          body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        });
      } catch {
        // ralat rangkaian: cuba semula hanya untuk permintaan idempotent
        if (opts.retry && attempt < 30) {
          offline = true;
          emit();
          await sleep(Math.min(15000, 800 * 2 ** Math.min(attempt, 5)));
          continue;
        }
        throw new ApiError(0, 'rangkaian', 'Tiada sambungan internet.');
      }
      offline = false;
      emit();
      if (res.status >= 500 && opts.retry && attempt < 5) {
        await sleep(1000 * (attempt + 1));
        continue;
      }
      const ct = res.headers.get('content-type') ?? '';
      const data: any = ct.includes('json') ? await res.json() : null;
      if (!res.ok) throw new ApiError(res.status, data?.error ?? 'ralat', data?.message);
      return data as T;
    }
  } finally {
    if (track) {
      pending--;
      emit();
    }
  }
}

export function newClientId(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 20);
}

export const ERROR_TEXT: Record<string, string> = {
  rangkaian: 'Tiada sambungan internet. Cuba lagi sebentar.',
  perlu_log_masuk: 'Sila log masuk.',
  perlu_pin: 'Masukkan PIN penjaga.',
  bukan_penjaga: 'Bahagian ini untuk ibu bapa sahaja.',
  level_berkunci: 'Level ini belum dibuka.',
  terlalu_kerap: 'Terlalu banyak cubaan. Tunggu sebentar.',
  kod_tidak_sah: 'Kod tidak sah atau telah tamat.',
  pin_salah: 'PIN tidak betul.',
  pautan_tidak_sah: 'Pautan atau kod tidak sah, atau telah tamat.',
  kod_akses_salah: 'Kod akses tidak betul. Guna pautan atau kod yang anda terima selepas pembelian.',
  kod_akses_belum_dikonfigurasi: 'Pendaftaran belum dibuka. Sementara itu, cuba mod demo di laman utama.',
  akaun_wujud: 'E-mel ini sudah ada akaun. Pilih "Saya sudah ada akaun" dan log masuk dengan PIN.',
  log_masuk_gagal: 'E-mel atau PIN tidak betul.',
  perlu_persetujuan: 'Sila tandakan persetujuan sebagai ibu bapa/penjaga.',
};

export function errMsg(e: unknown): string {
  if (e instanceof ApiError) return e.message && e.message !== e.code ? e.message : ERROR_TEXT[e.code] ?? 'Maaf, ada masalah. Cuba lagi.';
  return 'Maaf, ada masalah. Cuba lagi.';
}
