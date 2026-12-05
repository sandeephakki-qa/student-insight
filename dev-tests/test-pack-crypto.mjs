// Teacher Pack crypto: reads the file written by StudIn Pro (Rust) and round-trips its own.
import { readFileSync } from 'node:fs';
import { openPack, sealPack, isPack } from '../core/pack-crypto.js';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const gold = new Uint8Array(readFileSync(new URL('./fixtures/golden-v1.studinpack', import.meta.url)));
ok(isPack(gold), 'golden file recognised');
const o = await openPack('golden-Pass-123', gold);
ok(o.hello === 'नमस्ते ✓' && o.format === 1, 'Rust-made file opens in JS (unicode intact)');
const bad = async (f, m) => { try { await f(); ok(false, m); } catch (e) { ok(e.message === 'wrong_password_or_damaged', m); } };
await bad(() => openPack('golden-pass-123', gold), 'wrong password refused');
const t = gold.slice(); t[40] ^= 1;
await bad(() => openPack('golden-Pass-123', t), 'tampered byte refused');
const h = gold.slice(); h[10] ^= 1;
await bad(() => openPack('golden-Pass-123', h), 'tampered header refused');
const mine = await sealPack('pw-1', { a: 1 }, 1000);
ok((await openPack('pw-1', mine)).a === 1, 'JS round trip');
ok(!isPack(new Uint8Array([80, 75, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 'xlsx (zip) is not a pack');
process.exit(fail ? 1 : 0);
