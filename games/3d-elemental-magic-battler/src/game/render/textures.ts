/* Procedural canvas textures — no external assets. */
import * as THREE from 'three';

function canvas(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const cache = new Map<string, THREE.CanvasTexture>();
const memo = (k: string, f: () => THREE.CanvasTexture) => {
  let t = cache.get(k);
  if (!t) { t = f(); cache.set(k, t); }
  return t;
};

function glyph(g: CanvasRenderingContext2D, r: number, seed: number) {
  g.beginPath();
  let a = seed * 2.3;
  g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  for (let i = 0; i < 4; i++) {
    a += 1.7 + ((seed * (i + 3)) % 5) * 0.5;
    const rr = i % 2 ? r : r * 0.45;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.stroke();
}

export const runeTexture = () => memo('rune', () => canvas(512, (g, s) => {
  const c = s / 2;
  g.translate(c, c);
  g.strokeStyle = '#fff';
  g.shadowColor = '#fff';
  g.shadowBlur = 8;
  const circle = (r: number, w: number) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
  circle(244, 7); circle(226, 2); circle(170, 3); circle(78, 4);
  g.lineWidth = 3;
  for (let k = 0; k < 2; k++) {
    g.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i / 3) * Math.PI * 2 + k * Math.PI / 3 - Math.PI / 2;
      g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 170, Math.sin(a) * 170);
    }
    g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    g.save();
    g.rotate((i / 16) * Math.PI * 2);
    g.translate(0, -198);
    g.lineWidth = 3.5;
    glyph(g, 17, i + 1);
    g.restore();
  }
}));

export const decalTexture = (kind: 'scorch' | 'crack' | 'frost' | 'splat') => memo('d' + kind, () => canvas(256, (g, s) => {
  const c = s / 2;
  g.translate(c, c);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (kind === 'crack') {
    g.strokeStyle = '#fff';
    for (let i = 0; i < 11; i++) {
      let a = (i / 11) * Math.PI * 2, x = 0, y = 0;
      g.lineWidth = 6;
      for (let j = 0; j < 5; j++) {
        const nx = x + Math.cos(a) * 24, ny = y + Math.sin(a) * 24;
        g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        x = nx; y = ny; a += (rnd() - 0.5) * 1.1; g.lineWidth *= 0.75;
      }
    }
  } else if (kind === 'frost') {
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 7, r = rnd() * 105, x = Math.cos(a) * r, y = Math.sin(a) * r, l = 8 + rnd() * 18;
      g.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const b = a + (k * Math.PI) / 3;
        g.beginPath(); g.moveTo(x - Math.cos(b) * l, y - Math.sin(b) * l); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke();
      }
    }
  } else {
    const n = kind === 'splat' ? 26 : 60;
    for (let i = 0; i < n; i++) {
      const a = rnd() * 7, r = rnd() * (kind === 'splat' ? 90 : 75), rr = 10 + rnd() * (kind === 'splat' ? 30 : 45);
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, 'rgba(255,255,255,0.5)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
    }
  }
}));

export const glowTexture = () => memo('glow', () => canvas(128, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
}));

export function floorTexture(base: string, line: string, accent: string) {
  return memo(`floor${base}${line}${accent}`, () => canvas(1024, (g, s) => {
    const c = s / 2;
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    g.translate(c, c);
    /* concentric flagstones */
    const rings = [0, 70, 150, 235, 320, 405, 512];
    for (let i = 0; i < rings.length - 1; i++) {
      const n = i === 0 ? 1 : 6 + i * 5, off = rnd();
      for (let k = 0; k < n; k++) {
        const a0 = ((k + off) / n) * Math.PI * 2, a1 = ((k + 1 + off) / n) * Math.PI * 2;
        g.beginPath();
        g.arc(0, 0, rings[i + 1] - 3, a0 + 0.006, a1 - 0.006);
        g.arc(0, 0, rings[i] + 3, a1 - 0.012, a0 + 0.012, true);
        g.closePath();
        const l = rnd();
        g.fillStyle = l > 0.5 ? `rgba(255,255,255,${(l - 0.5) * 0.11})` : `rgba(0,0,0,${l * 0.35})`;
        g.fill();
        g.strokeStyle = line;
        g.lineWidth = 3;
        g.stroke();
      }
    }
    for (let i = 0; i < 2600; i++) {
      const a = rnd() * 7, r = Math.sqrt(rnd()) * 510;
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.25)';
      g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    g.strokeStyle = accent;
    g.globalAlpha = 0.45;
    g.lineWidth = 6;
    for (const r of [150, 405]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  }));
}
