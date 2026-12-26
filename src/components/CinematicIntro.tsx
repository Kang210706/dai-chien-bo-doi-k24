import { FastForward, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { soundEngine } from '../game/audio.ts';

interface CinematicIntroProps {
  muted: boolean;
  onToggleMute: () => void;
  onComplete: () => void;
}

const TOTAL_DURATION = 7.5;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = clamp(x, 0, 1);
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutCubic(x: number): number {
  const t = clamp(x, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

function drawChubbySilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  lipScale: number,
  rimColor: string,
  fillColor: string,
  pose: 'looming' | 'flex' | 'non_la' | 'princess' | 'fart',
  timeSec: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Back rim glow (no shadowBlur!)
  ctx.fillStyle = rimColor;
  ctx.beginPath();
  ctx.ellipse(-4, -54, 42, 46, 0, 0, Math.PI * 2);
  ctx.fill();

  // Plump pear-shaped chubby torso
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = '#071117';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, -48, 38, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (pose === 'princess') {
    // Ruffled pink tutu skirt
    ctx.fillStyle = '#F472B6';
    ctx.beginPath();
    ctx.moveTo(-42, -24);
    ctx.quadraticCurveTo(-20, -4, 0, -16);
    ctx.quadraticCurveTo(20, -4, 42, -24);
    ctx.lineTo(28, -36);
    ctx.lineTo(-28, -36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Big round comic head
  ctx.fillStyle = fillColor;
  ctx.beginPath();
  ctx.arc(0, -106, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (pose === 'non_la') {
    // Iconic Vietnamese Nón Lá
    ctx.fillStyle = '#FCD34D';
    ctx.beginPath();
    ctx.moveTo(-44, -118);
    ctx.lineTo(0, -148);
    ctx.lineTo(44, -118);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (pose === 'princess') {
    // Sparkling tiara crown
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(-18, -126);
    ctx.lineTo(-10, -142);
    ctx.lineTo(0, -131);
    ctx.lineTo(10, -142);
    ctx.lineTo(18, -126);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (pose === 'flex') {
    // Ponytail + crimson bow
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.arc(-18, -126, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Giant flexed bicep
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.ellipse(-44, -72, 16, 13, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Expressive eyes
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-8, -110, 4.5, 0, Math.PI * 2);
  ctx.arc(9, -110, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#090D16';
  ctx.beginPath();
  ctx.arc(-7, -110, 2.2, 0, Math.PI * 2);
  ctx.arc(10, -110, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Signature hilarious oversized "Môi Chề Chề" pouty lips!
  const quiver = Math.sin(timeSec * 24) * 1.4;
  ctx.save();
  ctx.translate(4, -95 + quiver * 0.4);
  ctx.scale(lipScale, lipScale);
  ctx.fillStyle = '#F43F5E';
  ctx.strokeStyle = '#071117';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(2, 3, 13.5, 7.5, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(1, -3, 11.5, 5.2, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Glossy lip shine
  ctx.fillStyle = '#FFE4E6';
  ctx.beginPath();
  ctx.ellipse(-2, 1.5, 4.5, 1.8, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawCartoonCow(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, timeSec: number): void {
  ctx.save();
  ctx.translate(x, y + Math.sin(timeSec * 18) * 6);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#071117';
  ctx.lineWidth = 3.5;

  // Legs kicking
  const kick = Math.sin(timeSec * 22) * 10;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(-26, 12, 9, 22 + kick * 0.3);
  ctx.strokeRect(-26, 12, 9, 22 + kick * 0.3);
  ctx.fillRect(16, 12, 9, 22 - kick * 0.3);
  ctx.strokeRect(16, 12, 9, 22 - kick * 0.3);

  // Plump cow body
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Spots
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.ellipse(-10, -6, 11, 8, 0.3, 0, Math.PI * 2);
  ctx.ellipse(12, 4, 8, 7, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Head + horns + golden cowbell
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(36, -12, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.moveTo(28, -26);
  ctx.lineTo(22, -40);
  ctx.lineTo(34, -29);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(28, 8, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pink snout
  ctx.fillStyle = '#FDA4AF';
  ctx.beginPath();
  ctx.ellipse(46, -8, 10, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function CinematicIntro({ muted, onToggleMute, onComplete }: CinematicIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const finishIntro = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  // Key Event Isolation: capture phase + stopImmediatePropagation so Space/Enter/Esc skip NEVER triggers TitleScreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        soundEngine.unlock();
        soundEngine.playClick();
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const startTime = performance.now();
    let actTriggered = 0;
    let rafId = 0;

    const triggerActSound = (act: number) => {
      if (mutedRef.current) return;
      soundEngine.unlock();
      if (act === 1) {
        soundEngine.playSoundType('ult_cast');
      } else if (act === 2) {
        soundEngine.playSoundType('skill_cow');
        window.setTimeout(() => {
          if (!completedRef.current && !mutedRef.current) soundEngine.playSoundType('skill_fart');
        }, 850);
      } else if (act === 3) {
        soundEngine.playSoundType('clash');
        window.setTimeout(() => {
          if (!completedRef.current && !mutedRef.current) soundEngine.playSoundType('skill_fangirl');
        }, 320);
      } else if (act === 4) {
        soundEngine.playSoundType('victory');
      }
    };

    const drawFrame = (now: number) => {
      const t = (now - startTime) / 1000;
      if (t >= TOTAL_DURATION) {
        finishIntro();
        return;
      }

      const currentAct = t < 1.8 ? 1 : t < 3.8 ? 2 : t < 5.8 ? 3 : 4;
      if (currentAct > actTriggered) {
        actTriggered = currentAct;
        triggerActSound(currentAct);
      }

      const cx = width * 0.5;
      const cy = height * 0.5;
      const baseScale = clamp(Math.min(width, height) / 560, 0.72, 1.55);

      // Background per Act
      if (currentAct === 1) {
        // Dramatic storm cold-open
        const flash = (t > 0.32 && t < 0.44) || (t > 1.15 && t < 1.24) ? 0.35 : 0;
        ctx.fillStyle = flash > 0 ? '#1E293B' : '#050C14';
        ctx.fillRect(0, 0, width, height);

        // Diagonal anime wind streaks
        ctx.strokeStyle = 'rgba(103, 199, 192, 0.25)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 18; i++) {
          const sx = ((i * 173 + t * 920) % (width + 240)) - 120;
          const sy = ((i * 97) % height);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - 110, sy + 24);
          ctx.stroke();
        }

        // Looming big-lipped silhouettes
        const p = easeOutCubic(t / 1.4);
        const spread = 160 * baseScale * (1.2 - p * 0.2);
        drawChubbySilhouette(ctx, cx - spread, cy + 120 * baseScale, baseScale * 1.15, 1.2, '#38BDF8', '#0F172A', 'non_la', t);
        drawChubbySilhouette(ctx, cx + spread, cy + 120 * baseScale, baseScale * 1.15, 1.2, '#F43F5E', '#0F172A', 'flex', t);
        drawChubbySilhouette(ctx, cx, cy + 135 * baseScale, baseScale * 1.32, 1.35, '#FDE047', '#111827', 'looming', t);

        // Subtitle caption
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = `800 italic ${Math.round(24 * baseScale + 6)}px "Barlow Condensed", sans-serif`;
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#071117';
        ctx.lineWidth = 6;
        const cap = 'TẠI ĐẤU TRƯỜNG BOSCH K24...';
        ctx.strokeText(cap, cx, height * 0.78);
        ctx.fillText(cap, cx, height * 0.78);
        ctx.restore();
      } else if (currentAct === 2) {
        // Act 2: Comedic Reveal! Bố Khang's cows + vé số vs Chí Nho + Thụ Nginh photobomb!
        const lt = t - 1.8;
        ctx.fillStyle = '#0F2533';
        ctx.fillRect(0, 0, width, height);

        // Comic halftone radial stripes
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = 'rgba(253, 224, 71, 0.08)';
        for (let i = 0; i < 12; i++) {
          ctx.rotate((Math.PI * 2) / 12);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(width, -38);
          ctx.lineTo(width, 38);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        const whip = easeOutBack(clamp(lt / 0.45, 0, 1));
        // Bố Khang left + Cow + Vé số
        drawChubbySilhouette(
          ctx,
          cx - (165 - (1 - whip) * 260) * baseScale,
          cy + 110 * baseScale,
          baseScale * 1.25,
          1.45,
          '#FDE047',
          '#B8BCC4',
          'non_la',
          t
        );
        drawCartoonCow(ctx, cx - 20 * baseScale + lt * 70, cy + 55 * baseScale, baseScale * 0.95, t);

        // Flying lottery tickets
        for (let i = 0; i < 5; i++) {
          const tx = cx - 90 * baseScale + lt * (160 + i * 25);
          const ty = cy - 40 * baseScale + Math.sin(t * 9 + i) * 28;
          ctx.save();
          ctx.translate(tx, ty);
          ctx.rotate(t * 6 + i);
          ctx.fillStyle = '#FDE047';
          ctx.strokeStyle = '#DC2626';
          ctx.lineWidth = 2;
          ctx.fillRect(-14, -8, 28, 16);
          ctx.strokeRect(-14, -8, 28, 16);
          ctx.restore();
        }

        // Chí Nho right flexing
        drawChubbySilhouette(
          ctx,
          cx + (175 + (1 - whip) * 260) * baseScale,
          cy + 110 * baseScale,
          baseScale * 1.25,
          1.35,
          '#E11D48',
          '#B8BCC4',
          'flex',
          t
        );

        // Thụ Nginh photobomb after 0.7s with green fart cloud!
        if (lt > 0.7) {
          const fartP = easeOutBack(clamp((lt - 0.7) / 0.35, 0, 1));
          ctx.save();
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = '#84CC16';
          ctx.strokeStyle = '#14532D';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy - 28 * baseScale, 44 * baseScale * fartP, 0, Math.PI * 2);
          ctx.arc(cx - 28 * baseScale, cy - 18 * baseScale, 28 * baseScale * fartP, 0, Math.PI * 2);
          ctx.arc(cx + 28 * baseScale, cy - 18 * baseScale, 28 * baseScale * fartP, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = 'center';
          ctx.font = `900 italic ${Math.round(28 * baseScale)}px "Barlow Condensed", sans-serif`;
          ctx.fillStyle = '#FEF08A';
          ctx.strokeStyle = '#14532D';
          ctx.lineWidth = 5;
          ctx.strokeText('TỦM!!', cx, cy - 24 * baseScale);
          ctx.fillText('TỦM!!', cx, cy - 24 * baseScale);
          ctx.restore();
        }

        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = `800 italic ${Math.round(24 * baseScale + 6)}px "Barlow Condensed", sans-serif`;
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#071117';
        ctx.lineWidth = 6;
        const cap = 'CHĂN BÒ, BÁN VÉ SỐ... TỚI HƠI ĐỘC!!';
        ctx.strokeText(cap, cx, height * 0.8);
        ctx.fillText(cap, cx, height * 0.8);
        ctx.restore();
      } else if (currentAct === 3) {
        // Act 3: James Jesp transforms into Công Chúa Bong Bóng + Chaotic Freeze Clash!
        const lt = t - 3.8;
        ctx.fillStyle = lt < 0.14 ? '#FFFFFF' : '#2A0B2E';
        ctx.fillRect(0, 0, width, height);

        // Speed lines
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 24; i++) {
          const ang = (i / 24) * Math.PI * 2 + lt * 0.5;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * 90 * baseScale, Math.sin(ang) * 90 * baseScale);
          ctx.lineTo(Math.cos(ang) * Math.max(width, height), Math.sin(ang) * Math.max(width, height));
          ctx.stroke();
        }
        ctx.restore();

        // Iridescent soap bubbles everywhere!
        for (let i = 0; i < 14; i++) {
          const bx = cx + Math.sin(i * 1.7 + t * 2.4) * (width * 0.36);
          const by = cy + Math.cos(i * 2.3 + t * 1.9) * (height * 0.25);
          const br = (14 + (i % 4) * 8) * baseScale;
          ctx.save();
          ctx.strokeStyle = i % 2 === 0 ? '#67E8F9' : '#F472B6';
          ctx.fillStyle = 'rgba(244, 114, 182, 0.18)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.22, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const pop = easeOutBack(clamp(lt / 0.4, 0, 1));
        drawChubbySilhouette(ctx, cx, cy + 125 * baseScale, baseScale * 1.48 * pop, 1.5, '#67E8F9', '#FBCFE8', 'princess', t);

        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = `900 italic ${Math.round(28 * baseScale + 6)}px "Barlow Condensed", sans-serif`;
        ctx.fillStyle = '#F9A8D4';
        ctx.strokeStyle = '#4A044E';
        ctx.lineWidth = 7;
        const cap = 'TỚI NGÀY... CÔNG CHÚA BONG BÓNG!!';
        ctx.strokeText(cap, cx, height * 0.8);
        ctx.fillText(cap, cx, height * 0.8);
        ctx.restore();
      } else {
        // Act 4: Giant Title Slam "ĐẠI CHIẾN BỐ ĐỜI K24"
        const lt = t - 5.8;
        ctx.fillStyle = lt < 0.12 ? '#F8FAFC' : '#071117';
        ctx.fillRect(0, 0, width, height);

        const slam = easeOutBack(clamp(lt / 0.42, 0, 1));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(slam, slam);

        // Teal & Crimson accent bars
        ctx.fillStyle = '#3E9E98';
        ctx.fillRect(-180 * baseScale, 42 * baseScale, 240 * baseScale, 10 * baseScale);
        ctx.fillStyle = '#E11D48';
        ctx.fillRect(72 * baseScale, 42 * baseScale, 90 * baseScale, 10 * baseScale);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `900 italic ${Math.round(clamp(width * 0.088, 38, 86))}px "Barlow Condensed", sans-serif`;
        ctx.lineWidth = 12;
        ctx.strokeStyle = '#03080C';
        ctx.strokeText('ĐẠI CHIẾN BỐ ĐỜI K24', 0, -4);
        ctx.fillStyle = '#FDE047';
        ctx.fillText('ĐẠI CHIẾN BỐ ĐỜI K24', 0, -4);
        ctx.restore();
      }

      // Widescreen 2.39:1 cinema letterbox bars (fade out in final 0.5s)
      const barAlpha = t > TOTAL_DURATION - 0.5 ? clamp((TOTAL_DURATION - t) / 0.5, 0, 1) : 1;
      const barH = Math.round(height * 0.095);
      ctx.fillStyle = `rgba(2, 6, 10, ${barAlpha})`;
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div
      data-testid="cinematic-intro"
      className="fixed inset-0 z-40 bg-[#050C14] overflow-hidden select-none"
    >
      <canvas ref={canvasRef} className="fixed inset-0 w-full h-full block" />

      {/* Top Controls: Mute + Skip */}
      <div className="fixed top-[max(0.85rem,env(safe-area-inset-top))] right-[max(0.85rem,env(safe-area-inset-right))] z-50 flex items-center gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            soundEngine.unlock();
            onToggleMute();
          }}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="h-10 w-10 rounded-xl bg-[#0B1922]/90 border border-slate-500/60 text-slate-100 flex items-center justify-center cursor-pointer hover:bg-[#16303C]"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          data-testid="skip-intro-btn"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            soundEngine.unlock();
            soundEngine.playClick();
            finishIntro();
          }}
          className="h-10 px-4 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] border border-rose-300/70 text-white text-xs sm:text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5 shadow-lg cursor-pointer active:scale-95"
        >
          <span>Bỏ qua</span>
          <FastForward className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom hint */}
      <div className="fixed bottom-[max(0.7rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-50 text-[11px] font-semibold text-slate-300/80 pointer-events-none whitespace-nowrap">
        Nhấn Space / Enter / Bỏ qua để vào ngay
      </div>
    </div>
  );
}
