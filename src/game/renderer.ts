import { ARENA_PLATFORMS, ARENA_WIDTH, BOUNCE_PADS, GROUND_Y } from './engine.ts';
import type { ParticlePool } from './particles.ts';
import { getFighterSpec } from './roster.ts';
import type { FighterId, FighterState, MatchState, ProjectileState, StageTheme } from './types.ts';

let bgImage: HTMLImageElement | null = null;
let bgLoaded = false;
let cachedBgCanvas: HTMLCanvasElement | null = null;
let cachedBgW = 0;
let cachedBgH = 0;
let cachedBgTheme: StageTheme = 'sunset';

export function preloadStageAssets(): void {
  if (bgImage || typeof Image === 'undefined') return;
  bgImage = new Image();
  bgImage.src = '/assets/aistudio/image_c146b0af.png';
  bgImage.onload = () => {
    bgLoaded = true;
    cachedBgW = 0;
    cachedBgH = 0;
  };
}

function ensureCachedBackdrop(viewW: number, viewH: number, theme: StageTheme = 'sunset'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const padW = Math.ceil(viewW + 140);
  const padH = Math.ceil(viewH);
  if (cachedBgCanvas && cachedBgW === padW && cachedBgH === padH && cachedBgTheme === theme) {
    return cachedBgCanvas;
  }

  const off = cachedBgCanvas ?? document.createElement('canvas');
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

  cachedBgCanvas = off;
  cachedBgW = padW;
  cachedBgH = padH;
  cachedBgTheme = theme;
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

function drawArenaFloor(ctx: CanvasRenderingContext2D, timeSec: number): void {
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

  // Animated cheering crowd silhouettes along the arena fence!
  ctx.save();
  ctx.fillStyle = '#090D16';
  // Crowd spans full wider arena!
  for (let i = 0; i < 34; i++) {
    const cx = 65 + i * 48;
    const hop = Math.abs(Math.sin(timeSec * (4.5 + (i % 3)) + i)) * 9;
    // Crowd head + shoulders
    ctx.beginPath();
    ctx.arc(cx, GROUND_Y - 26 - hop, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y - 6 - hop * 0.6, 16, 16, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Soft bright atmospheric horizon glow behind fighters for instant figure-ground clarity!
  const fightGlow = ctx.createLinearGradient(0, GROUND_Y - 210, 0, GROUND_Y + 6);
  fightGlow.addColorStop(0, 'rgba(255, 247, 237, 0)');
  fightGlow.addColorStop(0.65, 'rgba(255, 237, 213, 0.22)');
  fightGlow.addColorStop(1, 'rgba(253, 224, 71, 0.30)');
  ctx.fillStyle = fightGlow;
  ctx.fillRect(-160, GROUND_Y - 210, ARENA_WIDTH + 320, 216);

  // Vibrant comic arena concrete floor with bold hazard stripes
  const floorGrad = ctx.createLinearGradient(0, GROUND_Y - 8, 0, GROUND_Y + 220);
  floorGrad.addColorStop(0, '#334155');
  floorGrad.addColorStop(0.16, '#1E293B');
  floorGrad.addColorStop(1, '#0B1120');
  ctx.fillStyle = floorGrad;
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

  // 3 Jumpable One-Way Platforms ("Chướng ngại vật để nhảy & combo!")
  for (const plat of ARENA_PLATFORMS) {
    ctx.save();
    // Subtle dark steel truss pillars underneath
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(plat.x + 22, plat.y + 18);
    ctx.lineTo(plat.x + 22, GROUND_Y);
    ctx.moveTo(plat.x + plat.w - 22, plat.y + 18);
    ctx.lineTo(plat.x + plat.w - 22, GROUND_Y);
    ctx.stroke();

    // Clean beveled minimalist platform deck with glowing trim & rivets (NO text!)
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, plat.x, plat.y + 4, plat.w, 20, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, plat.x, plat.y, plat.w, 18, 8);
    ctx.fill();
    ctx.stroke();

    // Bright glowing top landing strip
    const lipColor = plat.y < 360 ? '#FBBF24' : '#38BDF8';
    ctx.fillStyle = lipColor;
    drawRoundedRect(ctx, plat.x + 3, plat.y + 1, plat.w - 6, 5.5, 3);
    ctx.fill();

    // Metallic corner rivets for polished arcade feel
    ctx.fillStyle = '#64748B';
    for (let rx = plat.x + 14; rx <= plat.x + plat.w - 14; rx += 32) {
      ctx.beginPath();
      ctx.arc(rx, plat.y + 12, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2 Corner Spring Bounce Pads (BOING!)
  for (const pad of BOUNCE_PADS) {
    const pulse = Math.sin(timeSec * 8) * 2.5;
    ctx.save();
    // Spring coil
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pad.x - 16, GROUND_Y);
    ctx.lineTo(pad.x + 16, GROUND_Y - 7);
    ctx.lineTo(pad.x - 16, GROUND_Y - 14 - pulse * 0.5);
    ctx.stroke();

    // Bright bouncy tire cap
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, pad.x - pad.radius + 2, GROUND_Y - 20 - pulse, (pad.radius - 2) * 2, 13, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#7C2D12';
    ctx.font = '900 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▲', pad.x, GROUND_Y - 26 - pulse);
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
  }
): void {
  const spec = getFighterSpec(fighterId);
  const scale = spec.heightScale * 1.18;

  ctx.save();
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
      // James Jesp's Guard-Breaking Red KPI Folder Wave!
      const w = 156;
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
      ctx.fillText(p.label ?? 'TĂNG LƯƠNG CHƯA?', 0, 1);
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

  // Compute camera center & spread across ALL living fighters (supports 1v1 and 2v2 cleanly!)
  const living = state.fighters.filter((f) => f.action !== 'ko');
  const camList = living.length > 0 ? living : state.fighters;
  const minX = Math.min(...camList.map((f) => f.x));
  const maxX = Math.max(...camList.map((f) => f.x));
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
  const targetCamX = Math.max(minCam, Math.min(maxCam, midX)) + (renderOpts?.cameraBiasX ?? 0);

  // Smooth exponential camera damping (eliminates micro-jitter during movement!)
  if (smoothCamX === null || smoothCamScale === null || Math.abs(targetCamX - smoothCamX) > 420) {
    smoothCamX = targetCamX;
    smoothCamScale = targetScale;
  } else {
    const camLerp = 1 - Math.exp(-12 * frameDt);
    smoothCamX += (targetCamX - smoothCamX) * camLerp;
    smoothCamScale += (targetScale - smoothCamScale) * camLerp;
  }
  const camWorldX = smoothCamX;
  const worldScale = smoothCamScale;

  const shakeMag = state.shakeTrauma * state.shakeTrauma * 14;
  const shakeX = Math.sin(timeSec * 68) * shakeMag;
  const shakeY = Math.cos(timeSec * 57) * shakeMag * 0.7;
  const camOffsetX = camWorldX - ARENA_WIDTH * 0.5;

  drawStageBackdrop(
    ctx,
    width,
    height,
    camOffsetX,
    timeSec,
    state.ultFlashTimer,
    state.ultFlashColor,
    renderOpts?.stageTheme ?? state.stageTheme ?? 'sunset',
    Boolean(renderOpts?.lowQuality)
  );

  ctx.save();
  const screenCenterX = width * 0.5 + shakeX;
  const screenGroundY = height * (isPortrait ? 0.72 : isShortLandscape ? 0.85 : 0.84) + shakeY;
  ctx.translate(screenCenterX - camWorldX * worldScale, screenGroundY - GROUND_Y * worldScale);
  ctx.scale(worldScale, worldScale);

  drawArenaFloor(ctx, timeSec);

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
      const beam = ctx.createLinearGradient(0, f.y - 250, 0, f.y + 12);
      beam.addColorStop(0, 'rgba(253, 224, 71, 0)');
      beam.addColorStop(0.6, 'rgba(253, 224, 71, 0.22)');
      beam.addColorStop(1, 'rgba(253, 224, 71, 0.42)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(f.x - 32, f.y - 250);
      ctx.lineTo(f.x + 32, f.y - 250);
      ctx.lineTo(f.x + 70, f.y + 12);
      ctx.lineTo(f.x - 70, f.y + 12);
      ctx.closePath();
      ctx.fill();

      // Soft warm body rim oval behind local fighter so you NEVER lose track of yourself!
      const rimPulse = 1 + Math.sin(timeSec * 6) * 0.05;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y - 68, 48 * rimPulse, 74 * rimPulse, 0, 0, Math.PI * 2);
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
  // 4-Act Hollywood Superhero Movie Trailer Loop (6.8s)!
  const trailerT = timeSec % 6.8;
  const isAct1 = trailerT < 1.9;        // Epic Mid-Air Charge + Lightning Clash (Chí Nho vs Bố Khang)
  const isAct2 = trailerT >= 1.9 && trailerT < 3.4; // Slow-Mo Impact Explosion + Shockwave Freeze!
  const isAct3 = trailerT >= 3.4 && trailerT < 5.1; // Comedy Drop: Thụ Nginh TỦM! into Tire Face!
  // Act 4 (5.1 - 6.8s): Hero Rooftop Lineup + Lens Flare!

  // Per-act backdrop mood shifts make each cut hit like a real movie trailer!
  const stageTheme: StageTheme = isAct1 || isAct2 ? 'neon' : 'sunset';
  const stageAccent = isAct1 || isAct2 ? '#FDE047' : isAct3 ? '#84CC16' : '#38BDF8';
  drawStageBackdrop(
    ctx,
    width,
    height,
    Math.sin(timeSec * 0.45) * 48,
    timeSec,
    isAct2 ? 0.55 : 0,
    stageAccent,
    stageTheme,
    lowQuality
  );

  // Sweeping cinema volumetric spotlights matched to current act mood
  if (!lowQuality) {
    ctx.save();
    ctx.globalAlpha = isAct1 || isAct2 ? 0.16 : 0.14;
    const s1 = width * 0.65 + Math.sin(timeSec * 0.9) * width * 0.14;
    ctx.fillStyle = isAct3 ? '#BEF264' : isAct1 || isAct2 ? '#F43F5E' : '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(width * 0.35, 0);
    ctx.lineTo(width * 0.42, 0);
    ctx.lineTo(s1 + 140, height);
    ctx.lineTo(s1 - 120, height);
    ctx.closePath();
    ctx.fill();

    const s2 = width * 0.72 + Math.cos(timeSec * 0.7) * width * 0.12;
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(width * 0.92, 0);
    ctx.lineTo(width * 0.98, 0);
    ctx.lineTo(s2 + 120, height);
    ctx.lineTo(s2 - 140, height);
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

  // Smooth trailer flash cut between acts
  const actEdge = Math.min(
    Math.abs(trailerT - 1.9),
    Math.abs(trailerT - 3.4),
    Math.abs(trailerT - 5.1),
    Math.min(trailerT, 6.8 - trailerT)
  );
  const cutFlash = actEdge < 0.14 ? (1 - actEdge / 0.14) * 0.72 : 0;

  // Floating cinema embers drifting upward across all acts
  if (!lowQuality) {
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const ex = ((i * 197 + timeSec * (35 + (i % 5) * 14)) % (width + 40)) - 20;
      const ey = height - ((i * 131 + timeSec * (65 + (i % 4) * 22)) % (height + 40));
      ctx.fillStyle = i % 3 === 0 ? '#FDE047' : i % 3 === 1 ? '#FB923C' : '#38BDF8';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.8 + (i % 3) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  if (isAct1 || isAct2) {
    // Dynamic push-in zoom + micro tremor during clash!
    const actP = isAct1 ? trailerT / 1.9 : (trailerT - 1.9) / 1.5;
    const zoom = isAct1 ? 1 + actP * 0.14 : 1.18 + Math.sin(actP * Math.PI) * 0.06;
    const tx = isAct2 ? Math.sin(timeSec * 52) * 8 : 0;
    const ty = isAct2 ? Math.cos(timeSec * 47) * 6 : 0;
    ctx.translate(centerX + tx, groundY + ty);
    ctx.rotate(isAct1 ? -0.032 : 0.018);
    ctx.scale(baseScale * zoom, baseScale * zoom);

    // Stormy radial action lines converging at clash point!
    if (!lowQuality) {
      ctx.save();
      ctx.strokeStyle = isAct2 ? 'rgba(253, 224, 71, 0.5)' : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = isAct2 ? 4 : 2.5;
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI * 2) / 20 + timeSec * (isAct2 ? 0.6 : 2.2);
        const r0 = isAct2 ? 45 + actP * 110 : 75;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, -108 + Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * 380, -108 + Math.sin(a) * 380);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Jagged Hollywood lightning bolt slamming between fighters!
    if (isAct2 || trailerT > 1.35) {
      ctx.save();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = isAct2 ? 7 : 4;
      ctx.beginPath();
      ctx.moveTo(0, -340);
      ctx.lineTo(-22, -230);
      ctx.lineTo(18, -175);
      ctx.lineTo(-10, -110);
      ctx.lineTo(24, -40);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // Fighter distances: rushing toward center -> frozen mid-air clash!
    const sep = isAct1 ? 260 - Math.pow(actP, 1.5) * 185 : 75 + actP * 18;
    const airY = isAct1 ? -Math.sin(actP * Math.PI * 0.5) * 60 : -62 - Math.sin(actP * Math.PI) * 14;

    // Dual superhero charge speed trails behind Bố Khang (gold) and Chí Nho (rose/cyan)
    if (isAct1) {
      ctx.save();
      ctx.globalAlpha = 0.45 + actP * 0.3;
      const goldTrail = ctx.createLinearGradient(-sep - 220, airY - 70, -sep, airY - 70);
      goldTrail.addColorStop(0, 'rgba(253, 224, 71, 0)');
      goldTrail.addColorStop(1, '#FDE047');
      ctx.fillStyle = goldTrail;
      ctx.beginPath();
      ctx.moveTo(-sep, airY - 120);
      ctx.lineTo(-sep - 220, airY - 96);
      ctx.lineTo(-sep - 190, airY - 38);
      ctx.lineTo(-sep, airY - 26);
      ctx.closePath();
      ctx.fill();

      const roseTrail = ctx.createLinearGradient(sep + 220, airY - 70, sep, airY - 70);
      roseTrail.addColorStop(0, 'rgba(244, 63, 94, 0)');
      roseTrail.addColorStop(1, '#F43F5E');
      ctx.fillStyle = roseTrail;
      ctx.beginPath();
      ctx.moveTo(sep, airY - 120);
      ctx.lineTo(sep + 220, airY - 96);
      ctx.lineTo(sep + 190, airY - 38);
      ctx.lineTo(sep, airY - 26);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Bố Khang (Left) launching forward with golden aura!
    ctx.save();
    ctx.translate(-sep, airY);
    ctx.rotate(0.18);
    drawFighterBody(ctx, 'bo_khang', {
      facing: 1,
      action: isAct2 ? 'ult' : 'skill1',
      specialForm: 'none',
      walkCycle: timeSec * 14,
      timeSec,
      hitFlash: isAct2 && actP < 0.25,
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

    // Chí Nho (Right) slamming forward with gleaming giant scissors!
    ctx.save();
    ctx.translate(sep, airY);
    ctx.rotate(-0.18);
    drawFighterBody(ctx, 'chi_nho', {
      facing: -1,
      action: isAct2 ? 'ult' : 'attack',
      specialForm: 'flex',
      walkCycle: timeSec * 14,
      timeSec,
      hitFlash: isAct2 && actP < 0.25,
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

    // Act 2: Blinding Superpower Impact Shockwave Explosion!
    if (isAct2) {
      const blastR = 28 + actP * 240;
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(2, (1 - actP) * 18);
      ctx.globalAlpha = 1 - actP * 0.7;
      ctx.beginPath();
      ctx.arc(0, airY - 68, blastR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = Math.max(2, (1 - actP) * 12);
      ctx.beginPath();
      ctx.arc(0, airY - 68, blastR * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      // Core lens star flare
      const core = ctx.createRadialGradient(0, airY - 68, 4, 0, airY - 68, 130 * (1 - actP * 0.4));
      core.addColorStop(0, '#FFFFFF');
      core.addColorStop(0.35, '#FDE047');
      core.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, airY - 68, 130, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Radial comic sparks & shattered debris bursting outward from clash point
      if (!lowQuality) {
        ctx.save();
        for (let i = 0; i < 12; i++) {
          const ang = (i * Math.PI * 2) / 12 + (i % 2 === 0 ? 0.14 : -0.11);
          const dist = 36 + actP * (135 + (i % 3) * 58);
          const sx = Math.cos(ang) * dist;
          const sy = airY - 68 + Math.sin(ang) * dist;
          ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#FDE047' : '#F43F5E';
          ctx.globalAlpha = Math.max(0, 1 - actP * 0.85);
          ctx.beginPath();
          ctx.ellipse(sx, sy, 14 - actP * 8, 3.2, ang, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 italic 44px "Barlow Condensed", sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#071117';
      ctx.strokeText('ĐẠI CHIẾN BÙNG NỔ!', 0, -210);
      ctx.fillStyle = '#FDE047';
      ctx.fillText('ĐẠI CHIẾN BÙNG NỔ!', 0, -210);
      ctx.restore();
    }
  } else if (isAct3) {
    // Act 3: Iconic Comedy Trailer Beat — Thụ Nginh blasting TỦM! TỦM! into Bủ Ngao Tire Face!
    const breathZoom = 1.06 + Math.sin(timeSec * 1.4) * 0.04;
    ctx.translate(centerX, groundY);
    ctx.scale(baseScale * breathZoom, baseScale * breathZoom);

    const spotGrad = ctx.createRadialGradient(0, -110, 20, 0, -110, 260);
    spotGrad.addColorStop(0, 'rgba(190, 242, 100, 0.28)');
    spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spotGrad;
    ctx.beginPath();
    ctx.arc(0, -110, 260, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 245, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(132, 204, 22, 0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();

    const cycle = timeSec % 1.1;
    const isPuff = cycle < 0.28 || (cycle > 0.42 && cycle < 0.68);
    const puffPower = isPuff ? Math.sin(((cycle < 0.28 ? cycle : cycle - 0.42) / 0.28) * Math.PI) : 0;

    const thuX = -105 - puffPower * 10;
    ctx.save();
    ctx.translate(thuX, 0);
    ctx.rotate(isPuff ? 0.18 : 0.08);
    drawFighterBody(ctx, 'thu_nginh', {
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
    ctx.translate(0, -140 - puffPower * 18);
    ctx.scale(1 + puffPower * 0.32, 1 + puffPower * 0.32);
    ctx.font = '900 italic 40px "Barlow Condensed", sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#090D16';
    const word = cycle < 0.68 ? 'TỦM! TỦM!' : 'PFFFT~ THÚI!';
    ctx.strokeText(word, 0, 0);
    ctx.fillStyle = '#BEF264';
    ctx.fillText(word, 0, 0);
    ctx.restore();
  } else {
    // Act 4: Avengers-Style Hero Rooftop Squad Lineup!
    const actP = (trailerT - 5.1) / 1.7;
    ctx.translate(centerX, groundY);
    ctx.scale(baseScale * (1.02 + actP * 0.08), baseScale * (1.02 + actP * 0.08));

    // Dramatic glowing golden-cyan horizon flare behind the squad!
    const flare = ctx.createRadialGradient(0, -90, 20, 0, -90, 340);
    flare.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
    flare.addColorStop(0.45, 'rgba(56, 189, 248, 0.18)');
    flare.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(0, -90, 340, 0, Math.PI * 2);
    ctx.fill();

    // Horizontal anamorphic Hollywood lens flare streak!
    ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
    ctx.fillRect(-380, -110, 760, 6);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.fillRect(-260, -108, 520, 2);

    // Reflective rooftop deck + contact shadow base for Avengers-style squad poster!
    ctx.fillStyle = 'rgba(6, 12, 22, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 255, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const squad: { id: FighterId; x: number; scale: number; facing: 1 | -1 }[] = [
      { id: 'than_lan', x: -165, scale: 0.9, facing: 1 },
      { id: 'o_chan', x: 165, scale: 0.9, facing: -1 },
      { id: 'james_jesp', x: -75, scale: 1.0, facing: 1 },
      { id: 'chanh_tho', x: 75, scale: 1.0, facing: -1 },
    ];
    for (const member of squad) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(member.x, 4, 34 * member.scale, 8 * member.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(member.x, -Math.sin(timeSec * 3 + member.x) * 4);
      ctx.scale(member.scale, member.scale);
      drawFighterBody(ctx, member.id, {
        facing: member.facing,
        action: 'victory',
        specialForm: 'none',
        walkCycle: 0,
        timeSec,
        hitFlash: false,
        armor: false,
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

  // Trailer white cut-flash transition between scenes
  if (cutFlash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${cutFlash})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Sleek cinema widescreen letterbox bars framing the trailer like a blockbuster!
  const barH = isPortrait ? 20 : Math.round(Math.min(38, height * 0.062));
  ctx.fillStyle = 'rgba(4, 8, 15, 0.92)';
  ctx.fillRect(0, 0, width, barH);
  ctx.fillRect(0, height - barH, width, barH);
  ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
  ctx.fillRect(0, barH - 1, width, 1);
  ctx.fillRect(0, height - barH, width, 1);
}

const ENTRANCE_LINES: Record<FighterId, string> = {
  chi_nho: 'XOẸT! CẮT ĐÔI SÂN ĐẤU!',
  thu_nginh: 'TỦM! DỌN ĐƯỜNG BẰNG KHÓI XANH!',
  chanh_tho: 'EVO SL — VÈO QUA MÀN!',
  bo_khang: 'ÙM BÒ! MUA VÉ SỐ CHIỀU NAY!',
  james_jesp: 'MÔ TÊ RĂNG RỨA HẢ SẾP?!',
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

  // Signature prop/effect motion unique to each fighter!
  ctx.save();
  ctx.translate(width * 0.5, height * 0.52);
  if (fighterId === 'chi_nho') {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-width * 0.5, -height * 0.3 * ease);
    ctx.lineTo(width * 0.5, height * 0.3 * ease);
    ctx.moveTo(-width * 0.5, height * 0.3 * ease);
    ctx.lineTo(width * 0.5, -height * 0.3 * ease);
    ctx.stroke();
  } else if (fighterId === 'thu_nginh') {
    ctx.fillStyle = 'rgba(163, 230, 53, 0.55)';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(i * 95 * ease, Math.sin(timeSec * 8 + i) * 28, 72 + Math.abs(i) * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fighterId === 'than_lan') {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.5)';
    ctx.beginPath();
    ctx.arc(0, 0, 80 + ease * 260, 0, Math.PI * 2);
    ctx.fill();
  } else if (fighterId === 'o_chan') {
    ctx.fillStyle = '#FBCFE8';
    ctx.font = '900 42px sans-serif';
    ctx.textAlign = 'center';
    for (let i = -2; i <= 2; i++) {
      ctx.fillText('♥', i * 110 * ease, Math.cos(timeSec * 7 + i) * 48);
    }
  } else if (fighterId === 'lay') {
    ctx.strokeStyle = '#2DD4BF';
    ctx.lineWidth = 6;
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 70 * ease, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (fighterId === 'chanh_tho') {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-width * 0.5, i * 36);
      ctx.lineTo(-width * 0.5 + width * 1.1 * ease, i * 36);
      ctx.stroke();
    }
  } else if (fighterId === 'bo_khang') {
    // Golden lottery tickets sweeping diagonally
    ctx.fillStyle = '#FDE047';
    for (let i = -2; i <= 2; i++) {
      ctx.save();
      ctx.translate(i * 115 * (ease - 0.1), Math.sin(timeSec * 10 + i) * 40);
      ctx.rotate(timeSec * 6 + i);
      ctx.fillRect(-20, -10, 40, 20);
      ctx.restore();
    }
  } else if (fighterId === 'bu_ngao') {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc((progress - 0.5) * width * 1.1, 0, 72, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Animated Fighter zooming in performing their signature action!
  const fX = width * (0.18 + ease * 0.32) - (progress > 0.65 ? (progress - 0.65) * 200 : 0);
  const fScale = Math.min(2.1, Math.max(1.25, height / 340));
  ctx.save();
  ctx.translate(fX, height * 0.72);
  ctx.scale(fScale, fScale);
  drawFighterBody(ctx, fighterId, {
    facing: 1,
    action: fighterId === 'chanh_tho' ? 'dash' : fighterId === 'lay' ? 'skill2' : 'skill1',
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
    armor: false,
    reflect: fighterId === 'lay',
    speedBuff: fighterId === 'chanh_tho',
    confuse: false,
    hypnotized: false,
    slow: false,
    squashX: 1 + (1 - ease) * 0.25,
    squashY: 1 - (1 - ease) * 0.14,
    actionProgress: 0.45,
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
