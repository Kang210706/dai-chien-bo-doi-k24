import type { MatchEvent } from './types.ts';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'circle' | 'spark' | 'ring' | 'heart' | 'note' | 'smoke' | 'slash' | 'star';
}

const POOL_SIZE = 320;

export class ParticlePool {
  readonly items: Particle[];
  private cursor = 0;

  constructor() {
    this.items = Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      color: '#FFFFFF',
      life: 0,
      maxLife: 0.4,
      gravity: 400,
      shape: 'circle',
    }));
  }

  clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
  }

  spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxLife: number,
    gravity = 420,
    shape: Particle['shape'] = 'circle'
  ): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.color = color;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.gravity = gravity;
    p.shape = shape;
  }

  burstFromEvent(ev: MatchEvent): void {
    const baseColor = ev.color ?? '#FACC15';
    const power = ev.intensity ?? 1;

    switch (ev.type) {
      case 'hit_light':
      case 'hit_heavy': {
        const count = ev.type === 'hit_heavy' ? 22 : 11;
        this.spawn(ev.x, ev.y, 0, 0, ev.type === 'hit_heavy' ? 50 : 28, baseColor, 0.28, 0, 'ring');
        this.spawn(ev.x, ev.y, 0, 0, ev.type === 'hit_heavy' ? 56 : 32, '#FFFFFF', 0.16, 0, 'slash');
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
          const speed = (160 + Math.random() * 320) * power;
          this.spawn(
            ev.x,
            ev.y,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed - 60,
            4.5 + Math.random() * 5.5,
            i % 3 === 0 ? '#FFFFFF' : baseColor,
            0.26 + Math.random() * 0.26,
            500,
            ev.type === 'hit_heavy' && i % 4 === 0 ? 'star' : 'spark'
          );
        }
        break;
      }
      case 'block': {
        this.spawn(ev.x, ev.y, 0, 0, 34, '#38BDF8', 0.22, 0, 'ring');
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawn(ev.x, ev.y, Math.cos(a) * 200, Math.sin(a) * 200, 4, '#BAE6FD', 0.25, 220, 'spark');
        }
        break;
      }
      case 'jump':
      case 'dash': {
        for (let i = 0; i < 6; i++) {
          this.spawn(
            ev.x + (Math.random() - 0.5) * 24,
            ev.y - 4,
            (Math.random() - 0.5) * 140,
            -20 - Math.random() * 70,
            6 + Math.random() * 6,
            '#E2E8F0',
            0.3 + Math.random() * 0.2,
            -40,
            'smoke'
          );
        }
        break;
      }
      case 'skill_fart': {
        for (let i = 0; i < 16; i++) {
          this.spawn(
            ev.x + (Math.random() - 0.5) * 35,
            ev.y + (Math.random() - 0.5) * 25,
            (Math.random() - 0.5) * 180,
            -40 - Math.random() * 90,
            10 + Math.random() * 14,
            i % 2 === 0 ? '#84CC16' : '#BEF264',
            0.55 + Math.random() * 0.4,
            -65,
            'smoke'
          );
        }
        break;
      }
      case 'skill_bomb':
      case 'ko': {
        this.spawn(ev.x, ev.y, 0, 0, 68, '#F97316', 0.34, 0, 'ring');
        for (let i = 0; i < 24; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 140 + Math.random() * 380;
          this.spawn(
            ev.x,
            ev.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 90,
            6 + Math.random() * 9,
            i % 3 === 0 ? '#FEF08A' : i % 3 === 1 ? '#F97316' : '#DC2626',
            0.35 + Math.random() * 0.35,
            450,
            i % 4 === 0 ? 'smoke' : 'spark'
          );
        }
        break;
      }
      case 'skill_fangirl': {
        for (let i = 0; i < 12; i++) {
          this.spawn(
            ev.x + (Math.random() - 0.5) * 40,
            ev.y + (Math.random() - 0.5) * 30,
            (Math.random() - 0.5) * 160,
            -70 - Math.random() * 120,
            9 + Math.random() * 6,
            i % 2 === 0 ? '#EC4899' : '#F9A8D4',
            0.6 + Math.random() * 0.35,
            -40,
            'heart'
          );
        }
        break;
      }
      case 'skill_sing':
      case 'skill_aerobics': {
        for (let i = 0; i < 10; i++) {
          this.spawn(
            ev.x + (Math.random() - 0.5) * 30,
            ev.y - 10,
            (Math.random() - 0.5) * 200,
            -80 - Math.random() * 130,
            10,
            i % 2 === 0 ? baseColor : '#FDE047',
            0.55 + Math.random() * 0.3,
            -30,
            'note'
          );
        }
        break;
      }
      case 'skill_cow': {
        for (let i = 0; i < 12; i++) {
          this.spawn(ev.x + (Math.random() - 0.5) * 40, ev.y + 10, (Math.random() - 0.5) * 180, -30 - Math.random() * 80, 8 + Math.random() * 6, '#D6D3D1', 0.4, -30, 'smoke');
        }
        break;
      }
      case 'skill_lottery': {
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 100 + Math.random() * 210;
          this.spawn(ev.x, ev.y, Math.cos(a) * sp, Math.sin(a) * sp - 90, 6, i % 2 === 0 ? '#FDE047' : '#EF4444', 0.5, 280, 'spark');
        }
        break;
      }
      case 'skill_hypno': {
        this.spawn(ev.x, ev.y, 0, 0, 56, '#A855F7', 0.4, 0, 'ring');
        this.spawn(ev.x, ev.y, 0, 0, 34, '#FDE047', 0.35, 0, 'ring');
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * 2 * i) / 12;
          this.spawn(ev.x, ev.y, Math.cos(a) * 165, Math.sin(a) * 165, 6, i % 2 === 0 ? '#A855F7' : '#FDE047', 0.5, 0, 'circle');
        }
        break;
      }
      case 'skill_bluff_trap': {
        this.spawn(ev.x, ev.y, 0, 0, 48, '#22C55E', 0.3, 0, 'ring');
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 120 + Math.random() * 240;
          this.spawn(ev.x, ev.y, Math.cos(a) * sp, Math.sin(a) * sp - 80, 6, i % 2 === 0 ? '#FDE047' : '#22C55E', 0.45, 360, 'spark');
        }
        break;
      }
      case 'clash': {
        this.spawn(ev.x, ev.y, 0, 0, 74, '#38BDF8', 0.28, 0, 'ring');
        this.spawn(ev.x, ev.y, 0, 0, 54, '#FFFFFF', 0.18, 0, 'slash');
        for (let i = 0; i < 18; i++) {
          const a = (Math.PI * 2 * i) / 18 + Math.random() * 0.2;
          const sp = 180 + Math.random() * 260;
          this.spawn(ev.x, ev.y, Math.cos(a) * sp, Math.sin(a) * sp, 6, i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#FDE047' : '#38BDF8', 0.36, 140, i % 2 === 0 ? 'star' : 'spark');
        }
        break;
      }
      case 'item_pickup': {
        this.spawn(ev.x, ev.y, 0, 0, 52, baseColor, 0.32, 0, 'ring');
        for (let i = 0; i < 14; i++) {
          const a = (Math.PI * 2 * i) / 14;
          this.spawn(ev.x, ev.y, Math.cos(a) * 140, Math.sin(a) * 140 - 90, 6.5, i % 2 === 0 ? '#FDE047' : baseColor, 0.45, -60, 'star');
        }
        break;
      }
      case 'heal':
      case 'reflect':
      case 'ult_cast': {
        this.spawn(ev.x, ev.y, 0, 0, 88, baseColor, 0.42, 0, 'ring');
        this.spawn(ev.x, ev.y, 0, 0, 56, '#FFFFFF', 0.28, 0, 'ring');
        for (let i = 0; i < 24; i++) {
          const a = (Math.PI * 2 * i) / 24;
          this.spawn(
            ev.x + Math.cos(a) * 28,
            ev.y + Math.sin(a) * 28,
            Math.cos(a) * (240 + (i % 3) * 80),
            Math.sin(a) * (240 + (i % 3) * 80) - 50,
            8,
            i % 2 === 0 ? baseColor : '#FDE047',
            0.55,
            -40,
            i % 3 === 0 ? 'star' : 'spark'
          );
        }
        break;
      }
      default: {
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawn(ev.x, ev.y, Math.cos(a) * 190, Math.sin(a) * 190, 5, baseColor, 0.3, 300, 'spark');
        }
      }
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = ratio;

      if (p.shape === 'ring') {
        const radius = p.size * (1.8 - ratio * 0.8);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, 6 * ratio);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'heart') {
        ctx.fillStyle = p.color;
        ctx.font = `700 ${Math.round(p.size * 1.8)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('♥', p.x, p.y);
      } else if (p.shape === 'note') {
        ctx.fillStyle = p.color;
        ctx.font = `700 ${Math.round(p.size * 1.9)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('♪', p.x, p.y);
      } else if (p.shape === 'smoke') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - ratio * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'slash') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(3, 10 * ratio);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.25 - ratio * 0.35), -0.9, 0.9);
        ctx.stroke();
      } else if (p.shape === 'star') {
        ctx.fillStyle = p.color;
        ctx.font = `900 ${Math.round(p.size * 2.1)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✦', p.x, p.y);
      } else if (p.shape === 'spark') {
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(-p.size * 1.4, -p.size * 0.35, p.size * 2.8, p.size * 0.7);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * ratio, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
