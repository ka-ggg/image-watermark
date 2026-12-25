// 图片批量加水印核心逻辑（纯函数，可在 Node 自测）
(function (root) {
  'use strict';

  var FORMATS = {
    jpeg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', lossy: true },
    png: { mime: 'image/png', ext: 'png', label: 'PNG', lossy: false }
  };

  // 九宫格位置：行 top/middle/bottom × 列 left/center/right
  var POSITIONS = [
    'top-left', 'top-center', 'top-right',
    'middle-left', 'center', 'middle-right',
    'bottom-left', 'bottom-center', 'bottom-right'
  ];

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function formatBytes(n) {
    if (!isFinite(n) || n < 0) return '-';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }

  // 输出最大边长：只缩不放。maxSide 为空/0/非法时保持原尺寸。
  // 返回整数像素尺寸，至少 1px。
  function fitDimensions(width, height, maxSide) {
    var w = Math.max(1, Math.round(Number(width) || 0));
    var h = Math.max(1, Math.round(Number(height) || 0));
    var m = Number(maxSide);
    if (!isFinite(m) || m <= 0) return { width: w, height: h };
    var longest = Math.max(w, h);
    if (longest <= m) return { width: w, height: h };
    var s = m / longest;
    return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
  }

  // 字号：占图片宽度的百分比（批量图尺寸不一时相对字号更一致），下限 10px
  function fontSizePx(imgW, pct) {
    var p = clamp(Number(pct) || 4, 1, 30);
    return Math.max(10, Math.round(imgW * p / 100));
  }

  // 单个水印的锚点坐标。textW/textH 为量得的文字宽高，margin 为边距(px)。
  // 返回 {x, y, align, baseline}，x/y 已按九宫格算好，可直接 fillText（配合 textAlign/textBaseline）。
  function anchor(pos, imgW, imgH, textW, textH, margin) {
    if (POSITIONS.indexOf(pos) < 0) pos = 'bottom-right';
    var m = Math.max(0, Number(margin) || 0);
    var col = pos.indexOf('left') >= 0 ? 'left' : (pos.indexOf('right') >= 0 ? 'right' : 'center');
    var row = pos.indexOf('top') === 0 ? 'top' : (pos.indexOf('bottom') === 0 ? 'bottom' : 'middle');
    var x = col === 'left' ? m : (col === 'right' ? imgW - m : imgW / 2);
    var y = row === 'top' ? m : (row === 'bottom' ? imgH - m : imgH / 2);
    return {
      x: x, y: y,
      align: col === 'left' ? 'left' : (col === 'right' ? 'right' : 'center'),
      baseline: row === 'top' ? 'top' : (row === 'bottom' ? 'bottom' : 'middle')
    };
  }

  // 平铺模式：返回覆盖整图（含旋转后边缘余量）的水印中心点阵。
  // gapX/gapY 为相邻水印中心间距(px)；pad 为额外外扩，让旋转后的四角也有覆盖。
  function tileCenters(imgW, imgH, gapX, gapY) {
    gapX = Math.max(40, Number(gapX) || 300);
    gapY = Math.max(40, Number(gapY) || 200);
    var pad = Math.ceil(Math.max(imgW, imgH) * 0.25);
    var pts = [];
    var row = 0;
    for (var y = -pad; y <= imgH + pad; y += gapY, row++) {
      var offset = (row % 2) ? gapX / 2 : 0; // 奇偶行错开半格
      for (var x = -pad + offset; x <= imgW + pad; x += gapX) {
        pts.push({ x: Math.round(x), y: Math.round(y) });
      }
    }
    return pts;
  }

  function hexToRgba(hex, opacity) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    var a = clamp(Number(opacity), 0, 1);
    if (!isFinite(a)) a = 0.6;
    if (!m) return 'rgba(255,255,255,' + a + ')';
    var n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function outputName(originalName, formatKey) {
    var fmt = FORMATS[formatKey] || FORMATS.jpeg;
    var base = String(originalName || 'image').replace(/\.[^.]+$/, '');
    if (!base) base = 'image';
    return base + '-watermark.' + fmt.ext;
  }

  // 重名时加序号，避免 ZIP 内互相覆盖
  function dedupeNames(names) {
    var seen = {};
    return names.map(function (name) {
      if (!seen[name]) { seen[name] = 1; return name; }
      var i = ++seen[name];
      var dot = name.lastIndexOf('.');
      return dot > 0 ? name.slice(0, dot) + '-' + i + name.slice(dot) : name + '-' + i;
    });
  }


  // Logo 尺寸：宽度占图宽百分比，高度按原比例
  function logoDims(imgW, pct, logoW, logoH) {
    var w = Math.max(10, Math.round(imgW * clamp(Number(pct) || 15, 2, 80) / 100));
    var ratio = (logoW > 0 && logoH > 0) ? logoH / logoW : 1;
    return { width: w, height: Math.max(1, Math.round(w * ratio)) };
  }

  // 水印单元（Logo+文字堆叠）的包围盒左上角：由九宫格锚点对齐方式推导
  function unitBox(a, unitW, unitH) {
    var left = a.align === 'left' ? a.x : (a.align === 'right' ? a.x - unitW : a.x - unitW / 2);
    var top = a.baseline === 'top' ? a.y : (a.baseline === 'bottom' ? a.y - unitH : a.y - unitH / 2);
    return { left: left, top: top };
  }

  var MODES = ['text', 'logo', 'both'];
  // 预设清洗：localStorage 里的数据不可信，逐字段校验回退默认值
  function normalizePreset(o) {
    o = (o && typeof o === 'object') ? o : {};
    function num(v, d, lo, hi) { v = Number(v); return isFinite(v) ? clamp(v, lo, hi) : d; }
    return {
      mode: MODES.indexOf(o.mode) >= 0 ? o.mode : 'text',
      text: String(o.text == null ? '© 我的图片' : o.text).slice(0, 60),
      color: /^#[0-9a-f]{6}$/i.test(o.color || '') ? o.color : '#ffffff',
      opacity: num(o.opacity, 60, 5, 100),
      sizePct: num(o.sizePct, 4, 1, 15),
      logoSizePct: num(o.logoSizePct, 15, 5, 50),
      angle: num(o.angle, 0, -45, 45),
      shadow: o.shadow !== false,
      tile: !!o.tile,
      pos: POSITIONS.indexOf(o.pos) >= 0 ? o.pos : 'bottom-right',
      format: FORMATS[o.format] ? o.format : 'jpeg',
      // Logo 仅接受 data:image/ 且限长，防 localStorage 爆仓/注入外链
      logoData: (typeof o.logoData === 'string' && /^data:image\//.test(o.logoData) && o.logoData.length < 700000) ? o.logoData : ''
    };
  }

  var BUILTIN_PRESETS = [
    { name: '右下角署名', preset: { mode: 'text', text: '© 我的图片', color: '#ffffff', opacity: 70, sizePct: 3.5, logoSizePct: 15, angle: 0, shadow: true, tile: false, pos: 'bottom-right', format: 'jpeg' } },
    { name: '全图防盗平铺', preset: { mode: 'text', text: '仅供预览 · 禁止转载', color: '#ffffff', opacity: 35, sizePct: 4, logoSizePct: 15, angle: -30, shadow: true, tile: true, pos: 'center', format: 'jpeg' } },
    { name: '居中大字', preset: { mode: 'text', text: '样图 SAMPLE', color: '#ffffff', opacity: 50, sizePct: 10, logoSizePct: 15, angle: -15, shadow: true, tile: false, pos: 'center', format: 'jpeg' } },
    // 证件/复印件用途声明：深色字适配浅色纸面；追加在末尾，保持旧预设索引不变
    { name: '证件/复印件用途', preset: { mode: 'text', text: '仅供 报名 使用 · 他用无效', color: '#1c2333', opacity: 30, sizePct: 4.5, logoSizePct: 15, angle: -25, shadow: true, tile: true, pos: 'center', format: 'jpeg' } }
  ];

  // ZIP（store 无压缩）打包，files: [{name, data:Uint8Array}]，零依赖
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = new Int32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        CRC_TABLE[n] = c;
      }
    }
    var crc = -1;
    for (var i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xFF];
    return (crc ^ -1) >>> 0;
  }

  function buildZip(files) {
    var enc = new TextEncoder();
    var chunks = [], central = [], offset = 0;
    files.forEach(function (f) {
      var nameBytes = enc.encode(f.name);
      var crc = crc32(f.data);
      var local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true);
      local.setUint16(8, 0, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, f.data.length, true);
      local.setUint32(22, f.data.length, true);
      local.setUint16(26, nameBytes.length, true);
      chunks.push(new Uint8Array(local.buffer), nameBytes, f.data);
      var cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint16(10, 0, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, f.data.length, true);
      cen.setUint32(24, f.data.length, true);
      cen.setUint16(28, nameBytes.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), nameBytes);
      offset += 30 + nameBytes.length + f.data.length;
    });
    var centralSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    return new Blob(chunks.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
  }

  // ---- 多页 PDF（零依赖最小生成器） ----
  // 每张成品 JPEG 作为 DCTDecode XObject 嵌入，一图一页；页面 A4 纵向，等比缩放居中。
  // PDF 内不写任何中文文本，所以输出文件名/图片名含中文不影响结构。
  var PDF_PAGE = { width: 595.28, height: 841.89 };
  function pdfFitRect(imgW, imgH) {
    var w = Number(imgW), h = Number(imgH);
    if (!(w > 0) || !(h > 0)) throw new Error('图片尺寸无效');
    var s = Math.min(PDF_PAGE.width / w, PDF_PAGE.height / h);
    var dw = w * s, dh = h * s;
    return { width: dw, height: dh, x: (PDF_PAGE.width - dw) / 2, y: (PDF_PAGE.height - dh) / 2 };
  }
  function pdfNum(n) { return String(Math.round(Number(n) * 100) / 100); }
  function asBytes(data) {
    if (data instanceof Uint8Array) return data;
    if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(data)) {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    if (typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer) return new Uint8Array(data);
    throw new Error('图片数据格式无效');
  }
  function buildPdf(images) {
    if (!Array.isArray(images) || images.length === 0) throw new Error('至少需要一张已处理的图片才能导出 PDF');
    var enc = new TextEncoder();
    var items = images.map(function (img, idx) {
      if (!img || typeof img !== 'object') throw new Error('第 ' + (idx + 1) + ' 张图片数据无效');
      var data = asBytes(img.data);
      // DCTDecode 要求原始 JPEG；非 JPEG（如 PNG）应在调用前用 Canvas 转成 JPEG
      if (data.length < 2 || data[0] !== 0xFF || data[1] !== 0xD8) throw new Error('第 ' + (idx + 1) + ' 张不是 JPEG，无法写入 PDF');
      var w = Math.round(Number(img.width)), h = Math.round(Number(img.height));
      if (!(w > 0) || !(h > 0)) throw new Error('第 ' + (idx + 1) + ' 张尺寸无效');
      return { data: data, width: w, height: h };
    });
    var chunks = [], pos = 0;
    function push(bytes) { chunks.push(bytes); pos += bytes.length; }
    function text(s) { var b = enc.encode(s); push(b); }
    var offsets = {};
    function beginObj(id) { offsets[id] = pos; text(id + ' 0 obj\n'); }
    var n = items.length;
    var objectCount = 2 + n * 3;
    text('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A])); // binary comment marker

    // 1 catalog
    beginObj(1);
    text('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    // 2 pages tree
    var kids = [];
    for (var i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    beginObj(2);
    text('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>\nendobj\n');

    for (var p = 0; p < n; p++) {
      var pageId = 3 + p * 3, contentId = 4 + p * 3, imageId = 5 + p * 3;
      var it = items[p];
      var fit = pdfFitRect(it.width, it.height);
      var content = enc.encode('q\n' + pdfNum(fit.width) + ' 0 0 ' + pdfNum(fit.height) + ' ' +
        pdfNum(fit.x) + ' ' + pdfNum(fit.y) + ' cm\n/Im' + (p + 1) + ' Do\nQ\n');

      beginObj(pageId);
      text('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PDF_PAGE.width + ' ' + PDF_PAGE.height + '] ' +
        '/Resources << /XObject << /Im' + (p + 1) + ' ' + imageId + ' 0 R >> >> /Contents ' + contentId + ' 0 R >>\nendobj\n');

      beginObj(contentId);
      text('<< /Length ' + content.length + ' >>\nstream\n');
      push(content);
      text('\nendstream\nendobj\n');

      beginObj(imageId);
      text('<< /Type /XObject /Subtype /Image /Width ' + it.width + ' /Height ' + it.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + it.data.length + ' >>\nstream\n');
      push(it.data);
      text('\nendstream\nendobj\n');
    }

    var xrefOffset = pos;
    text('xref\n0 ' + (objectCount + 1) + '\n');
    text('0000000000 65535 f \n');
    for (var id = 1; id <= objectCount; id++) {
      text(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
    }
    text('trailer\n<< /Size ' + (objectCount + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefOffset + '\n%%EOF\n');

    var out = new Uint8Array(pos);
    var at = 0;
    for (var c = 0; c < chunks.length; c++) { out.set(chunks[c], at); at += chunks[c].length; }
    return out;
  }

  var api = { FORMATS: FORMATS, POSITIONS: POSITIONS, clamp: clamp, formatBytes: formatBytes,
    fitDimensions: fitDimensions, pdfFitRect: pdfFitRect, buildPdf: buildPdf,
    fontSizePx: fontSizePx, anchor: anchor, tileCenters: tileCenters, hexToRgba: hexToRgba,
    outputName: outputName, dedupeNames: dedupeNames, logoDims: logoDims, unitBox: unitBox,
    normalizePreset: normalizePreset, BUILTIN_PRESETS: BUILTIN_PRESETS, crc32: crc32, buildZip: buildZip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ImageWatermarkCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
