// PRNG berbiji tetap (mulberry32) supaya setiap soalan boleh dijana semula dengan tepat di server.
export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export class Rng {
  private s: number;
  constructor(seed: number | string) {
    this.s = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0 || 0x9e3779b9;
  }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(min: number, max: number): number {
    if (max < min) throw new Error(`julat tidak sah ${min}..${max}`);
    return min + Math.floor(this.next() * (max - min + 1));
  }
  pick<T>(arr: readonly T[]): T {
    if (!arr.length) throw new Error('pick daripada senarai kosong');
    return arr[Math.floor(this.next() * arr.length)];
  }
  shuffle<T>(arr: readonly T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  /** Kocok sehingga susunan berbeza daripada asal (jika boleh). */
  shuffleNotIdentity<T>(arr: readonly T[], same: (a: T[], b: readonly T[]) => boolean): T[] {
    for (let i = 0; i < 8; i++) {
      const s = this.shuffle(arr);
      if (!same(s, arr)) return s;
    }
    return arr.slice().reverse();
  }
  id(prefix = 't'): string {
    return prefix + Math.floor(this.next() * 2 ** 32).toString(36).padStart(6, '0');
  }
}
