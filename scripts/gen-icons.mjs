import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const outDir = path.resolve(process.cwd(), "icons");
fs.mkdirSync(outDir, { recursive: true });

const sizes = [16, 32, 48, 128];
for (const size of sizes) {
  const png = renderIconPng(size, size);
  fs.writeFileSync(path.join(outDir, `icon-${size}.png`), png);
}

function renderIconPng(width, height) {
  const pixels = Buffer.alloc(width * height * 4);

  // Palette inspired by the popup UI.
  const a = [23, 106, 134];
  const b = [227, 104, 20];
  const c = [138, 50, 0];

  const radius = Math.max(2, Math.floor(Math.min(width, height) * 0.22));
  const innerPad = Math.max(2, Math.floor(Math.min(width, height) * 0.18));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;

      const inside = insideRoundedRect(x, y, width, height, radius);
      if (!inside) {
        pixels[i + 3] = 0;
        continue;
      }

      // Diagonal gradient (top-left -> bottom-right), with a warm mid tone.
      const t = (x + y) / (width + height - 2);
      const mid = smoothstep(0.18, 0.72, t);
      const col = lerp3(a, b, c, mid);

      pixels[i] = col[0];
      pixels[i + 1] = col[1];
      pixels[i + 2] = col[2];
      pixels[i + 3] = 255;
    }
  }

  // Add a minimal "tick" mark to imply progress/acceptance.
  const tickColor = [255, 255, 255, 235];
  const tickThickness = Math.max(1, Math.round(Math.min(width, height) * 0.10));
  drawTick(pixels, width, height, innerPad, tickThickness, tickColor);

  return encodePng(width, height, pixels);
}

function drawTick(pixels, width, height, pad, thickness, rgba) {
  const x0 = pad;
  const y0 = Math.round(height * 0.58);
  const x1 = Math.round(width * 0.44);
  const y1 = height - pad;
  const x2 = width - pad;
  const y2 = pad;

  drawLine(pixels, width, height, x0, y0, x1, y1, thickness, rgba);
  drawLine(pixels, width, height, x1, y1, x2, y2, thickness, rgba);
}

function drawLine(pixels, width, height, x0, y0, x1, y1, thickness, rgba) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  let x = x0;
  let y = y0;
  while (true) {
    stamp(pixels, width, height, x, y, thickness, rgba);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

function stamp(pixels, width, height, cx, cy, thickness, rgba) {
  const r = Math.floor(thickness / 2);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      if (!insideRoundedRect(x, y, width, height, Math.max(2, Math.floor(Math.min(width, height) * 0.22)))) {
        continue;
      }
      const i = (y * width + x) * 4;
      alphaBlendPixel(pixels, i, rgba);
    }
  }
}

function alphaBlendPixel(pixels, i, src) {
  const sa = src[3] / 255;
  const da = pixels[i + 3] / 255;
  const oa = sa + da * (1 - sa);
  if (oa <= 0) {
    pixels[i + 3] = 0;
    return;
  }
  pixels[i] = Math.round((src[0] * sa + pixels[i] * da * (1 - sa)) / oa);
  pixels[i + 1] = Math.round((src[1] * sa + pixels[i + 1] * da * (1 - sa)) / oa);
  pixels[i + 2] = Math.round((src[2] * sa + pixels[i + 2] * da * (1 - sa)) / oa);
  pixels[i + 3] = Math.round(oa * 255);
}

function insideRoundedRect(x, y, width, height, r) {
  const left = 0;
  const top = 0;
  const right = width - 1;
  const bottom = height - 1;

  if (x >= left + r && x <= right - r) return y >= top && y <= bottom;
  if (y >= top + r && y <= bottom - r) return x >= left && x <= right;

  const cx = x < left + r ? left + r : right - r;
  const cy = y < top + r ? top + r : bottom - r;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function clamp(x, a, b) {
  return Math.min(b, Math.max(a, x));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerp3(c0, c1, c2, t) {
  // Simple two-stage blend: c0->c1 then c1->c2.
  if (t < 0.5) {
    const u = t / 0.5;
    return [
      Math.round(lerp(c0[0], c1[0], u)),
      Math.round(lerp(c0[1], c1[1], u)),
      Math.round(lerp(c0[2], c1[2], u)),
    ];
  }
  const u = (t - 0.5) / 0.5;
  return [
    Math.round(lerp(c1[0], c2[0], u)),
    Math.round(lerp(c1[1], c2[1], u)),
    Math.round(lerp(c1[2], c2[2], u)),
  ];
}

function encodePng(width, height, rgba) {
  const header = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    header,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([len, name, data, crc]);
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
