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
  // gapX/gapY 为相邻水印中心间距(px)；pad 为额外外扩，保证旋转后四角不漏。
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
    { name: '居中大字', preset: { mode: 'text', text: '样图 SAMPLE', color: '#ffffff', opacity: 50, sizePct: 10, logoSizePct: 15, angle: -15, shadow: true, tile: false, pos: 'center', format: 'jpeg' } }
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

  var api = { FORMATS: FORMATS, POSITIONS: POSITIONS, clamp: clamp, formatBytes: formatBytes,
    fontSizePx: fontSizePx, anchor: anchor, tileCenters: tileCenters, hexToRgba: hexToRgba,
    outputName: outputName, dedupeNames: dedupeNames, logoDims: logoDims, unitBox: unitBox,
    normalizePreset: normalizePreset, BUILTIN_PRESETS: BUILTIN_PRESETS, crc32: crc32, buildZip: buildZip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ImageWatermarkCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
