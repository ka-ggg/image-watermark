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
assert.strictEqual(C.BUILTIN_PRESETS.length, 4);
C.BUILTIN_PRESETS.forEach(b => assert.ok(C.normalizePreset(b.preset).text.length > 0));

// 内置预设顺序向后兼容（页面按位置引用内置预设；旧 3 个名字与顺序不变）
assert.deepStrictEqual(C.BUILTIN_PRESETS.slice(0, 3).map(b => b.name), ['右下角署名', '全图防盗平铺', '居中大字']);
// 第 4 个：证件/复印件用途声明（材料只在浅色证件/复印纸上用，故用深色字）
const purpose = C.BUILTIN_PRESETS[3];
assert.ok(/证件|复印件/.test(purpose.name), 'purpose preset name');
assert.strictEqual(purpose.preset.mode, 'text');
assert.strictEqual(purpose.preset.text, '仅供 报名 使用 · 他用无效');
assert.strictEqual(purpose.preset.tile, true);
assert.strictEqual(purpose.preset.angle, -25);
assert.ok(purpose.preset.opacity >= 25 && purpose.preset.opacity <= 35, 'opacity ' + purpose.preset.opacity);
assert.ok(purpose.preset.sizePct >= 4 && purpose.preset.sizePct <= 5, 'sizePct ' + purpose.preset.sizePct);
const normPurpose = C.normalizePreset(purpose.preset);
assert.strictEqual(normPurpose.text, '仅供 报名 使用 · 他用无效');
assert.strictEqual(normPurpose.tile, true);
assert.strictEqual(normPurpose.angle, -25);

// 老版本存下的预设（缺新字段/脏字段）仍能正常回退，不因升级报错
const legacyPresets = [
  { name: '老预设', preset: { mode: 'both', text: '店名', opacity: 70, logoData: 'data:image/png;base64,AA' } },
  { name: '坏预设', preset: null }
];
legacyPresets.forEach(u => {
  const v = C.normalizePreset(u.preset);
  assert.ok(v.text.length > 0);
  assert.ok(C.POSITIONS.indexOf(v.pos) >= 0);
});
assert.strictEqual(C.normalizePreset(legacyPresets[0].preset).logoData, 'data:image/png;base64,AA');

// fitDimensions：按最大边长等比缩小，绝不放大；0/非法 = 原尺寸
assert.deepStrictEqual(C.fitDimensions(1000, 800, 2048), { width: 1000, height: 800 });
assert.deepStrictEqual(C.fitDimensions(3000, 2000, 2048), { width: 2048, height: 1365 });
assert.deepStrictEqual(C.fitDimensions(3000, 2000, 1280), { width: 1280, height: 853 });
assert.deepStrictEqual(C.fitDimensions(1000, 2000, 1280), { width: 640, height: 1280 });
assert.deepStrictEqual(C.fitDimensions(1200, 500, 0), { width: 1200, height: 500 });
assert.deepStrictEqual(C.fitDimensions(1200, 500, undefined), { width: 1200, height: 500 });
assert.deepStrictEqual(C.fitDimensions(1200, 500, 'bogus'), { width: 1200, height: 500 });
assert.deepStrictEqual(C.fitDimensions(1, 1, 1280), { width: 1, height: 1 });

// pdfFitRect：A4 纵向等比居中
let fit = C.pdfFitRect(200, 100);
assert.ok(Math.abs(fit.width - 595.28) < 0.01, 'fit.width ' + fit.width);
assert.ok(Math.abs(fit.height - 297.64) < 0.01, 'fit.height ' + fit.height);
assert.ok(Math.abs(fit.x) < 0.01);
assert.ok(Math.abs(fit.y - 272.125) < 0.01, 'fit.y ' + fit.y);
fit = C.pdfFitRect(100, 400);
assert.ok(Math.abs(fit.height - 841.89) < 0.01);
assert.ok(Math.abs(fit.width - 210.4725) < 0.01);
assert.ok(Math.abs(fit.x - 192.40375) < 0.01, 'fit.x ' + fit.x);
assert.ok(Math.abs(fit.y) < 0.01);

// 最小 PDF 生成器：DCTDecode 图片、每张一页、A4 纵向；xref/startxref/对象偏移逐字节可解析
const jpeg1 = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0xFF, 0xD9]);
const jpeg2 = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0xFF, 0xD9]);
const pdfBytes = C.buildPdf([
  { data: jpeg1, width: 200, height: 100 },
  { data: jpeg2, width: 100, height: 200 }
]);
assert.ok(pdfBytes instanceof Uint8Array, 'buildPdf returns Uint8Array');
const pdf = Buffer.from(pdfBytes).toString('latin1');
assert.ok(pdf.startsWith('%PDF-1.4\n'), 'PDF header');
assert.ok(pdf.endsWith('%%EOF\n'), 'PDF EOF');
assert.strictEqual((pdf.match(/\/Count 2\b/g) || []).length, 1, '/Count 2');
assert.strictEqual((pdf.match(/\/Type \/Page\b/g) || []).length, 2, 'page objects');
assert.strictEqual((pdf.match(/\/Subtype \/Image/g) || []).length, 2, 'image xobjects');
assert.strictEqual((pdf.match(/\/Filter \/DCTDecode/g) || []).length, 2, 'DCTDecode');
assert.strictEqual((pdf.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g) || []).length, 2, 'A4 portrait MediaBox');
// 原始 JPEG 字节原样嵌入（latin1 一字节一字符，可做包含检查）
assert.ok(pdf.indexOf(Buffer.from(jpeg1).toString('latin1')) > 0, 'jpeg1 embedded verbatim');
assert.ok(pdf.indexOf(Buffer.from(jpeg2).toString('latin1')) > 0, 'jpeg2 embedded verbatim');
// startxref 指向 xref 表
const sx = /startxref\n(\d+)\n%%EOF\n$/.exec(pdf);
assert.ok(sx, 'startxref present');
const xrefOff = Number(sx[1]);
assert.strictEqual(pdf.slice(xrefOff, xrefOff + 4), 'xref');
const head = /^xref\n0 (\d+)\n/.exec(pdf.slice(xrefOff));
assert.ok(head, 'xref subsection header');
const xrefSize = Number(head[1]);
assert.strictEqual(xrefSize, 9, '1 catalog + 1 pages + 2*(page+contents+image) = 8 objects + free');
assert.ok(pdf.indexOf('/Size 9') >= 0, 'trailer /Size');
const entriesStart = xrefOff + head[0].length;
assert.strictEqual(pdf.slice(entriesStart, entriesStart + 20), '0000000000 65535 f \n', 'free entry 0');
for (let i = 1; i < xrefSize; i++) {
  const entry = pdf.slice(entriesStart + i * 20, entriesStart + i * 20 + 20);
  assert.strictEqual(entry.length, 20, 'xref entry ' + i + ' length');
  assert.ok(/^\d{10} 00000 n \n$/.test(entry), 'xref entry ' + i + ' format: ' + JSON.stringify(entry));
  const objOff = Number(entry.slice(0, 10));
  assert.ok(pdf.startsWith(i + ' 0 obj\n', objOff), 'object ' + i + ' at xref offset ' + objOff);
}
// 简单管线：单图、实际内容流缩放到 A4 等比居中
const one = C.buildPdf([{ data: jpeg1, width: 200, height: 100 }]);
const oneTxt = Buffer.from(one).toString('latin1');
assert.strictEqual((oneTxt.match(/\/Count 1\b/g) || []).length, 1);
assert.ok(oneTxt.indexOf('595.28 0 0 297.64 0 272.13 cm') >= 0, 'single-page fit centered');
// 空列表/非 JPEG 输入要报错，不产出坏 PDF
assert.throws(() => C.buildPdf([]));
assert.throws(() => C.buildPdf([{ data: new Uint8Array([1, 2, 3]), width: 10, height: 10 }]));
assert.throws(() => C.buildPdf([{ data: jpeg1, width: 0, height: 10 }]));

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
