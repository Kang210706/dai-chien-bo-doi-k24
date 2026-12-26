import { ARENA_LEFT, ARENA_RIGHT, ARENA_WIDTH, GROUND_Y, getStagePlatforms } from './engine.ts';
import type { ParticlePool } from './particles.ts';
import { getFighterSpec } from './roster.ts';
import { getSkinDef } from './skins.ts';
import type {
  FighterId,
  FighterState,
  MatchState,
  ProjectileState,
  SkinDef,
  SkinId,
  StageTheme,
} from './types.ts';

let bgImage: HTMLImageElement | null = null;
const cachedBgMap = new Map<StageTheme, { canvas: HTMLCanvasElement; w: number; h: number }>();

const DASH_NONE: number[] = [];
const DASH_LANE = [36, 28];
const DASH_SLOW = [6, 4];
const DASH_TIRE = [16, 16];

interface FloorGradCache {
  fightGlow: CanvasGradient;
  floorGrad: CanvasGradient;
  beamGrad: CanvasGradient;
}
const floorGradMap = new WeakMap<CanvasRenderingContext2D, FloorGradCache>();

export function preloadStageAssets(): void {
  if (bgImage || typeof Image === 'undefined') return;
  bgImage = new Image();
  bgImage.src = '/assets/aistudio/image_c146b0af.png';
  bgImage.onload = () => {
    cachedBgMap.clear();
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawVectorHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fillColor: string,
  strokeColor?: string,
  lineWidth = 2
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fillColor;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.62);
  ctx.bezierCurveTo(-size * 1.15, -size * 0.08, -size * 0.92, -size * 0.98, 0, -size * 0.34);
  ctx.bezierCurveTo(size * 0.92, -size * 0.98, size * 1.15, -size * 0.08, 0, size * 0.62);
  ctx.closePath();
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(-size * 0.34, -size * 0.38, size * 0.2, size * 0.11, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawVectorStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  fillColor: string,
  strokeColor?: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fillColor;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI * 0.5;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();
}

function drawVectorMusicNote(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fillColor: string,
  strokeColor = '#0F172A'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(-size * 0.26, size * 0.36, size * 0.38, size * 0.26, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(4, size * 0.24);
  ctx.beginPath();
  ctx.moveTo(size * 0.06, size * 0.28);
  ctx.lineTo(size * 0.06, -size * 0.68);
  ctx.quadraticCurveTo(size * 0.66, -size * 0.52, size * 0.52, -size * 0.08);
  ctx.stroke();
  ctx.strokeStyle = fillColor;
  ctx.lineWidth = Math.max(2.2, size * 0.14);
  ctx.stroke();
  ctx.restore();
}

function ensureCachedBackdrop(viewW: number, viewH: number, theme: StageTheme = 'sunset'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const padW = Math.ceil(viewW + 140);
  const padH = Math.ceil(viewH);
  const existing = cachedBgMap.get(theme);
  if (existing && existing.w === padW && existing.h === padH) {
    return existing.canvas;
  }

  const off = existing?.canvas ?? document.createElement('canvas');
  off.width = padW;
  off.height = padH;
  const octx = off.getContext('2d');
  if (!octx) return null;

  if (theme === 'pasture') {
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#0284C7');
    sky.addColorStop(0.55, '#7DD3FC');
    sky.addColorStop(0.76, '#E0F2FE');
    sky.addColorStop(1, '#15803D');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Warm cartoon sun + outer glow
    octx.fillStyle = 'rgba(254, 240, 138, 0.25)';
    octx.beginPath();
    octx.arc(padW * 0.82, padH * 0.22, Math.min(padW, padH) * 0.16, 0, Math.PI * 2);
    octx.fill();
    octx.fillStyle = '#FEF08A';
    octx.beginPath();
    octx.arc(padW * 0.82, padH * 0.22, Math.min(padW, padH) * 0.105, 0, Math.PI * 2);
    octx.fill();

    // Far hill layer
    octx.fillStyle = '#86EFAC';
    octx.beginPath();
    octx.moveTo(0, padH * 0.68);
    octx.quadraticCurveTo(padW * 0.22, padH * 0.44, padW * 0.48, padH * 0.62);
    octx.quadraticCurveTo(padW * 0.78, padH * 0.44, padW, padH * 0.6);
    octx.lineTo(padW, padH);
    octx.lineTo(0, padH);
    octx.closePath();
    octx.fill();

    // Mid emerald hills
    octx.fillStyle = '#4ADE80';
    octx.beginPath();
    octx.moveTo(0, padH * 0.72);
    octx.quadraticCurveTo(padW * 0.28, padH * 0.48, padW * 0.56, padH * 0.68);
    octx.quadraticCurveTo(padW * 0.82, padH * 0.5, padW, padH * 0.66);
    octx.lineTo(padW, padH);
    octx.lineTo(0, padH);
    octx.closePath();
    octx.fill();

    octx.fillStyle = '#22C55E';
    octx.beginPath();
    octx.moveTo(0, padH * 0.76);
    octx.quadraticCurveTo(padW * 0.35, padH * 0.58, padW * 0.72, padH * 0.75);
    octx.quadraticCurveTo(padW * 0.9, padH * 0.65, padW, padH * 0.72);
    octx.lineTo(padW, padH);
    octx.lineTo(0, padH);
    octx.closePath();
    octx.fill();

    // Distant wooden barn & windmill towers (blades animated per frame!)
    octx.fillStyle = '#B91C1C';
    drawRoundedRect(octx, padW * 0.14, padH * 0.52, 54, 40, 4);
    octx.fill();
    octx.fillStyle = '#7F1D1D';
    octx.beginPath();
    octx.moveTo(padW * 0.14 - 6, padH * 0.52);
    octx.lineTo(padW * 0.14 + 27, padH * 0.46);
    octx.lineTo(padW * 0.14 + 60, padH * 0.52);
    octx.closePath();
    octx.fill();

    // Windmill towers
    [0.32, 0.72].forEach((rx) => {
      const tx = padW * rx;
      const ty = padH * 0.54;
      octx.fillStyle = '#92400E';
      octx.beginPath();
      octx.moveTo(tx - 12, ty + 48);
      octx.lineTo(tx - 6, ty);
      octx.lineTo(tx + 6, ty);
      octx.lineTo(tx + 12, ty + 48);
      octx.closePath();
      octx.fill();
    });

    // Wooden farm fence
    octx.fillStyle = '#92400E';
    octx.fillRect(0, padH * 0.67, padW, 7);
    octx.fillRect(0, padH * 0.71, padW, 7);
    for (let fx = 20; fx < padW; fx += 72) {
      octx.fillRect(fx, padH * 0.64, 10, padH * 0.16);
    }
  } else if (theme === 'neon') {
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#020617');
    sky.addColorStop(0.42, '#1E1B4B');
    sky.addColorStop(0.72, '#4C1D95');
    sky.addColorStop(1, '#0F172A');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Subtle cyber grid horizon lines
    octx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    octx.lineWidth = 1.5;
    for (let gy = padH * 0.45; gy < padH * 0.76; gy += 22) {
      octx.beginPath();
      octx.moveTo(0, gy);
      octx.lineTo(padW, gy);
      octx.stroke();
    }

    // Layered bloom without shadowBlur
    octx.fillStyle = 'rgba(232, 121, 249, 0.18)';
    octx.beginPath();
    octx.arc(padW * 0.5, padH * 0.44, Math.min(padW, padH) * 0.27, 0, Math.PI * 2);
    octx.fill();
    const moonGrad = octx.createLinearGradient(0, padH * 0.25, 0, padH * 0.65);
    moonGrad.addColorStop(0, '#38BDF8');
    moonGrad.addColorStop(1, '#EC4899');
    octx.fillStyle = moonGrad;
    octx.beginPath();
    octx.arc(padW * 0.5, padH * 0.44, Math.min(padW, padH) * 0.18, 0, Math.PI * 2);
    octx.fill();

    // Segmented cyber moon scanlines
    octx.fillStyle = '#1E1B4B';
    for (let i = 0; i < 4; i++) {
      const sy = padH * 0.46 + i * 13;
      octx.fillRect(padW * 0.3, sy, padW * 0.4, 2.5 + i);
    }

    const buildings = [
      [0.02, 0.28, 0.08], [0.1, 0.39, 0.07], [0.17, 0.25, 0.09],
      [0.27, 0.43, 0.06], [0.34, 0.31, 0.08], [0.43, 0.22, 0.06],
      [0.52, 0.26, 0.07], [0.6, 0.46, 0.065], [0.68, 0.3, 0.085],
      [0.77, 0.39, 0.07], [0.85, 0.27, 0.08], [0.93, 0.34, 0.08],
    ];
    for (const [bx, bh, bw] of buildings) {
      const x = bx * padW;
      const w = bw * padW;
      const h = bh * padH;
      const y = padH * 0.8 - h;
      octx.fillStyle = '#090D16';
      octx.fillRect(x, y, w, h + padH * 0.25);
      const isCyan = Math.round(bx * 10) % 2 === 0;
      octx.strokeStyle = isCyan ? '#38BDF8' : '#E879F9';
      octx.lineWidth = 2;
      octx.strokeRect(x, y, w, h + padH * 0.25);
      // Abstract neon window strips (zero text!)
      octx.fillStyle = isCyan ? 'rgba(56, 189, 248, 0.25)' : 'rgba(232, 121, 249, 0.25)';
      for (let wy = y + 16; wy < padH * 0.65; wy += 24) {
        octx.fillRect(x + 8, wy, w - 16, 4);
      }
    }

    const railY = padH * 0.66;
    octx.fillStyle = '#050814';
    octx.fillRect(0, railY, padW, padH * 0.35);
    octx.fillStyle = '#22D3EE';
    octx.fillRect(0, railY - 4, padW, 4);
  } else if (theme === 'karaoke') {
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#1E0836');
    sky.addColorStop(0.5, '#701A75');
    sky.addColorStop(0.82, '#BE185D');
    sky.addColorStop(1, '#111827');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Velvet plush booth silhouettes along back
    octx.fillStyle = 'rgba(80, 7, 36, 0.72)';
    drawRoundedRect(octx, padW * 0.06, padH * 0.56, padW * 0.22, padH * 0.24, 16);
    octx.fill();
    drawRoundedRect(octx, padW * 0.72, padH * 0.56, padW * 0.22, padH * 0.24, 16);
    octx.fill();

    // Hanging mirrorball cord + glow
    octx.strokeStyle = '#94A3B8';
    octx.lineWidth = 3;
    octx.beginPath();
    octx.moveTo(padW * 0.5, 0);
    octx.lineTo(padW * 0.5, padH * 0.16);
    octx.stroke();

    const mb = octx.createRadialGradient(
      padW * 0.5,
      padH * 0.16,
      6,
      padW * 0.5,
      padH * 0.16,
      Math.min(padW, padH) * 0.34
    );
    mb.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    mb.addColorStop(0.25, 'rgba(253, 224, 71, 0.45)');
    mb.addColorStop(1, 'rgba(236, 72, 153, 0)');
    octx.fillStyle = mb;
    octx.beginPath();
    octx.arc(padW * 0.5, padH * 0.16, Math.min(padW, padH) * 0.34, 0, Math.PI * 2);
    octx.fill();
    octx.fillStyle = '#E2E8F0';
    octx.beginPath();
    octx.arc(padW * 0.5, padH * 0.16, Math.min(padW, padH) * 0.06, 0, Math.PI * 2);
    octx.fill();
  } else if (theme === 'wc') {
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#0E7490');
    sky.addColorStop(0.45, '#14B8A6');
    sky.addColorStop(0.8, '#CCFBF1');
    sky.addColorStop(1, '#115E59');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Glossy diagonal ceramic sheen
    octx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    octx.beginPath();
    octx.moveTo(padW * 0.12, 0);
    octx.lineTo(padW * 0.32, 0);
    octx.lineTo(padW * 0.12, padH * 0.78);
    octx.lineTo(-padW * 0.08, padH * 0.78);
    octx.closePath();
    octx.fill();

    // Ceramic tile grid
    octx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    octx.lineWidth = 2;
    for (let tx = 0; tx < padW; tx += 64) {
      octx.beginPath();
      octx.moveTo(tx, 0);
      octx.lineTo(tx, padH * 0.8);
      octx.stroke();
    }
    for (let ty = 0; ty < padH * 0.8; ty += 48) {
      octx.beginPath();
      octx.moveTo(0, ty);
      octx.lineTo(padW, ty);
      octx.stroke();
    }

    // Stall doors (with 1 slightly ajar!)
    for (let s = 0; s < 5; s++) {
      const sx = padW * (0.08 + s * 0.19);
      const ajar = s === 2;
      octx.fillStyle = ajar ? 'rgba(13, 148, 136, 0.62)' : 'rgba(15, 118, 110, 0.42)';
      octx.fillRect(sx, padH * 0.3, padW * (ajar ? 0.1 : 0.14), padH * 0.48);
      octx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      octx.strokeRect(sx, padH * 0.3, padW * (ajar ? 0.1 : 0.14), padH * 0.48);
      // Chrome handle
      octx.fillStyle = '#E2E8F0';
      octx.fillRect(sx + padW * (ajar ? 0.085 : 0.12), padH * 0.53, 5, 14);
    }

    // Wet-floor yellow cone prop in background
    octx.fillStyle = '#FACC15';
    octx.beginPath();
    octx.moveTo(padW * 0.78, padH * 0.72);
    octx.lineTo(padW * 0.8, padH * 0.6);
    octx.lineTo(padW * 0.82, padH * 0.6);
    octx.lineTo(padW * 0.84, padH * 0.72);
    octx.closePath();
    octx.fill();
  } else if (theme === 'traffic') {
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#1E293B');
    sky.addColorStop(0.42, '#475569');
    sky.addColorStop(0.75, '#D97706');
    sky.addColorStop(1, '#111827');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Distant elevated highway overpass silhouette
    octx.fillStyle = '#0F172A';
    octx.fillRect(0, padH * 0.48, padW, 18);
    for (let px = 70; px < padW; px += 190) {
      octx.fillRect(px, padH * 0.48, 20, padH * 0.3);
    }

    // Tall traffic signal housing
    octx.fillStyle = '#0F172A';
    octx.fillRect(padW * 0.84, padH * 0.12, 12, padH * 0.65);
    drawRoundedRect(octx, padW * 0.815, padH * 0.14, 48, 106, 10);
    octx.fill();
  } else {
    // Sunset Rooftop Arena
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#1E1B4B');
    sky.addColorStop(0.28, '#7C2D52');
    sky.addColorStop(0.58, '#EA580C');
    sky.addColorStop(0.76, '#FBBF24');
    sky.addColorStop(1, '#1E293B');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    const sunX = padW * 0.5;
    const sunY = padH * 0.54;
    const sunR = Math.min(padW, padH) * 0.24;
    octx.fillStyle = 'rgba(253, 224, 71, 0.14)';
    octx.beginPath();
    octx.arc(sunX, sunY, sunR * 1.45, 0, Math.PI * 2);
    octx.fill();
    const sunGrad = octx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
    sunGrad.addColorStop(0, '#FEF08A');
    sunGrad.addColorStop(0.6, '#FB923C');
    sunGrad.addColorStop(1, '#E11D48');
    octx.fillStyle = sunGrad;
    octx.beginPath();
    octx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    octx.fill();

    octx.fillStyle = '#9A3412';
    for (let i = 0; i < 4; i++) {
      const sy = sunY + sunR * (0.24 + i * 0.18);
      octx.fillRect(sunX - sunR, sy, sunR * 2, 4 + i * 2.5);
    }

    const buildings = [
      [0.02, 0.24, 0.08], [0.1, 0.34, 0.07], [0.17, 0.2, 0.09],
      [0.27, 0.38, 0.06], [0.34, 0.27, 0.08], [0.43, 0.18, 0.06],
      [0.52, 0.22, 0.07], [0.6, 0.42, 0.065], [0.68, 0.26, 0.085],
      [0.77, 0.35, 0.07], [0.85, 0.23, 0.08], [0.93, 0.3, 0.08],
    ];
    for (const [bx, bh, bw] of buildings) {
      const x = bx * padW;
      const w = bw * padW;
      const h = bh * padH;
      const y = padH * 0.8 - h;
      octx.fillStyle = '#1E1B3A';
      octx.fillRect(x, y, w, h + padH * 0.25);
      // Rooftop water tank detail on every 3rd building
      if (Math.round(bx * 100) % 3 === 0) {
        octx.fillRect(x + w * 0.28, y - 18, w * 0.44, 14);
        octx.fillRect(x + w * 0.34, y - 4, 4, 4);
        octx.fillRect(x + w * 0.62, y - 4, 4, 4);
      }
      octx.fillStyle = 'rgba(253, 224, 71, 0.45)';
      for (let wy = y + 14; wy < padH * 0.72; wy += 18) {
        for (let wx = x + 8; wx < x + w - 12; wx += 14) {
          if (((wx * 7 + wy * 13) % 5) !== 0) {
            octx.fillRect(wx, wy, 7, 9);
          }
        }
      }
    }

    const railY = padH * 0.66;
    octx.fillStyle = '#0F172A';
    octx.fillRect(0, railY, padW, padH * 0.35);
    octx.fillStyle = '#334155';
    octx.fillRect(0, railY - 6, padW, 8);
  }

  const topScrim = octx.createLinearGradient(0, 0, 0, padH * 0.24);
  topScrim.addColorStop(0, 'rgba(9, 13, 28, 0.56)');
  topScrim.addColorStop(1, 'rgba(9, 13, 28, 0)');
  octx.fillStyle = topScrim;
  octx.fillRect(0, 0, padW, padH * 0.24);

  cachedBgMap.set(theme, { canvas: off, w: padW, h: padH });
  return off;
}

function drawStageBackdrop(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  camOffsetX: number,
  timeSec: number,
  ultFlashTimer: number,
  ultFlashColor: string,
  stageTheme: StageTheme = 'sunset',
  lowQuality = false
): void {
  const cached = ensureCachedBackdrop(viewW, viewH, stageTheme);
  const parallaxX = Math.max(-65, Math.min(65, -camOffsetX * 0.14));
  if (cached) {
    ctx.drawImage(cached, -70 + parallaxX, 0);
  } else {
    ctx.fillStyle = '#2B343E';
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // Lightweight animated mid-ground parallax props per stage!
  const padW = viewW + 140;
  const offX = -70 + parallaxX;

  if (stageTheme === 'pasture') {
    // Rotating wooden windmill blades
    ctx.save();
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 3;
    [0.32, 0.72].forEach((rx, idx) => {
      const mx = offX + padW * rx;
      const my = viewH * 0.54;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(timeSec * (0.7 + idx * 0.25));
      for (let b = 0; b < 4; b++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -24);
        ctx.stroke();
      }
      ctx.restore();
    });
    ctx.restore();
  } else if (stageTheme === 'karaoke') {
    // Bouncing animated LED equalizer wall bars & sweeping disco dots
    const eqColors = ['#FDE047', '#F472B6', '#38BDF8', '#A855F7', '#4ADE80'];
    ctx.save();
    const count = lowQuality ? 10 : 18;
    const barW = padW / count;
    for (let i = 0; i < count; i++) {
      const ex = offX + i * barW + 6;
      const beat = 0.5 + 0.5 * Math.sin(timeSec * 7.5 + i * 0.9);
      const eh = viewH * (0.08 + beat * 0.24);
      ctx.fillStyle = eqColors[i % eqColors.length];
      ctx.globalAlpha = 0.28;
      ctx.fillRect(ex, viewH * 0.72 - eh, barW - 14, eh);
    }
    if (!lowQuality) {
      ctx.globalAlpha = 0.35;
      for (let d = 0; d < 10; d++) {
        const dx = viewW * (0.1 + ((d * 0.13 + timeSec * 0.08) % 0.85));
        const dy = viewH * (0.18 + Math.sin(timeSec * 2 + d) * 0.14);
        ctx.fillStyle = eqColors[d % eqColors.length];
        ctx.beginPath();
        ctx.arc(dx, dy, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (stageTheme === 'traffic') {
    // Animated cycling traffic lights + pulsing vehicle headlight/taillight bokeh
    const phase = Math.floor(timeSec * 0.45) % 3;
    const lx = offX + padW * 0.815 + 24;
    ctx.save();
    ctx.fillStyle = phase === 0 ? '#EF4444' : '#450A0A';
    ctx.beginPath();
    ctx.arc(lx, viewH * 0.14 + 22, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = phase === 1 ? '#FACC15' : '#422006';
    ctx.beginPath();
    ctx.arc(lx, viewH * 0.14 + 54, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = phase === 2 ? '#22C55E' : '#052E16';
    ctx.beginPath();
    ctx.arc(lx, viewH * 0.14 + 86, 12, 0, Math.PI * 2);
    ctx.fill();
    // Pulsing traffic bokeh
    const bokehCount = lowQuality ? 10 : 18;
    for (let i = 0; i < bokehCount; i++) {
      const bx = offX + (i / bokehCount) * padW + 18;
      const by = viewH * (0.64 + (i % 2) * 0.06);
      const pulse = 0.38 + 0.25 * Math.sin(timeSec * 4 + i);
      ctx.fillStyle = i % 3 === 0 ? '#FDE047' : '#EF4444';
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(bx, by, 9 + (i % 3) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (stageTheme === 'neon') {
    // Blinking aviation beacons
    ctx.save();
    const blink = Math.sin(timeSec * 5) > 0;
    ctx.fillStyle = blink ? '#F43F5E' : '#881337';
    [0.215, 0.46, 0.72].forEach((bx) => {
      ctx.beginPath();
      ctx.arc(offX + padW * bx, viewH * 0.48, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  } else if (stageTheme === 'wc' && !lowQuality) {
    // Floating ambient bathroom soap bubbles
    ctx.save();
    for (let i = 0; i < 7; i++) {
      const bx = ((i * 210 + Math.sin(timeSec + i) * 35) % viewW);
      const by = viewH * 0.75 - ((timeSec * (28 + i * 5) + i * 60) % (viewH * 0.55));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.fillStyle = 'rgba(204, 251, 241, 0.2)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by, 7 + (i % 3) * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Atmospheric volumetric beams on high-quality devices
  if (!lowQuality) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle =
      stageTheme === 'neon' ? '#22D3EE' : stageTheme === 'karaoke' ? '#F472B6' : '#FEF08A';
    for (let i = 0; i < 3; i++) {
      const bx = viewW * (0.2 + i * 0.3) + Math.sin(timeSec * 0.5 + i * 2) * 45;
      ctx.beginPath();
      ctx.moveTo(bx - 40, 0);
      ctx.lineTo(bx + 40, 0);
      ctx.lineTo(bx + 170, viewH * 0.85);
      ctx.lineTo(bx - 130, viewH * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Drifting stylized puffy clouds for outdoor stages
  if (stageTheme === 'sunset' || stageTheme === 'pasture' || stageTheme === 'traffic') {
    ctx.save();
    ctx.fillStyle =
      stageTheme === 'pasture' ? 'rgba(255, 255, 255, 0.52)' : 'rgba(255, 237, 213, 0.24)';
    const cloudCount = lowQuality ? 2 : 4;
    for (let i = 0; i < cloudCount; i++) {
      const cx = ((i * 390 + timeSec * (14 + i * 3)) % (viewW + 260)) - 130;
      const cy = viewH * (0.14 + (i % 2) * 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.arc(cx + 28, cy - 8, 32, 0, Math.PI * 2);
      ctx.arc(cx + 62, cy, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Ultimate dramatic darkening & speed lines
  if (ultFlashTimer > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(8, 12, 20, ${Math.min(0.62, ultFlashTimer * 0.9)})`;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.strokeStyle = ultFlashColor;
    ctx.globalAlpha = Math.min(0.55, ultFlashTimer);
    ctx.lineWidth = 5;
    for (let i = 0; i < 8; i++) {
      const y = (i / 8) * viewH + ((timeSec * 900) % 90);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(viewW, y - 30);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function getFloorGrads(ctx: CanvasRenderingContext2D): FloorGradCache {
  let cache = floorGradMap.get(ctx);
  if (!cache) {
    const fightGlow = ctx.createLinearGradient(0, GROUND_Y - 210, 0, GROUND_Y + 6);
    fightGlow.addColorStop(0, 'rgba(255, 247, 237, 0)');
    fightGlow.addColorStop(0.65, 'rgba(255, 237, 213, 0.22)');
    fightGlow.addColorStop(1, 'rgba(253, 224, 71, 0.30)');
    const floorGrad = ctx.createLinearGradient(0, GROUND_Y - 8, 0, GROUND_Y + 220);
    floorGrad.addColorStop(0, '#334155');
    floorGrad.addColorStop(0.16, '#1E293B');
    floorGrad.addColorStop(1, '#0B1120');
    const beamGrad = ctx.createLinearGradient(0, -250, 0, 12);
    beamGrad.addColorStop(0, 'rgba(253, 224, 71, 0)');
    beamGrad.addColorStop(0.6, 'rgba(253, 224, 71, 0.22)');
    beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0.42)');
    cache = { fightGlow, floorGrad, beamGrad };
    floorGradMap.set(ctx, cache);
  }
  return cache;
}

function drawArenaFloor(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  excitement = 0,
  theme: StageTheme = 'sunset',
  lowQuality = false
): void {
  // Overhead pennant flags swaying in the breeze
  ctx.save();
  ctx.strokeStyle = theme === 'neon' ? '#38BDF8' : '#F8FAFC';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(40, 175);
  ctx.quadraticCurveTo(ARENA_WIDTH * 0.5, 232, ARENA_WIDTH - 40, 175);
  ctx.stroke();
  const flagColors =
    theme === 'neon'
      ? ['#22D3EE', '#E879F9', '#38BDF8', '#A855F7', '#FDE047']
      : ['#E11D48', '#FBBF24', '#38BDF8', '#22C55E', '#A855F7'];
  for (let i = 0; i < 14; i++) {
    const t = (i + 0.5) / 14;
    const fx = 40 + (ARENA_WIDTH - 80) * t;
    const curveY = (1 - t) * (1 - t) * 175 + 2 * (1 - t) * t * 232 + t * t * 175;
    const sway = Math.sin(timeSec * 3.5 + i * 0.7) * 5;
    ctx.fillStyle = flagColors[i % flagColors.length];
    ctx.beginPath();
    ctx.moveTo(fx - 14, curveY);
    ctx.lineTo(fx + 14, curveY);
    ctx.lineTo(fx + sway, curveY + 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Animated cheering crowd silhouettes reacting dynamically to combos & KOs!
  ctx.save();
  const hype = Math.max(0, Math.min(1, excitement));
  const hopMult = 9 + hype * 18;
  const hopSpeed = 4.5 + hype * 7.5;
  const crowdStep = lowQuality ? 2 : 1;
  for (let i = 0; i < 34; i += crowdStep) {
    const cx = 65 + i * 48;
    const hop = Math.abs(Math.sin(timeSec * (hopSpeed + (i % 3)) + i)) * hopMult;
    ctx.fillStyle = hype > 0.55 && i % 4 === 0 ? '#1E293B' : '#090D16';
    ctx.beginPath();
    ctx.arc(cx, GROUND_Y - 26 - hop, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y - 6 - hop * 0.6, 16, 16, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    if (!lowQuality && hype > 0.35 && i % 5 === 1) {
      // Glowing cheering glowsticks (zero text clutter)
      ctx.strokeStyle = i % 2 === 0 ? '#FDE047' : '#38BDF8';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 10, GROUND_Y - 20 - hop);
      ctx.lineTo(cx - 16, GROUND_Y - 42 - hop);
      ctx.moveTo(cx + 10, GROUND_Y - 20 - hop);
      ctx.lineTo(cx + 16, GROUND_Y - 42 - hop);
      ctx.stroke();
    }
  }
  ctx.restore();

  const { fightGlow, floorGrad } = getFloorGrads(ctx);
  ctx.fillStyle = fightGlow;
  ctx.fillRect(-160, GROUND_Y - 210, ARENA_WIDTH + 320, 216);
  ctx.fillStyle = floorGrad;
  ctx.fillRect(-160, GROUND_Y - 4, ARENA_WIDTH + 320, 230);

  // Stage-specific floor overlay details
  if (theme === 'pasture') {
    ctx.fillStyle = '#16A34A';
    ctx.fillRect(40, GROUND_Y - 4, ARENA_WIDTH - 80, 12);
    if (!lowQuality) {
      for (let gx = 90; gx < ARENA_WIDTH - 90; gx += 120) {
        const sway = Math.sin(timeSec * 3 + gx) * 3;
        ctx.fillStyle = gx % 240 === 90 ? '#FEF08A' : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(gx + sway, GROUND_Y + 6, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (theme === 'wc') {
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(40, GROUND_Y - 3, ARENA_WIDTH - 80, 8);
    ctx.fillStyle = 'rgba(204, 251, 241, 0.25)';
    for (let tx = 80; tx < ARENA_WIDTH - 120; tx += 96) {
      ctx.fillRect(tx, GROUND_Y + 12, 44, 16);
    }
  } else {
    // Glowing top arena curb
    ctx.fillStyle = theme === 'neon' ? '#22D3EE' : theme === 'karaoke' ? '#F472B6' : '#FBBF24';
    ctx.fillRect(40, GROUND_Y - 3, ARENA_WIDTH - 80, 5);
    ctx.fillStyle = '#1E293B';
    for (let hx = 48; hx < ARENA_WIDTH - 60; hx += 48) {
      ctx.beginPath();
      ctx.moveTo(hx, GROUND_Y - 3);
      ctx.lineTo(hx + 16, GROUND_Y - 3);
      ctx.lineTo(hx + 8, GROUND_Y + 2);
      ctx.lineTo(hx - 8, GROUND_Y + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Painted street lane stripes
  ctx.strokeStyle = theme === 'neon' ? 'rgba(34, 211, 238, 0.28)' : 'rgba(253, 224, 71, 0.25)';
  ctx.lineWidth = 4;
  ctx.setLineDash(DASH_LANE);
  ctx.beginPath();
  ctx.moveTo(80, GROUND_Y + 34);
  ctx.lineTo(ARENA_WIDTH - 80, GROUND_Y + 34);
  ctx.stroke();
  ctx.setLineDash(DASH_NONE);

  // Jumpable One-Way Platforms per map (ZERO labels, ZERO springs!)
  const platforms = getStagePlatforms(theme);
  const deckStyle =
    theme === 'karaoke'
      ? { body: '#3B0764', trim: '#F472B6', trimHi: '#FDE047', post: 'rgba(244,114,182,0.45)' }
      : theme === 'wc'
        ? { body: '#F0FDFA', trim: '#14B8A6', trimHi: '#2DD4BF', post: 'rgba(20,184,166,0.5)' }
        : theme === 'traffic'
          ? { body: '#334155', trim: '#FACC15', trimHi: '#F59E0B', post: 'rgba(15,23,42,0.85)' }
          : theme === 'pasture'
            ? { body: '#78350F', trim: '#22C55E', trimHi: '#4ADE80', post: 'rgba(120,53,15,0.75)' }
            : theme === 'neon'
              ? { body: '#0F172A', trim: '#38BDF8', trimHi: '#E879F9', post: 'rgba(56,189,248,0.42)' }
              : { body: '#1E293B', trim: '#38BDF8', trimHi: '#FBBF24', post: 'rgba(15,23,42,0.72)' };

  for (const plat of platforms) {
    ctx.save();
    ctx.strokeStyle = deckStyle.post;
    ctx.lineWidth = theme === 'traffic' ? 10 : 6;
    ctx.beginPath();
    ctx.moveTo(plat.x + 22, plat.y + 18);
    ctx.lineTo(plat.x + 22, GROUND_Y);
    ctx.moveTo(plat.x + plat.w - 22, plat.y + 18);
    ctx.lineTo(plat.x + plat.w - 22, GROUND_Y);
    ctx.stroke();

    ctx.fillStyle = '#090D16';
    drawRoundedRect(ctx, plat.x, plat.y + 4, plat.w, 20, 9);
    ctx.fill();

    ctx.fillStyle = deckStyle.body;
    ctx.strokeStyle = theme === 'wc' ? '#0F766E' : '#090D16';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, plat.x, plat.y, plat.w, 18, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = plat.y < 365 ? deckStyle.trimHi : deckStyle.trim;
    drawRoundedRect(ctx, plat.x + 3, plat.y + 1, plat.w - 6, 6, 3);
    ctx.fill();

    if (theme === 'traffic' && plat.y > 400) {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(plat.x + 44, GROUND_Y - 12, 16, 0, Math.PI * 2);
      ctx.arc(plat.x + plat.w - 44, GROUND_Y - 12, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.fillRect(plat.x + 12, plat.y + 22, plat.w - 24, GROUND_Y - plat.y - 34);
    } else if (theme === 'wc') {
      ctx.strokeStyle = 'rgba(13, 148, 136, 0.45)';
      ctx.lineWidth = 2;
      for (let gx = plat.x + 28; gx < plat.x + plat.w - 16; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, plat.y + 6);
        ctx.lineTo(gx, plat.y + 18);
        ctx.stroke();
      }
    } else if (theme === 'karaoke') {
      for (let rx = plat.x + 16; rx <= plat.x + plat.w - 16; rx += 26) {
        const blink = Math.sin(timeSec * 10 + rx * 0.1) > 0;
        ctx.fillStyle = blink ? '#FDE047' : '#F472B6';
        ctx.beginPath();
        ctx.arc(rx, plat.y + 12, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#64748B';
      for (let rx = plat.x + 14; rx <= plat.x + plat.w - 14; rx += 32) {
        ctx.beginPath();
        ctx.arc(rx, plat.y + 12, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Corner arena boundary pylons
  [68, ARENA_WIDTH - 68].forEach((px) => {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(px - 6, GROUND_Y - 56, 12, 56);
    ctx.fillStyle = theme === 'karaoke' ? '#F472B6' : '#38BDF8';
    ctx.fillRect(px - 3, GROUND_Y - 50, 6, 16);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.arc(px, GROUND_Y - 42, 20, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawTorsoWithSkin(
  ctx: CanvasRenderingContext2D,
  torsoW: number,
  torsoH: number,
  isChubby: boolean,
  isMuscular: boolean,
  skin: SkinDef
): void {
  const halfW = torsoW / 2;
  const traceTorso = () => {
    ctx.beginPath();
    if (isChubby) {
      ctx.ellipse(0, -torsoH * 0.45, halfW * 1.18, torsoH * 0.56, 0, 0, Math.PI * 2);
    } else {
      drawRoundedRect(ctx, -halfW, -torsoH, torsoW, torsoH, isMuscular ? 11 : 9);
    }
  };

  // Back cape for royal/matador/monk themes
  if (skin.outfitTheme === 'royal' || skin.propVariant === 'matador_cape') {
    ctx.save();
    ctx.fillStyle = skin.accentColor;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-halfW + 4, -torsoH + 6);
    ctx.quadraticCurveTo(-halfW - 18, -torsoH * 0.4, -halfW - 10, 6);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Base torso shape with crisp variable-width comic ink
  ctx.fillStyle = skin.primaryColor;
  ctx.strokeStyle = skin.inkColor;
  ctx.lineWidth = 3.2;
  traceTorso();
  ctx.fill();
  ctx.stroke();

  // Clipped 2-tone cel shading & outfit theme patterns
  ctx.save();
  traceTorso();
  ctx.clip();

  if (skin.outfitTheme === 'polo') {
    // Classic Bosch TGA polo yoke
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(-halfW * 1.3, -torsoH - 4, torsoW * 1.3, torsoH * 0.44);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-halfW * 1.2, -torsoH * 0.57);
    ctx.lineTo(halfW * 1.2, -torsoH * 0.57);
    ctx.stroke();
    ctx.fillStyle = skin.primaryColor;
    ctx.fillRect(-5, -torsoH, 10, torsoH * 0.4);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -torsoH + 10, 1.7, 0, Math.PI * 2);
    ctx.arc(0, -torsoH + 18, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(7, -torsoH * 0.72, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.font = '800 6.5px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BOSCH', 11.5, -torsoH * 0.68);
  } else if (skin.outfitTheme === 'street') {
    // Streetwear color-block + center zipper
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(-halfW * 1.25, -torsoH * 0.42, torsoW * 1.25, torsoH * 0.5);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -torsoH);
    ctx.lineTo(0, 4);
    ctx.stroke();
  } else if (skin.outfitTheme === 'cyber') {
    // Glowing cyber tech circuit lines + chest core
    ctx.strokeStyle = skin.secondaryColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-halfW * 0.8, -torsoH * 0.8);
    ctx.lineTo(-8, -torsoH * 0.55);
    ctx.lineTo(8, -torsoH * 0.55);
    ctx.lineTo(halfW * 0.8, -torsoH * 0.8);
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.arc(0, -torsoH * 0.62, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin.outfitTheme === 'suit') {
    // Suit V-shirt + tie
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(-12, -torsoH);
    ctx.lineTo(12, -torsoH);
    ctx.lineTo(0, -torsoH * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.moveTo(-3.5, -torsoH + 4);
    ctx.lineTo(3.5, -torsoH + 4);
    ctx.lineTo(4.5, -torsoH * 0.48);
    ctx.lineTo(0, -torsoH * 0.34);
    ctx.lineTo(-4.5, -torsoH * 0.48);
    ctx.closePath();
    ctx.fill();
  } else if (skin.outfitTheme === 'sport') {
    // Diagonal racing stripe + chest emblem
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(-halfW * 1.1, -torsoH * 0.25);
    ctx.lineTo(halfW * 1.1, -torsoH * 0.92);
    ctx.lineTo(halfW * 1.1, -torsoH * 0.62);
    ctx.lineTo(-halfW * 1.1, 4);
    ctx.closePath();
    ctx.fill();
  } else if (skin.outfitTheme === 'royal') {
    // Diagonal sash & royal buttons
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(-halfW * 1.1, -torsoH);
    ctx.lineTo(-halfW * 0.45, -torsoH);
    ctx.lineTo(halfW * 1.1, 2);
    ctx.lineTo(halfW * 0.55, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.arc(0, -torsoH * 0.72, 3, 0, Math.PI * 2);
    ctx.arc(0, -torsoH * 0.46, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin.outfitTheme === 'retro') {
    // Bold horizontal retro stripes
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(-halfW * 1.25, -torsoH * 0.68, torsoW * 1.25, 8);
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(-halfW * 1.25, -torsoH * 0.46, torsoW * 1.25, 6);
  } else {
    // Comedy theme (belt / belly patch / apron!)
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.ellipse(0, -torsoH * 0.34, halfW * 0.78, torsoH * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(-halfW * 1.2, -torsoH * 0.24, torsoW * 1.2, 7);
  }

  // 2-tone cel key highlight (top-left) & core shadow (bottom-right)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.ellipse(-halfW * 0.45, -torsoH * 0.72, halfW * 0.55, torsoH * 0.28, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
  ctx.beginPath();
  ctx.ellipse(halfW * 0.32, -torsoH * 0.16, halfW * 0.9, torsoH * 0.28, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Back-rim accent light
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.62;
  ctx.beginPath();
  ctx.moveTo(-halfW + 3, -torsoH + 6);
  ctx.lineTo(-halfW + 3, -10);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();

  // Collar flaps for polo/suit/royal
  if (skin.outfitTheme === 'polo' || skin.outfitTheme === 'suit') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -torsoH - 2);
    ctx.lineTo(-2, -torsoH + 7);
    ctx.lineTo(-14, -torsoH + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, -torsoH - 2);
    ctx.lineTo(2, -torsoH + 7);
    ctx.lineTo(14, -torsoH + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawSkinHeadgear(
  ctx: CanvasRenderingContext2D,
  headY: number,
  skin: SkinDef,
  timeSec: number
): void {
  const hg = skin.headgear;
  if (hg === 'none') return;

  ctx.save();
  if (hg === 'non_la') {
    ctx.fillStyle = skin.propVariant === 'gold_bullion' ? '#FDE047' : '#FDE68A';
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-31, headY - 8);
    ctx.lineTo(0, headY - 35);
    ctx.lineTo(31, headY - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-19, headY - 18);
    ctx.lineTo(19, headY - 18);
    ctx.moveTo(-9, headY - 26);
    ctx.lineTo(9, headY - 26);
    ctx.stroke();
    if (skin.propVariant === 'gold_bullion') {
      drawVectorStar(ctx, 0, headY - 19, 6, 3, 5, '#EF4444', '#713F12');
    }
  } else if (hg === 'crown') {
    ctx.fillStyle = skin.accentColor === '#0F172A' ? '#FDE047' : skin.accentColor;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-14, headY - 17);
    ctx.lineTo(-16, headY - 32);
    ctx.lineTo(-7, headY - 24);
    ctx.lineTo(0, headY - 36);
    ctx.lineTo(7, headY - 24);
    ctx.lineTo(16, headY - 32);
    ctx.lineTo(14, headY - 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.arc(0, headY - 23, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (hg === 'visor') {
    // Sleek cyber visor or stylish shades
    ctx.fillStyle = skin.secondaryColor;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2.2;
    drawRoundedRect(ctx, -4, headY - 7, 24, 9, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(2, headY - 5, 10, 2);
  } else if (hg === 'cap') {
    if (skin.propVariant === 'cowboy_lasso') {
      ctx.fillStyle = '#92400E';
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, headY - 14, 30, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, -16, headY - 32, 32, 18, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(-16, headY - 19, 32, 4);
    } else if (skin.propVariant === 'candy_cane_sleigh') {
      // Santa hat
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-20, headY - 12);
      ctx.quadraticCurveTo(-8, headY - 40, 18, headY - 26);
      ctx.lineTo(18, headY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, -21, headY - 15, 42, 7, 3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(19, headY - 25, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (skin.propVariant === 'frying_pan') {
      // Tall chef toque
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, -16, headY - 30, 32, 18, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-8, headY - 32, 10, 0, Math.PI * 2);
      ctx.arc(6, headY - 33, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Captain / Donut / Baseball cap
      ctx.fillStyle = skin.primaryColor;
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, headY - 12, 20, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = skin.accentColor;
      drawRoundedRect(ctx, -4, headY - 14, 28, 6, 3);
      ctx.fill();
      ctx.stroke();
    }
  } else if (hg === 'halo') {
    const floatY = headY - 32 + Math.sin(timeSec * 5) * 2.5;
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.ellipse(0, floatY, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (hg === 'helmet') {
    ctx.fillStyle = skin.primaryColor;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, headY - 4, 24.5, Math.PI * 0.88, Math.PI * 2.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(-5, headY - 28, 10, 14);
    ctx.fillStyle = skin.secondaryColor;
    drawRoundedRect(ctx, 2, headY - 10, 18, 11, 4);
    ctx.fill();
    ctx.stroke();
  } else if (hg === 'bandana') {
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(-20, headY - 13, 40, 6);
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(-20, headY - 10, 40, 2);
    // Fluttering headband tails behind head
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const flap = Math.sin(timeSec * 12) * 5;
    ctx.beginPath();
    ctx.moveTo(-19, headY - 10);
    ctx.lineTo(-33, headY - 15 + flap);
    ctx.moveTo(-19, headY - 9);
    ctx.lineTo(-31, headY - 4 - flap);
    ctx.stroke();
  } else if (hg === 'horns') {
    if (skin.propVariant === 'crab_claws') {
      // Bouncing crab eyestalks
      ctx.strokeStyle = skin.primaryColor;
      ctx.lineWidth = 4;
      [-7, 7].forEach((ex) => {
        ctx.beginPath();
        ctx.moveTo(ex, headY - 16);
        ctx.lineTo(ex * 1.4, headY - 30);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = skin.inkColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex * 1.4, headY - 32, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(ex * 1.4 + 1, headY - 32, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (skin.propVariant === 'panda_bamboo' || skin.propVariant === 'cheetah_tail') {
      // Cute round ears
      ctx.fillStyle = skin.secondaryColor;
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2.4;
      [-15, 13].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(ex, headY - 20, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else {
      // Dino/horned spikes
      ctx.fillStyle = skin.accentColor;
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2.2;
      [-10, 0, 10].forEach((hx, i) => {
        ctx.beginPath();
        ctx.moveTo(hx - 6, headY - 16);
        ctx.lineTo(hx, headY - (i === 1 ? 33 : 28));
        ctx.lineTo(hx + 6, headY - 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    }
  } else if (hg === 'flower') {
    ctx.fillStyle = skin.accentColor;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 1.8;
    for (let p = 0; p < 5; p++) {
      const a = (p * Math.PI * 2) / 5 + timeSec;
      ctx.beginPath();
      ctx.arc(-12 + Math.cos(a) * 5.5, headY - 17 + Math.sin(a) * 5.5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(-12, headY - 17, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSkinHeldProp(
  ctx: CanvasRenderingContext2D,
  fighterId: FighterId,
  skin: SkinDef,
  handX: number,
  handY: number,
  opts: {
    action: FighterState['action'];
    specialForm: FighterState['specialForm'];
    timeSec: number;
  }
): void {
  const pv = skin.propVariant;
  const isGrandpa = opts.specialForm === 'grandpa';
  const isPrincess = opts.specialForm === 'princess';

  // Flamingo float around waist if beach skin
  if (pv === 'flamingo_float') {
    ctx.save();
    ctx.fillStyle = '#F472B6';
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-6, 32, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Ninja back katana or Shipper delivery box or Hazmat canisters or Firework tubes
  if (pv === 'kunai_scroll') {
    ctx.save();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-26, -12);
    ctx.lineTo(-42, -32);
    ctx.stroke();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-22, -8);
    ctx.lineTo(-14, 12);
    ctx.stroke();
    ctx.restore();
  } else if (pv === 'delivery_box') {
    ctx.save();
    ctx.fillStyle = skin.primaryColor;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2.4;
    drawRoundedRect(ctx, -46, -12, 26, 26, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(-42, -4, 18, 6);
    ctx.restore();
  } else if (pv === 'hazmat_pack') {
    ctx.save();
    ctx.fillStyle = '#84CC16';
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2.2;
    drawRoundedRect(ctx, -42, -8, 18, 28, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (pv === 'firework_tubes') {
    ctx.save();
    [-40, -32].forEach((tx, idx) => {
      ctx.fillStyle = idx === 0 ? '#DC2626' : '#38BDF8';
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2;
      ctx.fillRect(tx, -22, 7, 30);
      ctx.strokeRect(tx, -22, 7, 30);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(tx + 3.5, -24, 3 + Math.sin(opts.timeSec * 20 + idx), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  // Main Hand Props
  if (fighterId === 'chi_nho') {
    const snipAngle =
      opts.action === 'attack' || opts.action === 'skill1' || opts.action === 'ult'
        ? Math.abs(Math.sin(opts.timeSec * 28)) * 0.44
        : 0.14;
    ctx.save();
    ctx.translate(handX + 4, handY);
    if (pv === 'crab_claws') {
      // Giant crab claw pincer!
      ctx.fillStyle = skin.primaryColor;
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(14, 0, 18, -0.4, -Math.PI + 0.3, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(14, 4, 15, 0.3, Math.PI - 0.3, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      const bladeColor =
        pv === 'plasma_blade'
          ? skin.secondaryColor
          : pv === 'moon_wand_scissors'
            ? '#FDE047'
            : '#E2E8F0';
      // Top blade
      ctx.save();
      ctx.rotate(-snipAngle);
      ctx.fillStyle = bladeColor;
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(36, -6);
      ctx.lineTo(42, 0);
      ctx.lineTo(0, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // Bottom blade
      ctx.save();
      ctx.rotate(snipAngle);
      ctx.fillStyle = pv === 'plasma_blade' ? skin.accentColor : '#CBD5E1';
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(42, 0);
      ctx.lineTo(36, 6);
      ctx.lineTo(0, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = skin.accentColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(-6, -6, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-6, 6, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      if (pv === 'moon_wand_scissors') {
        drawVectorStar(ctx, 2, 0, 7, 3, 5, '#FDE047', '#EC4899');
      }
    }
    ctx.restore();
  } else if (fighterId === 'bo_khang') {
    ctx.save();
    ctx.translate(handX + 3, handY);
    if (pv === 'matador_cape') {
      // Billowing crimson matador cape
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.quadraticCurveTo(24, -14 + Math.sin(opts.timeSec * 10) * 6, 32, 18);
      ctx.lineTo(-4, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pv === 'cowboy_lasso') {
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(8, 2, 12, 8, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      [-0.32, 0, 0.32].forEach((ang, idx) => {
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = pv === 'gold_bullion' ? '#FACC15' : idx === 1 ? '#FDE047' : '#FEF08A';
        ctx.strokeStyle = skin.accentColor;
        ctx.lineWidth = 1.8;
        drawRoundedRect(ctx, -4, -14, 15, 22, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = skin.accentColor;
        ctx.fillRect(-1, -10, 9, 4);
        ctx.restore();
      });
    }
    ctx.restore();
  } else if (isGrandpa || fighterId === 'dat_mit') {
    ctx.save();
    ctx.translate(handX + 4, handY);
    if (pv === 'candy_cane_sleigh') {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(14, 40);
      ctx.stroke();
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 3;
      ctx.setLineDash(DASH_SLOW);
      ctx.stroke();
      ctx.setLineDash(DASH_NONE);
      ctx.beginPath();
      ctx.arc(-4, 0, 7, Math.PI, 0);
      ctx.stroke();
    } else if (pv === 'wizard_staff') {
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(10, 40);
      ctx.stroke();
      drawVectorStar(ctx, -1, -18, 9, 4, 4, '#38BDF8', '#FDE047');
    } else if (isGrandpa) {
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(14, 42);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-4, 0, 7, Math.PI, 0);
      ctx.stroke();
    }
    ctx.restore();
  } else if (fighterId === 'james_jesp') {
    if (isPrincess || pv === 'idol_bubble_wand') {
      ctx.save();
      ctx.translate(handX + 2, handY);
      ctx.rotate(-0.45);
      ctx.strokeStyle = '#FBCFE8';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(22, -16);
      ctx.stroke();
      drawVectorStar(ctx, 24, -18, 9, 4.5, 5, '#FDE047', '#EC4899');
      ctx.restore();
    } else if (pv === 'coffee_deadline') {
      ctx.save();
      ctx.translate(handX + 3, handY);
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, -5, -7, 12, 14, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-3, -5, 8, 4);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(handX + 2, handY);
      ctx.rotate(-0.2);
      ctx.fillStyle = pv === 'captain_jet' ? '#F59E0B' : skin.accentColor;
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -3);
      ctx.lineTo(18, -11);
      ctx.lineTo(18, 9);
      ctx.lineTo(-2, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (fighterId === 'thu_nginh') {
    ctx.save();
    if (pv === 'durian') {
      ctx.fillStyle = '#84CC16';
      ctx.strokeStyle = '#1A2E05';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(handX + 4, handY, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (pv === 'chili_pepper') {
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = '#450A0A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(handX + 6, handY, 10, 4.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = skin.accentColor;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      const w = Math.sin(opts.timeSec * 6) * 4;
      ctx.beginPath();
      ctx.moveTo(handX - 18, handY + 28);
      ctx.quadraticCurveTo(handX - 12 + w, handY + 14, handX - 20, handY + 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (fighterId === 'bu_ngao') {
    ctx.fillStyle = skin.primaryColor;
    ctx.strokeStyle = skin.secondaryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(handX + 2, handY, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (fighterId === 'than_lan') {
    ctx.save();
    if (pv === 'frying_pan') {
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + 18, handY - 8);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(handX + 24, handY - 10, 11, 7, -0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#18181B';
      ctx.strokeStyle = skin.accentColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(handX + 4, handY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(handX + 8, handY - 8, 3.2 + Math.sin(opts.timeSec * 24) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (fighterId === 'o_chan') {
    if (pv === 'kpop_lightstick') {
      ctx.save();
      ctx.translate(handX + 3, handY);
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(6, -10);
      ctx.stroke();
      drawVectorStar(ctx, 8, -14, 8, 3.5, 4, '#F472B6', '#FDE047');
      ctx.restore();
    } else if (pv === 'cupid_bow') {
      ctx.save();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(handX + 2, handY, 13, -1.2, 1.2);
      ctx.stroke();
      ctx.restore();
    } else {
      drawVectorHeart(
        ctx,
        handX + 8,
        handY - 6 + Math.sin(opts.timeSec * 7) * 3,
        7.5,
        skin.accentColor,
        '#FFFFFF',
        1.5
      );
    }
  } else if (fighterId === 'chanh_tho') {
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(handX - 7, handY - 4, 8, 8);
  } else if (fighterId === 'lay') {
    if (pv === 'boombox_80s') {
      ctx.fillStyle = '#18181B';
      ctx.strokeStyle = skin.secondaryColor;
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, handX - 4, handY - 12, 20, 14, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.arc(handX + 1, handY - 5, 3, 0, Math.PI * 2);
      ctx.arc(handX + 11, handY - 5, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = skin.accentColor;
      ctx.fillRect(handX - 7, handY - 4, 8, 8);
    }
  }
}

function drawAttackSmear(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  startAng: number,
  endAng: number,
  skin: SkinDef,
  alpha: number
): void {
  if (alpha <= 0.04) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth =
    skin.animStyle === 'martial'
      ? 12
      : skin.animStyle === 'comedy'
        ? 14
        : skin.animStyle === 'cyber'
          ? 8
          : 9.5;
  ctx.beginPath();
  ctx.arc(x, y, radius, startAng, endAng);
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(x, y, radius, startAng + 0.12, endAng - 0.12);
  ctx.stroke();

  if (skin.animStyle === 'cyber') {
    ctx.strokeStyle = skin.secondaryColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, radius + 7, startAng, endAng);
    ctx.stroke();
  } else if (skin.animStyle === 'royal') {
    const midAng = (startAng + endAng) * 0.5;
    drawVectorStar(
      ctx,
      x + Math.cos(midAng) * (radius + 6),
      y + Math.sin(midAng) * (radius + 6),
      7,
      3,
      4,
      '#FEF08A',
      skin.accentColor
    );
  } else if (skin.animStyle === 'comedy') {
    ctx.strokeStyle = skin.secondaryColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.72, startAng + 0.25, endAng - 0.25);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFighterBody(
  ctx: CanvasRenderingContext2D,
  fighterId: FighterId,
  opts: {
    skinId?: SkinId;
    facing: 1 | -1;
    action: FighterState['action'];
    specialForm: FighterState['specialForm'];
    walkCycle: number;
    timeSec: number;
    hitFlash: boolean;
    armor: boolean;
    reflect: boolean;
    speedBuff: boolean;
    confuse: boolean;
    hypnotized?: boolean;
    slow: boolean;
    squashX: number;
    squashY: number;
    actionProgress: number;
    comboStep?: number;
    flipAngle?: number;
  }
): void {
  const spec = getFighterSpec(fighterId);
  const skin = getSkinDef(fighterId, opts.skinId);
  const scale = spec.heightScale * 1.18;
  const skinTone = skin.skinToneOverride ?? '#FAD3B2';

  ctx.save();
  if (opts.flipAngle) {
    // 2-tone swirling somersault ribbon ring
    ctx.strokeStyle = skin.accentColor;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -68, 56, opts.flipAngle, opts.flipAngle + Math.PI * 1.35);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -68, 49, opts.flipAngle + 0.3, opts.flipAngle + Math.PI * 1.2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.translate(0, -68);
    ctx.rotate(opts.facing * opts.flipAngle);
    ctx.translate(0, 68);
  }
  ctx.scale(opts.facing * opts.squashX * scale, opts.squashY * scale);

  // Special Tire Transform for Bủ Ngao — skin-aware!
  if (opts.specialForm === 'tire') {
    const spin = opts.timeSec * 22;
    const pv = skin.propVariant;
    ctx.save();
    ctx.translate(0, -44);
    ctx.rotate(spin);

    const outerCol =
      pv === 'donut_sprinkles'
        ? '#D97706'
        : pv === 'tron_wheel'
          ? '#020617'
          : '#18181B';
    ctx.fillStyle = outerCol;
    ctx.strokeStyle = pv === 'tron_wheel' ? skin.secondaryColor : skin.inkColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (pv === 'donut_sprinkles') {
      // Pink frosting & sprinkles!
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.fillRect(Math.cos(a) * 26 - 3, Math.sin(a) * 26 - 1.5, 6, 3);
      }
      ctx.fillStyle = '#090D16';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (pv === 'tron_wheel') {
      // Glowing hubless Tron ring
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#A855F7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = pv === 'bulldozer_tread' ? '#F59E0B' : '#27272A';
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        ctx.save();
        ctx.rotate(a);
        ctx.fillRect(39, -5, 7, 10);
        ctx.restore();
      }
      if (pv === 'f1_helmet') {
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 33, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = pv === 'bulldozer_tread' ? '#FACC15' : '#CBD5E1';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
        ctx.stroke();
      }
      ctx.fillStyle = skin.accentColor;
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // Aura effects
  if (opts.reflect) {
    ctx.save();
    ctx.strokeStyle = skin.accentColor === '#0D9488' ? '#2DD4BF' : skin.accentColor;
    ctx.fillStyle = 'rgba(45, 212, 191, 0.18)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -64, 62 + Math.sin(opts.timeSec * 10) * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skin.propVariant === 'monk_beads' ? '#FDE047' : '#F472B6';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 15, -6, 12, 6, i * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (opts.armor) {
    ctx.save();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -64, 48, 66, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const isPrincess = opts.specialForm === 'princess';
  if (isPrincess) {
    ctx.save();
    const bp = 1 + Math.sin(opts.timeSec * 8) * 0.04;
    ctx.fillStyle = 'rgba(244, 114, 182, 0.16)';
    ctx.strokeStyle = '#F9A8D4';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, -66, 62 * bp, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -66, 52 * bp, Math.PI * 1.15, Math.PI * 1.55);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = opts.timeSec * 2.8 + (i * Math.PI) / 2;
      const bx = Math.cos(a) * 66;
      const by = -68 + Math.sin(a * 1.4) * 34;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(249, 168, 212, 0.55)' : 'rgba(103, 232, 249, 0.55)';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by, 7 + (i % 2) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  if (opts.speedBuff) {
    ctx.save();
    ctx.strokeStyle = skin.secondaryColor;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const y = -20 - i * 32;
      ctx.beginPath();
      ctx.moveTo(-26, y);
      ctx.lineTo(-68 - Math.sin(opts.timeSec * 25 + i) * 16, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3-phase attack timing + body posture
  const p = opts.actionProgress;
  const isAttacking = opts.action === 'attack' || opts.action === 'skill1';
  const isWindup = isAttacking && p > 0 && p < 0.22;
  const isStrike = isAttacking && p >= 0.22 && p < 0.55;
  const strikeIntensity = isStrike ? Math.sin(((p - 0.22) / 0.33) * Math.PI) : isAttacking && p >= 0.55 ? (1 - p) * 0.6 : 0;

  let bodyTilt = 0;
  let bobY = Math.sin(opts.timeSec * 5.2) * 2.2;
  if (opts.action === 'walk') {
    bodyTilt = skin.propVariant === 'kunai_scroll' ? 0.42 : 0.08;
    bobY = Math.abs(Math.sin(opts.walkCycle * 1.4)) * -5;
  } else if (opts.action === 'dash' || opts.specialForm === 'sprint') {
    bodyTilt = skin.propVariant === 'kunai_scroll' ? 0.52 : 0.24;
  } else if (opts.action === 'hurt') {
    bodyTilt = -0.26;
  } else if (opts.action === 'ko') {
    bodyTilt = -1.45;
  } else if (isWindup) {
    bodyTilt = -0.15;
  } else if (isAttacking) {
    bodyTilt = 0.18;
  } else if (opts.specialForm === 'aerobics') {
    bodyTilt = Math.sin(opts.timeSec * 24) * 0.22;
    bobY = -Math.abs(Math.sin(opts.timeSec * 18)) * 10;
  }

  if (opts.hypnotized) {
    bodyTilt = 0.14 + Math.sin(opts.timeSec * 6) * 0.05;
    bobY = Math.sin(opts.timeSec * 3.5) * 3;
  }

  ctx.translate(0, bobY);
  if (opts.action === 'ko') {
    ctx.translate(-12, -24);
  }
  ctx.rotate(bodyTilt);

  // Standing Rule R2: Hilarious chubby pear-bellied proportions preserved across all 50 skins!
  const isChubby = spec.build === 'chubby';
  const isMuscular = spec.build === 'muscular';
  const isGrandpa = opts.specialForm === 'grandpa';
  const isYoga = opts.specialForm === 'yoga';
  const torsoW = isChubby ? 64 : isMuscular ? 58 : 52;
  const torsoH = isChubby ? 52 : 50;
  const hipY = -44;

  // Skin tail props behind body (Cheetah, Skunk, Dino)
  if (skin.propVariant === 'cheetah_tail' || skin.propVariant === 'skunk_perfume' || skin.propVariant === 'dino_ridge') {
    ctx.save();
    const wag = Math.sin(opts.timeSec * 8) * 10;
    ctx.strokeStyle = skin.propVariant === 'skunk_perfume' ? '#18181B' : skin.primaryColor;
    ctx.lineWidth = skin.propVariant === 'skunk_perfume' ? 9 : 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-20, hipY - 4);
    ctx.quadraticCurveTo(-48, hipY - 20 + wag, -44, hipY - 42 + wag);
    ctx.stroke();
    if (skin.propVariant === 'skunk_perfume') {
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Angel wings for Cupid O Chán
  if (skin.propVariant === 'cupid_bow') {
    ctx.save();
    const flap = Math.sin(opts.timeSec * 11) * 0.14;
    ctx.rotate(flap);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, hipY - torsoH + 14);
    ctx.quadraticCurveTo(-50, hipY - torsoH - 12, -38, hipY - torsoH + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Legs & Shoes
  const stride =
    opts.action === 'walk'
      ? Math.sin(opts.walkCycle * 1.4) * 18
      : opts.specialForm === 'sprint'
        ? Math.sin(opts.timeSec * 28) * 24
        : opts.action === 'jump'
          ? 11
          : 4;

  const drawLeg = (offsetX: number, swingX: number, liftY: number) => {
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = isChubby ? 13 : isMuscular ? 12 : 10.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(offsetX, hipY);
    ctx.lineTo(offsetX + swingX, -10 - liftY);
    ctx.stroke();

    const footX = offsetX + swingX;
    const footY = -6 - liftY;
    if (fighterId === 'chanh_tho') {
      ctx.fillStyle = skin.id === 'default' ? '#FFFFFF' : skin.secondaryColor;
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, footX - 10, footY - 8, 28, 13, 6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2;
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.moveTo(footX - 1 + s * 4.5, footY - 6);
        ctx.lineTo(footX + 3 + s * 4.5, footY + 2);
        ctx.stroke();
      }
      ctx.fillStyle = skin.accentColor;
      ctx.fillRect(footX - 8, footY + 3, 24, 2.5);
    } else {
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, footX - 8, footY - 6, 21, 10, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = skin.secondaryColor;
      ctx.fillRect(footX - 7, footY + 2, 19, 2);
    }
  };

  if (isYoga) {
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, hipY);
    ctx.quadraticCurveTo(-28, hipY + 12, 10, hipY + 16);
    ctx.moveTo(8, hipY);
    ctx.quadraticCurveTo(28, hipY + 12, -10, hipY + 16);
    ctx.stroke();
  } else {
    const isHighKick = opts.action === 'attack' && opts.comboStep === 2;
    drawLeg(-7, -stride, opts.action === 'jump' ? 8 : Math.max(0, -stride * 0.25));
    if (isHighKick) {
      const kickSwing = isWindup ? -0.25 : Math.sin(Math.max(0, p) * Math.PI);
      const kx = 10 + kickSwing * 46;
      const ky = -16 - kickSwing * 68;
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = isChubby ? 13 : isMuscular ? 12 : 10.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(7, hipY);
      ctx.lineTo(kx, ky);
      ctx.stroke();
      ctx.fillStyle = fighterId === 'chanh_tho' ? '#FFFFFF' : '#111827';
      ctx.strokeStyle = skin.inkColor;
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, kx - 8, ky - 8, 24, 12, 5);
      ctx.fill();
      ctx.stroke();
      if (kickSwing > 0.15) {
        drawAttackSmear(ctx, 8, hipY - 10, 58, -1.18, 0.26, skin, 0.85 * kickSwing);
      }
    } else {
      drawLeg(7, stride, opts.action === 'jump' ? 4 : Math.max(0, stride * 0.25));
    }
  }

  // 3-hit Normal Attack distinction:
  // comboStep === 0 -> Left Arm punch; comboStep === 1 -> Right Arm punch; comboStep === 2 -> High Kick
  const isLeftPunch = opts.action === 'attack' && (opts.comboStep ?? 0) === 0;
  const isRightPunch = (opts.action === 'attack' && opts.comboStep === 1) || opts.action === 'skill1';
  const leftPunchReach = isLeftPunch
    ? isWindup
      ? -12
      : Math.sin(Math.max(0, p) * Math.PI) * 46
    : 0;
  const punchReach = isRightPunch
    ? isWindup
      ? -12
      : Math.sin(Math.max(0, p) * Math.PI) * 44
    : 0;

  // Back Arm
  ctx.save();
  ctx.translate(-torsoW * 0.36, hipY - torsoH + 10);
  ctx.fillStyle = skin.primaryColor;
  ctx.strokeStyle = skin.inkColor;
  ctx.lineWidth = 2.2;
  drawRoundedRect(ctx, -8, -4, 15, 16, 5);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = skinTone;
  ctx.lineWidth = isMuscular ? 14 : isChubby ? 11 : 8.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 8);
  if (opts.specialForm === 'flex') {
    ctx.lineTo(-18, 2);
    ctx.lineTo(-14, -18);
  } else if (isYoga) {
    ctx.lineTo(-22, 22);
  } else if (opts.specialForm === 'aerobics') {
    ctx.lineTo(-24, -16);
  } else if (skin.propVariant === 'kunai_scroll' && opts.action === 'walk') {
    ctx.lineTo(-28, 16);
  } else if (isLeftPunch) {
    ctx.lineTo(18 + leftPunchReach, 4);
  } else {
    ctx.lineTo(-10 - punchReach * 0.15, 24);
  }
  ctx.stroke();
  if (isLeftPunch && leftPunchReach > 10) {
    drawAttackSmear(ctx, 20 + leftPunchReach, 4, 13, -1.05, 1.05, skin, 0.9);
  }
  ctx.restore();

  // Torso (50-Skin Cel-Shaded!)
  ctx.save();
  ctx.translate(0, hipY + 3);
  drawTorsoWithSkin(ctx, torsoW, torsoH, isChubby, isMuscular, skin);
  ctx.restore();

  // Head & Neck
  const headY = hipY - torsoH - 18;
  ctx.fillStyle = skinTone;
  ctx.fillRect(-5, headY + 12, 10, 9);

  const hairCol = isGrandpa && skin.id === 'default' ? '#E5E7EB' : skin.hairColorOverride ?? spec.hairColor;

  if (spec.hairStyle === 'ponytail') {
    ctx.fillStyle = hairCol;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, headY - 4);
    ctx.quadraticCurveTo(-34, headY - 2 + Math.sin(opts.timeSec * 8) * 4, -28, headY + 22);
    ctx.quadraticCurveTo(-18, headY + 12, -12, headY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Plump comic round head + cel highlight + chubby cheek puff
  ctx.fillStyle = skinTone;
  ctx.strokeStyle = skin.inkColor;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, headY, isChubby ? 25 : 22.5, 21.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Head rim highlight & chubby cheek
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(-6, headY - 9, 10, 5, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skinTone;
  ctx.beginPath();
  ctx.arc(14, headY + 4, 8, 0, Math.PI * 2);
  ctx.fill();

  // Panda eye patches if panda_bamboo
  if (skin.propVariant === 'panda_bamboo') {
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.ellipse(4, headY - 1, 5.5, 6.2, -0.2, 0, Math.PI * 2);
    ctx.ellipse(13.5, headY - 1, 5.5, 6.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hair (unless bald monk skin)
  if (skin.propVariant !== 'monk_beads') {
    ctx.save();
    ctx.fillStyle = hairCol;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (spec.hairStyle === 'spiky' || spec.hairStyle === 'crest') {
      ctx.arc(0, headY - 4, isChubby ? 21 : 18.8, Math.PI * 0.96, Math.PI * 1.98);
      ctx.lineTo(20, headY - 12);
      ctx.lineTo(13, headY - 26);
      ctx.lineTo(5, headY - 19);
      ctx.lineTo(-2, headY - 31);
      ctx.lineTo(-10, headY - 19);
      ctx.lineTo(-17, headY - 25);
      ctx.lineTo(-21, headY - 9);
    } else if (spec.hairStyle === 'runner') {
      ctx.arc(0, headY - 4, 18.8, Math.PI * 1.0, Math.PI * 2.0);
      ctx.lineTo(20, headY - 14);
      ctx.lineTo(6, headY - 26);
      ctx.lineTo(-14, headY - 22);
      ctx.lineTo(-22, headY - 10);
    } else if (spec.hairStyle === 'slick') {
      ctx.moveTo(-20, headY - 4);
      ctx.quadraticCurveTo(-18, headY - 26, 6, headY - 28);
      ctx.quadraticCurveTo(24, headY - 26, 20, headY - 8);
      ctx.lineTo(8, headY - 12);
      ctx.lineTo(-14, headY - 10);
    } else if (spec.hairStyle === 'curtain') {
      ctx.arc(0, headY - 4, 19.2, Math.PI * 0.92, Math.PI * 2.08);
      ctx.lineTo(16, headY - 5);
      ctx.quadraticCurveTo(8, headY - 14, 2, headY - 6);
      ctx.quadraticCurveTo(-6, headY - 14, -18, headY - 3);
    } else if (spec.hairStyle === 'fluffy') {
      ctx.arc(-8, headY - 12, 12, 0, Math.PI * 2);
      ctx.arc(4, headY - 16, 13, 0, Math.PI * 2);
      ctx.arc(14, headY - 10, 10, 0, Math.PI * 2);
    } else {
      ctx.arc(0, headY - 4, isChubby ? 21.5 : 19, Math.PI * 0.98, Math.PI * 2.02);
      ctx.lineTo(14, headY - 14);
      ctx.lineTo(-14, headY - 12);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, headY - 6, 12, Math.PI * 1.25, Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();
  } else {
    // Glowing golden monk forehead dot
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(11, headY - 11, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Skin headgear
  drawSkinHeadgear(ctx, headY, skin, opts.timeSec);

  if (fighterId === 'chi_nho' && skin.headgear === 'none') {
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.arc(-14, headY - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Công Chúa Bong Bóng tiara + flared tutu skirt
  if (isPrincess) {
    ctx.save();
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = '#BE185D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-15, headY - 19);
    ctx.lineTo(-17, headY - 34);
    ctx.lineTo(-7, headY - 26);
    ctx.lineTo(0, headY - 39);
    ctx.lineTo(7, headY - 26);
    ctx.lineTo(17, headY - 34);
    ctx.lineTo(15, headY - 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EC4899';
    ctx.beginPath();
    ctx.arc(0, headY - 25, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(244, 114, 182, 0.92)';
    ctx.strokeStyle = '#FCE7F3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, hipY - 12);
    ctx.lineTo(-40, hipY + 14);
    ctx.quadraticCurveTo(-20, hipY + 24, 0, hipY + 16);
    ctx.quadraticCurveTo(20, hipY + 24, 40, hipY + 14);
    ctx.lineTo(24, hipY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 7 Expressive Facial States
  const isBlinking = opts.action === 'idle' && Math.sin(opts.timeSec * 1.9 + (spec.heightCm % 7)) > 0.96;
  if (opts.action === 'ko') {
    // KO: X-eyes + 3 orbiting golden stars
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    [3.5, 13].forEach((ex) => {
      ctx.beginPath();
      ctx.moveTo(ex - 3.5, headY - 3.5);
      ctx.lineTo(ex + 3.5, headY + 3.5);
      ctx.moveTo(ex + 3.5, headY - 3.5);
      ctx.lineTo(ex - 3.5, headY + 3.5);
      ctx.stroke();
    });
    for (let s = 0; s < 3; s++) {
      const sa = opts.timeSec * 6 + (s * Math.PI * 2) / 3;
      drawVectorStar(ctx, Math.cos(sa) * 20, headY - 28 + Math.sin(sa) * 5, 5, 2.2, 5, '#FDE047', '#0F172A');
    }
  } else if (opts.hypnotized || opts.confuse) {
    // Hypnotized / Confused: spinning spiral eyes
    ctx.strokeStyle = '#9333EA';
    ctx.lineWidth = 2;
    [4, 13.5].forEach((ex) => {
      const spin = opts.timeSec * 12;
      ctx.beginPath();
      ctx.arc(ex, headY - 1, 3.8, spin, spin + Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, headY - 1, 1.8, -spin, -spin + Math.PI * 1.3);
      ctx.stroke();
    });
  } else if (opts.action === 'hurt') {
    // Hurt: hilarious Bug-Eyes + sweat drop!
    [4, 13.5].forEach((ex) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, headY - 1, 5.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex + 0.5, headY - 1, 1.4, 0, Math.PI * 2);
      ctx.fill();
    });
    // Flying sweat drop
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(-10, headY - 12, 2.5, 4.5, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (opts.action === 'block') {
    // Block: squinted >_< eyes
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(1, headY - 3);
    ctx.lineTo(6, headY - 1);
    ctx.lineTo(1, headY + 1);
    ctx.moveTo(16, headY - 3);
    ctx.lineTo(11, headY - 1);
    ctx.lineTo(16, headY + 1);
    ctx.stroke();
  } else if (opts.action === 'victory') {
    // Victory: front eye winks, back eye sparkles
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(4, headY - 1, 3.4, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(4.7, headY - 1, 2.2, 0, Math.PI * 2);
    ctx.fill();
    drawVectorStar(ctx, 5.4, headY - 2.3, 2.2, 0.9, 4, '#FFFFFF');
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(13.5, headY, 3.4, Math.PI + 0.2, -0.2);
    ctx.stroke();
  } else if (isYoga || isBlinking) {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(4, headY - 1, 3.2, 0.1, Math.PI - 0.1);
    ctx.arc(13.5, headY - 1, 3.2, 0.1, Math.PI - 0.1);
    ctx.stroke();
  } else {
    [4, 13.5].forEach((ex) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex, headY - 1, 3.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex + 0.7, headY - 1, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + 1.3, headY - 2.1, 0.9, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.strokeStyle = isGrandpa ? '#CBD5E1' : '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (opts.action === 'attack' || opts.action === 'skill1' || opts.action === 'ult') {
      ctx.moveTo(0.5, headY - 7.5);
      ctx.lineTo(7, headY - 5);
      ctx.moveTo(17, headY - 7.5);
      ctx.lineTo(10.5, headY - 5);
    } else {
      ctx.moveTo(1, headY - 6.2);
      ctx.lineTo(7, headY - 6.2);
      ctx.moveTo(10.5, headY - 6.2);
      ctx.lineTo(16.5, headY - 6.2);
    }
    ctx.stroke();
  }

  // Cheek blush for Chí Nho & O Chán
  if (fighterId === 'chi_nho' || fighterId === 'o_chan') {
    ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-1, headY + 4, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.ellipse(16, headY + 4, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glasses (skip if wearing opaque visor/helmet)
  if ((spec.hasGlasses || isGrandpa) && skin.headgear !== 'visor' && skin.headgear !== 'helmet') {
    ctx.strokeStyle = isGrandpa ? '#92400E' : '#0F172A';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.9;
    if (fighterId === 'o_chan' || isGrandpa) {
      ctx.beginPath();
      ctx.arc(4, headY - 1, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(13.5, headY - 1, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeRect(-0.5, headY - 5, 8.5, 7);
      ctx.strokeRect(9.5, headY - 5, 8.5, 7);
    }
    ctx.beginPath();
    ctx.moveTo(8, headY - 1);
    ctx.lineTo(9.5, headY - 1);
    ctx.stroke();
  }

  // Standing Rule R2: HUGE Glossy Pouting Cartoon Lips ("MÔI CHỀ CHỀ") across all 50 skins!
  const lipPuff =
    opts.action === 'attack' || opts.action === 'skill1' || opts.action === 'ult'
      ? 1.38
      : opts.action === 'hurt' || opts.action === 'ko'
        ? 1.25
        : opts.action === 'block'
          ? 0.9
          : 1.0 + Math.sin(opts.timeSec * 4.2) * 0.06;
  const lipX = 16;
  const lipY = headY + 10;
  ctx.save();
  ctx.translate(lipX, lipY);
  ctx.scale(lipPuff, lipPuff);
  if (opts.action === 'hurt' || opts.action === 'ko') {
    ctx.rotate(0.28);
  } else if (opts.hypnotized) {
    ctx.rotate(-0.18);
  }

  ctx.fillStyle = skin.lipColor;
  ctx.strokeStyle = '#4C0519';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(2, 4.5, 11.5, 6.2, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.ellipse(1.5, -1.8, 10.2, 4.6, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (opts.action === 'attack' || opts.action === 'skill1' || opts.action === 'ult') {
    ctx.fillStyle = '#4C0519';
    ctx.beginPath();
    ctx.ellipse(2, 1, 6.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (opts.action === 'ko') {
    // Dangling pink comic tongue
    ctx.fillStyle = '#F472B6';
    ctx.strokeStyle = '#831843';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(5, 6, 4, 6.5, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#4C0519';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-7, 1);
    ctx.quadraticCurveTo(2, 2.8, 11, 0.5);
    ctx.stroke();
  }

  // Shiny white cartoon lip-gloss highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(3.5, 5.2, 4.2, 1.5, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Bamboo shoot in mouth for Panda Lầy
  if (skin.propVariant === 'panda_bamboo') {
    ctx.save();
    ctx.strokeStyle = '#16A34A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(22, headY + 12);
    ctx.lineTo(36, headY + 4);
    ctx.stroke();
    ctx.restore();
  }

  // Grandpa White Beard for Đạt Mít
  if (isGrandpa || skin.propVariant === 'taichi_sling' || skin.propVariant === 'wizard_staff') {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2, headY + 13);
    ctx.quadraticCurveTo(10, headY + 34, 21, headY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Front Arm + Skin Held Prop
  ctx.save();
  ctx.translate(torsoW * 0.3, hipY - torsoH + 10);
  ctx.fillStyle = skin.primaryColor;
  ctx.strokeStyle = skin.inkColor;
  ctx.lineWidth = 2.2;
  drawRoundedRect(ctx, -6, -4, 16, 16, 5);
  ctx.fill();
  ctx.stroke();

  const handX =
    opts.specialForm === 'flex'
      ? 24
      : isYoga
        ? 22
        : opts.action === 'block'
          ? 16
          : opts.specialForm === 'aerobics'
            ? 24
            : skin.propVariant === 'kunai_scroll' && opts.action === 'walk'
              ? -24
              : 14 + punchReach;
  const handY =
    opts.specialForm === 'flex'
      ? -18
      : isYoga
        ? 20
        : opts.action === 'block'
          ? -4
          : opts.specialForm === 'aerobics'
            ? -18
            : skin.propVariant === 'kunai_scroll' && opts.action === 'walk'
              ? 18
              : 12 - punchReach * 0.25;

  if (isMuscular) {
    ctx.fillStyle = skinTone;
    ctx.strokeStyle = skin.inkColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(handX * 0.45, handY * 0.45 - 3, 12, 9, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.strokeStyle = skinTone;
  ctx.lineWidth = isMuscular ? 14 : isChubby ? 11.5 : 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(2, 8);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  // Windup telegraph star glint or right-punch motion smear
  if (isWindup && (isRightPunch || isLeftPunch)) {
    drawVectorStar(ctx, handX + 4, handY, 9, 3, 4, '#FFFFFF', skin.accentColor);
  } else if (isRightPunch && strikeIntensity > 0.12) {
    drawAttackSmear(ctx, handX + 4, handY, 18, -1.1, 1.1, skin, 0.9 * strikeIntensity);
  }

  drawSkinHeldProp(ctx, fighterId, skin, handX, handY, {
    action: opts.action,
    specialForm: opts.specialForm,
    timeSec: opts.timeSec,
  });

  ctx.restore();

  // Hypnotized spinning halo above head (pure vector spiral!)
  if (opts.hypnotized) {
    ctx.save();
    ctx.strokeStyle = '#A855F7';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, headY - 30, 14, opts.timeSec * 8, opts.timeSec * 8 + Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, headY - 30, 9, -opts.timeSec * 10, -opts.timeSec * 10 + Math.PI * 1.3);
    ctx.stroke();
    ctx.restore();
  }

  // Confuse swirling stars above head
  if (opts.confuse) {
    const ox = Math.cos(opts.timeSec * 8) * 16;
    drawVectorStar(ctx, ox - 10, headY - 30, 5.5, 2.2, 5, '#C084FC', '#0F172A');
    drawVectorStar(ctx, ox + 10, headY - 30, 5.5, 2.2, 5, '#FDE047', '#0F172A');
  }

  // Slow stink ring (pre-allocated dash constant)
  if (opts.slow) {
    ctx.save();
    ctx.strokeStyle = '#A3E635';
    ctx.lineWidth = 2.5;
    ctx.setLineDash(DASH_SLOW);
    ctx.beginPath();
    ctx.arc(0, headY - 22, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash(DASH_NONE);
    ctx.restore();
  }

  // Hit Flash
  if (opts.hitFlash) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, -68, 42, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileState,
  timeSec: number,
  ownerSkin?: SkinDef
): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  const dir = p.vx >= 0 ? 1 : -1;
  const colPrimary = ownerSkin && ownerSkin.id !== 'default' ? ownerSkin.accentColor : p.color;
  const colSecondary =
    ownerSkin && ownerSkin.id !== 'default'
      ? ownerSkin.secondaryColor
      : (p.secondaryColor ?? '#FFFFFF');

  switch (p.kind) {
    case 'fart_cloud':
    case 'fart_tsunami': {
      // Multi-lobed bubbling toxic smog with orbiting cartoon houseflies & skull-puff core (ZERO text box!)
      const pulse = 1 + Math.sin(timeSec * 8 + p.id) * 0.08;
      ctx.scale(pulse, pulse);
      ctx.globalAlpha = Math.min(0.88, Math.max(0.28, p.ttl / 1.2));
      ctx.fillStyle = colPrimary;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6 + timeSec * 1.6;
        ctx.beginPath();
        ctx.arc(
          Math.cos(a) * p.radius * 0.42,
          Math.sin(a) * p.radius * 0.3,
          p.radius * 0.54,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.fillStyle = colSecondary;
      ctx.beginPath();
      ctx.arc(0, -4, p.radius * 0.44, 0, Math.PI * 2);
      ctx.fill();
      // Comic skull negative-space eyes inside cloud
      ctx.fillStyle = '#14532D';
      ctx.beginPath();
      ctx.arc(-p.radius * 0.14, -p.radius * 0.08, p.radius * 0.1, 0, Math.PI * 2);
      ctx.arc(p.radius * 0.14, -p.radius * 0.08, p.radius * 0.1, 0, Math.PI * 2);
      ctx.fill();
      // Wavy stink lines + buzzing cartoon flies
      ctx.strokeStyle = '#365314';
      ctx.lineWidth = 2.5;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 18, -p.radius * 0.55);
        ctx.quadraticCurveTo(i * 18 + 8, -p.radius * 0.85, i * 18 - 4, -p.radius * 1.15);
        ctx.stroke();
      }
      for (let f = 0; f < 3; f++) {
        const fa = timeSec * 6 + f * 2.1;
        const fx = Math.cos(fa) * p.radius * 0.78;
        const fy = Math.sin(fa * 1.5) * p.radius * 0.58;
        ctx.fillStyle = '#090D16';
        ctx.beginPath();
        ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(fx - 2, fy - 3, 2, 0, Math.PI * 2);
        ctx.arc(fx + 2, fy - 3, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'scissor_wave':
    case 'mega_scissor': {
      // Rotating twin razor scissor blades
      ctx.scale(dir, 1);
      const snip = Math.abs(Math.sin(timeSec * 22 + p.id)) * 0.35 + 0.15;
      const len = p.radius * (p.kind === 'mega_scissor' ? 1.1 : 0.95);
      // Sweeping slash halo
      ctx.strokeStyle = colPrimary;
      ctx.lineWidth = p.kind === 'mega_scissor' ? 12 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, len * 0.85, -0.95, 0.95);
      ctx.stroke();
      // Top & bottom gleaming blades
      [-snip, snip].forEach((ang) => {
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-len * 0.4, -4);
        ctx.lineTo(len * 0.95, 0);
        ctx.lineTo(-len * 0.4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
      // Red/accent pivot ring
      ctx.fillStyle = colPrimary;
      ctx.beginPath();
      ctx.arc(-len * 0.3, 0, p.kind === 'mega_scissor' ? 9 : 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'wind_gust': {
      ctx.scale(dir, 1);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(0, i * 12, p.radius * 0.8, -0.8, 0.8);
        ctx.stroke();
      }
      ctx.strokeStyle = colPrimary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-p.radius, 0);
      ctx.lineTo(p.radius * 0.85, 0);
      ctx.stroke();
      break;
    }
    case 'music_note': {
      drawVectorMusicNote(ctx, 0, 0, 22, colPrimary, '#0F172A');
      break;
    }
    case 'cow_charge': {
      // Galloping spotted dairy cow / golden bull / water buffalo / raging bull per Bố Khang skin! (ZERO text box!)
      ctx.scale(dir, 1);
      const pv = ownerSkin?.propVariant ?? 'default';
      const gallop = Math.sin(timeSec * 22 + p.id) * 6;
      const bob = Math.abs(Math.cos(timeSec * 22 + p.id)) * -6;
      ctx.translate(0, bob);

      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22, 14);
      ctx.lineTo(-28 - gallop, 36);
      ctx.moveTo(-6, 14);
      ctx.lineTo(-8 + gallop, 36);
      ctx.moveTo(14, 14);
      ctx.lineTo(18 - gallop, 36);
      ctx.moveTo(26, 14);
      ctx.lineTo(32 + gallop, 36);
      ctx.stroke();

      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-36, -6);
      ctx.quadraticCurveTo(-52, -18 + gallop, -50, 6);
      ctx.stroke();

      const bodyColor =
        pv === 'gold_bullion'
          ? '#FACC15'
          : pv === 'bamboo_buffalo'
            ? '#44403C'
            : pv === 'matador_cape'
              ? '#18181B'
              : '#FFFFFF';
      ctx.fillStyle = bodyColor;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, -38, -22, 74, 42, 18);
      ctx.fill();
      ctx.stroke();

      if (pv === 'default' || pv === 'cowboy_lasso') {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.ellipse(-16, -6, 13, 9, 0.3, 0, Math.PI * 2);
        ctx.ellipse(8, 2, 11, 8, -0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (pv === 'cowboy_lasso') {
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.moveTo(18, -4);
        ctx.lineTo(32, -4);
        ctx.lineTo(25, 14);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = bodyColor;
      drawRoundedRect(ctx, 22, -30, 32, 30, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = pv === 'bamboo_buffalo' ? '#78716C' : '#FDA4AF';
      drawRoundedRect(ctx, 36, -15, 22, 16, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#881337';
      ctx.beginPath();
      ctx.arc(44, -8, 2.2, 0, Math.PI * 2);
      ctx.arc(52, -8, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Steam puffs from nostrils!
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(60 + Math.sin(timeSec * 18) * 3, -12, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pv === 'matador_cape' ? '#EF4444' : '#0F172A';
      ctx.beginPath();
      ctx.arc(38, -22, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pv === 'gold_bullion' ? '#FFFFFF' : '#FDE047';
      ctx.beginPath();
      ctx.moveTo(28, -28);
      ctx.lineTo(pv === 'bamboo_buffalo' ? 14 : 24, -44);
      ctx.lineTo(35, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(28, 12, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'lottery_ticket': {
      // Illustrated spinning fan of lucky tickets with 4-leaf clover / gold star emblem (ZERO text!)
      ctx.rotate(timeSec * 14 * dir + p.id);
      ctx.fillStyle = colPrimary;
      ctx.strokeStyle = colSecondary;
      ctx.lineWidth = 2.6;
      drawRoundedRect(ctx, -26, -15, 52, 30, 5);
      ctx.fill();
      ctx.stroke();
      // Perforated stripe header
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(-24, -13, 48, 7);
      // Graphic barcode dots & lucky star emblem (zero text!)
      ctx.fillStyle = '#991B1B';
      for (let bx = -18; bx <= 14; bx += 6) {
        ctx.fillRect(bx, 6, 3.5, 5);
      }
      drawVectorStar(ctx, 0, -1, 7.5, 3.5, 5, '#FEF08A', '#B91C1C');
      break;
    }
    case 'hypno_spiral':
    case 'hypno_pendulum': {
      const r = p.radius * 0.85;
      const rot = timeSec * (p.kind === 'hypno_pendulum' ? 7 : 10);
      ctx.rotate(rot);
      ctx.strokeStyle = colPrimary;
      ctx.lineWidth = p.kind === 'hypno_pendulum' ? 7 : 5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.35 + i * 0.28), i * 1.1, i * 1.1 + Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.strokeStyle = colSecondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, -rot * 1.4, -rot * 1.4 + Math.PI * 1.3);
      ctx.stroke();
      break;
    }
    case 'mic_feedback':
    case 'sonic_beam': {
      ctx.scale(dir, 1);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 1 ? '#FFFFFF' : colPrimary;
        ctx.lineWidth = p.kind === 'sonic_beam' ? 7 : 4;
        ctx.beginPath();
        ctx.arc(-18 + i * 16, 0, p.radius * (0.65 + i * 0.2), -0.95, 0.95);
        ctx.stroke();
      }
      break;
    }
    case 'boss_question': {
      // Sleek cartoon passenger airplane / boarding-pass jet with contrails & guard-break ring! (ZERO text box!)
      ctx.scale(dir, 1);
      // Guard-break pulsing shock ring
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(24, 0, 22 + Math.sin(timeSec * 20) * 4, -1.1, 1.1);
      ctx.stroke();

      // Twin white jet contrails
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-64, -10);
      ctx.lineTo(-16, -6);
      ctx.moveTo(-64, 10);
      ctx.lineTo(-16, 6);
      ctx.stroke();

      // Swept aircraft wings
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-26, -28);
      ctx.lineTo(-8, -28);
      ctx.lineTo(14, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, 4);
      ctx.lineTo(-26, 28);
      ctx.lineTo(-8, 28);
      ctx.lineTo(14, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sleek fuselage
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.ellipse(4, 0, 38, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tail fin
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(-26, -8);
      ctx.lineTo(-40, -24);
      ctx.lineTo(-22, -24);
      ctx.lineTo(-14, -9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cockpit windshield + cabin windows
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.ellipse(26, -3, 8, 4.5, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      for (let wx = -12; wx <= 12; wx += 8) {
        ctx.beginPath();
        ctx.arc(wx, -1, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'bubble_orb': {
      const r = p.radius * (0.94 + Math.sin(timeSec * 12 + p.id) * 0.08);
      ctx.fillStyle = p.color === '#67E8F9' ? 'rgba(103, 232, 249, 0.34)' : 'rgba(244, 114, 182, 0.36)';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, Math.PI * 1.12, Math.PI * 1.56);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-r * 0.34, -r * 0.34, Math.max(2.5, r * 0.12), 0, Math.PI * 2);
      ctx.fill();
      // Tiny twinkling star inside the soap bubble!
      drawVectorStar(ctx, r * 0.15, r * 0.1, r * 0.28, r * 0.12, 4, '#FFFFFF');
      break;
    }
    case 'lie_bubble':
    case 'lie_tornado': {
      // Spinning leather office briefcase + ringing alarm clock + splashing coffee mug! (ZERO text box!)
      ctx.rotate(Math.sin(timeSec * 14 + p.id) * 0.25);
      // Swirling purple/cyan stress ring
      ctx.strokeStyle = colPrimary;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.95, timeSec * 8, timeSec * 8 + Math.PI * 1.45);
      ctx.stroke();

      // Leather office briefcase
      ctx.fillStyle = '#78350F';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.6;
      drawRoundedRect(ctx, -26, -12, 36, 26, 5);
      ctx.fill();
      ctx.stroke();
      // Handle & gold clasps
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-8, -12, 6, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-17, -2, 5, 5);
      ctx.fillRect(-3, -2, 5, 5);

      // Ringing cartoon alarm clock riding beside briefcase
      const ringJiggle = Math.sin(timeSec * 42) * 2.5;
      ctx.save();
      ctx.translate(16 + ringJiggle, -8);
      ctx.fillStyle = '#EF4444';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-9, -11, 5, 0, Math.PI * 2);
      ctx.arc(9, -11, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#0F172A';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -7);
      ctx.moveTo(0, 0);
      ctx.lineTo(6, 2);
      ctx.stroke();
      ctx.restore();

      // Splashing coffee cup droplets
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, 8, 8, 13, 14, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.arc(14, 6, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'word_bomb': {
      // Grinning cartoon cherry-bomb / firework with sizzling spark fuse & flame wake! (ZERO text box!)
      const r = p.radius * 0.6;
      // Flame wake tail
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.ellipse(-dir * r * 0.9, 2, r * 0.7, r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bomb sphere
      ctx.fillStyle = '#18181B';
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 4, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glossy highlight & mischievous cartoon eyes
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(-r * 0.35, -r * 0.15, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(dir * r * 0.25, 2, 3.2, 0, Math.PI * 2);
      ctx.arc(-dir * r * 0.1, 2, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Curved sizzling fuse + starburst spark
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 4 - r);
      ctx.quadraticCurveTo(8, -r - 8, 12, -r - 4);
      ctx.stroke();
      drawVectorStar(ctx, 13, -r - 4, 8 + Math.sin(timeSec * 32) * 2.5, 3, 5, '#FEF08A', '#EA580C');
      break;
    }
    case 'word_mine': {
      // Mechanical spike proximity mine with pulsing red LED radar ring! (ZERO text box!)
      const pulse = (timeSec * 2.2 + p.id * 0.3) % 1;
      ctx.strokeStyle = `rgba(239, 68, 68, ${1 - pulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 8, p.radius * (0.55 + pulse * 0.6), 12 + pulse * 8, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Spikes
      ctx.fillStyle = '#94A3B8';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        const sx = i * 10;
        ctx.beginPath();
        ctx.moveTo(sx - 4, 2);
        ctx.lineTo(sx, -14 + Math.abs(i) * 3);
        ctx.lineTo(sx + 4, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Dome casing
      ctx.fillStyle = '#18181B';
      ctx.beginPath();
      ctx.arc(0, 8, 22, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Blinking LED
      const blink = Math.sin(timeSec * 18) > 0;
      ctx.fillStyle = blink ? '#EF4444' : '#7F1D1D';
      ctx.beginPath();
      ctx.arc(0, -1, 5.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'milk_bottle': {
      ctx.rotate(timeSec * 12 * dir);
      const pv = ownerSkin?.propVariant ?? 'default';
      if (pv === 'beach_umbrella') {
        // Fresh coconut with straw!
        ctx.fillStyle = '#16A34A';
        ctx.strokeStyle = '#052E16';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#F43F5E';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(2, -10);
        ctx.lineTo(10, -22);
        ctx.stroke();
      } else {
        ctx.fillStyle = pv === 'wizard_staff' ? '#A855F7' : '#FFFFFF';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.2;
        drawRoundedRect(ctx, -9, -14, 18, 28, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pv === 'candy_cane_sleigh' ? '#DC2626' : '#38BDF8';
        ctx.fillRect(-9, -15, 18, 6);
        ctx.fillStyle = '#FBBF24';
        ctx.beginPath();
        ctx.arc(0, -18, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'stroller': {
      ctx.scale(dir, 1);
      const pv = ownerSkin?.propVariant ?? 'default';
      ctx.fillStyle = pv === 'candy_cane_sleigh' ? '#DC2626' : colSecondary;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.6;
      drawRoundedRect(ctx, -34, -22, 62, 30, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = colPrimary;
      ctx.beginPath();
      ctx.arc(-10, -20, 22, Math.PI, Math.PI * 1.95);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FAD3B2';
      ctx.beginPath();
      ctx.arc(10, -24, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(14, -25, 2, 0, Math.PI * 2);
      ctx.fill();
      if (pv === 'candy_cane_sleigh') {
        // Sleigh runners
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-36, 16);
        ctx.lineTo(36, 16);
        ctx.quadraticCurveTo(46, 16, 44, 4);
        ctx.stroke();
      } else {
        [-20, 18].forEach((wx) => {
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.arc(wx, 14, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.arc(wx, 14, 4, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      break;
    }
    case 'fangirl_rush': {
      ctx.scale(dir, 1);
      const pv = ownerSkin?.propVariant ?? 'default';
      const runBob = Math.abs(Math.sin(timeSec * 18 + p.id)) * -6;
      ctx.translate(0, runBob);
      ctx.fillStyle = '#3B1E1E';
      ctx.beginPath();
      ctx.ellipse(-8, -16, 15, 24, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pv === 'mafia_rose' ? '#18181B' : colPrimary;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(18, 22);
      ctx.lineTo(-18, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE2CC';
      ctx.beginPath();
      ctx.arc(3, -24, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (pv === 'mafia_rose') {
        ctx.fillStyle = '#090D16';
        ctx.fillRect(3, -28, 11, 5);
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(8, -25, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.arc(6, -20, 3, 0, Math.PI * 2);
      ctx.fill();
      if (pv === 'kpop_lightstick') {
        drawVectorStar(ctx, 18, -28, 8, 3.5, 4, '#FDE047', '#EC4899');
      } else {
        drawVectorHeart(ctx, 19, -34, 8, '#EC4899', '#FFFFFF', 1.4);
      }
      break;
    }
    case 'heart_orb': {
      // Glossy vector Bezier crystal heart with mini fluttering angel wings! (ZERO text glyph!)
      const flap = Math.sin(timeSec * 16 + p.id) * 0.25;
      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(flap);
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = colPrimary;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(10, -2);
        ctx.quadraticCurveTo(28, -16, 26, 2);
        ctx.quadraticCurveTo(20, 10, 10, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
      drawVectorHeart(ctx, 0, 0, p.radius * 0.78, colPrimary, '#FFFFFF', 2.4);
      break;
    }
    case 'disco_wave': {
      // Spinning neon vinyl record + multi-ring laser equalizer shockwave! (ZERO text inside!)
      ctx.rotate(timeSec * 10 * dir);
      const r = p.radius * 0.8;
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = colPrimary;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = colSecondary;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 1.4);
      ctx.stroke();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, Math.PI * 0.5, Math.PI * 1.9);
      ctx.stroke();
      ctx.fillStyle = colSecondary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'tire_shockwave': {
      ctx.rotate(timeSec * 14 * dir);
      ctx.strokeStyle = colPrimary;
      ctx.fillStyle = colSecondary;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.76, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * p.radius * 0.2, Math.sin(a) * p.radius * 0.2);
        ctx.lineTo(Math.cos(a) * p.radius * 0.65, Math.sin(a) * p.radius * 0.65);
        ctx.stroke();
      }
      break;
    }
  }

  // Clean crisp owner badge above projectile
  const pTeam = p.ownerTeam ?? (p.ownerSlot % 2 === 0 ? 0 : 1);
  const teamColor = pTeam === 0 ? '#38BDF8' : '#FB7185';
  ctx.save();
  ctx.fillStyle = teamColor;
  drawRoundedRect(ctx, -13, -p.radius - 20, 26, 14, 5);
  ctx.fill();
  ctx.strokeStyle = '#071117';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#071117';
  ctx.font = '900 9.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`P${p.ownerSlot + 1}`, 0, -p.radius - 13);
  ctx.restore();

  ctx.restore();
}

let smoothCamX: number | null = null;
let smoothCamScale: number | null = null;
let lastRenderTimeSec = 0;

function drawUltCutIn(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: MatchState,
  timeSec: number
): void {
  const timer = state.ultIntroTimer ?? 0;
  const max = Math.max(0.01, state.ultIntroMax ?? 0.72);
  const slot = state.ultIntroSlot ?? 0;
  const caster = state.fighters.find((f) => f.slot === slot) ?? state.fighters[slot] ?? state.fighters[0];
  if (!caster) return;

  const spec = getFighterSpec(caster.fighterId);
  const skin = getSkinDef(caster.fighterId, caster.skinId);
  const progress = 1 - timer / max;
  const slideIn =
    progress < 0.2
      ? Math.sin((progress / 0.2) * Math.PI * 0.5)
      : progress > 0.85
        ? (1 - progress) / 0.15
        : 1;
  const bandH = Math.min(220, height * 0.36) * Math.max(0.08, slideIn);
  const bandY = height * 0.44;
  const facing = (caster.team ?? (slot % 2)) === 0 ? 1 : -1;

  ctx.save();
  ctx.fillStyle = `rgba(6, 10, 20, ${0.72 * slideIn})`;
  ctx.fillRect(0, 0, width, height);

  ctx.translate(width * 0.5, bandY);
  ctx.rotate(-0.075 * facing);

  ctx.fillStyle = skin.id === 'default' ? '#FDE047' : skin.secondaryColor;
  ctx.fillRect(-width * 0.75, -bandH * 0.5 - 8, width * 1.5, bandH + 16);

  ctx.save();
  ctx.beginPath();
  ctx.rect(-width * 0.75, -bandH * 0.5, width * 1.5, bandH);
  ctx.clip();

  const grad = ctx.createLinearGradient(-width * 0.5, 0, width * 0.5, 0);
  grad.addColorStop(0, '#090D16');
  grad.addColorStop(0.5, skin.accentColor);
  grad.addColorStop(1, '#090D16');
  ctx.fillStyle = grad;
  ctx.fillRect(-width * 0.75, -bandH * 0.5, width * 1.5, bandH);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  for (let i = 0; i < 16; i++) {
    const ly = -bandH * 0.48 + (i / 16) * bandH * 0.96;
    const lx = ((i * 211 + timeSec * 1900 * facing) % (width * 1.4)) - width * 0.7;
    ctx.lineWidth = 2 + (i % 3) * 2;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + 180 * facing, ly);
    ctx.stroke();
  }

  const charX = -width * 0.24 * facing + (1 - slideIn) * -140 * facing;
  ctx.save();
  const portScale = Math.min(2.6, Math.max(1.5, bandH / 78));
  ctx.translate(charX, bandH * 0.85);
  ctx.scale(portScale, portScale);
  drawFighterBody(ctx, caster.fighterId, {
    skinId: caster.skinId,
    facing,
    action: 'ult',
    specialForm: caster.specialForm,
    walkCycle: 0,
    timeSec,
    hitFlash: false,
    armor: false,
    reflect: false,
    speedBuff: false,
    confuse: false,
    hypnotized: false,
    slow: false,
    squashX: 1.05,
    squashY: 0.96,
    actionProgress: 0.5,
  });
  ctx.restore();

  const textX = width * 0.1 * facing;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const pop = 1 + Math.max(0, 0.22 - progress) * 1.5;
  ctx.save();
  ctx.translate(textX, 0);
  ctx.scale(pop, pop);

  ctx.font = `800 italic ${Math.round(Math.min(28, bandH * 0.18))}px "Barlow Condensed", sans-serif`;
  ctx.fillStyle = '#FDE047';
  ctx.strokeStyle = '#071117';
  ctx.lineWidth = 5;
  const subTxt = `${spec.name.toUpperCase()} · TUYỆT KỸ!`;
  ctx.strokeText(subTxt, 0, -bandH * 0.22);
  ctx.fillText(subTxt, 0, -bandH * 0.22);

  ctx.font = `900 italic ${Math.round(Math.min(54, bandH * 0.34))}px "Barlow Condensed", sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 8;
  const mainTxt = spec.ultimate.name.toUpperCase();
  ctx.strokeText(mainTxt, 0, bandH * 0.1);
  ctx.fillText(mainTxt, 0, bandH * 0.1);
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

export function renderMatchFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: MatchState,
  particles: ParticlePool,
  timeSec: number,
  renderOpts?: {
    hideCallouts?: boolean;
    cameraBiasX?: number;
    stageTheme?: StageTheme;
    localSlot?: number | null;
    lowQuality?: boolean;
  }
): void {
  preloadStageAssets();

  const frameDt = Math.min(0.05, Math.max(0.001, timeSec - lastRenderTimeSec));
  lastRenderTimeSec = timeSec;

  let minX = Infinity;
  let maxX = -Infinity;
  let hasLiving = false;
  for (let i = 0; i < state.fighters.length; i++) {
    const f = state.fighters[i];
    if (f.action === 'ko') continue;
    hasLiving = true;
    if (f.x < minX) minX = f.x;
    if (f.x > maxX) maxX = f.x;
  }
  if (!hasLiving) {
    for (let i = 0; i < state.fighters.length; i++) {
      const x = state.fighters[i].x;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
  }
  if (!Number.isFinite(minX)) {
    minX = ARENA_WIDTH * 0.5;
    maxX = minX;
  }
  const midX = (minX + maxX) * 0.5;
  const separation = maxX - minX;

  const isPortrait = width < height;
  const isShortLandscape = !isPortrait && height < 540;
  const baseScale = Math.min(width / 1180, height / 640);
  const dynamicZoom = Math.max(0.75, Math.min(1.18, 1.24 - separation / 2200));
  const neededWidth = Math.max(isPortrait ? 560 : 760, separation + 280);
  const fitAllScale = width / neededWidth;
  const targetScale = isPortrait
    ? Math.max(0.22, Math.min(1.05, fitAllScale))
    : isShortLandscape
      ? Math.max(0.28, Math.min(1.08, Math.min(fitAllScale, height / 490)))
      : Math.max(0.32, Math.min(baseScale * dynamicZoom, fitAllScale));

  const halfViewWorld = (width / targetScale) * 0.5;
  const minCam = Math.min(midX, Math.max(0, halfViewWorld - 40));
  const maxCam = Math.max(midX, Math.min(ARENA_WIDTH, ARENA_WIDTH - halfViewWorld + 40));
  let targetCamX = Math.max(minCam, Math.min(maxCam, midX)) + (renderOpts?.cameraBiasX ?? 0);
  let zoomAdjustedScale = targetScale;

  if ((state.lastHitZoomTimer ?? 0) > 0) {
    const zP = Math.min(1, (state.lastHitZoomTimer ?? 0) / 0.9);
    const focusX = state.lastHitFocusX ?? midX;
    targetCamX = targetCamX + (focusX - targetCamX) * 0.65 * zP;
    zoomAdjustedScale = targetScale * (1 + 0.34 * zP);
  }

  if (smoothCamX === null || smoothCamScale === null || Math.abs(targetCamX - smoothCamX) > 420) {
    smoothCamX = targetCamX;
    smoothCamScale = zoomAdjustedScale;
  } else {
    const camLerp = 1 - Math.exp(-12 * frameDt);
    smoothCamX += (targetCamX - smoothCamX) * camLerp;
    smoothCamScale += (zoomAdjustedScale - smoothCamScale) * camLerp;
  }
  const camWorldX = smoothCamX;
  const worldScale = smoothCamScale;

  // Trauma^2 shake + KO/Ult micro-tilt
  const traumaSq = state.shakeTrauma * state.shakeTrauma;
  const shakeMag = traumaSq * 14;
  const shakeX = Math.sin(timeSec * 68) * shakeMag;
  const shakeY = Math.cos(timeSec * 57) * shakeMag * 0.7;
  const microTilt =
    state.shakeTrauma > 0.35 || (state.ultIntroTimer ?? 0) > 0
      ? Math.sin(timeSec * 42) * 0.008 * Math.min(1, traumaSq + 0.35)
      : 0;
  const camOffsetX = camWorldX - ARENA_WIDTH * 0.5;

  const activeTheme: StageTheme = renderOpts?.stageTheme ?? state.stageTheme ?? 'sunset';
  drawStageBackdrop(
    ctx,
    width,
    height,
    camOffsetX,
    timeSec,
    state.ultFlashTimer,
    state.ultFlashColor,
    activeTheme,
    Boolean(renderOpts?.lowQuality)
  );

  ctx.save();
  if (microTilt !== 0) {
    ctx.translate(width * 0.5, height * 0.5);
    ctx.rotate(microTilt);
    ctx.translate(-width * 0.5, -height * 0.5);
  }
  const screenCenterX = width * 0.5 + shakeX;
  const screenGroundY = height * (isPortrait ? 0.72 : isShortLandscape ? 0.85 : 0.84) + shakeY;
  ctx.translate(screenCenterX - camWorldX * worldScale, screenGroundY - GROUND_Y * worldScale);
  ctx.scale(worldScale, worldScale);

  drawArenaFloor(ctx, timeSec, state.crowdExcitement ?? 0, activeTheme, Boolean(renderOpts?.lowQuality));

  // Arena Items
  if (state.items && state.items.length > 0) {
    for (const item of state.items) {
      const bob = Math.sin(timeSec * 6 + item.id) * 5;
      const iy = item.y - 24 + bob;
      ctx.save();
      ctx.translate(item.x, iy);
      const glowColor =
        item.kind === 'milk_tea'
          ? '#4ADE80'
          : item.kind === 'jackpot_ticket'
            ? '#FDE047'
            : item.kind === 'battery'
              ? '#38BDF8'
              : '#F59E0B';
      ctx.fillStyle = `${glowColor}33`;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + Math.sin(timeSec * 8) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      if (item.kind === 'milk_tea') {
        ctx.fillStyle = '#FDE68A';
        ctx.strokeStyle = '#78350F';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-10, -10);
        ctx.lineTo(10, -10);
        ctx.lineTo(8, 12);
        ctx.lineTo(-8, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#16A34A';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(2, -10);
        ctx.lineTo(6, -19);
        ctx.stroke();
        ctx.fillStyle = '#451A03';
        for (const px of [-4, 0, 4]) {
          ctx.beginPath();
          ctx.arc(px, 8, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (item.kind === 'jackpot_ticket') {
        ctx.rotate(Math.sin(timeSec * 5) * 0.14);
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#B91C1C';
        ctx.lineWidth = 2.4;
        ctx.fillRect(-15, -9, 30, 18);
        ctx.strokeRect(-15, -9, 30, 18);
        drawVectorStar(ctx, 0, 0, 6, 2.5, 5, '#DC2626');
      } else if (item.kind === 'battery') {
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.2;
        ctx.fillRect(-10, -12, 20, 24);
        ctx.strokeRect(-10, -12, 20, 24);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-4, -16, 8, 4);
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.moveTo(2, -7);
        ctx.lineTo(-4, 1);
        ctx.lineTo(1, 1);
        ctx.lineTo(-2, 8);
        ctx.lineTo(5, -1);
        ctx.lineTo(0, -1);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#78350F';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 2, 13, Math.PI, Math.PI * 2);
        ctx.lineTo(17, 6);
        ctx.lineTo(-15, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Stage Environmental Hazard
  const hz = state.hazard;
  if (hz) {
    ctx.save();
    if (!hz.active) {
      const blink = Math.sin(timeSec * 24) > 0;
      if (hz.kind === 'neon_lightning') {
        ctx.strokeStyle = blink ? '#F43F5E' : '#FDE047';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(hz.x, GROUND_Y, 54, 15, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(244, 63, 94, 0.24)';
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 22px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚠ SÉT!', hz.x, GROUND_Y - 28);
      } else {
        const edgeX = hz.vx > 0 ? ARENA_LEFT + 70 : ARENA_RIGHT - 70;
        ctx.fillStyle = blink ? '#F59E0B' : '#EF4444';
        ctx.font = '900 26px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        const arrow = hz.vx > 0 ? '>>>' : '<<<';
        const warnTxt =
          hz.kind === 'cow_stampede'
            ? `⚠ BÒ HÚC ${arrow}`
            : hz.kind === 'flying_mic'
              ? `⚠ MICRO HÚ ${arrow}`
              : hz.kind === 'slip_soap'
                ? `⚠ XÀ BÔNG ${arrow}`
                : hz.kind === 'ninjalead_scooter'
                  ? `⚠ XI-NHAN TRÁI RẼ PHẢI ${arrow}`
                  : `⚠ LỐP LĂN ${arrow}`;
        ctx.fillText(warnTxt, edgeX, GROUND_Y - 88);
      }
    } else if (hz.kind === 'neon_lightning') {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(hz.x, GROUND_Y - 520);
      ctx.lineTo(hz.x - 18, GROUND_Y - 340);
      ctx.lineTo(hz.x + 18, GROUND_Y - 210);
      ctx.lineTo(hz.x - 10, GROUND_Y - 90);
      ctx.lineTo(hz.x + 8, GROUND_Y);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 6;
      ctx.stroke();
    } else if (hz.kind === 'cow_stampede') {
      ctx.translate(hz.x, GROUND_Y - 34);
      ctx.scale(hz.vx >= 0 ? 1 : -1, 1);
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3.5;
      drawRoundedRect(ctx, -40, -24, 72, 42, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.ellipse(-10, -8, 12, 9, 0.3, 0, Math.PI * 2);
      ctx.ellipse(16, 4, 10, 7, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(38, -14, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(30, -29);
      ctx.lineTo(24, -44);
      ctx.lineTo(36, -30);
      ctx.fill();
    } else if (hz.kind === 'flying_mic') {
      ctx.translate(hz.x, GROUND_Y - 62 + Math.sin(timeSec * 14) * 8);
      ctx.rotate(timeSec * 10);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-6, -12, 12, 34);
      ctx.fillStyle = '#F472B6';
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -18, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hz.kind === 'slip_soap') {
      ctx.translate(hz.x, GROUND_Y - 18);
      ctx.fillStyle = '#67E8F9';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, -30, -16, 60, 28, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(-36, -18, 9, 0, Math.PI * 2);
      ctx.arc(-20, -26, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (hz.kind === 'ninjalead_scooter') {
      ctx.translate(hz.x, GROUND_Y - 30);
      ctx.scale(hz.vx >= 0 ? 1 : -1, 1);
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-26, 12, 16, 0, Math.PI * 2);
      ctx.arc(28, 12, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E11D48';
      drawRoundedRect(ctx, -34, -18, 66, 26, 10);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(28, -24, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.moveTo(-20, -18);
      ctx.lineTo(-42, -48);
      ctx.lineTo(14, -46);
      ctx.lineTo(10, -18);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.translate(hz.x, GROUND_Y - 46);
      ctx.rotate(timeSec * (hz.vx >= 0 ? 14 : -14));
      ctx.fillStyle = '#18181B';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Ground Team Ring + Golden Hero Beacon for Local Fighter
  const { beamGrad } = getFloorGrads(ctx);
  const localSlot = renderOpts?.localSlot ?? null;
  for (const f of state.fighters) {
    const isMe = localSlot !== null && f.slot === localSlot;
    const fTeam = f.team ?? (f.slot % 2 === 0 ? 0 : 1);
    const tColor = fTeam === 0 ? '#38BDF8' : '#FB7185';
    const heightAboveGround = Math.max(0, GROUND_Y - f.y);
    const shadowScale = Math.max(0.35, 1 - heightAboveGround / 380);

    if (isMe && !renderOpts?.hideCallouts) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(-32, -250);
      ctx.lineTo(32, -250);
      ctx.lineTo(70, 12);
      ctx.lineTo(-70, 12);
      ctx.closePath();
      ctx.fill();

      const rimPulse = 1 + Math.sin(timeSec * 6) * 0.05;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -68, 48 * rimPulse, 74 * rimPulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND_Y + 4, 38 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = tColor;
    ctx.lineWidth = isMe ? 3.5 : 2.5;
    ctx.globalAlpha = (isMe ? 0.95 : 0.4) * shadowScale;
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND_Y + 4, 42 * shadowScale, 12 * shadowScale, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (isMe) {
      const pulse = 1 + Math.sin(timeSec * 7.5) * 0.1;
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.96 * shadowScale;
      ctx.beginPath();
      ctx.ellipse(f.x, GROUND_Y + 4, 58 * shadowScale * pulse, 17 * shadowScale * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#FDE047';
      for (let i = 0; i < 4; i++) {
        const a = timeSec * 1.8 + (i * Math.PI) / 2;
        const px = f.x + Math.cos(a) * 62 * shadowScale;
        const py = GROUND_Y + 4 + Math.sin(a) * 18 * shadowScale;
        ctx.beginPath();
        ctx.arc(px, py, 3.8 * shadowScale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Render Fighters with skinId + hitlag micro-vibration + dash afterimages
  for (const f of state.fighters) {
    const progress = f.actionDuration > 0 ? 1 - f.actionTimer / f.actionDuration : 0;
    const hitlagJitterX =
      state.hitstopTimer > 0 && (f.action === 'hurt' || f.hitFlashTimer > 0)
        ? Math.sin(timeSec * 140 + f.slot * 2.1) * 3.8
        : 0;
    const isFast =
      f.action === 'dash' ||
      f.specialForm === 'sprint' ||
      (f.action === 'ult' && Math.abs(f.vx) > 250);
    if (isFast) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.translate(f.x - f.facing * 26, f.y);
      drawFighterBody(ctx, f.fighterId, {
        skinId: f.skinId,
        facing: f.facing,
        action: f.action,
        specialForm: f.specialForm,
        walkCycle: f.walkCycle,
        timeSec,
        hitFlash: false,
        armor: false,
        reflect: false,
        speedBuff: false,
        confuse: false,
        hypnotized: false,
        slow: false,
        squashX: f.squashX,
        squashY: f.squashY,
        actionProgress: progress,
        comboStep: f.comboStep,
      });
      ctx.restore();
    }
    ctx.save();
    ctx.translate(f.x + hitlagJitterX, f.y);
    drawFighterBody(ctx, f.fighterId, {
      skinId: f.skinId,
      facing: f.facing,
      action: f.action,
      specialForm: f.specialForm,
      walkCycle: f.walkCycle,
      timeSec,
      hitFlash: f.hitFlashTimer > 0,
      armor: f.armorTimer > 0,
      reflect: f.reflectTimer > 0,
      speedBuff: f.speedBuffTimer > 0,
      confuse: f.confuseTimer > 0,
      hypnotized: (f.hypnotizeTimer ?? 0) > 0,
      slow: f.slowTimer > 0,
      squashX: f.squashX,
      squashY: f.squashY,
      actionProgress: progress,
      comboStep: f.comboStep,
      flipAngle: (f.flipTimer ?? 0) > 0 ? (1 - (f.flipTimer ?? 0) / 0.44) * Math.PI * 2 : 0,
    });
    ctx.restore();

    if (!renderOpts?.hideCallouts) {
      const isMe = localSlot !== null && f.slot === localSlot;
      const fTeam = f.team ?? (f.slot % 2 === 0 ? 0 : 1);
      const tColor = isMe ? '#FDE047' : fTeam === 0 ? '#0EA5E9' : '#F43F5E';
      const bob = isMe ? Math.sin(timeSec * 7) * 3 : 0;
      const tagY = f.y - 168 * getFighterSpec(f.fighterId).heightScale + bob;
      const label = isMe ? 'BẠN' : `P${f.slot + 1}`;
      const pillW = isMe ? 42 : 32;
      ctx.save();
      ctx.fillStyle = tColor;
      drawRoundedRect(ctx, f.x - pillW * 0.5, tagY - 17, pillW, 17, 6);
      ctx.fill();
      ctx.strokeStyle = '#071117';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = isMe ? '#071117' : '#FFFFFF';
      ctx.font = '900 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, f.x, tagY - 8.5);
      ctx.fillStyle = tColor;
      ctx.beginPath();
      ctx.moveTo(f.x, tagY + 7);
      ctx.lineTo(f.x - 6, tagY);
      ctx.lineTo(f.x + 6, tagY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Render Projectiles with owner's skin flair
  for (const p of state.projectiles) {
    let ownerFighter: FighterState | undefined;
    for (let i = 0; i < state.fighters.length; i++) {
      if (state.fighters[i].slot === p.ownerSlot) {
        ownerFighter = state.fighters[i];
        break;
      }
    }
    const ownerSkin = ownerFighter ? getSkinDef(ownerFighter.fighterId, ownerFighter.skinId) : undefined;
    drawProjectile(ctx, p, timeSec, ownerSkin);
  }

  // Render Particles
  particles.render(ctx);

  // Render Comic Callouts
  if (!renderOpts?.hideCallouts) {
    for (const c of state.callouts) {
      const alpha = Math.min(1, c.ttl / Math.min(0.32, c.maxTtl));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.scale(Math.min(1.15, c.scale), Math.min(1.15, c.scale));
      ctx.font = '800 17px "Barlow Condensed", sans-serif';
      const tw = ctx.measureText(c.text).width;
      ctx.fillStyle = 'rgba(7, 17, 23, 0.74)';
      drawRoundedRect(ctx, -tw / 2 - 8, -13, tw + 16, 22, 7);
      ctx.fill();
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = c.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.text, 0, -2);
      ctx.restore();
    }
  }

  ctx.restore();

  if ((state.ultIntroTimer ?? 0) > 0 && !renderOpts?.hideCallouts) {
    drawUltCutIn(ctx, width, height, state, timeSec);
  }
}

export function renderTitleIntroFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  lowQuality = false
): void {
  const LOOP = 11.4;
  const CUT1 = 1.9;
  const CUT2 = 3.4;
  const CUT3 = 5.3;
  const CUT4 = 7.1;
  const CUT5 = 8.9;

  const trailerT = timeSec % LOOP;
  const actIdx =
    trailerT < CUT1 ? 0 :
    trailerT < CUT2 ? 1 :
    trailerT < CUT3 ? 2 :
    trailerT < CUT4 ? 3 :
    trailerT < CUT5 ? 4 :
    5;
  const actStart = [0, CUT1, CUT2, CUT3, CUT4, CUT5][actIdx];
  const actDur = [CUT1, CUT2 - CUT1, CUT3 - CUT2, CUT4 - CUT3, CUT5 - CUT4, LOOP - CUT5][actIdx];
  const actP = Math.max(0, Math.min(1, (trailerT - actStart) / actDur));
  const isWcHalf = actIdx === 3 && actP >= 0.5;

  const stageTheme: StageTheme =
    actIdx <= 1 ? 'neon' :
    actIdx === 2 ? 'karaoke' :
    actIdx === 3 ? (isWcHalf ? 'wc' : 'traffic') :
    actIdx === 4 ? 'sunset' :
    'pasture';
  const stageAccent =
    actIdx <= 1 ? '#FDE047' :
    actIdx === 2 ? '#F472B6' :
    actIdx === 3 ? (isWcHalf ? '#67E8F9' : '#F59E0B') :
    actIdx === 4 ? '#84CC16' :
    '#38BDF8';
  drawStageBackdrop(
    ctx,
    width,
    height,
    Math.sin(timeSec * 0.5) * 52,
    timeSec,
    actIdx === 1 ? 0.6 * (1 - actP * 0.5) : actIdx === 5 ? 0.12 : 0,
    stageAccent,
    stageTheme,
    lowQuality
  );

  const isImpactFrame = actIdx === 1 && actP < 0.085;
  if (isImpactFrame) {
    ctx.fillStyle = actP < 0.04 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(0, 0, width, height);
  }

  if (!lowQuality && !isImpactFrame) {
    ctx.save();
    ctx.globalAlpha = actIdx === 2 ? 0.24 : actIdx === 5 ? 0.18 : 0.15;
    const s1 = width * 0.65 + Math.sin(timeSec * (actIdx === 2 ? 2.4 : 1.1)) * width * 0.18;
    ctx.fillStyle =
      actIdx === 4 ? '#BEF264' :
      actIdx === 2 ? '#F472B6' :
      actIdx <= 1 ? '#F43F5E' :
      isWcHalf ? '#67E8F9' : '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(width * 0.3, 0);
    ctx.lineTo(width * 0.4, 0);
    ctx.lineTo(s1 + 150, height);
    ctx.lineTo(s1 - 130, height);
    ctx.closePath();
    ctx.fill();

    const s2 = width * 0.7 + Math.cos(timeSec * (actIdx === 2 ? 2.1 : 0.85)) * width * 0.15;
    ctx.fillStyle = actIdx === 2 ? '#FDE047' : '#FBBF24';
    ctx.beginPath();
    ctx.moveTo(width * 0.9, 0);
    ctx.lineTo(width * 0.98, 0);
    ctx.lineTo(s2 + 130, height);
    ctx.lineTo(s2 - 150, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const isPortrait = height > width * 1.05;
  const centerX = isPortrait ? width * 0.5 : width * 0.67;
  const groundY = isPortrait ? height * 0.62 : height * 0.8;
  const baseScale = isPortrait
    ? Math.min(width / 500, height / 900, 0.86)
    : Math.min(width / 1180, height / 640, 1.44);

  const distToEdge = Math.min(trailerT - actStart, actStart + actDur - trailerT);
  const cutFlash = distToEdge < 0.11 ? (1 - distToEdge / 0.11) * 0.78 : 0;
  const whipX = trailerT - actStart < 0.16 ? (1 - (trailerT - actStart) / 0.16) * (actIdx % 2 === 0 ? -90 : 90) : 0;

  if (!lowQuality && !isImpactFrame) {
    ctx.save();
    for (let i = 0; i < 24; i++) {
      const ex = ((i * 197 + timeSec * (38 + (i % 5) * 16)) % (width + 40)) - 20;
      const ey = height - ((i * 131 + timeSec * (68 + (i % 4) * 24)) % (height + 40));
      ctx.fillStyle =
        actIdx === 3
          ? i % 2 === 0 ? '#BEF264' : '#84CC16'
          : i % 3 === 0 ? '#FDE047' : i % 3 === 1 ? '#FB923C' : '#38BDF8';
      ctx.globalAlpha = 0.58;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.6 + (i % 3) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  if (actIdx === 0 || actIdx === 1) {
    const isAct1 = actIdx === 0;
    const zoom = isAct1 ? 1 + actP * 0.15 : 1.18 + Math.sin(actP * Math.PI) * 0.07;
    const tx = !isAct1 ? Math.sin(timeSec * 60) * (10 * (1 - actP * 0.5)) : 0;
    const ty = !isAct1 ? Math.cos(timeSec * 53) * (7 * (1 - actP * 0.5)) : 0;
    ctx.translate(centerX + whipX + tx, groundY + ty);
    ctx.rotate(isAct1 ? -0.036 : 0.02);
    ctx.scale(baseScale * zoom, baseScale * zoom);

    if (!lowQuality) {
      ctx.save();
      ctx.strokeStyle = isImpactFrame
        ? '#071117'
        : !isAct1
          ? 'rgba(253, 224, 71, 0.56)'
          : 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = !isAct1 ? 4.2 : 2.6;
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI * 2) / 24 + timeSec * (!isAct1 ? 0.5 : 2.6);
        const r0 = !isAct1 ? 40 + actP * 125 : 70;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, -108 + Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * 400, -108 + Math.sin(a) * 400);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!isAct1 || trailerT > 1.25) {
      ctx.save();
      const bolts = [
        [0, -340, -24, -230, 20, -172, -12, -108, 22, -32],
        [-78, -320, -52, -220, -82, -155, -24, -104, 0, -68],
      ];
      for (const b of bolts) {
        ctx.strokeStyle = isImpactFrame ? '#38BDF8' : '#FEF08A';
        ctx.lineWidth = !isAct1 ? 7 : 4;
        ctx.beginPath();
        ctx.moveTo(b[0], b[1]);
        ctx.lineTo(b[2], b[3]);
        ctx.lineTo(b[4], b[5]);
        ctx.lineTo(b[6], b[7]);
        ctx.lineTo(b[8], b[9]);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    const sep = isAct1 ? 265 - Math.pow(actP, 1.45) * 192 : 73 + actP * 18;
    const airY = isAct1 ? -Math.sin(actP * Math.PI * 0.5) * 62 : -64 - Math.sin(actP * Math.PI) * 16;

    if (isAct1 && !lowQuality) {
      for (const ghostIdx of [2, 1]) {
        ctx.save();
        ctx.globalAlpha = 0.16 * (3 - ghostIdx);
        ctx.translate(-sep - ghostIdx * 36, airY + ghostIdx * 4);
        ctx.rotate(0.18);
        drawFighterBody(ctx, 'bo_khang', {
          skinId: 'skin_1',
          facing: 1,
          action: 'skill1',
          specialForm: 'none',
          walkCycle: timeSec * 14,
          timeSec,
          hitFlash: true,
          armor: false,
          reflect: false,
          speedBuff: true,
          confuse: false,
          hypnotized: false,
          slow: false,
          squashX: 1.12,
          squashY: 0.92,
          actionProgress: 0.5,
          comboStep: 1,
        });
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = 0.16 * (3 - ghostIdx);
        ctx.translate(sep + ghostIdx * 36, airY + ghostIdx * 4);
        ctx.rotate(-0.18);
        drawFighterBody(ctx, 'chi_nho', {
          skinId: 'skin_3',
          facing: -1,
          action: 'attack',
          specialForm: 'flex',
          walkCycle: timeSec * 14,
          timeSec,
          hitFlash: true,
          armor: false,
          reflect: false,
          speedBuff: false,
          confuse: false,
          hypnotized: false,
          slow: false,
          squashX: 1.14,
          squashY: 0.9,
          actionProgress: 0.5,
          comboStep: 2,
        });
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(-sep, airY);
    ctx.rotate(0.18);
    drawFighterBody(ctx, 'bo_khang', {
      skinId: 'skin_1',
      facing: 1,
      action: !isAct1 ? 'ult' : 'skill1',
      specialForm: 'none',
      walkCycle: timeSec * 14,
      timeSec,
      hitFlash: !isAct1 && actP < 0.2,
      armor: false,
      reflect: false,
      speedBuff: true,
      confuse: false,
      hypnotized: false,
      slow: false,
      squashX: 1.12,
      squashY: 0.92,
      actionProgress: 0.5,
      comboStep: 1,
    });
    ctx.restore();

    ctx.save();
    ctx.translate(sep, airY);
    ctx.rotate(-0.18);
    drawFighterBody(ctx, 'chi_nho', {
      skinId: 'skin_3',
      facing: -1,
      action: !isAct1 ? 'ult' : 'attack',
      specialForm: 'flex',
      walkCycle: timeSec * 14,
      timeSec,
      hitFlash: !isAct1 && actP < 0.2,
      armor: true,
      reflect: false,
      speedBuff: false,
      confuse: false,
      hypnotized: false,
      slow: false,
      squashX: 1.14,
      squashY: 0.9,
      actionProgress: 0.5,
      comboStep: 2,
    });
    ctx.restore();

    if (!isAct1) {
      const blastR = 28 + actP * 255;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - actP * 0.65);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = Math.max(2, (1 - actP) * 14);
      ctx.beginPath();
      ctx.arc(-5, airY - 68, blastR * 0.88, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = Math.max(2, (1 - actP) * 14);
      ctx.beginPath();
      ctx.arc(5, airY - 68, blastR * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(2, (1 - actP) * 20);
      ctx.beginPath();
      ctx.arc(0, airY - 68, blastR, 0, Math.PI * 2);
      ctx.stroke();

      const coreR = Math.max(20, 140 * (1 - actP * 0.35));
      const core = ctx.createRadialGradient(0, airY - 68, 4, 0, airY - 68, coreR);
      core.addColorStop(0, '#FFFFFF');
      core.addColorStop(0.35, '#FDE047');
      core.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, airY - 68, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (!lowQuality) {
        ctx.save();
        for (let i = 0; i < 16; i++) {
          const ang = (i * Math.PI * 2) / 16 + (i % 2 === 0 ? 0.14 : -0.11);
          const dist = 36 + actP * (140 + (i % 3) * 62);
          const sx = Math.cos(ang) * dist;
          const sy = airY - 68 + Math.sin(ang) * dist;
          ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#FDE047' : '#F43F5E';
          ctx.globalAlpha = Math.max(0, 1 - actP * 0.85);
          ctx.beginPath();
          ctx.ellipse(sx, sy, Math.max(3, 15 - actP * 9), 3.4, ang, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.textAlign = 'center';
      ctx.translate(0, -206);
      const pop = 1 + Math.max(0, 1 - actP * 4) * 0.25;
      ctx.scale(pop, pop);
      ctx.font = '900 italic 44px "Barlow Condensed", sans-serif';
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#071117';
      ctx.strokeText('ĐẠI CHIẾN BÙNG NỔ!', 0, 0);
      ctx.fillStyle = '#FDE047';
      ctx.fillText('ĐẠI CHIẾN BÙNG NỔ!', 0, 0);
      ctx.restore();
    }
  } else if (actIdx === 2) {
    const zoom = 1.03 + actP * 0.1;
    ctx.translate(centerX + whipX, groundY);
    ctx.scale(baseScale * zoom, baseScale * zoom);

    ctx.save();
    ctx.fillStyle = 'rgba(244, 114, 182, 0.28)';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16 + timeSec * 1.8;
      const r = i % 2 === 0 ? 235 : 132;
      const px = Math.cos(a) * r;
      const py = -96 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (!lowQuality) {
      for (let i = 0; i < 7; i++) {
        const nx = (i - 3) * 58 + Math.sin(timeSec * 5 + i) * 14;
        const ny = -140 - ((timeSec * 70 + i * 32) % 90);
        drawVectorMusicNote(ctx, nx, ny, 14, i % 2 === 0 ? '#FDE047' : '#F472B6');
      }
    }

    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 230, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    const montage: { id: FighterId; skinId: SkinId; x: number; y: number; rot: number; facing: 1 | -1; action: 'skill1' | 'ult' | 'victory'; special: FighterState['specialForm']; scale: number }[] = [
      { id: 'o_chan', skinId: 'skin_1', x: -124, y: -Math.abs(Math.sin(timeSec * 8)) * 16, rot: 0.08, facing: 1, action: 'victory', special: 'none', scale: 0.92 },
      { id: 'james_jesp', skinId: 'skin_2', x: 124, y: -Math.abs(Math.cos(timeSec * 8)) * 16, rot: -0.08, facing: -1, action: 'skill1', special: 'princess', scale: 0.92 },
      { id: 'lay', skinId: 'skin_3', x: 0, y: -10 - Math.abs(Math.sin(timeSec * 9)) * 22, rot: Math.sin(timeSec * 8) * 0.1, facing: 1, action: 'ult', special: 'none', scale: 1.04 },
    ];
    for (const m of montage) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(m.x, 4, 30 * m.scale, 7 * m.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot);
      ctx.scale(m.scale, m.scale);
      drawFighterBody(ctx, m.id, {
        skinId: m.skinId,
        facing: m.facing,
        action: m.action,
        specialForm: m.special,
        walkCycle: timeSec * 10,
        timeSec,
        hitFlash: false,
        armor: false,
        reflect: m.id === 'lay',
        speedBuff: false,
        confuse: false,
        hypnotized: false,
        slow: false,
        squashX: 1.06,
        squashY: 0.95,
        actionProgress: 0.45,
      });
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.translate(0, -198);
    ctx.rotate(-0.04);
    ctx.font = '900 italic 40px "Barlow Condensed", sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#071117';
    ctx.strokeText('HÁT HƠI KÈO TRÊN!', 0, 0);
    ctx.fillStyle = '#FDE047';
    ctx.fillText('HÁT HƠI KÈO TRÊN!', 0, 0);
    ctx.restore();
  } else if (actIdx === 3) {
    ctx.translate(centerX + whipX, groundY);
    ctx.scale(baseScale * 1.06, baseScale * 1.06);

    if (!isWcHalf) {
      const subP = actP * 2;
      const sx = -260 + subP * 520;
      ctx.save();
      ctx.translate(sx, -28);
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-26, 12, 16, 0, Math.PI * 2);
      ctx.arc(28, 12, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E11D48';
      drawRoundedRect(ctx, -34, -18, 66, 26, 10);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(28, -24, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.moveTo(-20, -18);
      ctx.lineTo(-42, -48);
      ctx.lineTo(14, -46);
      ctx.lineTo(10, -18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(0, -108 - Math.sin(subP * Math.PI) * 34);
      ctx.rotate(0.14);
      drawFighterBody(ctx, 'chanh_tho', {
        skinId: 'skin_2',
        facing: 1,
        action: 'jump',
        specialForm: 'none',
        walkCycle: 0,
        timeSec,
        hitFlash: false,
        armor: false,
        reflect: false,
        speedBuff: true,
        confuse: false,
        hypnotized: false,
        slow: false,
        squashX: 0.94,
        squashY: 1.08,
        actionProgress: 0.4,
      });
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 italic 34px "Barlow Condensed", sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#071117';
      ctx.strokeText('XI-NHAN TRÁI RẼ PHẢI!', 0, -206);
      ctx.fillStyle = '#FDE047';
      ctx.fillText('XI-NHAN TRÁI RẼ PHẢI!', 0, -206);
      ctx.restore();
    } else {
      for (let i = 0; i < 10; i++) {
        const bx = (i - 4.5) * 44 + Math.sin(timeSec * 5 + i) * 14;
        const by = -45 - ((timeSec * 85 + i * 27) % 130);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.strokeStyle = '#67E8F9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 10 + (i % 3) * 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(-86, -8);
      ctx.rotate(-0.24 + Math.sin(timeSec * 16) * 0.08);
      drawFighterBody(ctx, 'dat_mit', {
        skinId: 'skin_2',
        facing: 1,
        action: 'hurt',
        specialForm: 'grandpa',
        walkCycle: 0,
        timeSec,
        hitFlash: false,
        armor: false,
        reflect: false,
        speedBuff: false,
        confuse: true,
        hypnotized: false,
        slow: false,
        squashX: 1.08,
        squashY: 0.92,
        actionProgress: 0.5,
      });
      ctx.restore();
      ctx.save();
      ctx.translate(86, -8);
      ctx.rotate(0.24 - Math.sin(timeSec * 16) * 0.08);
      drawFighterBody(ctx, 'than_lan', {
        skinId: 'skin_1',
        facing: -1,
        action: 'hurt',
        specialForm: 'none',
        walkCycle: 0,
        timeSec,
        hitFlash: false,
        armor: false,
        reflect: false,
        speedBuff: false,
        confuse: true,
        hypnotized: false,
        slow: false,
        squashX: 1.08,
        squashY: 0.92,
        actionProgress: 0.5,
      });
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 italic 40px "Barlow Condensed", sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#071117';
      ctx.strokeText('TRƠN QUÁ BA!', 0, -200);
      ctx.fillStyle = '#67E8F9';
      ctx.fillText('TRƠN QUÁ BA!', 0, -200);
      ctx.restore();
    }
  } else if (actIdx === 4) {
    const breathZoom = 1.06 + Math.sin(timeSec * 1.4) * 0.04;
    ctx.translate(centerX + whipX, groundY);
    ctx.scale(baseScale * breathZoom, baseScale * breathZoom);

    const spotGrad = ctx.createRadialGradient(0, -110, 20, 0, -110, 260);
    spotGrad.addColorStop(0, 'rgba(190, 242, 100, 0.34)');
    spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spotGrad;
    ctx.beginPath();
    ctx.arc(0, -110, 260, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 245, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(132, 204, 22, 0.65)';
    ctx.lineWidth = 4;
    ctx.stroke();

    const cycle = timeSec % 1.1;
    const isPuff = cycle < 0.28 || (cycle > 0.42 && cycle < 0.68);
    const puffPower = isPuff ? Math.sin(((cycle < 0.28 ? cycle : cycle - 0.42) / 0.28) * Math.PI) : 0;

    if (!lowQuality && puffPower > 0.15) {
      ctx.save();
      ctx.strokeStyle = '#BEF264';
      ctx.lineWidth = 3;
      ctx.globalAlpha = puffPower * 0.55;
      ctx.beginPath();
      ctx.arc(112, -62, 72 + puffPower * 36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const thuX = -105 - puffPower * 10;
    ctx.save();
    ctx.translate(thuX, 0);
    ctx.rotate(isPuff ? 0.18 : 0.08);
    drawFighterBody(ctx, 'thu_nginh', {
      skinId: 'skin_1',
      facing: -1,
      action: 'idle',
      specialForm: 'none',
      walkCycle: 0,
      timeSec,
      hitFlash: false,
      armor: false,
      reflect: false,
      speedBuff: false,
      confuse: false,
      hypnotized: false,
      slow: false,
      squashX: 1 + puffPower * 0.2,
      squashY: 1 - puffPower * 0.14,
      actionProgress: 0,
    });
    ctx.restore();

    const tireX = 112 + puffPower * 20;
    const tireWobble = Math.sin(timeSec * 18) * (0.08 + puffPower * 0.24);
    ctx.save();
    ctx.translate(tireX, -62 + Math.sin(timeSec * 9) * 5);
    ctx.rotate(tireWobble);
    ctx.fillStyle = '#18181B';
    ctx.strokeStyle = '#09090B';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#27272A';
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 12 + timeSec * 0.8);
      ctx.fillRect(56, -7, 10, 14);
      ctx.restore();
    }
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 3.5;
    [-14, 14].forEach((ex) => {
      ctx.beginPath();
      ctx.moveTo(ex - 7, -14);
      ctx.lineTo(ex + 7, 0);
      ctx.moveTo(ex + 7, -14);
      ctx.lineTo(ex - 7, 0);
      ctx.stroke();
    });
    ctx.fillStyle = '#F43F5E';
    ctx.strokeStyle = '#4C0519';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 16, 17, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = `rgba(132, 204, 22, ${0.22 + puffPower * 0.38})`;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < 6; i++) {
      const pProgress = (timeSec * 1.6 + i * 0.166) % 1;
      const px = -55 + pProgress * 155;
      const py = -62 + Math.sin(pProgress * 10 + i) * 14 - pProgress * 16;
      const pr = 14 + pProgress * 32;
      ctx.save();
      ctx.globalAlpha = (1 - pProgress) * 0.88;
      ctx.fillStyle = i % 2 === 0 ? '#84CC16' : '#BEF264';
      ctx.strokeStyle = '#365314';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.translate(0, -146 - puffPower * 16);
    ctx.scale(1 + puffPower * 0.3, 1 + puffPower * 0.3);
    ctx.font = '900 italic 40px "Barlow Condensed", sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#090D16';
    const word = cycle < 0.68 ? 'TỦM! TỦM!' : 'PFFFT~ THÚI!';
    ctx.strokeText(word, 0, 0);
    ctx.fillStyle = '#BEF264';
    ctx.fillText(word, 0, 0);
    ctx.restore();
  } else {
    ctx.translate(centerX + whipX, groundY);
    ctx.scale(baseScale * (1.0 + actP * 0.09), baseScale * (1.0 + actP * 0.09));

    if (!lowQuality) {
      ctx.save();
      ctx.globalAlpha = 0.11;
      ctx.fillStyle = '#FDE047';
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10 + timeSec * 0.22;
        ctx.beginPath();
        ctx.moveTo(0, -96);
        ctx.lineTo(Math.cos(a - 0.09) * 380, -96 + Math.sin(a - 0.09) * 380);
        ctx.lineTo(Math.cos(a + 0.09) * 380, -96 + Math.sin(a + 0.09) * 380);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    const flare = ctx.createRadialGradient(0, -92, 18, 0, -92, 340);
    flare.addColorStop(0, 'rgba(253, 224, 71, 0.48)');
    flare.addColorStop(0.45, 'rgba(56, 189, 248, 0.22)');
    flare.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(0, -92, 340, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(254, 240, 138, 0.42)';
    ctx.fillRect(-380, -112, 760, 6);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.fillRect(-260, -110, 520, 2);

    ctx.fillStyle = 'rgba(6, 12, 22, 0.78)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 248, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    const squad: { id: FighterId; skinId: SkinId; x: number; y: number; scale: number; facing: 1 | -1 }[] = [
      { id: 'than_lan', skinId: 'skin_2', x: -138, y: -32, scale: 0.76, facing: 1 },
      { id: 'o_chan', skinId: 'skin_4', x: 138, y: -32, scale: 0.76, facing: -1 },
      { id: 'dat_mit', skinId: 'skin_1', x: 0, y: -42, scale: 0.8, facing: 1 },
      { id: 'bo_khang', skinId: 'default', x: -102, y: 0, scale: 0.9, facing: 1 },
      { id: 'chanh_tho', skinId: 'skin_4', x: 102, y: 0, scale: 0.9, facing: -1 },
      { id: 'chi_nho', skinId: 'skin_4', x: 0, y: 4, scale: 0.96, facing: 1 },
    ];
    for (const member of squad) {
      const delay = member.y < 0 ? 0.08 : 0;
      const enterP = Math.max(0, Math.min(1, (actP - delay) / 0.28));
      const slideY = (1 - Math.pow(enterP, 0.45)) * 28;
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, enterP);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.beginPath();
      ctx.ellipse(member.x, member.y + 4, 32 * member.scale, 7.5 * member.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(member.x, member.y + slideY - Math.sin(timeSec * 3 + member.x) * 3.5);
      ctx.scale(member.scale, member.scale);
      drawFighterBody(ctx, member.id, {
        skinId: member.skinId,
        facing: member.facing,
        action: 'victory',
        specialForm: 'none',
        walkCycle: 0,
        timeSec,
        hitFlash: false,
        armor: member.id === 'chi_nho',
        reflect: false,
        speedBuff: member.id === 'chanh_tho',
        confuse: false,
        hypnotized: false,
        slow: false,
        squashX: 1,
        squashY: 1,
        actionProgress: 0,
      });
      ctx.restore();
    }
  }
  ctx.restore();

  if (!lowQuality && !isPortrait) {
    const vig = ctx.createRadialGradient(
      centerX,
      height * 0.5,
      Math.min(width, height) * 0.28,
      centerX,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(2, 6, 14, 0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  if (cutFlash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${cutFlash})`;
    ctx.fillRect(0, 0, width, height);
  }

  const barH = isPortrait ? 20 : Math.round(Math.min(38, height * 0.062));
  ctx.fillStyle = 'rgba(4, 8, 15, 0.94)';
  ctx.fillRect(0, 0, width, barH);
  ctx.fillRect(0, height - barH, width, barH);
  ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
  ctx.fillRect(0, barH - 1, width, 1);
  ctx.fillRect(0, height - barH, width, 1);

  const dotY = height - barH * 0.5;
  for (let i = 0; i < 6; i++) {
    const dx = width * 0.5 + (i - 2.5) * 14;
    ctx.fillStyle = i === actIdx ? '#FDE047' : 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.arc(dx, dotY, i === actIdx ? 3.2 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

const ENTRANCE_LINES: Record<FighterId, string> = {
  chi_nho: 'XOẸT! CẮT ĐÔI SÂN ĐẤU!',
  thu_nginh: 'TỦM! DỌN ĐƯỜNG BẰNG KHÓI XANH!',
  chanh_tho: 'EVO SL — VÈO QUA MÀN!',
  bo_khang: 'ÙM BÒ! MUA VÉ SỐ CHIỀU NAY!',
  james_jesp: 'E ĐẶT VÉ R ANH ƠI!',
  bu_ngao: 'LỐP XE QUÁI VẬT XUẤT KÍCH!',
  dat_mit: 'ÔNG NỘI ĐẨY XE NÔI TỚI ĐÂY!',
  than_lan: 'BÙM! MIỆNG NỔ NHƯ PHÁO!',
  o_chan: 'DÀN EM GÁI MỞ MÀN!',
  lay: 'NAMASTE — DISCO KHAI TRẬN!',
};

export function renderEntranceTransition(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fighterId: FighterId,
  progress: number,
  timeSec: number,
  skinId?: SkinId
): void {
  const spec = getFighterSpec(fighterId);
  const skin = getSkinDef(fighterId, skinId);
  const fadeOut = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);
  const ease = 1 - Math.pow(1 - Math.min(1, progress / 0.45), 3);

  ctx.save();
  ctx.globalAlpha = fadeOut;

  const wipeX = progress > 0.65 ? ((progress - 0.65) / 0.35) * width * 1.2 : 0;
  ctx.fillStyle = '#071117';
  ctx.fillRect(wipeX, 0, width, height);

  ctx.fillStyle = skin.accentColor;
  ctx.beginPath();
  ctx.moveTo(wipeX - width * 0.15, height * 0.35);
  ctx.lineTo(wipeX + width * 1.15, height * 0.22);
  ctx.lineTo(wipeX + width * 1.15, height * 0.76);
  ctx.lineTo(wipeX - width * 0.15, height * 0.89);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(width * 0.5, height * 0.5);
  if (fighterId === 'chi_nho') {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(-width * 0.52, -height * 0.34 * ease);
    ctx.lineTo(width * 0.52, height * 0.34 * ease);
    ctx.moveTo(-width * 0.52, height * 0.34 * ease);
    ctx.lineTo(width * 0.52, -height * 0.34 * ease);
    ctx.stroke();
    ctx.strokeStyle = skin.secondaryColor;
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (fighterId === 'thu_nginh') {
    ctx.fillStyle = 'rgba(163, 230, 53, 0.58)';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(i * 92 * ease, Math.sin(timeSec * 8 + i) * 28, 68 + Math.abs(i) * 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(width * 0.25 * ease, 20, 42, 0, Math.PI * 2);
    ctx.stroke();
  } else if (fighterId === 'than_lan') {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.48)';
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI * 2) / 14 + timeSec * 1.4;
      const r = (i % 2 === 0 ? 290 : 140) * ease;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (fighterId === 'o_chan') {
    for (let i = -2; i <= 2; i++) {
      drawVectorHeart(ctx, i * 100 * ease, Math.cos(timeSec * 7 + i) * 52, 22, '#FBCFE8', '#FFFFFF', 2);
    }
  } else if (fighterId === 'lay') {
    ctx.strokeStyle = '#2DD4BF';
    ctx.lineWidth = 6;
    for (let r = 1; r <= 4; r++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 62 * ease, timeSec * 2 + r, timeSec * 2 + r + Math.PI * 1.4);
      ctx.stroke();
    }
  } else if (fighterId === 'chanh_tho') {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-width * 0.5, i * 32);
      ctx.lineTo(-width * 0.5 + width * 1.15 * ease, i * 32);
      ctx.stroke();
    }
  } else if (fighterId === 'bo_khang') {
    for (let i = -3; i <= 3; i++) {
      ctx.save();
      ctx.translate(i * 95 * (ease - 0.08), Math.sin(timeSec * 10 + i) * 44);
      ctx.rotate(timeSec * 7 + i);
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(-20, -10, 40, 20);
      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 2;
      ctx.strokeRect(-20, -10, 40, 20);
      drawVectorStar(ctx, 0, 0, 5, 2.2, 5, '#DC2626');
      ctx.restore();
    }
  } else if (fighterId === 'james_jesp') {
    // Iridescent flying soap bubbles & boarding wings
    for (let i = -2; i <= 2; i++) {
      const bx = i * 95 * ease;
      const by = Math.sin(timeSec * 6 + i * 1.3) * 48 - 18;
      ctx.fillStyle = 'rgba(244, 114, 182, 0.36)';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, by, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (fighterId === 'dat_mit') {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 40, 120 * ease, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      ctx.fillRect(i * 95 * ease - 8, Math.sin(timeSec * 9 + i) * 30 - 16, 16, 30);
    }
  } else if (fighterId === 'bu_ngao') {
    ctx.save();
    ctx.translate((progress - 0.5) * width * 1.1, 0);
    ctx.rotate(timeSec * 14);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(0, 0, 76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 4;
    ctx.setLineDash(DASH_TIRE);
    ctx.stroke();
    ctx.setLineDash(DASH_NONE);
    ctx.restore();
  }
  ctx.restore();

  const isPortrait = height > width * 1.05;
  const fX = width * (0.2 + ease * 0.3) - (progress > 0.65 ? (progress - 0.65) * 200 : 0);
  const fY = height * (isPortrait ? 0.65 : 0.72);
  const fScale = isPortrait ? Math.min(1.65, width / 250) : Math.min(2.1, Math.max(1.25, height / 340));
  const poseTilt =
    fighterId === 'chanh_tho'
      ? 0.16
      : fighterId === 'thu_nginh'
        ? 0.12
        : fighterId === 'chi_nho'
          ? -0.06
          : fighterId === 'lay'
            ? Math.sin(timeSec * 5) * 0.08
            : 0;
  ctx.save();
  ctx.translate(fX, fY);
  ctx.rotate(poseTilt);
  ctx.scale(fScale, fScale);
  drawFighterBody(ctx, fighterId, {
    skinId,
    facing: fighterId === 'thu_nginh' ? -1 : 1,
    action:
      fighterId === 'chanh_tho'
        ? 'dash'
        : fighterId === 'lay'
          ? 'skill2'
          : fighterId === 'o_chan' || fighterId === 'james_jesp'
            ? 'victory'
            : fighterId === 'than_lan'
              ? 'ult'
              : 'skill1',
    specialForm:
      fighterId === 'bu_ngao'
        ? 'tire'
        : fighterId === 'dat_mit'
          ? 'grandpa'
          : fighterId === 'lay'
            ? 'yoga'
            : fighterId === 'chi_nho'
              ? 'flex'
              : 'none',
    walkCycle: timeSec * 10,
    timeSec,
    hitFlash: false,
    armor: fighterId === 'chi_nho' || fighterId === 'than_lan',
    reflect: fighterId === 'lay',
    speedBuff: fighterId === 'chanh_tho' || fighterId === 'bo_khang',
    confuse: false,
    hypnotized: false,
    slow: false,
    squashX: 1 + (1 - ease) * 0.25,
    squashY: 1 - (1 - ease) * 0.14,
    actionProgress: 0.45,
    comboStep: fighterId === 'chi_nho' ? 2 : 1,
  });
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 italic ${Math.round(Math.min(46, width * 0.06))}px "Barlow Condensed", sans-serif`;
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#071117';
  const line = ENTRANCE_LINES[fighterId];
  ctx.strokeText(line, width * 0.5, height * 0.24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(line, width * 0.5, height * 0.24);

  ctx.font = `800 ${Math.round(Math.min(24, width * 0.036))}px "Barlow Condensed", sans-serif`;
  ctx.fillStyle = '#FDE047';
  const sub = skin.id !== 'default' ? `${spec.name.toUpperCase()} · ${skin.name.toUpperCase()}` : `${spec.name.toUpperCase()} XUẤT TRẬN!`;
  ctx.strokeText(sub, width * 0.5, height * 0.84);
  ctx.fillText(sub, width * 0.5, height * 0.84);
  ctx.restore();

  ctx.restore();
}

export function renderFighterPortrait(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fighterId: FighterId,
  timeSec: number,
  skinId?: SkinId
): void {
  const skin = getSkinDef(fighterId, skinId);
  ctx.clearRect(0, 0, width, height);

  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    12,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  grad.addColorStop(0, `${skin.accentColor}48`);
  grad.addColorStop(1, '#0F1B24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(width * 0.5, height * 0.88, width * 0.28, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  const scale = (height / 155) * 0.78;
  ctx.translate(width * 0.5, height * 0.87);
  ctx.scale(scale, scale);
  drawFighterBody(ctx, fighterId, {
    skinId,
    facing: 1,
    action: 'idle',
    specialForm: 'none',
    walkCycle: 0,
    timeSec,
    hitFlash: false,
    armor: false,
    reflect: false,
    speedBuff: false,
    confuse: false,
    slow: false,
    squashX: 1,
    squashY: 1,
    actionProgress: 0,
  });

  ctx.restore();
}
