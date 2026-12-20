import { ARENA_LEFT, ARENA_RIGHT, ARENA_WIDTH, GROUND_Y, getStagePlatforms } from './engine.ts';
import type { ParticlePool } from './particles.ts';
import { getFighterSpec } from './roster.ts';
import type { FighterId, FighterState, MatchState, ProjectileState, StageTheme } from './types.ts';

let bgImage: HTMLImageElement | null = null;
let bgLoaded = false;
const cachedBgMap = new Map<StageTheme, { canvas: HTMLCanvasElement; w: number; h: number }>();

export function preloadStageAssets(): void {
  if (bgImage || typeof Image === 'undefined') return;
  bgImage = new Image();
  bgImage.src = '/assets/aistudio/image_c146b0af.png';
  bgImage.onload = () => {
    bgLoaded = true;
    cachedBgMap.clear();
  };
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
    // Sunny daytime green cow pasture ("Đồng Cỏ Chăn Bò"!)
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#0284C7');
    sky.addColorStop(0.55, '#7DD3FC');
    sky.addColorStop(0.76, '#E0F2FE');
    sky.addColorStop(1, '#15803D');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Bright happy daytime sun
    octx.fillStyle = '#FEF08A';
    octx.beginPath();
    octx.arc(padW * 0.82, padH * 0.22, Math.min(padW, padH) * 0.11, 0, Math.PI * 2);
    octx.fill();

    // Rolling green pasture hills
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

    // Wooden farm fence
    octx.fillStyle = '#92400E';
    octx.fillRect(0, padH * 0.67, padW, 7);
    octx.fillRect(0, padH * 0.71, padW, 7);
    for (let fx = 20; fx < padW; fx += 72) {
      octx.fillRect(fx, padH * 0.64, 10, padH * 0.16);
    }
  } else if (theme === 'neon') {
    // Cyberpunk Midnight Neon Rooftop ("Sân Đêm Neon"!)
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#020617');
    sky.addColorStop(0.42, '#1E1B4B');
    sky.addColorStop(0.72, '#4C1D95');
    sky.addColorStop(1, '#0F172A');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Glowing cyan/pink neon moon
    octx.fillStyle = 'rgba(232, 121, 249, 0.22)';
    octx.beginPath();
    octx.arc(padW * 0.5, padH * 0.45, Math.min(padW, padH) * 0.26, 0, Math.PI * 2);
    octx.fill();
    const moonGrad = octx.createLinearGradient(0, padH * 0.25, 0, padH * 0.65);
    moonGrad.addColorStop(0, '#38BDF8');
    moonGrad.addColorStop(1, '#EC4899');
    octx.fillStyle = moonGrad;
    octx.beginPath();
    octx.arc(padW * 0.5, padH * 0.45, Math.min(padW, padH) * 0.18, 0, Math.PI * 2);
    octx.fill();

    // Neon skyline with glowing magenta/cyan window strips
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
      octx.strokeStyle = Math.round(bx * 10) % 2 === 0 ? '#38BDF8' : '#E879F9';
      octx.lineWidth = 2;
      octx.strokeRect(x, y, w, h + padH * 0.25);
    }

    const railY = padH * 0.66;
    octx.fillStyle = '#050814';
    octx.fillRect(0, railY, padW, padH * 0.35);
    octx.fillStyle = '#22D3EE';
    octx.fillRect(0, railY - 4, padW, 4);
  } else if (theme === 'karaoke') {
    // Hilarious Neon Karaoke Room ("Phòng Karaoke Hàng Xóm"!)
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#1E0836');
    sky.addColorStop(0.5, '#701A75');
    sky.addColorStop(0.82, '#BE185D');
    sky.addColorStop(1, '#111827');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Disco mirrorball glow at top center
    const mb = octx.createRadialGradient(padW * 0.5, padH * 0.16, 6, padW * 0.5, padH * 0.16, Math.min(padW, padH) * 0.34);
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

    // Retro LED equalizer wall columns
    const eqColors = ['#FDE047', '#F472B6', '#38BDF8', '#A855F7', '#4ADE80'];
    for (let i = 0; i < 18; i++) {
      const ex = (i / 18) * padW + 6;
      const eh = padH * (0.14 + ((i * 37) % 10) * 0.032);
      octx.fillStyle = eqColors[i % eqColors.length];
      octx.globalAlpha = 0.28;
      octx.fillRect(ex, padH * 0.72 - eh, padW / 18 - 14, eh);
    }
    octx.globalAlpha = 1;
  } else if (theme === 'wc') {
    // Hilarious School Bathroom ("WC Trường Học"!)
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#0E7490');
    sky.addColorStop(0.45, '#14B8A6');
    sky.addColorStop(0.8, '#CCFBF1');
    sky.addColorStop(1, '#115E59');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Crisp ceramic tile grid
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

    // Stall door silhouettes in background
    for (let s = 0; s < 5; s++) {
      const sx = padW * (0.08 + s * 0.19);
      octx.fillStyle = 'rgba(15, 118, 110, 0.42)';
      octx.fillRect(sx, padH * 0.3, padW * 0.14, padH * 0.48);
      octx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      octx.strokeRect(sx, padH * 0.3, padW * 0.14, padH * 0.48);
    }
  } else if (theme === 'traffic') {
    // Hilarious Rush-Hour Traffic Jam ("Ngã Tư Kẹt Xe"!)
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#1E293B');
    sky.addColorStop(0.42, '#475569');
    sky.addColorStop(0.75, '#D97706');
    sky.addColorStop(1, '#111827');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Distant traffic jam bokeh (red tail lights & warm headlights!)
    for (let i = 0; i < 20; i++) {
      const lx = (i / 20) * padW + 18;
      const ly = padH * (0.64 + (i % 2) * 0.06);
      octx.fillStyle = i % 3 === 0 ? 'rgba(253, 224, 71, 0.55)' : 'rgba(239, 68, 68, 0.58)';
      octx.beginPath();
      octx.arc(lx, ly, 10 + (i % 3) * 5, 0, Math.PI * 2);
      octx.fill();
    }

    // Tall traffic signal pole silhouette
    octx.fillStyle = '#0F172A';
    octx.fillRect(padW * 0.84, padH * 0.12, 12, padH * 0.65);
    octx.fillRect(padW * 0.815, padH * 0.14, 48, 106);
    octx.fillStyle = '#EF4444';
    octx.beginPath();
    octx.arc(padW * 0.815 + 24, padH * 0.14 + 22, 12, 0, Math.PI * 2);
    octx.fill();
    octx.fillStyle = '#FACC15';
    octx.beginPath();
    octx.arc(padW * 0.815 + 24, padH * 0.14 + 54, 12, 0, Math.PI * 2);
    octx.fill();
    octx.fillStyle = '#22C55E';
    octx.beginPath();
    octx.arc(padW * 0.815 + 24, padH * 0.14 + 86, 12, 0, Math.PI * 2);
    octx.fill();
  } else {
    // Vibrant Comic Sunset Rooftop Arena ("Hoàng Hôn K24"!)
    const sky = octx.createLinearGradient(0, 0, 0, padH);
    sky.addColorStop(0, '#1E1B4B');
    sky.addColorStop(0.28, '#7C2D52');
    sky.addColorStop(0.58, '#EA580C');
    sky.addColorStop(0.76, '#FBBF24');
    sky.addColorStop(1, '#1E293B');
    octx.fillStyle = sky;
    octx.fillRect(0, 0, padW, padH);

    // Huge stylized comic sunset sun with subtle rings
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

  // Subtle top atmospheric scrim for crisp HUD legibility
  const topScrim = octx.createLinearGradient(0, 0, 0, padH * 0.24);
  topScrim.addColorStop(0, 'rgba(9, 13, 28, 0.56)');
  topScrim.addColorStop(1, 'rgba(9, 13, 28, 0)');
  octx.fillStyle = topScrim;
  octx.fillRect(0, 0, padW, padH * 0.24);

  cachedBgMap.set(theme, { canvas: off, w: padW, h: padH });
  return off;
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
  if (cached) {
    const parallaxX = Math.max(-65, Math.min(65, -camOffsetX * 0.14));
    ctx.drawImage(cached, -70 + parallaxX, 0);
  } else {
    ctx.fillStyle = '#2B343E';
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // Atmospheric volumetric beams on high-quality devices (skipped on weak phones for locked 60fps!)
  if (!lowQuality) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = stageTheme === 'neon' ? '#22D3EE' : '#FEF08A';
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

  // Drifting stylized puffy clouds (fewer on lowQuality)
  ctx.save();
  ctx.fillStyle = 'rgba(255, 237, 213, 0.26)';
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

let lastFloorGradCtx: CanvasRenderingContext2D | null = null;
let cachedFightGlow: CanvasGradient | null = null;
let cachedBeamGrad: CanvasGradient | null = null;
let cachedFloorGrad: CanvasGradient | null = null;

function drawArenaFloor(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  excitement = 0,
  theme: StageTheme = 'sunset',
  lowQuality = false
): void {
  // Festive overhead pennant flags swaying in the breeze!
  ctx.save();
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(40, 175);
  ctx.quadraticCurveTo(ARENA_WIDTH * 0.5, 232, ARENA_WIDTH - 40, 175);
  ctx.stroke();
  const flagColors = ['#E11D48', '#FBBF24', '#38BDF8', '#22C55E', '#A855F7'];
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

  // Animated cheering crowd silhouettes reacting dynamically to combos, parries, clashes & KO!
  ctx.save();
  const hype = Math.max(0, Math.min(1, excitement));
  const hopMult = 9 + hype * 18;
  const hopSpeed = 4.5 + hype * 7.5;
  const signTexts = ['K24!', 'ĐỈNH!', 'OHH!', 'QUÁ ĐÃ!'];
  for (let i = 0; i < 34; i++) {
    const cx = 65 + i * 48;
    const hop = Math.abs(Math.sin(timeSec * (hopSpeed + (i % 3)) + i)) * hopMult;
    ctx.fillStyle = hype > 0.55 && i % 4 === 0 ? '#1E293B' : '#090D16';
    // Crowd head + shoulders
    ctx.beginPath();
    ctx.arc(cx, GROUND_Y - 26 - hop, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y - 6 - hop * 0.6, 16, 16, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // Raised arms & colorful cheering signs during big moments (skipped on lowQuality for max FPS!)
    if (!lowQuality && hype > 0.32 && i % 5 === 1) {
      const signY = GROUND_Y - 62 - hop;
      ctx.fillStyle = i % 2 === 0 ? '#FDE047' : '#38BDF8';
      drawRoundedRect(ctx, cx - 18, signY - 12, 36, 18, 4);
      ctx.fill();
      ctx.fillStyle = '#071117';
      ctx.font = '900 10px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(signTexts[i % signTexts.length], cx, signY - 3);
    }
  }
  ctx.restore();

  // Soft bright atmospheric horizon glow behind fighters (cached gradient per ctx!)
  if (lastFloorGradCtx !== ctx || !cachedFightGlow || !cachedFloorGrad) {
    lastFloorGradCtx = ctx;
    cachedFightGlow = ctx.createLinearGradient(0, GROUND_Y - 210, 0, GROUND_Y + 6);
    cachedFightGlow.addColorStop(0, 'rgba(255, 247, 237, 0)');
    cachedFightGlow.addColorStop(0.65, 'rgba(255, 237, 213, 0.22)');
    cachedFightGlow.addColorStop(1, 'rgba(253, 224, 71, 0.30)');
    cachedFloorGrad = ctx.createLinearGradient(0, GROUND_Y - 8, 0, GROUND_Y + 220);
    cachedFloorGrad.addColorStop(0, '#334155');
    cachedFloorGrad.addColorStop(0.16, '#1E293B');
    cachedFloorGrad.addColorStop(1, '#0B1120');
    cachedBeamGrad = ctx.createLinearGradient(0, -250, 0, 12);
    cachedBeamGrad.addColorStop(0, 'rgba(253, 224, 71, 0)');
    cachedBeamGrad.addColorStop(0.6, 'rgba(253, 224, 71, 0.22)');
    cachedBeamGrad.addColorStop(1, 'rgba(253, 224, 71, 0.42)');
  }
  ctx.fillStyle = cachedFightGlow;
  ctx.fillRect(-160, GROUND_Y - 210, ARENA_WIDTH + 320, 216);
  ctx.fillStyle = cachedFloorGrad;
  ctx.fillRect(-160, GROUND_Y - 4, ARENA_WIDTH + 320, 230);

  // Glowing golden-teal top arena curb
  ctx.fillStyle = '#FBBF24';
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

  // Painted street lane stripes & center "K24" ring badge
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.25)';
  ctx.lineWidth = 4;
  ctx.setLineDash([36, 28]);
  ctx.beginPath();
  ctx.moveTo(80, GROUND_Y + 34);
  ctx.lineTo(ARENA_WIDTH - 80, GROUND_Y + 34);
  ctx.stroke();
  ctx.setLineDash([]);

  // Unique Jumpable One-Way Platforms per map (NO bounce pads, NO text labels!)
  const platforms = getStagePlatforms(theme);
  const deckStyle =
    theme === 'karaoke' ? { body: '#3B0764', trim: '#F472B6', trimHi: '#FDE047', post: 'rgba(244,114,182,0.45)' } :
    theme === 'wc' ? { body: '#F0FDFA', trim: '#14B8A6', trimHi: '#2DD4BF', post: 'rgba(20,184,166,0.5)' } :
    theme === 'traffic' ? { body: '#334155', trim: '#FACC15', trimHi: '#F59E0B', post: 'rgba(15,23,42,0.85)' } :
    theme === 'pasture' ? { body: '#78350F', trim: '#22C55E', trimHi: '#4ADE80', post: 'rgba(120,53,15,0.75)' } :
    theme === 'neon' ? { body: '#0F172A', trim: '#38BDF8', trimHi: '#E879F9', post: 'rgba(56,189,248,0.42)' } :
    { body: '#1E293B', trim: '#38BDF8', trimHi: '#FBBF24', post: 'rgba(15,23,42,0.72)' };

  for (const plat of platforms) {
    ctx.save();
    // Subtle themed support pillars underneath
    ctx.strokeStyle = deckStyle.post;
    ctx.lineWidth = theme === 'traffic' ? 10 : 6;
    ctx.beginPath();
    ctx.moveTo(plat.x + 22, plat.y + 18);
    ctx.lineTo(plat.x + 22, GROUND_Y);
    ctx.moveTo(plat.x + plat.w - 22, plat.y + 18);
    ctx.lineTo(plat.x + plat.w - 22, GROUND_Y);
    ctx.stroke();

    // Base shadow bevel
    ctx.fillStyle = '#090D16';
    drawRoundedRect(ctx, plat.x, plat.y + 4, plat.w, 20, 9);
    ctx.fill();

    // Main deck body
    ctx.fillStyle = deckStyle.body;
    ctx.strokeStyle = theme === 'wc' ? '#0F766E' : '#090D16';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, plat.x, plat.y, plat.w, 18, 8);
    ctx.fill();
    ctx.stroke();

    // Bright glowing top landing strip (high tier vs low tier accent)
    ctx.fillStyle = plat.y < 365 ? deckStyle.trimHi : deckStyle.trim;
    drawRoundedRect(ctx, plat.x + 3, plat.y + 1, plat.w - 6, 6, 3);
    ctx.fill();

    // Distinct thematic micro-details (dashed lane lines / tile grout / equalizer dots / rivets)
    if (theme === 'traffic' && plat.y > 400) {
      // Little dark wheels under car/bus roofs!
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

  // Glowing corner arena boundary pylons
  [68, ARENA_WIDTH - 68].forEach((px) => {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(px - 6, GROUND_Y - 56, 12, 56);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(px - 3, GROUND_Y - 50, 6, 16);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.arc(px, GROUND_Y - 42, 20, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawBoschPoloTorso(
  ctx: CanvasRenderingContext2D,
  torsoW: number,
  torsoH: number,
  isChubby: boolean,
  isMuscular: boolean
): void {
  const halfW = torsoW / 2;

  // Lower grey polo body (matching reference image 2)
  ctx.fillStyle = '#B8BCC4';
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  if (isChubby) {
    ctx.ellipse(0, -torsoH * 0.45, halfW * 1.18, torsoH * 0.56, 0, 0, Math.PI * 2);
  } else {
    drawRoundedRect(ctx, -halfW, -torsoH, torsoW, torsoH, isMuscular ? 10 : 8);
  }
  ctx.fill();
  ctx.stroke();

  // Crisp white upper chest yoke (signature BOSCH TGA polo detail from image 2!)
  ctx.save();
  ctx.beginPath();
  if (isChubby) {
    ctx.ellipse(0, -torsoH * 0.45, halfW * 1.15, torsoH * 0.54, 0, 0, Math.PI * 2);
  } else {
    drawRoundedRect(ctx, -halfW + 1, -torsoH + 1, torsoW - 2, torsoH - 2, 7);
  }
  ctx.clip();

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(-halfW * 1.3, -torsoH - 4, torsoW * 1.3, torsoH * 0.44);

  // Seam divider line between white yoke and grey body
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-halfW * 1.2, -torsoH * 0.57);
  ctx.lineTo(halfW * 1.2, -torsoH * 0.57);
  ctx.stroke();

  // Grey polo collar & button placket
  ctx.fillStyle = '#CBD0D8';
  ctx.fillRect(-5, -torsoH, 10, torsoH * 0.4);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, -torsoH + 10, 1.7, 0, Math.PI * 2);
  ctx.arc(0, -torsoH + 18, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Signature Red BOSCH logo + grey circular emblem on left chest
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.arc(7, -torsoH * 0.72, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#DC2626';
  ctx.font = '800 6.5px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BOSCH', 11.5, -torsoH * 0.68);
  ctx.restore();

  // Polo collar flaps
  ctx.fillStyle = '#C7CBD3';
  ctx.strokeStyle = '#1E293B';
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

function drawFighterBody(
  ctx: CanvasRenderingContext2D,
  fighterId: FighterId,
  opts: {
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
  const scale = spec.heightScale * 1.18;

  ctx.save();
  if (opts.flipAngle) {
    // 360-degree double-jump somersault spin around fighter torso center + crisp cyan wind ring!
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.62)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -68, 56, opts.flipAngle, opts.flipAngle + Math.PI * 1.35);
    ctx.stroke();
    ctx.translate(0, -68);
    ctx.rotate(opts.facing * opts.flipAngle);
    ctx.translate(0, 68);
  }
  ctx.scale(opts.facing * opts.squashX * scale, opts.squashY * scale);

  // Special Tire Transform for Bủ Ngao!
  if (opts.specialForm === 'tire') {
    const spin = opts.timeSec * 22;
    ctx.save();
    ctx.translate(0, -44);
    ctx.rotate(spin);
    // Outer black rubber tire
    ctx.fillStyle = '#18181B';
    ctx.strokeStyle = '#09090B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rubber tread notches
    ctx.fillStyle = '#27272A';
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(39, -5, 7, 10);
      ctx.restore();
    }

    // Alloy rim
    ctx.fillStyle = '#CBD5E1';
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
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
    return;
  }

  // Aura effects (Armor, Yoga Reflect, Speed Buff)
  if (opts.reflect) {
    ctx.save();
    ctx.strokeStyle = '#2DD4BF';
    ctx.fillStyle = 'rgba(45, 212, 191, 0.18)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -64, 62 + Math.sin(opts.timeSec * 10) * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Lotus petals underneath Lầy
    ctx.fillStyle = '#F472B6';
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

  // Công Chúa Bong Bóng (James Jesp Ultimate Transformation!) — shimmering bubble aura + orbiting bubbles!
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
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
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

  // Hypnotized sleepy-trance posture!
  if (opts.hypnotized) {
    bodyTilt = 0.14 + Math.sin(opts.timeSec * 6) * 0.05;
    bobY = Math.sin(opts.timeSec * 3.5) * 3;
  }

  // Body tilt & bobbing
  let bodyTilt = 0;
  let bobY = Math.sin(opts.timeSec * 5.2) * 2.2;
  if (opts.action === 'walk') {
    bodyTilt = 0.08;
    bobY = Math.abs(Math.sin(opts.walkCycle * 1.4)) * -5;
  } else if (opts.action === 'dash' || opts.specialForm === 'sprint') {
    bodyTilt = 0.24;
  } else if (opts.action === 'hurt') {
    bodyTilt = -0.26;
  } else if (opts.action === 'ko') {
    bodyTilt = -1.45;
  } else if (opts.action === 'attack' || opts.action === 'skill1') {
    bodyTilt = 0.16;
  } else if (opts.specialForm === 'aerobics') {
    bodyTilt = Math.sin(opts.timeSec * 24) * 0.22;
    bobY = -Math.abs(Math.sin(opts.timeSec * 18)) * 10;
  }

  ctx.translate(0, bobY);
  if (opts.action === 'ko') {
    ctx.translate(-12, -24);
  }
  ctx.rotate(bodyTilt);

  // Hilariously plump/puffy pear-shaped cartoon fighter proportions!
  const isChubby = spec.build === 'chubby';
  const isMuscular = spec.build === 'muscular';
  const isGrandpa = opts.specialForm === 'grandpa';
  const isYoga = opts.specialForm === 'yoga';
  const torsoW = isChubby ? 64 : isMuscular ? 58 : 52;
  const torsoH = isChubby ? 52 : 50;
  const hipY = -44;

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
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = isChubby ? 13 : isMuscular ? 12 : 10.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(offsetX, hipY);
    ctx.lineTo(offsetX + swingX, -10 - liftY);
    ctx.stroke();

    // Shoes
    const footX = offsetX + swingX;
    const footY = -6 - liftY;
    if (fighterId === 'chanh_tho') {
      // Signature White Adizero Evo SL Running Shoes!
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, footX - 10, footY - 8, 28, 13, 6);
      ctx.fill();
      ctx.stroke();
      // Sleek 3 black diagonal Adidas stripes
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.moveTo(footX - 1 + s * 4.5, footY - 6);
        ctx.lineTo(footX + 3 + s * 4.5, footY + 2);
        ctx.stroke();
      }
      // Subtle cyan Lightstrike sole glow
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(footX - 8, footY + 3, 24, 2.5);
    } else {
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, footX - 8, footY - 6, 21, 10, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(footX - 7, footY + 2, 19, 2);
    }
  };

  if (isYoga) {
    // Cross-legged lotus pose!
    ctx.strokeStyle = '#1E293B';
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
      // Dramatic HIGH KICK ("chân đá lên!") with glowing crescent smear!
      const kickSwing = Math.sin(opts.actionProgress * Math.PI);
      const kx = 10 + kickSwing * 46;
      const ky = -16 - kickSwing * 68;
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = isChubby ? 13 : isMuscular ? 12 : 10.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(7, hipY);
      ctx.lineTo(kx, ky);
      ctx.stroke();
      ctx.fillStyle = fighterId === 'chanh_tho' ? '#FFFFFF' : '#111827';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, kx - 8, ky - 8, 24, 12, 5);
      ctx.fill();
      ctx.stroke();
      // Glowing crescent kick arc
      ctx.save();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.8 * kickSwing;
      ctx.beginPath();
      ctx.arc(8, hipY - 10, 56, -1.15, 0.25);
      ctx.stroke();
      ctx.restore();
    } else {
      drawLeg(7, stride, opts.action === 'jump' ? 4 : Math.max(0, stride * 0.25));
    }
  }

  // 3-hit Normal Attack distinction:
  // comboStep === 0 -> Left (Back) Arm punches!
  // comboStep === 1 -> Right (Front) Arm punches!
  // comboStep === 2 -> High Kick (drawn above!)
  const isLeftPunch = opts.action === 'attack' && (opts.comboStep ?? 0) === 0;
  const isRightPunch = (opts.action === 'attack' && opts.comboStep === 1) || opts.action === 'skill1';
  const leftPunchReach = isLeftPunch ? Math.sin(opts.actionProgress * Math.PI) * 44 : 0;
  const punchReach = isRightPunch ? Math.sin(opts.actionProgress * Math.PI) * 42 : 0;

  ctx.save();
  ctx.translate(-torsoW * 0.36, hipY - torsoH + 10);
  // Grey polo sleeve
  ctx.fillStyle = '#AEB3BC';
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2.2;
  drawRoundedRect(ctx, -8, -4, 15, 16, 5);
  ctx.fill();
  ctx.stroke();
  // Skin arm
  ctx.strokeStyle = '#F5CBA7';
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
  } else if (isLeftPunch) {
    ctx.lineTo(18 + leftPunchReach, 4);
  } else {
    ctx.lineTo(-10 - punchReach * 0.15, 24);
  }
  ctx.stroke();
  if (isLeftPunch && leftPunchReach > 10) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(22 + leftPunchReach, 4, 10, -1.0, 1.0);
    ctx.stroke();
  }
  ctx.restore();

  // BOSCH TGA Uniform Polo Torso
  ctx.save();
  ctx.translate(0, hipY + 3);
  drawBoschPoloTorso(ctx, torsoW, torsoH, isChubby, isMuscular);
  ctx.restore();

  // Head & Neck
  const headY = hipY - torsoH - 18;
  ctx.fillStyle = '#F5CBA7';
  ctx.fillRect(-5, headY + 12, 10, 9);

  // Female Ponytail behind head for Chí Nho
  if (spec.hairStyle === 'ponytail') {
    ctx.fillStyle = spec.hairColor;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, headY - 4);
    ctx.quadraticCurveTo(-34, headY - 2 + Math.sin(opts.timeSec * 8) * 4, -28, headY + 22);
    ctx.quadraticCurveTo(-18, headY + 12, -12, headY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Plump comic round head with chubby cheeks!
  ctx.fillStyle = '#FAD3B2';
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, headY, isChubby ? 25 : 22.5, 21.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Chubby protruding cheek puff
  ctx.fillStyle = '#FAD3B2';
  ctx.beginPath();
  ctx.arc(14, headY + 4, 8, 0, Math.PI * 2);
  ctx.fill();

  // Hair (distinct layered silhouettes for all 10 fighters!)
  ctx.save();
  ctx.fillStyle = isGrandpa ? '#E5E7EB' : spec.hairColor;
  ctx.strokeStyle = '#0F172A';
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

  // Subtle hair specular highlight arc
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, headY - 6, 12, Math.PI * 1.25, Math.PI * 1.65);
  ctx.stroke();
  ctx.restore();

  // Signature headbands / ribbons / badges per fighter
  if (fighterId === 'bo_khang') {
    // Classic Vietnamese Nón Lá (conical hat) for Ông Trùm Chăn Bò & Vé Số!
    ctx.save();
    ctx.fillStyle = '#FDE68A';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-30, headY - 8);
    ctx.lineTo(0, headY - 34);
    ctx.lineTo(30, headY - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-18, headY - 18);
    ctx.lineTo(18, headY - 18);
    ctx.moveTo(-9, headY - 26);
    ctx.lineTo(9, headY - 26);
    ctx.stroke();
    ctx.restore();
  } else if (fighterId === 'chanh_tho') {
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(-19, headY - 12, 38, 5);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-19, headY - 10, 38, 1.5);
  } else if (fighterId === 'than_lan') {
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(-19, headY - 11, 38, 5.5);
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(10, headY - 8.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (fighterId === 'chi_nho') {
    // Rose bow tie at ponytail base
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.arc(-14, headY - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (fighterId === 'lay' && (opts.specialForm === 'aerobics' || opts.action === 'ult')) {
    ctx.fillStyle = '#EC4899';
    ctx.fillRect(-20, headY - 11, 40, 6);
    ctx.fillStyle = '#2DD4BF';
    ctx.fillRect(-20, headY - 8, 40, 2.5);
  } else if (fighterId === 'lay') {
    ctx.fillStyle = '#0D9488';
    ctx.fillRect(-20, headY - 11, 40, 4.5);
  }

  // Công Chúa Bong Bóng golden tiara + pink heart jewel + flared pink tutu skirt!
  if (isPrincess) {
    ctx.save();
    // Tiara crown on head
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
    // Pink gem center
    ctx.fillStyle = '#EC4899';
    ctx.beginPath();
    ctx.arc(0, headY - 25, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Flared pink princess tutu skirt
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

  // Expressive Eyes, Highlights & Eyebrows
  const isBlinking = opts.action === 'idle' && Math.sin(opts.timeSec * 1.9 + (spec.heightCm % 7)) > 0.96;
  ctx.fillStyle = '#0F172A';
  if (opts.action === 'ko') {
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
  } else if (opts.hypnotized) {
    // Hilarious hypnotic spinning spiral eyes!
    ctx.strokeStyle = '#9333EA';
    ctx.lineWidth = 2;
    [4, 13.5].forEach((ex) => {
      ctx.beginPath();
      const spin = opts.timeSec * 12;
      ctx.arc(ex, headY - 1, 3.8, spin, spin + Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, headY - 1, 1.8, -spin, -spin + Math.PI * 1.3);
      ctx.stroke();
    });
  } else if (isYoga || isBlinking) {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(4, headY - 1, 3.2, 0.1, Math.PI - 0.1);
    ctx.arc(13.5, headY - 1, 3.2, 0.1, Math.PI - 0.1);
    ctx.stroke();
  } else {
    // Crisp eye whites + dark iris + sparkle highlight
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

    // Dynamic Eyebrows matching combat state
    ctx.strokeStyle = isGrandpa ? '#CBD5E1' : '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (opts.action === 'attack' || opts.action === 'skill1' || opts.action === 'ult') {
      ctx.moveTo(0.5, headY - 7.5);
      ctx.lineTo(7, headY - 5);
      ctx.moveTo(17, headY - 7.5);
      ctx.lineTo(10.5, headY - 5);
    } else if (opts.action === 'hurt') {
      ctx.moveTo(0.5, headY - 5.5);
      ctx.lineTo(7, headY - 7.5);
      ctx.moveTo(17, headY - 5.5);
      ctx.lineTo(10.5, headY - 7.5);
    } else {
      ctx.moveTo(1, headY - 6.2);
      ctx.lineTo(7, headY - 6.2);
      ctx.moveTo(10.5, headY - 6.2);
      ctx.lineTo(16.5, headY - 6.2);
    }
    ctx.stroke();
  }

  // Subtle rosy cheek blush for Chí Nho & O Chán
  if (fighterId === 'chi_nho' || fighterId === 'o_chan') {
    ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-1, headY + 4, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.ellipse(16, headY + 4, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glasses for Bố Khang, James Jesp, O Chán, Lầy (and Grandpa Đạt Mít!)
  if (spec.hasGlasses || isGrandpa) {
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

  // HUGE Glossy Pouting Cartoon Lips ("MÔI CHỀ CHỀ" siêu hài hước!)
  const lipPuff =
    opts.action === 'attack' || opts.action === 'skill1' || opts.action === 'ult'
      ? 1.38
      : opts.action === 'hurt' || opts.action === 'ko'
        ? 1.25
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

  // Big plump lower lip sticking waaaay out ("chề ra")!
  ctx.fillStyle = '#F43F5E';
  ctx.strokeStyle = '#4C0519';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(2, 4.5, 11.5, 6.2, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Plump upper lip!
  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.ellipse(1.5, -1.8, 10.2, 4.6, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dark lip parting line / comical yelling mouth opening when attacking
  if (opts.action === 'attack' || opts.action === 'skill1' || opts.action === 'ult') {
    ctx.fillStyle = '#4C0519';
    ctx.beginPath();
    ctx.ellipse(2, 1, 6.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#4C0519';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-7, 1);
    ctx.quadraticCurveTo(2, 2.8, 11, 0.5);
    ctx.stroke();
  }

  // Shiny white cartoon lip-gloss highlight!
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(3.5, 5.2, 4.2, 1.5, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Grandpa White Beard for Đạt Mít (drawn underneath his big lips!)
  if (isGrandpa) {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2, headY + 13);
    ctx.quadraticCurveTo(10, headY + 33, 21, headY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Front Arm + Signature Props (Scissors for Chí Nho, Microphone for Bố Khang, Cane for Grandpa Đạt Mít!)
  ctx.save();
  ctx.translate(torsoW * 0.3, hipY - torsoH + 10);
  // Grey polo sleeve
  ctx.fillStyle = '#C2C6CE';
  ctx.strokeStyle = '#1E293B';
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
            : 12 - punchReach * 0.25;

  // Muscular bicep bump for Chí Nho!
  if (isMuscular) {
    ctx.fillStyle = '#F5CBA7';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(handX * 0.45, handY * 0.45 - 3, 12, 9, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.strokeStyle = '#F5CBA7';
  ctx.lineWidth = isMuscular ? 14 : isChubby ? 11.5 : 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(2, 8);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  // Signature Held Props!
  if (fighterId === 'chi_nho') {
    // Gleaming Giant Scissors always held by Chí Nho!
    const snipAngle =
      opts.action === 'attack' || opts.action === 'skill1' || opts.action === 'ult'
        ? Math.abs(Math.sin(opts.timeSec * 28)) * 0.42
        : 0.14;
    ctx.save();
    ctx.translate(handX + 4, handY);
    // Top blade
    ctx.save();
    ctx.rotate(-snipAngle);
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#0F172A';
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
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#0F172A';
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
    // Red ergonomic handles
    ctx.strokeStyle = '#E11D48';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(-6, -6, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-6, 6, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (fighterId === 'bo_khang') {
    // Fan of Lucky Lottery Tickets held by Bố Khang!
    ctx.save();
    ctx.translate(handX + 3, handY);
    [-0.32, 0, 0.32].forEach((ang, idx) => {
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = idx === 1 ? '#FDE047' : '#FEF08A';
      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, -4, -14, 15, 22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(-1, -10, 9, 4);
      ctx.restore();
    });
    ctx.restore();
  } else if (isGrandpa) {
    // Wooden Grandpa Cane for Đạt Mít!
    ctx.save();
    ctx.translate(handX + 4, handY);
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
    ctx.restore();
  } else if (fighterId === 'james_jesp') {
    if (isPrincess) {
      // Magical pink star wand for Công Chúa Bong Bóng!
      ctx.save();
      ctx.translate(handX + 2, handY);
      ctx.rotate(-0.45);
      ctx.strokeStyle = '#FBCFE8';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(22, -16);
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = '#EC4899';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(24, -18, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EC4899';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 24, -17.5);
      ctx.restore();
    } else {
      // Purple slick megaphone / hype prop for James Jesp
      ctx.save();
      ctx.translate(handX + 2, handY);
      ctx.rotate(-0.2);
      ctx.fillStyle = '#7C3AED';
      ctx.strokeStyle = '#0F172A';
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
    // Rising neon green comic stink wisps around Thụ Nginh
    ctx.save();
    ctx.strokeStyle = '#84CC16';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    const w = Math.sin(opts.timeSec * 6) * 4;
    ctx.beginPath();
    ctx.moveTo(handX - 18, handY + 28);
    ctx.quadraticCurveTo(handX - 12 + w, handY + 14, handX - 20, handY + 2);
    ctx.stroke();
    ctx.restore();
  } else if (fighterId === 'bu_ngao') {
    // Heavy black biker glove with steel knuckle studs
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(handX + 2, handY, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (fighterId === 'than_lan') {
    // Glowing mini spark-bomb emblem in hand
    ctx.save();
    ctx.fillStyle = '#18181B';
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(handX + 4, handY, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(handX + 8, handY - 8, 3.2 + Math.sin(opts.timeSec * 24) * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (fighterId === 'o_chan') {
    // Floating charm heart whistle aura
    ctx.fillStyle = '#EC4899';
    ctx.font = '800 15px sans-serif';
    ctx.fillText('♥', handX + 5, handY - 4 + Math.sin(opts.timeSec * 7) * 3);
  } else if (fighterId === 'chanh_tho') {
    // Sporty cyan wrist sweatband
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(handX - 7, handY - 4, 8, 8);
  } else if (fighterId === 'lay') {
    // Teal/pink yoga wristband
    ctx.fillStyle = '#14B8A6';
    ctx.fillRect(handX - 7, handY - 4, 8, 8);
  }

  ctx.restore();

  // Hypnotized spinning halo & trance text above head!
  if (opts.hypnotized) {
    ctx.save();
    ctx.strokeStyle = '#A855F7';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, headY - 30, 14, opts.timeSec * 8, opts.timeSec * 8 + Math.PI * 1.5);
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.font = '800 13px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MỘNG DU...', 0, headY - 42);
    ctx.restore();
  }

  // Confuse swirling stars above head (from James Jesp's lies)
  if (opts.confuse) {
    ctx.save();
    ctx.fillStyle = '#C084FC';
    ctx.font = '700 15px sans-serif';
    ctx.textAlign = 'center';
    const ox = Math.cos(opts.timeSec * 8) * 18;
    ctx.fillText('★ ? ★', ox, headY - 28);
    ctx.restore();
  }

  // Slow stink green tint ring (from Thụ Nginh's fart cloud)
  if (opts.slow) {
    ctx.save();
    ctx.strokeStyle = '#A3E635';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, headY - 22, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Crisp Hit Flash glow (no expensive source-atop composite stall!)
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

function drawProjectile(ctx: CanvasRenderingContext2D, p: ProjectileState, timeSec: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  const dir = p.vx >= 0 ? 1 : -1;

  switch (p.kind) {
    case 'fart_cloud':
    case 'fart_tsunami': {
      const pulse = 1 + Math.sin(timeSec * 8 + p.id) * 0.08;
      ctx.scale(pulse, pulse);
      ctx.globalAlpha = Math.min(0.86, Math.max(0.25, p.ttl / 1.2));
      ctx.fillStyle = p.color;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 + timeSec * 1.4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * p.radius * 0.4, Math.sin(a) * p.radius * 0.28, p.radius * 0.56, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = p.secondaryColor ?? '#D9F99D';
      ctx.beginPath();
      ctx.arc(0, -6, p.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      // Wavy stink lines
      ctx.strokeStyle = '#365314';
      ctx.lineWidth = 2.5;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 18, -p.radius * 0.55);
        ctx.quadraticCurveTo(i * 18 + 8, -p.radius * 0.85, i * 18 - 4, -p.radius * 1.15);
        ctx.stroke();
      }
      if (p.label) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 16px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.label, 0, 5);
      }
      break;
    }
    case 'scissor_wave':
    case 'mega_scissor': {
      ctx.scale(dir, 1);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.kind === 'mega_scissor' ? 12 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-p.radius * 0.6, -p.radius * 0.7);
      ctx.lineTo(p.radius * 0.7, p.radius * 0.7);
      ctx.moveTo(-p.radius * 0.6, p.radius * 0.7);
      ctx.lineTo(p.radius * 0.7, -p.radius * 0.7);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = p.kind === 'mega_scissor' ? 5 : 2.5;
      ctx.stroke();
      break;
    }
    case 'wind_gust': {
      ctx.scale(dir, 1);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(0, i * 12, p.radius * 0.8, -0.8, 0.8);
        ctx.stroke();
      }
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-p.radius, 0);
      ctx.lineTo(p.radius * 0.8, 0);
      ctx.stroke();
      break;
    }
    case 'music_note': {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 3;
      ctx.font = '900 38px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(p.label ?? '♪', 0, 0);
      ctx.fillText(p.label ?? '♪', 0, 0);
      break;
    }
    case 'cow_charge': {
      // Hilarious charging spotted cartoon cow!
      ctx.scale(dir, 1);
      const gallop = Math.sin(timeSec * 22 + p.id) * 6;
      const bob = Math.abs(Math.cos(timeSec * 22 + p.id)) * -6;
      ctx.translate(0, bob);

      // Legs galloping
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

      // Tail waving
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-36, -6);
      ctx.quadraticCurveTo(-52, -18 + gallop, -50, 6);
      ctx.stroke();

      // Plump cow body
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, -38, -22, 74, 42, 18);
      ctx.fill();
      ctx.stroke();

      // Classic black cow spots
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.ellipse(-16, -6, 13, 9, 0.3, 0, Math.PI * 2);
      ctx.ellipse(8, 2, 11, 8, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Cow head charging forward + golden bell!
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, 22, -30, 32, 30, 12);
      ctx.fill();
      ctx.stroke();
      // Pink muzzle
      ctx.fillStyle = '#FDA4AF';
      drawRoundedRect(ctx, 36, -15, 22, 16, 7);
      ctx.fill();
      ctx.stroke();
      // Nostrils
      ctx.fillStyle = '#881337';
      ctx.beginPath();
      ctx.arc(44, -8, 2.2, 0, Math.PI * 2);
      ctx.arc(52, -8, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Fierce eyes & horns
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(38, -22, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(28, -28);
      ctx.lineTo(24, -44);
      ctx.lineTo(35, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cow bell
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(28, 12, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (p.label) {
        ctx.scale(dir, 1);
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 4;
        ctx.font = '800 16px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeText(p.label, 0, -48);
        ctx.fillText(p.label, 0, -48);
      }
      break;
    }
    case 'lottery_ticket': {
      // Spinning colorful Vietnamese lottery ticket!
      ctx.rotate(timeSec * 14 * dir + p.id);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.secondaryColor ?? '#DC2626';
      ctx.lineWidth = 2.6;
      drawRoundedRect(ctx, -28, -14, 56, 28, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(-26, -12, 52, 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 7.5px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('VÉ SỐ K24', 0, -5.5);
      ctx.fillStyle = '#991B1B';
      ctx.font = '800 11px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label ?? '686868', 0, 6);
      break;
    }
    case 'hypno_spiral':
    case 'hypno_pendulum': {
      const r = p.radius * 0.85;
      const rot = timeSec * (p.kind === 'hypno_pendulum' ? 7 : 10);
      ctx.save();
      ctx.rotate(rot);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.kind === 'hypno_pendulum' ? 7 : 5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.35 + i * 0.28), i * 1.1, i * 1.1 + Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.strokeStyle = p.secondaryColor ?? '#FDE047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, -rot * 1.4, -rot * 1.4 + Math.PI * 1.3);
      ctx.stroke();
      ctx.restore();
      if (p.label) {
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 4;
        ctx.font = '800 15px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeText(p.label, 0, -r - 8);
        ctx.fillText(p.label, 0, -r - 8);
      }
      break;
    }
    case 'fake_gift': {
      const bounce = Math.abs(Math.sin(timeSec * 6)) * -6;
      ctx.translate(0, bounce);
      // Glowing bait aura
      ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 38 + Math.sin(timeSec * 12) * 4, 0, Math.PI * 2);
      ctx.fill();
      // Gift box body
      ctx.fillStyle = '#22C55E';
      ctx.strokeStyle = '#052E16';
      ctx.lineWidth = 2.8;
      drawRoundedRect(ctx, -22, -18, 44, 38, 6);
      ctx.fill();
      ctx.stroke();
      // Gold ribbon cross
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(-5, -18, 10, 38);
      ctx.fillRect(-22, -4, 44, 8);
      // Cute bow on top
      ctx.beginPath();
      ctx.arc(-7, -20, 6, 0, Math.PI * 2);
      ctx.arc(7, -20, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Bait label ("+50 HP FREE!")
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, -50, -48, 100, 22, 6);
      ctx.fill();
      ctx.strokeStyle = '#16A34A';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#15803D';
      ctx.font = '800 13px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label ?? '+50 HP FREE!', 0, -37);
      break;
    }
    case 'mic_feedback':
    case 'sonic_beam': {
      ctx.scale(dir, 1);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 1 ? '#FFFFFF' : p.color;
        ctx.lineWidth = p.kind === 'sonic_beam' ? 7 : 4;
        ctx.beginPath();
        ctx.arc(-18 + i * 16, 0, p.radius * (0.65 + i * 0.2), -0.95, 0.95);
        ctx.stroke();
      }
      if (p.label) {
        ctx.scale(dir, 1);
        ctx.fillStyle = '#FEF08A';
        ctx.font = '800 22px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.label, 0, -p.radius * 0.7);
      }
      break;
    }
    case 'boss_question': {
      // James Jesp's Guard-Breaking Flight Ticket ("E đặt vé r anh ơi!")
      const w = 166;
      const h = 44;
      ctx.fillStyle = '#991B1B';
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3.5;
      drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.font = '800 15px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label ?? 'E ĐẶT VÉ R ANH ƠI!', 0, 1);
      break;
    }
    case 'bubble_orb': {
      // Glossy iridescent soap bubble shot by Công Chúa Bong Bóng!
      const r = p.radius * (0.94 + Math.sin(timeSec * 12 + p.id) * 0.08);
      ctx.fillStyle = p.color === '#67E8F9' ? 'rgba(103, 232, 249, 0.34)' : 'rgba(244, 114, 182, 0.36)';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // White glossy crescent highlight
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
      if (p.label) {
        ctx.fillStyle = '#FCE7F3';
        ctx.font = '800 14px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.label, 0, -r - 8);
      }
      break;
    }
    case 'lie_bubble':
    case 'lie_tornado': {
      const w = p.kind === 'lie_tornado' ? 168 : 138;
      const h = p.kind === 'lie_tornado' ? 56 : 40;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3.5;
      drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4C1D95';
      ctx.font = '800 15px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label ?? 'TIN CHUẨN!', 0, 1);
      break;
    }
    case 'word_bomb':
    case 'word_mine': {
      // Cartoon bomb + explosive word bubble!
      ctx.fillStyle = '#18181B';
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 6, p.radius * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Glowing fuse spark
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(6, -p.radius * 0.52, 6 + Math.sin(timeSec * 30) * 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Speech tag
      if (p.label) {
        ctx.fillStyle = '#DC2626';
        drawRoundedRect(ctx, -58, -p.radius - 16, 116, 26, 8);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 14px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.label, 0, -p.radius - 3);
      }
      break;
    }
    case 'milk_bottle': {
      ctx.rotate(timeSec * 12 * dir);
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, -9, -14, 18, 28, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-9, -15, 18, 6);
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(0, -18, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'stroller': {
      ctx.scale(dir, 1);
      // Cute baby stroller pushed across arena
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.6;
      drawRoundedRect(ctx, -34, -22, 62, 30, 12);
      ctx.fill();
      ctx.stroke();
      // Hood
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(-10, -20, 22, Math.PI, Math.PI * 1.95);
      ctx.fill();
      ctx.stroke();
      // Peeking smiling baby head
      ctx.fillStyle = '#FAD3B2';
      ctx.beginPath();
      ctx.arc(10, -24, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(14, -25, 2, 0, Math.PI * 2);
      ctx.fill();
      // Wheels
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
      break;
    }
    case 'fangirl_rush': {
      // Pretty animated fangirl summoned by O Chán!
      ctx.scale(dir, 1);
      const runBob = Math.abs(Math.sin(timeSec * 18 + p.id)) * -6;
      ctx.translate(0, runBob);
      // Flowing long hair
      ctx.fillStyle = '#3B1E1E';
      ctx.beginPath();
      ctx.ellipse(-8, -16, 15, 24, 0.2, 0, Math.PI * 2);
      ctx.fill();
      // Stylish pink/coral dress
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(18, 22);
      ctx.lineTo(-18, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cute face
      ctx.fillStyle = '#FDE2CC';
      ctx.beginPath();
      ctx.arc(3, -24, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Sparkling eyes & rosy cheeks
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(8, -25, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.arc(6, -20, 3, 0, Math.PI * 2);
      ctx.fill();
      // Floating heart
      ctx.fillStyle = '#EC4899';
      ctx.font = '700 20px sans-serif';
      ctx.fillText('♥', 18, -32);
      break;
    }
    case 'heart_orb': {
      ctx.fillStyle = '#EC4899';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.font = '900 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText('♥', 0, 0);
      ctx.fillText('♥', 0, 0);
      break;
    }
    case 'disco_wave':
    case 'tire_shockwave': {
      ctx.strokeStyle = p.color;
      ctx.fillStyle = p.secondaryColor ?? 'rgba(20, 184, 166, 0.35)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (p.label) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 18px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.label, 0, 5);
      }
      break;
    }
  }
  // Clean crisp owner dot + tiny badge above projectile (NO messy dashed ring hiding the art!)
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
  const caster = state.fighters[slot] ?? state.fighters[0];
  if (!caster) return;

  const spec = getFighterSpec(caster.fighterId);
  const progress = 1 - timer / max; // 0 -> 1
  const slideIn = progress < 0.2 ? Math.sin((progress / 0.2) * Math.PI * 0.5) : progress > 0.85 ? (1 - progress) / 0.15 : 1;
  const bandH = Math.min(220, height * 0.36) * Math.max(0.08, slideIn);
  const bandY = height * 0.44;
  const facing = slot % 2 === 0 ? 1 : -1;

  ctx.save();
  // Darkened dramatic super-freeze backdrop
  ctx.fillStyle = `rgba(6, 10, 20, ${0.72 * slideIn})`;
  ctx.fillRect(0, 0, width, height);

  // Diagonal comic slash cut-in band
  ctx.translate(width * 0.5, bandY);
  ctx.rotate(-0.075 * facing);

  // Glowing outer rim borders
  ctx.fillStyle = '#FDE047';
  ctx.fillRect(-width * 0.75, -bandH * 0.5 - 8, width * 1.5, bandH + 16);

  ctx.save();
  ctx.beginPath();
  ctx.rect(-width * 0.75, -bandH * 0.5, width * 1.5, bandH);
  ctx.clip();

  // Saturated fighter gradient
  const grad = ctx.createLinearGradient(-width * 0.5, 0, width * 0.5, 0);
  grad.addColorStop(0, '#090D16');
  grad.addColorStop(0.5, spec.accentColor);
  grad.addColorStop(1, '#090D16');
  ctx.fillStyle = grad;
  ctx.fillRect(-width * 0.75, -bandH * 0.5, width * 1.5, bandH);

  // Roaring anime horizontal speed lines inside the slash panel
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

  // Giant zoomed-in fighter close-up portrait inside cut-in!
  const charX = -width * 0.24 * facing + (1 - slideIn) * -140 * facing;
  ctx.save();
  const portScale = Math.min(2.6, Math.max(1.5, bandH / 78));
  ctx.translate(charX, bandH * 0.85);
  ctx.scale(portScale, portScale);
  drawFighterBody(ctx, caster.fighterId, {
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

  // Screaming Ultimate Title & Fighter Name!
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

  // Zero-allocation camera center & spread loop across ALL living fighters (supports 1v1, 2v2 & custom!)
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
  if (!Number.isFinite(minX)) { minX = ARENA_WIDTH * 0.5; maxX = minX; }
  const midX = (minX + maxX) * 0.5;
  const separation = maxX - minX;

  // Dynamic fighting camera zoom & framing — guarantees ALL fighters ALWAYS stay on screen!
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

  // Dramatic Last-Hit / K.O. camera zoom punch!
  if ((state.lastHitZoomTimer ?? 0) > 0) {
    const zP = Math.min(1, (state.lastHitZoomTimer ?? 0) / 0.9);
    const focusX = state.lastHitFocusX ?? midX;
    targetCamX = targetCamX + (focusX - targetCamX) * 0.65 * zP;
    zoomAdjustedScale = targetScale * (1 + 0.34 * zP);
  }

  // Smooth exponential camera damping (eliminates micro-jitter during movement!)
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

  const shakeMag = state.shakeTrauma * state.shakeTrauma * 14;
  const shakeX = Math.sin(timeSec * 68) * shakeMag;
  const shakeY = Math.cos(timeSec * 57) * shakeMag * 0.7;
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
  const screenCenterX = width * 0.5 + shakeX;
  const screenGroundY = height * (isPortrait ? 0.72 : isShortLandscape ? 0.85 : 0.84) + shakeY;
  ctx.translate(screenCenterX - camWorldX * worldScale, screenGroundY - GROUND_Y * worldScale);
  ctx.scale(worldScale, worldScale);

  drawArenaFloor(ctx, timeSec, state.crowdExcitement ?? 0, activeTheme, Boolean(renderOpts?.lowQuality));

  // Render Chaos Items (Trà Sữa / Vé Số / Pin Bosch / Mũ Bảo Hiểm)
  if (state.items && state.items.length > 0) {
    for (const item of state.items) {
      const bob = Math.sin(timeSec * 6 + item.id) * 5;
      const iy = item.y - 24 + bob;
      ctx.save();
      ctx.translate(item.x, iy);
      const glowColor =
        item.kind === 'milk_tea' ? '#4ADE80' : item.kind === 'jackpot_ticket' ? '#FDE047' : item.kind === 'battery' ? '#38BDF8' : '#F59E0B';
      ctx.fillStyle = `${glowColor}33`;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + Math.sin(timeSec * 8) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      if (item.kind === 'milk_tea') {
        // Boba tea cup with straw & pearls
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
        ctx.fillStyle = '#B91C1C';
        ctx.font = '900 9px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ĐỘC ĐẮC', 0, 0);
      } else if (item.kind === 'battery') {
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.2;
        ctx.fillRect(-10, -12, 20, 24);
        ctx.strokeRect(-10, -12, 20, 24);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-4, -16, 8, 4);
        ctx.fillStyle = '#FDE047';
        ctx.fillText('⚡', 0, 1);
      } else {
        // Yellow Bosch safety helmet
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

  // Render Stage Environmental Hazard (Bò chạy / Sét Neon / Lốp Hoàng Hôn)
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
          hz.kind === 'cow_stampede' ? `⚠ BÒ HÚC ${arrow}` :
          hz.kind === 'flying_mic' ? `⚠ MICRO HÚ ${arrow}` :
          hz.kind === 'slip_soap' ? `⚠ XÀ BÔNG ${arrow}` :
          hz.kind === 'ninjalead_scooter' ? `⚠ XI-NHAN TRÁI RẼ PHẢI ${arrow}` :
          `⚠ LỐP LĂN ${arrow}`;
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
      // Wheels
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-26, 12, 16, 0, Math.PI * 2);
      ctx.arc(28, 12, 16, 0, Math.PI * 2);
      ctx.fill();
      // Scooter body + sun-cover cape silhouette
      ctx.fillStyle = '#E11D48';
      drawRoundedRect(ctx, -34, -18, 66, 26, 10);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(28, -24, 9, 0, Math.PI * 2); // Blinking blinker!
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

  // Ground Team Ring + HIGH-VISIBILITY Golden Hero Beacon for Local Controlled Fighter!
  const localSlot = renderOpts?.localSlot ?? null;
  for (const f of state.fighters) {
    const isMe = localSlot !== null && f.slot === localSlot;
    const fTeam = f.team ?? (f.slot % 2 === 0 ? 0 : 1);
    const tColor = fTeam === 0 ? '#38BDF8' : '#FB7185';
    const heightAboveGround = Math.max(0, GROUND_Y - f.y);
    const shadowScale = Math.max(0.35, 1 - heightAboveGround / 380);

    // Unmistakable golden spotlight column + rim halo directly on YOUR fighter
    if (isMe && !renderOpts?.hideCallouts) {
      ctx.save();
      ctx.translate(f.x, f.y);
      if (cachedBeamGrad) {
        ctx.fillStyle = cachedBeamGrad;
        ctx.beginPath();
        ctx.moveTo(-32, -250);
        ctx.lineTo(32, -250);
        ctx.lineTo(70, 12);
        ctx.lineTo(-70, 12);
        ctx.closePath();
        ctx.fill();
      }

      // Soft warm body rim oval behind local fighter so you NEVER lose track of yourself!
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

    // Non-controlled rings stay subtle so YOUR golden hero ring pops 3x brighter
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

      // 4 crisp golden ground compass chevrons rotating gently around your pedestal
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

  // Render Fighters (with sleek motion afterimage during dash/sprint/ult!)
  for (const f of state.fighters) {
    const progress = f.actionDuration > 0 ? 1 - f.actionTimer / f.actionDuration : 0;
    const isFast = f.action === 'dash' || f.specialForm === 'sprint' || (f.action === 'ult' && Math.abs(f.vx) > 250);
    if (isFast) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.translate(f.x - f.facing * 26, f.y);
      drawFighterBody(ctx, f.fighterId, {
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
    ctx.translate(f.x, f.y);
    drawFighterBody(ctx, f.fighterId, {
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
      // Highlight local controlled character with bold gold "▼ BẠN" badge!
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

  // Render Projectiles
  for (const p of state.projectiles) {
    drawProjectile(ctx, p, timeSec);
  }

  // Render Particles
  particles.render(ctx);

  // Render crisp pill-backed Comic Callouts (clean & readable, never visual clutter!)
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

  // Render full-screen Anime Ultimate Cut-In Intro OVER the arena during Super Freeze!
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
  // 6-Act Hollywood Action-Comedy Trailer Loop (11.4s) — ALL 6 maps, ALL 10 fighters!
  const LOOP = 11.4;
  const CUT1 = 1.9;  // Act 1 -> 2: Mid-Air Clash Freeze + Spider-Verse Impact Flash
  const CUT2 = 3.4;  // Act 2 -> 3: Karaoke Disco Chaos (Lầy, James Jesp, O Chán!)
  const CUT3 = 5.3;  // Act 3 -> 4: Traffic Ninja Lead -> WC Slip Smash-Cut!
  const CUT4 = 7.1;  // Act 4 -> 5: Thụ Nginh TỦM! TỦM! into Bủ Ngao Tire Face!
  const CUT5 = 8.9;  // Act 5 -> 6: Avengers V-Formation Finale on Pasture!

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

  // Instant zero-cost per-theme backdrop switch across ALL 6 maps via cachedBgMap!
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

  // Brief monochrome/high-contrast impact frame on the exact clash instant (SF6 / Spider-Verse feel!)
  const isImpactFrame = actIdx === 1 && actP < 0.085;
  if (isImpactFrame) {
    ctx.fillStyle = actP < 0.04 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(0, 0, width, height);
  }

  // Sweeping cinema volumetric spotlights matched to current act mood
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
  // On portrait phones, frame the trailer inside the wide open middle band between top title and bottom 2x2 buttons
  const groundY = isPortrait ? height * 0.62 : height * 0.8;
  const baseScale = isPortrait
    ? Math.min(width / 500, height / 900, 0.86)
    : Math.min(width / 1180, height / 640, 1.44);

  // Whip-pan camera offset & white flash right at each act boundary
  const distToEdge = Math.min(trailerT - actStart, actStart + actDur - trailerT);
  const cutFlash = distToEdge < 0.11 ? (1 - distToEdge / 0.11) * 0.78 : 0;
  const whipX = trailerT - actStart < 0.16 ? (1 - (trailerT - actStart) / 0.16) * (actIdx % 2 === 0 ? -90 : 90) : 0;

  // Floating cinema embers / gold dust drifting across all acts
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
    // ACTS 1 & 2: Dynamic Thunder Charge + Speed-Ramped Afterimages -> Spider-Verse Impact Freeze!
    const isAct1 = actIdx === 0;
    const zoom = isAct1 ? 1 + actP * 0.15 : 1.18 + Math.sin(actP * Math.PI) * 0.07;
    const tx = !isAct1 ? Math.sin(timeSec * 60) * (10 * (1 - actP * 0.5)) : 0;
    const ty = !isAct1 ? Math.cos(timeSec * 53) * (7 * (1 - actP * 0.5)) : 0;
    ctx.translate(centerX + whipX + tx, groundY + ty);
    ctx.rotate(isAct1 ? -0.036 : 0.02);
    ctx.scale(baseScale * zoom, baseScale * zoom);

    // Rotating radial speed lines focusing squarely onto clash point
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

    // Twin jagged Hollywood lightning bolts slamming into the arena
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

    // Fighters rushing together with afterimage ghosts
    const sep = isAct1 ? 265 - Math.pow(actP, 1.45) * 192 : 73 + actP * 18;
    const airY = isAct1 ? -Math.sin(actP * Math.PI * 0.5) * 62 : -64 - Math.sin(actP * Math.PI) * 16;

    if (isAct1) {
      // Glowing meteor charge trails
      ctx.save();
      ctx.globalAlpha = 0.45 + actP * 0.35;
      const goldTrail = ctx.createLinearGradient(-sep - 230, airY - 70, -sep, airY - 70);
      goldTrail.addColorStop(0, 'rgba(253, 224, 71, 0)');
      goldTrail.addColorStop(1, '#FDE047');
      ctx.fillStyle = goldTrail;
      ctx.beginPath();
      ctx.moveTo(-sep, airY - 122);
      ctx.lineTo(-sep - 230, airY - 94);
      ctx.lineTo(-sep - 196, airY - 36);
      ctx.lineTo(-sep, airY - 24);
      ctx.closePath();
      ctx.fill();

      const roseTrail = ctx.createLinearGradient(sep + 230, airY - 70, sep, airY - 70);
      roseTrail.addColorStop(0, 'rgba(244, 63, 94, 0)');
      roseTrail.addColorStop(1, '#F43F5E');
      ctx.fillStyle = roseTrail;
      ctx.beginPath();
      ctx.moveTo(sep, airY - 122);
      ctx.lineTo(sep + 230, airY - 94);
      ctx.lineTo(sep + 196, airY - 36);
      ctx.lineTo(sep, airY - 24);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Afterimage speed silhouettes (!lowQuality)
      if (!lowQuality) {
        for (const ghostIdx of [2, 1]) {
          ctx.save();
          ctx.globalAlpha = 0.16 * (3 - ghostIdx);
          ctx.translate(-sep - ghostIdx * 36, airY + ghostIdx * 4);
          ctx.rotate(0.18);
          drawFighterBody(ctx, 'bo_khang', {
            facing: 1, action: 'skill1', specialForm: 'none', walkCycle: timeSec * 14, timeSec,
            hitFlash: true, armor: false, reflect: false, speedBuff: true, confuse: false,
            hypnotized: false, slow: false, squashX: 1.12, squashY: 0.92, actionProgress: 0.5, comboStep: 1,
          });
          ctx.restore();

          ctx.save();
          ctx.globalAlpha = 0.16 * (3 - ghostIdx);
          ctx.translate(sep + ghostIdx * 36, airY + ghostIdx * 4);
          ctx.rotate(-0.18);
          drawFighterBody(ctx, 'chi_nho', {
            facing: -1, action: 'attack', specialForm: 'flex', walkCycle: timeSec * 14, timeSec,
            hitFlash: true, armor: false, reflect: false, speedBuff: false, confuse: false,
            hypnotized: false, slow: false, squashX: 1.14, squashY: 0.9, actionProgress: 0.5, comboStep: 2,
          });
          ctx.restore();
        }
      }
    }

    // Bố Khang (Left)
    ctx.save();
    ctx.translate(-sep, airY);
    ctx.rotate(0.18);
    drawFighterBody(ctx, 'bo_khang', {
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

    // Chí Nho (Right)
    ctx.save();
    ctx.translate(sep, airY);
    ctx.rotate(-0.18);
    drawFighterBody(ctx, 'chi_nho', {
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

    // Act 2: Chromatic Shockwave Explosion + Debris Shards + Impact Headline!
    if (!isAct1) {
      const blastR = 28 + actP * 255;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - actP * 0.65);
      // Chromatic aberration split rings (cyan + rose + pure white!)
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

      // Core lens star flare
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

      // Radial shattered debris sparks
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
    // ACT 3: Karaoke Disco Madness — Lầy, James Jesp & O Chán quẩy banh nóc!
    const zoom = 1.03 + actP * 0.1;
    ctx.translate(centerX + whipX, groundY);
    ctx.scale(baseScale * zoom, baseScale * zoom);

    // Rotating disco starburst behind the trio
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

    // Floating disco notes & confetti
    if (!lowQuality) {
      ctx.save();
      ctx.font = '900 26px sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 7; i++) {
        const nx = (i - 3) * 58 + Math.sin(timeSec * 5 + i) * 14;
        const ny = -140 - ((timeSec * 70 + i * 32) % 90);
        ctx.fillStyle = i % 2 === 0 ? '#FDE047' : '#F472B6';
        ctx.fillText(i % 2 === 0 ? '♪' : '♫', nx, ny);
      }
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 230, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    const montage: { id: FighterId; x: number; y: number; rot: number; facing: 1 | -1; action: 'skill1' | 'ult' | 'victory'; scale: number }[] = [
      { id: 'o_chan', x: -124, y: -Math.abs(Math.sin(timeSec * 8)) * 16, rot: 0.08, facing: 1, action: 'victory', scale: 0.92 },
      { id: 'james_jesp', x: 124, y: -Math.abs(Math.cos(timeSec * 8)) * 16, rot: -0.08, facing: -1, action: 'skill1', scale: 0.92 },
      { id: 'lay', x: 0, y: -10 - Math.abs(Math.sin(timeSec * 9)) * 22, rot: Math.sin(timeSec * 8) * 0.1, facing: 1, action: 'ult', scale: 1.04 },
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
        facing: m.facing, action: m.action, specialForm: 'none', walkCycle: timeSec * 10, timeSec,
        hitFlash: false, armor: false, reflect: m.id === 'lay', speedBuff: false,
        confuse: false, hypnotized: false, slow: false, squashX: 1.06, squashY: 0.95, actionProgress: 0.45,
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
    // ACT 4: Rapid Comedy Smash-Cut — Traffic Ninja Lead -> WC Slip Soap!
    ctx.translate(centerX + whipX, groundY);
    ctx.scale(baseScale * 1.06, baseScale * 1.06);

    if (!isWcHalf) {
      const subP = actP * 2;
      const sx = -260 + subP * 520;
      // Zooming Ninja Lead scooter with yellow blinker!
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

      // Chánh Thọ leaps dramatically above the scooter!
      ctx.save();
      ctx.translate(0, -108 - Math.sin(subP * Math.PI) * 34);
      ctx.rotate(0.14);
      drawFighterBody(ctx, 'chanh_tho', {
        facing: 1, action: 'jump', specialForm: 'none', walkCycle: 0, timeSec, hitFlash: false,
        armor: false, reflect: false, speedBuff: true, confuse: false, hypnotized: false, slow: false,
        squashX: 0.94, squashY: 1.08, actionProgress: 0.4,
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
      // WC Soap Slip gag — Đạt Mít & Thằn Lằn slipping over floating soap bubbles!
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
        facing: 1, action: 'hurt', specialForm: 'grandpa', walkCycle: 0, timeSec, hitFlash: false,
        armor: false, reflect: false, speedBuff: false, confuse: true, hypnotized: false, slow: false,
        squashX: 1.08, squashY: 0.92, actionProgress: 0.5,
      });
      ctx.restore();
      ctx.save();
      ctx.translate(86, -8);
      ctx.rotate(0.24 - Math.sin(timeSec * 16) * 0.08);
      drawFighterBody(ctx, 'than_lan', {
        facing: -1, action: 'hurt', specialForm: 'none', walkCycle: 0, timeSec, hitFlash: false,
        armor: false, reflect: false, speedBuff: false, confuse: true, hypnotized: false, slow: false,
        squashX: 1.08, squashY: 0.92, actionProgress: 0.5,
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
    // ACT 5: Iconic Comedy Trailer Drop — Thụ Nginh blasting TỦM! TỦM! into Bủ Ngao Tire Face!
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

    // Vibrating toxic stink wave rings radiating from the tire impact!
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
      facing: -1, action: 'idle', specialForm: 'none', walkCycle: 0, timeSec, hitFlash: false,
      armor: false, reflect: false, speedBuff: false, confuse: false, hypnotized: false, slow: false,
      squashX: 1 + puffPower * 0.2, squashY: 1 - puffPower * 0.14, actionProgress: 0,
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
    // ACT 5: Avengers-Style 2-Row V-Formation Hero Poster Finale!
    ctx.translate(centerX + whipX, groundY);
    ctx.scale(baseScale * (1.0 + actP * 0.09), baseScale * (1.0 + actP * 0.09));

    // Dramatic rotating golden sun rays behind the squad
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

    // Golden-cyan horizon flare + anamorphic lens streak + hexagonal bokeh dots!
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

    if (!lowQuality) {
      ctx.save();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      for (const [bx, by, br] of [[-210, -148, 12], [-140, -124, 7], [155, -88, 10], [225, -62, 15]]) {
        ctx.beginPath();
        ctx.arc(bx + Math.sin(timeSec + bx) * 6, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Reflective rooftop deck base
    ctx.fillStyle = 'rgba(6, 12, 22, 0.78)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 248, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Clean 6-hero V-formation (back row elevated behind front row; zero overlap even on 390px phones!)
    const squad: { id: FighterId; x: number; y: number; scale: number; facing: 1 | -1 }[] = [
      { id: 'than_lan', x: -138, y: -32, scale: 0.76, facing: 1 },
      { id: 'o_chan', x: 138, y: -32, scale: 0.76, facing: -1 },
      { id: 'dat_mit', x: 0, y: -42, scale: 0.8, facing: 1 },
      { id: 'bo_khang', x: -102, y: 0, scale: 0.9, facing: 1 },
      { id: 'chanh_tho', x: 102, y: 0, scale: 0.9, facing: -1 },
      { id: 'chi_nho', x: 0, y: 4, scale: 0.96, facing: 1 },
    ];
    for (const member of squad) {
      // Staggered spring-in entrance slide for each hero at the start of Act 5!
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

  // Subtle dark radial cinema vignette pulls focus straight into the trailer action
  if (!lowQuality && !isPortrait) {
    const vig = ctx.createRadialGradient(centerX, height * 0.5, Math.min(width, height) * 0.28, centerX, height * 0.5, Math.max(width, height) * 0.78);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(2, 6, 14, 0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // Trailer white cut-flash transition between acts
  if (cutFlash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${cutFlash})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Sleek cinema widescreen letterbox bars + gold hairline + minimal 5-dot trailer progress reel
  const barH = isPortrait ? 20 : Math.round(Math.min(38, height * 0.062));
  ctx.fillStyle = 'rgba(4, 8, 15, 0.94)';
  ctx.fillRect(0, 0, width, barH);
  ctx.fillRect(0, height - barH, width, barH);
  ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
  ctx.fillRect(0, barH - 1, width, 1);
  ctx.fillRect(0, height - barH, width, 1);

  // Subtle bottom trailer act indicator dots tucked cleanly inside the letterbox bar (6 acts!)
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

// Unique per-fighter cinematic entrance transition wiping smoothly into the live arena!
export function renderEntranceTransition(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fighterId: FighterId,
  progress: number, // 0 -> 1
  timeSec: number
): void {
  const spec = getFighterSpec(fighterId);
  const fadeOut = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);
  const ease = 1 - Math.pow(1 - Math.min(1, progress / 0.45), 3);

  ctx.save();
  ctx.globalAlpha = fadeOut;

  // Dynamic sweeping background curtain in fighter's signature color
  const wipeX = progress > 0.65 ? ((progress - 0.65) / 0.35) * width * 1.2 : 0;
  ctx.fillStyle = '#071117';
  ctx.fillRect(wipeX, 0, width, height);

  // Diagonal accent ribbon
  ctx.fillStyle = spec.accentColor;
  ctx.beginPath();
  ctx.moveTo(wipeX - width * 0.15, height * 0.35);
  ctx.lineTo(wipeX + width * 1.15, height * 0.22);
  ctx.lineTo(wipeX + width * 1.15, height * 0.76);
  ctx.lineTo(wipeX - width * 0.15, height * 0.89);
  ctx.closePath();
  ctx.fill();

  // Signature prop/effect motion unique to ALL 10 fighters!
  ctx.save();
  ctx.translate(width * 0.5, height * 0.5);
  if (fighterId === 'chi_nho') {
    // Gleaming giant scissor X-slash + spark burst!
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(-width * 0.52, -height * 0.34 * ease);
    ctx.lineTo(width * 0.52, height * 0.34 * ease);
    ctx.moveTo(-width * 0.52, height * 0.34 * ease);
    ctx.lineTo(width * 0.52, -height * 0.34 * ease);
    ctx.stroke();
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (fighterId === 'thu_nginh') {
    // Billowing lime fart cloud + wobbling mini tire gag!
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
    // Comic starburst explosion rings!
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
    // Idol spotlight rays + floating pink hearts!
    ctx.fillStyle = '#FBCFE8';
    ctx.font = '900 44px sans-serif';
    ctx.textAlign = 'center';
    for (let i = -2; i <= 2; i++) {
      ctx.fillText('♥', i * 100 * ease, Math.cos(timeSec * 7 + i) * 52);
    }
  } else if (fighterId === 'lay') {
    // Concentric rotating zen-disco mandala rings!
    ctx.strokeStyle = '#2DD4BF';
    ctx.lineWidth = 6;
    for (let r = 1; r <= 4; r++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 62 * ease, timeSec * 2 + r, timeSec * 2 + r + Math.PI * 1.4);
      ctx.stroke();
    }
  } else if (fighterId === 'chanh_tho') {
    // Supersonic wind tunnel lines!
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-width * 0.5, i * 32);
      ctx.lineTo(-width * 0.5 + width * 1.15 * ease, i * 32);
      ctx.stroke();
    }
  } else if (fighterId === 'bo_khang') {
    // Spinning golden jackpot lottery tickets + cow horn silhouette!
    ctx.fillStyle = '#FDE047';
    for (let i = -3; i <= 3; i++) {
      ctx.save();
      ctx.translate(i * 95 * (ease - 0.08), Math.sin(timeSec * 10 + i) * 44);
      ctx.rotate(timeSec * 7 + i);
      ctx.fillRect(-20, -10, 40, 20);
      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 2;
      ctx.strokeRect(-20, -10, 40, 20);
      ctx.restore();
    }
  } else if (fighterId === 'james_jesp') {
    // Flying Quảng Nam speech badges + KPI folder sheets!
    const words = ['MÔ!', 'TÊ!', 'RĂNG!', 'RỨA!', 'KPI?'];
    ctx.font = '900 italic 34px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < words.length; i++) {
      const wx = (i - 2) * 105 * ease;
      const wy = Math.sin(timeSec * 6 + i * 1.3) * 48 - 18;
      ctx.fillStyle = '#071117';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, wx - 38, wy - 20, 76, 36, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.fillText(words[i], wx, wy + 5);
    }
  } else if (fighterId === 'dat_mit') {
    // Golden grandpa cane shockwave + bouncing milk bottles!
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
    // Monster spinning tire slamming sparks!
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
    ctx.setLineDash([16, 16]);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Animated Fighter zooming in performing their UNIQUE signature pose & angle!
  const isPortrait = height > width * 1.05;
  const fX = width * (0.2 + ease * 0.3) - (progress > 0.65 ? (progress - 0.65) * 200 : 0);
  const fY = height * (isPortrait ? 0.65 : 0.72);
  const fScale = isPortrait ? Math.min(1.65, width / 250) : Math.min(2.1, Math.max(1.25, height / 340));
  const poseTilt =
    fighterId === 'chanh_tho' ? 0.16 :
    fighterId === 'thu_nginh' ? 0.12 :
    fighterId === 'chi_nho' ? -0.06 :
    fighterId === 'lay' ? Math.sin(timeSec * 5) * 0.08 :
    0;
  ctx.save();
  ctx.translate(fX, fY);
  ctx.rotate(poseTilt);
  ctx.scale(fScale, fScale);
  drawFighterBody(ctx, fighterId, {
    facing: fighterId === 'thu_nginh' ? -1 : 1,
    action:
      fighterId === 'chanh_tho' ? 'dash' :
      fighterId === 'lay' ? 'skill2' :
      fighterId === 'o_chan' || fighterId === 'james_jesp' ? 'victory' :
      fighterId === 'than_lan' ? 'ult' :
      'skill1',
    specialForm:
      fighterId === 'bu_ngao' ? 'tire' :
      fighterId === 'dat_mit' ? 'grandpa' :
      fighterId === 'lay' ? 'yoga' :
      fighterId === 'chi_nho' ? 'flex' :
      'none',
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

  // Big bold entrance line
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
  ctx.strokeText(`${spec.name.toUpperCase()} XUẤT TRẬN!`, width * 0.5, height * 0.84);
  ctx.fillText(`${spec.name.toUpperCase()} XUẤT TRẬN!`, width * 0.5, height * 0.84);
  ctx.restore();

  ctx.restore();
}

export function renderFighterPortrait(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fighterId: FighterId,
  timeSec: number
): void {
  const spec = getFighterSpec(fighterId);
  ctx.clearRect(0, 0, width, height);

  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    12,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  grad.addColorStop(0, `${spec.accentColor}44`);
  grad.addColorStop(1, '#0F1B24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle floor shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(width * 0.5, height * 0.88, width * 0.28, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  const scale = (height / 155) * 0.78;
  ctx.translate(width * 0.5, height * 0.87);
  ctx.scale(scale, scale);
  drawFighterBody(ctx, fighterId, {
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
