import { memo, useEffect, useRef } from 'react';
import { renderFighterPortrait } from '../game/renderer.ts';
import type { FighterId, SkinId } from '../game/types.ts';

interface FighterPortraitCanvasProps {
  fighterId: FighterId;
  skinId?: SkinId;
  width?: number;
  height?: number;
  animated?: boolean;
  className?: string;
}

export const FighterPortraitCanvas = memo(function FighterPortraitCanvas({
  fighterId,
  skinId = 'default',
  width = 160,
  height = 160,
  animated = false,
  className = '',
}: FighterPortraitCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Static thumbnails use dpr=1 for zero-lag Pick Phase; spotlight caps at 1.25 @ ~20fps
    const dpr = animated ? Math.min(window.devicePixelRatio || 1, 1.25) : 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!animated) {
      renderFighterPortrait(ctx, width, height, fighterId, 0.4, skinId);
      return;
    }

    const start = performance.now();
    let lastDraw = 0;
    let rafId = 0;
    const tick = (now: number) => {
      if (now - lastDraw >= 50) {
        lastDraw = now;
        renderFighterPortrait(ctx, width, height, fighterId, (now - start) / 1000, skinId);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafId);
  }, [fighterId, skinId, width, height, animated]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      aria-hidden="true"
      className={className}
      style={{ width: '100%', height: '100%', display: 'block' }}
    />
  );
});
