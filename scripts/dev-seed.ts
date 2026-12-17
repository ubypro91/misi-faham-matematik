/**
 * Data demo untuk pembangunan LOKAL sahaja. Menulis .wrangler/dev-seed.sql (tidak dalam migrations/,
 * jadi tidak pernah dijalankan di production). Tiada pintasan auth: log masuk tetap melalui OTP,
 * kod dipaparkan di skrin hanya kerana ENVIRONMENT=development + DEV_OTP_ECHO=1.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { hashPin } from '../src/worker/lib.ts';

const pin = await hashPin('1234');
const settings = JSON.stringify({ leaderboardEnabled: false, dailyLimitMin: 0, breakReminderMin: 20, familyRanking: true });
const kid = JSON.stringify({ sound: true, effects: true, voice: true });
const placed = JSON.stringify({ skipped: true, recommendedWorld: 1, at: Date.now() });
const sql = `
INSERT OR IGNORE INTO accounts (id, email, role, pin_hash, consent_at) VALUES
 ('acc_demo_parent', 'parent@contoh.test', 'parent', '${pin}', datetime('now')),
 ('acc_demo_admin', 'admin@contoh.test', 'admin', '${pin}', datetime('now'));
INSERT OR IGNORE INTO parent_settings (account_id, settings_json) VALUES
 ('acc_demo_parent', '${settings}'), ('acc_demo_admin', '${settings}');
INSERT OR IGNORE INTO child_profiles (id, account_id, nickname, grade, avatar, rank_name, settings_json, placement_json) VALUES
 ('cp_demo_aina', 'acc_demo_parent', 'Aina', 1, 'kucing', 'Penyu Ceria 101', '${kid}', '${placed}'),
 ('cp_demo_ravi', 'acc_demo_parent', 'Ravi', 3, 'harimau', 'Burung Pantas 202', '${kid}', '${placed}'),
 ('cp_demo_mei', 'acc_demo_parent', 'Mei Ling', 2, 'arnab', 'Kancil Bijak 303', '${kid}', NULL);
`;
mkdirSync('.wrangler', { recursive: true });
writeFileSync('.wrangler/dev-seed.sql', sql);
console.log('dev seed: .wrangler/dev-seed.sql (parent@contoh.test, admin@contoh.test, PIN 1234)');
