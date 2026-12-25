'use strict';
const assert = require('assert');
const C = require('../core.js');

// fontSizePx: 相对字号 + 下限
assert.strictEqual(C.fontSizePx(1000, 4), 40);
assert.strictEqual(C.fontSizePx(100, 4), 10);
assert.strictEqual(C.fontSizePx(2000, 0), 80); // 非法回退 4%

// anchor 九宫格
let a = C.anchor('bottom-right', 1000, 800, 200, 40, 30);
assert.deepStrictEqual([a.x, a.y, a.align, a.baseline], [970, 770, 'right', 'bottom']);
a = C.anchor('top-left', 1000, 800, 200, 40, 30);
assert.deepStrictEqual([a.x, a.y, a.align, a.baseline], [30, 30, 'left', 'top']);
a = C.anchor('center', 1000, 800, 200, 40, 30);
assert.deepStrictEqual([a.x, a.y, a.align, a.baseline], [500, 400, 'center', 'middle']);
a = C.anchor('bogus', 1000, 800, 200, 40, 30); // 回退右下
assert.strictEqual(a.align, 'right');
assert.strictEqual(C.POSITIONS.length, 9);

// tileCenters 覆盖整图且奇偶行错开
const pts = C.tileCenters(1000, 800, 300, 200);
assert.ok(pts.length > 12, 'tile count ' + pts.length);
assert.ok(Math.min(...pts.map(p => p.x)) < 0 && Math.max(...pts.map(p => p.x)) > 1000);
assert.ok(Math.min(...pts.map(p => p.y)) < 0 && Math.max(...pts.map(p => p.y)) > 800);

// hexToRgba
assert.strictEqual(C.hexToRgba('#ffffff', 0.6), 'rgba(255,255,255,0.6)');
assert.strictEqual(C.hexToRgba('#3b6fe0', 1), 'rgba(59,111,224,1)');
assert.strictEqual(C.hexToRgba('bad', 2), 'rgba(255,255,255,1)');

// outputName / dedupe
assert.strictEqual(C.outputName('photo.JPG', 'jpeg'), 'photo-watermark.jpg');
assert.strictEqual(C.outputName('a.b.png', 'png'), 'a.b-watermark.png');
assert.deepStrictEqual(C.dedupeNames(['x.jpg', 'x.jpg', 'y.jpg', 'x.jpg']),
  ['x.jpg', 'x-2.jpg', 'y.jpg', 'x-3.jpg']);


// logoDims / unitBox
assert.deepStrictEqual(C.logoDims(1000, 15, 200, 100), { width: 150, height: 75 });
assert.deepStrictEqual(C.logoDims(100, 15, 0, 0), { width: 15, height: 15 });
let box = C.unitBox(C.anchor('bottom-right', 1000, 800, 0, 0, 30), 200, 100);
assert.deepStrictEqual(box, { left: 770, top: 670 });
box = C.unitBox(C.anchor('center', 1000, 800, 0, 0, 30), 200, 100);
assert.deepStrictEqual(box, { left: 400, top: 350 });

// normalizePreset：脏数据回退、合法保留、logoData 白名单
let pr = C.normalizePreset({ mode: 'hack', opacity: 999, color: 'red', pos: 'x', logoData: 'https://evil.example/x.png', text: '店名' });
assert.strictEqual(pr.mode, 'text'); assert.strictEqual(pr.opacity, 100);
assert.strictEqual(pr.color, '#ffffff'); assert.strictEqual(pr.pos, 'bottom-right');
assert.strictEqual(pr.logoData, ''); assert.strictEqual(pr.text, '店名');
pr = C.normalizePreset({ mode: 'both', tile: true, angle: -30, logoData: 'data:image/png;base64,AAA' });
assert.strictEqual(pr.mode, 'both'); assert.strictEqual(pr.tile, true);
assert.strictEqual(pr.logoData, 'data:image/png;base64,AAA');
assert.strictEqual(C.BUILTIN_PRESETS.length, 3);
C.BUILTIN_PRESETS.forEach(b => assert.ok(C.normalizePreset(b.preset).text.length > 0));

// ZIP store 结构：本地头签名 + EOCD 条目数
(async () => {
  const zip = C.buildZip([
    { name: 'a-watermark.jpg', data: new Uint8Array([1, 2, 3]) },
    { name: '中文.png', data: new Uint8Array([4, 5]) }
  ]);
  const buf = new Uint8Array(await zip.arrayBuffer());
  const dv = new DataView(buf.buffer);
  assert.strictEqual(dv.getUint32(0, true), 0x04034b50);
  assert.strictEqual(dv.getUint32(buf.length - 22, true), 0x06054b50);
  assert.strictEqual(dv.getUint16(buf.length - 22 + 10, true), 2);
  assert.strictEqual(C.crc32(new Uint8Array([0x31,0x32,0x33,0x34,0x35,0x36,0x37,0x38,0x39])), 0xCBF43926);
  console.log('all tests passed');
})().catch(e => { console.error(e); process.exit(1); });
