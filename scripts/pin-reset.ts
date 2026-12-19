/**
 * Reset PIN penjaga (ibu bapa terlupa PIN). Tiada e-mel pemulihan, jadi pemilik buat secara manual
 * selepas mengesahkan pembeli (e-mel pesanan Sellhiz).
 *   node scripts/pin-reset.ts ibu@contoh.my 4826
 * Mencetak arahan wrangler; jalankan arahan itu, kemudian beritahu ibu bapa PIN sementara.
 */
import { hashPin } from '../src/worker/lib.ts';

const [email, pin] = process.argv.slice(2);
if (!email || !/^\S+@\S+$/.test(email) || !pin || !/^\d{4,6}$/.test(pin)) {
  console.error('Guna: node scripts/pin-reset.ts <e-mel> <PIN 4–6 digit>');
  process.exit(1);
}
const hash = (await hashPin(pin)).replace(/\$/g, '\\$'); // elak $ dikembangkan oleh shell dalam petikan berganda
const safeEmail = email.trim().toLowerCase().replace(/'/g, "''");
console.log(`npx wrangler d1 execute DB --remote -c wrangler.production.jsonc --command "UPDATE accounts SET pin_hash='${hash}' WHERE email='${safeEmail}'"`);
