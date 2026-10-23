#!/usr/bin/env node
// Write a macOS .icns from the game's PNG icons (PNG-in-icns entries: ic07 = 128 px, ic08 = 256 px).
//   node make-icns.mjs out.icns icon-128.png icon-256.png
import fs from 'node:fs';
const [out, ...pngs] = process.argv.slice(2);
const TYPE = { 128: 'ic07', 256: 'ic08', 512: 'ic09', 1024: 'ic10' };
const entries = pngs.map((p) => {
  const b = fs.readFileSync(p);
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error(`${p} is not a PNG`);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  if (w !== h || !TYPE[w]) throw new Error(`${p}: ${w}x${h} has no icns slot`);
  const head = Buffer.alloc(8); head.write(TYPE[w], 0, 'ascii'); head.writeUInt32BE(b.length + 8, 4);
  return Buffer.concat([head, b]);
});
const body = Buffer.concat(entries);
const head = Buffer.alloc(8); head.write('icns', 0, 'ascii'); head.writeUInt32BE(body.length + 8, 4);
fs.writeFileSync(out, Buffer.concat([head, body]));
console.log(`wrote ${out} (${entries.length} sizes)`);
