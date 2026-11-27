import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const assetsDir = path.resolve('assets');
fs.mkdirSync(assetsDir, { recursive: true });

// 1. 生成矢量 SVG 图标，方便界面内展示与留档
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#13162b"/>
      <stop offset="50%" stop-color="#22194a"/>
      <stop offset="100%" stop-color="#0f293a"/>
    </linearGradient>
    <linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#818cf8"/>
      <stop offset="100%" stop-color="#f43f5e"/>
    </linearGradient>
    <linearGradient id="disc" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#22d3ee"/>
      <stop offset="100%" stop-color="#10b981"/>
    </linearGradient>
  </defs>
  <rect x="12" y="12" width="232" height="232" rx="54" fill="url(#bg)"/>
  <circle cx="128" cy="128" r="84" fill="none" stroke="url(#ring)" stroke-width="14"/>
  <circle cx="128" cy="128" r="56" fill="#0b1020" stroke="#ffffff" stroke-opacity="0.14" stroke-width="3"/>
  <circle cx="128" cy="128" r="24" fill="url(#disc)"/>
  <circle cx="128" cy="128" r="8" fill="#0b1020"/>
</svg>`;
fs.writeFileSync(path.join(assetsDir, 'icon.svg'), svgContent, 'utf8');

// 2. 纯 Node 渲染抗锯齿 PNG（RGBA），零外部依赖
function renderIconRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const scale = size / 256;

  function clamp(v, min = 0, max = 255) {
    return v < min ? min : v > max ? max : v;
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function sampleBg(nx, ny) {
    const t = Math.max(0, Math.min(1, (nx + ny) * 0.5));
    return [
      mix(18, 22, t),
      mix(22, 46, t),
      mix(48, 66, t),
    ];
  }

  function sampleRing(nx, ny) {
    const t = Math.max(0, Math.min(1, nx * 0.55 + ny * 0.45));
    if (t < 0.5) {
      const k = t * 2;
      return [mix(56, 129, k), mix(189, 140, k), mix(248, 248, k)];
    }
    const k = (t - 0.5) * 2;
    return [mix(129, 244, k), mix(140, 63, k), mix(248, 94, k)];
  }

  function roundedRectSdf(px, py, halfW, halfH, radius) {
    const qx = Math.abs(px) - halfW + radius;
    const qy = Math.abs(py) - halfH + radius;
    return (
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
      Math.min(Math.max(qx, qy), 0) -
      radius
    );
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / scale;
      const dy = (y - cy) / scale;
      const nx = x / size;
      const ny = y / size;

      const boxDist = roundedRectSdf(dx, dy, 116, 116, 52);
      const aa = 1.6 / scale;
      const boxAlpha = clamp((0.5 - boxDist / aa) * 255);
      if (boxAlpha <= 0) continue;

      let [r, g, b] = sampleBg(nx, ny);

      // 柔和中心辉光
      const dist = Math.hypot(dx, dy);
      const glow = Math.exp(-Math.pow((dist - 76) / 36, 2)) * 0.25;
      r = mix(r, 99, glow);
      g = mix(g, 102, glow);
      b = mix(b, 241, glow);

      // 外圈霓虹渐变环
      const ringDist = Math.abs(dist - 82) - 9;
      if (ringDist < aa) {
        const t = Math.max(0, Math.min(1, 0.5 - ringDist / aa));
        const [rr, rg, rb] = sampleRing(nx, ny);
        r = mix(r, rr, t);
        g = mix(g, rg, t);
        b = mix(b, rb, t);
      }

      // 黑色唱片盘面与细纹
      const discDist = dist - 56;
      if (discDist < aa) {
        const t = Math.max(0, Math.min(1, 0.5 - discDist / aa));
        const groove = 0.5 + 0.5 * Math.sin(dist * 0.9);
        const dr = 11 + groove * 8;
        const dg = 16 + groove * 9;
        const db = 32 + groove * 14;
        r = mix(r, dr, t);
        g = mix(g, dg, t);
        b = mix(b, db, t);
      }

      // 中央融合音核（青绿渐变圆心，象征双源合一）
      const coreDist = dist - 24;
      if (coreDist < aa) {
        const t = Math.max(0, Math.min(1, 0.5 - coreDist / aa));
        const grad = Math.max(0, Math.min(1, (dx + 24) / 48));
        const cr = mix(16, 56, grad);
        const cg = mix(185, 189, grad);
        const cb = mix(129, 248, grad);
        r = mix(r, cr, t);
        g = mix(g, cg, t);
        b = mix(b, cb, t);
      }

      // 中心轴孔
      const holeDist = dist - 7.5;
      if (holeDist < aa) {
        const t = Math.max(0, Math.min(1, 0.5 - holeDist / aa));
        r = mix(r, 11, t);
        g = mix(g, 16, t);
        b = mix(b, 32, t);
      }

      // 右上音符双连弧高光点缀
      const noteDist = Math.hypot(dx - 52, dy + 52) - 8;
      if (noteDist < aa) {
        const t = Math.max(0, Math.min(1, 0.5 - noteDist / aa));
        r = mix(r, 255, t * 0.85);
        g = mix(g, 255, t * 0.85);
        b = mix(b, 255, t * 0.85);
      }

      const idx = (y * size + x) * 4;
      buf[idx] = clamp(Math.round(r));
      buf[idx + 1] = clamp(Math.round(g));
      buf[idx + 2] = clamp(Math.round(b));
      buf[idx + 3] = Math.round(boxAlpha);
    }
  }
  return buf;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(size, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeIco(pngEntries) {
  // ICO 格式允许直接内嵌 PNG 图像数据（Vista+ 标准支持）
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;
  for (let i = 0; i < count; i++) {
    const { size, png } = pngEntries[i];
    const entryOffset = i * 16;
    dir[entryOffset] = size >= 256 ? 0 : size;
    dir[entryOffset + 1] = size >= 256 ? 0 : size;
    dir[entryOffset + 2] = 0;
    dir[entryOffset + 3] = 0;
    dir.writeUInt16LE(1, entryOffset + 4); // planes
    dir.writeUInt16LE(32, entryOffset + 6); // bpp
    dir.writeUInt32LE(png.length, entryOffset + 8);
    dir.writeUInt32LE(offset, entryOffset + 12);
    offset += png.length;
  }
  return Buffer.concat([header, dir, ...pngEntries.map((e) => e.png)]);
}

const sizes = [16, 32, 48, 64, 128, 256];
const pngEntries = sizes.map((size) => ({
  size,
  png: encodePng(size, renderIconRgba(size)),
}));

const png256 = pngEntries.find((e) => e.size === 256).png;
fs.writeFileSync(path.join(assetsDir, 'icon.png'), png256);
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), encodeIco(pngEntries));

console.log('已生成专属应用图标: assets/icon.svg, assets/icon.png, assets/icon.ico');
