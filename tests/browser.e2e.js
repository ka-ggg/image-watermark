#!/usr/bin/env node
'use strict';

// 真实浏览器端到端测试（Chromium headless + puppeteer-core）
// 运行：NODE_PATH=/home/hatch/workspace/shot/node_modules node tests/browser.e2e.js
// 可用 CHROME_PATH 指定浏览器；素材见 tests/fixtures/README.md。
// 覆盖：桌面 1440x900 + 移动 390x844；EXIF 转正、质量/最大边长、预设、单张/ZIP/PDF 下载、
// Logo + 文字叠加、重名去重、损坏/空文件失败提示、隐私与「不加载第三方脚本」。

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

let puppeteer;
try {
  puppeteer = require('puppeteer-core');
} catch (e) {
  console.error('缺少 puppeteer-core：请用 NODE_PATH=/home/hatch/workspace/shot/node_modules node tests/browser.e2e.js');
  process.exit(2);
}

const ROOT = path.resolve(__dirname, '..');
const FIX = path.join(ROOT, 'tests', 'fixtures');
const DOWNLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'image-watermark-e2e-'));

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.PUPPETEER_EXECUTABLE_PATH,
  '/home/hatch/.cache/puppeteer/chrome-headless-shell/linux-156.0.8078.47/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome'
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find(p => fs.existsSync(p));
if (!CHROME) {
  console.error('未找到可用的 Chromium，请用 CHROME_PATH=/path/to/chrome 指定。已查找：\n  ' + CHROME_CANDIDATES.join('\n  '));
  process.exit(2);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
        const file = path.resolve(ROOT, rel);
        if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
          res.writeHead(403); res.end('forbidden'); return;
        }
        fs.readFile(file, (err, data) => {
          if (err) { res.writeHead(404); res.end('not found'); return; }
          res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
          res.end(data);
        });
      } catch (e) {
        res.writeHead(500); res.end('error');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, base: 'http://127.0.0.1:' + server.address().port });
    });
  });
}

function clearDownloads() {
  for (const name of fs.readdirSync(DOWNLOAD_DIR)) {
    fs.rmSync(path.join(DOWNLOAD_DIR, name), { recursive: true, force: true });
  }
}

async function waitForDownload(name, timeoutMs = 30000) {
  const target = path.join(DOWNLOAD_DIR, name);
  const start = Date.now();
  let lastSize = -1, stable = 0;
  while (Date.now() - start < timeoutMs) {
    const pending = fs.readdirSync(DOWNLOAD_DIR).some(f => f.endsWith('.crdownload'));
    if (fs.existsSync(target) && !pending) {
      const size = fs.statSync(target).size;
      if (size > 0 && size === lastSize) {
        stable++;
        if (stable >= 2) return target;
      } else {
        stable = 0;
      }
      lastSize = size;
    }
    await sleep(150);
  }
  throw new Error('等待下载超时：' + name + '；目录内：' + fs.readdirSync(DOWNLOAD_DIR).join(', '));
}

async function downloadFile(page, name, action) {
  clearDownloads();
  await action();
  const file = await waitForDownload(name);
  return fs.readFileSync(file);
}

async function uploadFiles(page, files, expectedRows) {
  const input = await page.$('#file');
  assert.ok(input, '#file exist');
  await input.uploadFile(...files);
  await page.waitForFunction(n => document.querySelectorAll('#tbody tr').length === n, { timeout: 10000 }, expectedRows);
}

async function applyPreset(page, value) {
  await page.select('#presetList', value);
  await page.click('#presetApply');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('已套用预设'), { timeout: 5000 });
  await sleep(100);
}

async function setRange(page, id, value) {
  await page.$eval('#' + id, (el, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function runBatch(page) {
  await page.click('#run');
  await page.waitForFunction(() => {
    const btn = document.getElementById('run');
    const status = document.getElementById('status').textContent;
    return btn && !btn.disabled && status.startsWith('完成');
  }, { timeout: 90000 });
  await sleep(150);
}

function rowTexts(page) {
  return page.$$eval('#tbody tr', trs => trs.map(tr => tr.textContent.replace(/\s+/g, ' ').trim()));
}

function doneCardInfo(page) {
  return page.evaluate(() => {
    const el = document.getElementById('doneCard');
    if (!el) return null;
    return {
      hidden: el.hidden,
      text: el.textContent.replace(/\s+/g, ' ').trim(),
      links: Array.from(el.querySelectorAll('a')).map(a => a.href)
    };
  });
}

function assertJpeg(buf, where) {
  assert.ok(buf.length > 4 && buf[0] === 0xFF && buf[1] === 0xD8, where + ' 应为 JPEG（FF D8 魔数）');
  assert.strictEqual(buf[buf.length - 2], 0xFF, where + ' JPEG 结束标记 FF');
  assert.strictEqual(buf[buf.length - 1], 0xD9, where + ' JPEG 结束标记 D9');
}

// 解析 JPEG SOF 尺寸（Canvas 导出的 baseline JPEG 必带 SOF0/SOF1/SOF2）
function jpegSize(buf) {
  assertJpeg(buf, 'jpeg');
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xFF) { i++; continue; }
    if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD9)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
      return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
    }
    i += 2 + len;
  }
  throw new Error('JPEG 中未找到 SOF 尺寸');
}

function hasExif(buf) {
  return buf.includes(Buffer.from([0x45, 0x78, 0x69, 0x66, 0x00, 0x00])); // "Exif\0\0"
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

// 解析 ZIP 中央目录：名字 + 解压（store）后的数据
function zipEntries(buf) {
  let eocd = -1;
  const min = Math.max(0, buf.length - 22 - 0xFFFF);
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054B50) { eocd = i; break; }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD 存在');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let n = 0; n < count; n++) {
    assert.strictEqual(buf.readUInt32LE(p), 0x02014B50, 'ZIP 中央目录签名');
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nameLen).toString((flags & 0x0800) ? 'utf8' : 'latin1');
    assert.strictEqual(method, 0, 'ZIP store 模式（不压缩）');
    assert.strictEqual(buf.readUInt32LE(localOff), 0x04034B50, 'ZIP 本地文件头签名');
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    entries.push({ name, data: buf.slice(dataStart, dataStart + compSize) });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

// 字节级校验 PDF：%PDF 头、页数、DCTDecode 图片、startxref 指向 xref、每个对象偏移正确
function checkPdf(buf, expectedPages) {
  const text = buf.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'), 'PDF 头 %PDF-1.4');
  assert.ok(text.endsWith('%%EOF\n'), 'PDF 尾 %%EOF');
  assert.strictEqual((text.match(/\/Count \d+\b/g) || []).length, 1, '只有一个 /Count');
  assert.strictEqual(Number(/\/Count (\d+)\b/.exec(text)[1]), expectedPages, 'PDF /Count = ' + expectedPages);
  assert.strictEqual((text.match(/\/Type \/Page\b/g) || []).length, expectedPages, 'PDF Page 对象数');
  assert.strictEqual((text.match(/\/Filter \/DCTDecode/g) || []).length, expectedPages, 'PDF DCTDecode 图片数');
  assert.strictEqual((text.match(/\/Subtype \/Image/g) || []).length, expectedPages, 'PDF Image XObject 数');
  const sx = /startxref\n(\d+)\n%%EOF\n$/.exec(text);
  assert.ok(sx, 'startxref 存在');
  const xrefOff = Number(sx[1]);
  assert.strictEqual(text.slice(xrefOff, xrefOff + 4), 'xref', 'startxref 指向 xref');
  const head = /^xref\n0 (\d+)\n/.exec(text.slice(xrefOff));
  assert.ok(head, 'xref 子节头');
  const size = Number(head[1]);
  const entriesStart = xrefOff + head[0].length;
  assert.strictEqual(text.slice(entriesStart, entriesStart + 20), '0000000000 65535 f \n');
  for (let id = 1; id < size; id++) {
    const entry = text.slice(entriesStart + id * 20, entriesStart + id * 20 + 20);
    assert.ok(/^\d{10} 00000 n \n$/.test(entry), 'xref 条目格式 ' + id);
    const off = Number(entry.slice(0, 10));
    assert.ok(text.startsWith(id + ' 0 obj\n', off), '对象 ' + id + ' 偏移与 xref 一致');
  }
  assert.ok(text.indexOf('/Size ' + size) >= 0, 'trailer /Size 与 xref 数量一致');
}

function pngSize(buf) {
  assert.ok(buf.slice(0, 8).equals(PNG_SIG), 'PNG 魔数');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function track(page) {
  const state = { errors: [], requests: [] };
  page.on('pageerror', e => state.errors.push(e.message));
  page.on('request', r => state.requests.push(r.url()));
  return state;
}

function assertNoErrors(state, where) {
  assert.deepStrictEqual(state.errors, [], where + ' 页面不应有未捕获异常');
}

function assertNoThirdPartyRequests(state, base, where) {
  const external = state.requests.filter(u => !u.startsWith(base) && !/^(blob:|data:|about:)/.test(u));
  assert.deepStrictEqual(external, [], where + ' 不应加载外部脚本/资源');
}

async function checkMobileLayout(page) {
  const result = await page.evaluate(() => {
    const vw = window.innerWidth;
    const bad = [];
    document.querySelectorAll('main *').forEach(el => {
      if (el.closest('#listPanel')) return; // 表格单独验证横向滚动
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (r.right > vw + 1 || r.left < -1)) {
        bad.push((el.tagName + (el.id ? '#' + el.id : '')).toLowerCase() + ' ' + r.left.toFixed(0) + '..' + r.right.toFixed(0));
      }
    });
    return {
      vw,
      bad: bad.slice(0, 10),
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth
    };
  });
  assert.deepStrictEqual(result.bad, [], '移动端控件不应横向溢出：' + result.bad.join('; '));
  assert.ok(result.docScrollWidth <= result.vw + 1, '移动端页面不应横向滚动：' + result.docScrollWidth + ' > ' + result.vw);
  assert.ok(result.bodyScrollWidth <= result.vw + 1, '移动端 body 不应横向滚动');
}

async function flowDesktopCore(browser, base) {
  console.log('· 桌面 1440x900：预设 + EXIF 转正 + 质量/最大边长 + 单张/ZIP/PDF');
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const state = track(page);
  await page.goto(base + '/index.html', { waitUntil: 'networkidle0' });

  // 可插拔统计钩子默认留空、不加载外部脚本；隐私口径在页脚
  assert.strictEqual(await page.evaluate(() => window.GOATCOUNTER_CODE), 'ka-ggg', 'GOATCOUNTER_CODE 已启用为 ka-ggg');
  const scriptSrcs = await page.evaluate(() => Array.from(document.scripts).map(s => s.src).filter(Boolean));
  assert.ok(scriptSrcs.every(s => s.startsWith(base) || s.includes('gc.zgo.at')), '脚本均本地或 GoatCounter：' + JSON.stringify(scriptSrcs));
  const footer = await page.$eval('footer', el => el.textContent.replace(/\s+/g, ' '));
  ['纯前端本地处理', '图片不上传服务器', '页面使用 GoatCounter 访问统计', '关掉页面图片即消失', '表格清洗在线版不同', '服务器内存'].forEach(s => {
    assert.ok(footer.includes(s), '页脚隐私说明缺：' + s);
  });

  // 新控件与内置预设
  const controls = await page.evaluate(() => {
    const q = document.getElementById('quality');
    const m = document.getElementById('maxSide');
    const pdf = document.getElementById('pdf');
    return {
      quality: q ? { type: q.type, min: q.min, max: q.max, value: q.value } : null,
      qualityLabel: document.getElementById('qualityVal') ? document.getElementById('qualityVal').textContent : null,
      maxSideValue: m ? m.value : null,
      maxSideOptions: m ? Array.from(m.options).map(o => o.value) : [],
      pdf: pdf ? { disabled: pdf.disabled, text: pdf.textContent } : null
    };
  });
  assert.ok(controls.quality, '#quality 质量滑杆存在');
  assert.strictEqual(controls.quality.type, 'range');
  assert.strictEqual(controls.quality.min, '50');
  assert.strictEqual(controls.quality.max, '100');
  assert.strictEqual(controls.quality.value, '92', 'JPG 质量默认 92');
  assert.strictEqual(controls.qualityLabel, '92');
  assert.ok(controls.maxSideOptions.includes(''), '最大边长含原尺寸');
  assert.ok(controls.maxSideOptions.includes('2048') && controls.maxSideOptions.includes('1280'), '最大边长选项 2048/1280');
  assert.strictEqual(controls.maxSideValue, '', '最大边长默认原尺寸');
  assert.ok(controls.pdf, '#pdf 按钮存在');
  assert.ok(/PDF/.test(controls.pdf.text), 'PDF 按钮文案');
  // 完成态导流卡：未处理时存在但隐藏，处理完成后才显示，链接带 done UTM
  const cardInit = await doneCardInfo(page);
  assert.ok(cardInit, '#doneCard 完成态导流卡存在');
  assert.strictEqual(cardInit.hidden, true, '未处理时完成态导流卡隐藏');
  const builtinOptions = await page.$$eval('#presetList option', opts => opts.filter(o => o.value.startsWith('builtin:')).map(o => ({ value: o.value, text: o.textContent })));
  assert.strictEqual(builtinOptions.length, 4, '内置预设 4 个');
  assert.ok(builtinOptions.some(o => o.value === 'builtin:3' && /证件|复印件/.test(o.text)), '含证件/复印件用途预设');

  await uploadFiles(page, [path.join(FIX, '示例图.jpg'), path.join(FIX, 'exif-200x100.jpg')], 2);
  assert.strictEqual((await doneCardInfo(page)).hidden, true, '只加载图片未处理时导流卡仍隐藏');
  const previewBefore = await page.$eval('#preview', c => c.toDataURL());
  await applyPreset(page, 'builtin:3');
  const applied = await page.evaluate(() => ({
    text: document.getElementById('text').value,
    tile: document.getElementById('tile').checked,
    angle: document.getElementById('angle').value,
    opacity: document.getElementById('opacity').value,
    preview: document.getElementById('preview').toDataURL()
  }));
  assert.strictEqual(applied.text, '仅供 报名 使用 · 他用无效');
  assert.strictEqual(applied.tile, true);
  assert.strictEqual(applied.angle, '-25');
  assert.strictEqual(applied.opacity, '30');
  assert.notStrictEqual(applied.preview, previewBefore, '套用预设后预览像素应变化');
  assert.strictEqual(await page.$eval('#presetList option[value="builtin:3"]', o => o.textContent).then(t => /证件/.test(t)), true);

  await setRange(page, 'quality', 85);
  await page.select('#maxSide', '1280');
  assert.strictEqual(await page.$eval('#qualityVal', el => el.textContent), '85');
  await runBatch(page);
  let rows = await rowTexts(page);
  assert.strictEqual(rows.length, 2);
  assert.ok(rows[0].includes('400×600'), '示例图 EXIF 转正输出 400×600：' + rows[0]);
  assert.ok(rows[1].includes('100×200'), '200×100 + EXIF Orientation=6 输出 100×200：' + rows[1]);
  assert.ok(rows.every(r => !r.includes('待处理')), '批量完成后表格应有输出尺寸/大小');

  const cardDone = await doneCardInfo(page);
  assert.strictEqual(cardDone.hidden, false, '处理完成后显示完成态导流卡');
  assert.ok(/图片压缩/.test(cardDone.text), '完成态导流推图片压缩：' + cardDone.text);
  assert.ok(cardDone.links.some(href => href === 'https://ka-ggg.github.io/image-compress/?utm_source=image-watermark&utm_medium=done'),
    '图片压缩导流带 UTM：' + JSON.stringify(cardDone.links));
  assert.ok(cardDone.links.every(href => /utm_source=image-watermark&utm_medium=done/.test(href)),
    '完成态导流链接均带 UTM：' + JSON.stringify(cardDone.links));
  assert.ok(cardDone.links.some(href => href.startsWith('https://ka-ggg.github.io/id-photo-bg/?')), '同用户群下一步：证件照换底色');

  // 单张下载：JPEG 魔数、尺寸、EXIF 已去除
  const single = await downloadFile(page, '示例图-watermark.jpg', () => page.click('#tbody tr:nth-child(1) a'));
  assertJpeg(single, '单张下载');
  assert.deepStrictEqual(jpegSize(single), { width: 400, height: 600 });
  assert.ok(!hasExif(single), 'Canvas 重编码后成品不应带 EXIF');
  assert.ok(!single.equals(fs.readFileSync(path.join(FIX, '示例图.jpg'))), '成品应经过加水印重编码');

  // ZIP：两张都在、顺序/名字正确、JPEG 有效
  const zipBuf = await downloadFile(page, 'watermarked-images.zip', () => page.click('#zip'));
  const entries = zipEntries(zipBuf);
  assert.strictEqual(entries.length, 2, 'ZIP 应含 2 张');
  assert.deepStrictEqual(entries.map(e => e.name), ['示例图-watermark.jpg', 'exif-200x100-watermark.jpg']);
  assert.deepStrictEqual(jpegSize(entries[0].data), { width: 400, height: 600 });
  assert.deepStrictEqual(jpegSize(entries[1].data), { width: 100, height: 200 });
  assert.ok(entries.some(e => jpegSize(e.data).width === 100 && jpegSize(e.data).height === 200), 'ZIP 中 EXIF 转正尺寸正确');

  // PDF：2 张成品 2 页，真实字节结构校验
  const pdfBuf = await downloadFile(page, 'watermarked-images.pdf', () => page.click('#pdf'));
  checkPdf(pdfBuf, 2);

  assertNoErrors(state, '桌面核心流程');
  assertNoThirdPartyRequests(state, base, '桌面核心流程');
  await page.close();
  console.log('  ✓ EXIF/质量/最大边长/预设/隐私/单张/ZIP/PDF 全部通过');
}

async function flowDesktopLogoDuplicates(browser, base) {
  console.log('· 桌面：重名图片 ZIP 去重 + Logo/文字叠加 + PNG 成品转 JPEG 进 PDF');
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const state = track(page);
  await page.goto(base + '/index.html', { waitUntil: 'networkidle0' });

  await uploadFiles(page, [path.join(FIX, '商品图.jpg'), path.join(FIX, 'dup', '商品图.jpg')], 2);
  assert.strictEqual((await doneCardInfo(page)).hidden, true, '未处理时导流卡隐藏');
  const rowsBefore = await rowTexts(page);
  assert.strictEqual(rowsBefore.filter(r => r.includes('商品图.jpg')).length, 2, '两张同名图片都在列表');

  // 未处理点 PDF：提示先处理，而不是静默失败
  assert.strictEqual(await page.$eval('#pdf', b => b.disabled), false, '有图片时 PDF 按钮可点（无成品会提示）');
  await page.click('#pdf');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('请先'), { timeout: 3000 });

  const previewBeforeLogo = await page.$eval('#preview', c => c.toDataURL());
  const logoInput = await page.$('#logoFile');
  await logoInput.uploadFile(path.join(FIX, 'logo.png'));
  await page.waitForFunction(() => document.getElementById('logoName').textContent.includes('已选'), { timeout: 5000 });
  assert.strictEqual(await page.$eval('#mode', el => el.value), 'both', '上传 Logo 后自动切到文字+Logo');
  await sleep(150);
  assert.notStrictEqual(await page.$eval('#preview', c => c.toDataURL()), previewBeforeLogo, '上传 Logo 后预览应变化');

  await page.select('#format', 'png');
  await setRange(page, 'quality', 90);
  await runBatch(page);
  const rows = await rowTexts(page);
  assert.ok(rows[0].includes('800×600'), rows[0]);
  assert.ok(rows[1].includes('640×480'), rows[1]);
  assert.strictEqual((await doneCardInfo(page)).hidden, false, '处理完成后导流卡显示');

  const zipBuf = await downloadFile(page, 'watermarked-images.zip', () => page.click('#zip'));
  const entries = zipEntries(zipBuf);
  assert.strictEqual(entries.length, 2, '重名两张都在 ZIP 中');
  assert.deepStrictEqual(entries.map(e => e.name), ['商品图-watermark.png', '商品图-watermark-2.png']);
  assert.ok(entries.every(e => e.data.slice(0, 8).equals(PNG_SIG)), 'ZIP 内为 PNG 成品');
  assert.deepStrictEqual(pngSize(entries[0].data), { width: 800, height: 600 });
  assert.deepStrictEqual(pngSize(entries[1].data), { width: 640, height: 480 });

  const pdfBuf = await downloadFile(page, 'watermarked-images.pdf', () => page.click('#pdf'));
  checkPdf(pdfBuf, 2); // 均为 DCTDecode（PNG → JPEG）
  assert.ok(!pdfBuf.includes(PNG_SIG), 'PDF 中应嵌入转码后的 JPEG，不应有 PNG 原始数据');

  assertNoErrors(state, '桌面 Logo/重名流程');
  assertNoThirdPartyRequests(state, base, '桌面 Logo/重名流程');
  await page.close();
  console.log('  ✓ 重名去重/Logo 叠加/PNG→PDF 通过');
}

async function flowDesktopMaxSideAndQuality(browser, base) {
  console.log('· 桌面：最大边长 1280/2048（不放大）+ JPG 质量 50/95 体积对比');
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const state = track(page);
  await page.goto(base + '/index.html', { waitUntil: 'networkidle0' });

  await uploadFiles(page, [path.join(FIX, '大图.jpg')], 1);
  await page.select('#maxSide', '1280');
  await setRange(page, 'quality', 50);
  await runBatch(page);
  let rows = await rowTexts(page);
  assert.ok(rows[0].includes('1280×853'), '3000×2000 限 1280 → 1280×853：' + rows[0]);
  const low = await downloadFile(page, '大图-watermark.jpg', () => page.click('#tbody tr:nth-child(1) a'));
  assert.deepStrictEqual(jpegSize(low), { width: 1280, height: 853 });

  await setRange(page, 'quality', 95);
  await runBatch(page);
  rows = await rowTexts(page);
  assert.ok(rows[0].includes('1280×853'));
  const high = await downloadFile(page, '大图-watermark.jpg', () => page.click('#tbody tr:nth-child(1) a'));
  assert.deepStrictEqual(jpegSize(high), { width: 1280, height: 853 });
  assert.ok(high.length > low.length, '质量 95 的体积应大于质量 50：' + high.length + ' vs ' + low.length);

  await page.select('#maxSide', '2048');
  await runBatch(page);
  rows = await rowTexts(page);
  assert.ok(rows[0].includes('2048×1365'), '3000×2000 限 2048 → 2048×1365：' + rows[0]);

  // 小图不被放大（不选最大边长时保持原尺寸）
  await page.click('#clear');
  assert.strictEqual((await doneCardInfo(page)).hidden, true, '清空后导流卡隐藏');
  await uploadFiles(page, [path.join(FIX, 'exif-200x100.jpg')], 1);
  await page.select('#maxSide', '2048');
  await runBatch(page);
  rows = await rowTexts(page);
  assert.ok(rows[0].includes('100×200'), '小图不被放大：' + rows[0]);

  assertNoErrors(state, '桌面 最大边长/质量流程');
  assertNoThirdPartyRequests(state, base, '桌面 最大边长/质量流程');
  await page.close();
  console.log('  ✓ 1280/2048 缩放、不放大、质量影响体积通过');
}

async function flowDesktopFailures(browser, base) {
  console.log('· 桌面：损坏/空文件失败提示（部分成功）');
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const state = track(page);
  await page.goto(base + '/index.html', { waitUntil: 'networkidle0' });
  await uploadFiles(page, [path.join(FIX, '商品图.jpg'), path.join(FIX, 'corrupt.jpg'), path.join(FIX, 'empty.jpg')], 3);
  await runBatch(page);
  const status = await page.$eval('#status', el => el.textContent);
  assert.ok(/完成 1\/3/.test(status), '应完成 1/3：' + status);
  assert.ok(status.includes('失败'), '状态应报告失败：' + status);
  const rows = await rowTexts(page);
  const failed = rows.filter(r => r.includes('失败'));
  assert.strictEqual(failed.length, 2, '损坏与空文件两行应显示失败：' + JSON.stringify(rows));
  const good = rows.find(r => r.includes('商品图.jpg') && !r.includes('失败'));
  assert.ok(good && good.includes('800×600'), '好文件仍应成功并显示输出尺寸：' + JSON.stringify(rows));
  assertNoErrors(state, '桌面失败流程');
  await page.close();
  console.log('  ✓ 损坏/空文件提示清晰，好文件不受影响');
}

async function flowMobile(browser, base) {
  console.log('· 移动 390x844：不溢出 + 表格横向滚动 + 核心流程 + 用途预设');
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const state = track(page);
  await page.goto(base + '/index.html', { waitUntil: 'networkidle0' });
  await checkMobileLayout(page);

  await uploadFiles(page, [path.join(FIX, '示例图.jpg'), path.join(FIX, '商品图.jpg')], 2);
  await applyPreset(page, 'builtin:3');
  await page.select('#maxSide', '1280');
  await runBatch(page);
  const rows = await rowTexts(page);
  assert.ok(rows[0].includes('400×600'), rows[0]);
  assert.ok(rows[1].includes('800×600'), rows[1]);

  await checkMobileLayout(page);
  const table = await page.evaluate(() => {
    const wrap = document.querySelector('.tableWrap');
    if (!wrap) return { wrap: false };
    const cs = getComputedStyle(wrap);
    const inner = wrap.querySelector('table');
    return {
      wrap: true,
      overflowX: cs.overflowX,
      scrollWidth: wrap.scrollWidth,
      clientWidth: wrap.clientWidth,
      tableWidth: inner ? Math.round(inner.getBoundingClientRect().width) : 0
    };
  });
  assert.ok(table.wrap, '表格外层 .tableWrap 存在');
  assert.ok(['auto', 'scroll'].includes(table.overflowX), '表格容器可横向滚动：' + table.overflowX);
  assert.ok(table.scrollWidth > table.clientWidth, '移动端表格应横向可滚动：' + table.scrollWidth + ' > ' + table.clientWidth);
  const preview = await page.$eval('#preview', c => {
    const r = c.getBoundingClientRect();
    return { width: r.width, right: r.right, vw: window.innerWidth };
  });
  assert.ok(preview.width <= preview.vw, '预览最大宽不超过视口');
  assert.ok(preview.right <= preview.vw + 1, '预览不溢出');

  // 移动端点按 PDF（真实点击）也可用
  const pdf = await downloadFile(page, 'watermarked-images.pdf', () => page.click('#pdf'));
  checkPdf(pdf, 2);

  assertNoErrors(state, '移动端流程');
  assertNoThirdPartyRequests(state, base, '移动端流程');
  await page.close();
  console.log('  ✓ 390px 控件不溢出、表格横向滚动、预览不溢出、手机端点按导出 PDF 通过');
}

(async () => {
  const { server, base } = await startServer();
  let browser;
  try {
    console.log('Chromium：' + CHROME);
    console.log('测试地址：' + base);
    browser = await puppeteer.launch({
      executablePath: CHROME,
      headless: 'new',
      args: ['--no-sandbox', '--disable-gpu']
    });
    const browserClient = await browser.target().createCDPSession();
    await browserClient.send('Browser.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: DOWNLOAD_DIR,
      eventsEnabled: true
    });

    await flowDesktopCore(browser, base);
    await flowDesktopLogoDuplicates(browser, base);
    await flowDesktopMaxSideAndQuality(browser, base);
    await flowDesktopFailures(browser, base);
    await flowMobile(browser, base);
    console.log('\nall browser e2e passed');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(DOWNLOAD_DIR, { recursive: true, force: true });
  }
})().catch(err => {
  console.error('\nE2E FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
