import { getSkinDef } from './skins.ts';
import type { MatchEvent, SkinVfxStyle } from './types.ts';

export type ParticleShape =
  | 'circle'
  | 'spark'
  | 'ring'
  | 'heart'
  | 'note'
  | 'smoke'
  | 'slash'
  | 'star'
  | 'petal'
  | 'pixel'
  | 'confetti'
  | 'bubble'
  | 'crystal';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  secondaryColor: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: ParticleShape;
  rot: number;
  spin: number;
}

const POOL_SIZE = 320;
const CONFETTI_COLORS = ['#FDE047', '#F43F5E', '#38BDF8', '#4ADE80', '#A855F7', '#FB923C'];

function shapeForVfxStyle(style: SkinVfxStyle, index: number, fallback: ParticleShape): ParticleShape {
  switch (style) {
    case 'sakura_blade':
      return index % 2 === 0 ? 'petal' : 'slash';
    case 'neon_arc':
      return index % 3 === 0 ? 'pixel' : index % 2 === 0 ? 'slash' : 'spark';
    case 'golden_spark':
      return index % 2 === 0 ? 'star' : 'spark';
    case 'bubble_pop':
      return index % 3 === 0 ? 'star' : 'bubble';
    case 'toxic_flame':
      return index % 2 === 0 ? 'smoke' : 'bubble';
    case 'frost_crystal':
      return index % 2 === 0 ? 'crystal' : 'star';
    case 'confetti_party':
      return index % 3 === 0 ? 'star' : 'confetti';
    case 'inferno':
      return index % 3 === 0 ? 'smoke' : 'spark';
    case 'retro_pixel':
      return index % 3 === 0 ? 'star' : 'pixel';
    default:
      return fallback;
  }
}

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
      secondaryColor: '#FFFFFF',
      life: 0,
      maxLife: 0.4,
      gravity: 400,
      shape: 'circle',
      rot: 0,
      spin: 0,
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
    shape: ParticleShape = 'circle',
    secondaryColor = '#FFFFFF',
    spin = 0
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
    p.secondaryColor = secondaryColor;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.gravity = gravity;
    p.shape = shape;
    p.rot = Math.atan2(vy, vx);
    p.spin = spin;
  }

  burstFromEvent(ev: MatchEvent): void {
    const skin = ev.fighterId ? getSkinDef(ev.fighterId, ev.skinId) : null;
    const vfxStyle: SkinVfxStyle = skin?.vfxStyle ?? 'standard';
    const baseColor = skin ? skin.accentColor : (ev.color ?? '#FACC15');
    const secColor = skin ? skin.secondaryColor : '#FFFFFF';
    const power = ev.intensity ?? 1;

    switch (ev.type) {
      case 'hit_light':
      case 'hit_heavy': {
        const count = ev.type === 'hit_heavy' ? 22 : 11;
        this.spawn(ev.x, ev.y, 0, 0, ev.type === 'hit_heavy' ? 52 : 30, baseColor, 0.28, 0, 'ring', secColor);
        this.spawn(ev.x, ev.y, 0, 0, ev.type === 'hit_heavy' ? 58 : 34, secColor, 0.17, 0, 'slash', baseColor);
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
          const speed = (160 + Math.random() * 320) * power;
          const shape = shapeForVfxStyle(
            vfxStyle,
            i,
            ev.type === 'hit_heavy' && i % 4 === 0 ? 'star' : 'spark'
          );
          const col =
            vfxStyle === 'confetti_party'
              ? CONFETTI_COLORS[i % CONFETTI_COLORS.length]
              : i % 3 === 0
                ? '#FFFFFF'
                : i % 2 === 0
                  ? baseColor
                  : secColor;
          this.spawn(
            ev.x,
            ev.y,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed - 60,
            4.5 + Math.random() * 5.5,
            col,
            0.26 + Math.random() * 0.26,
            shape === 'petal' || shape === 'bubble' || shape === 'confetti' ? 180 : 500,
            shape,
            secColor,
            (Math.random() - 0.5) * 12
          );
        }
        break;
      }
      case 'block': {
        this.spawn(ev.x, ev.y, 0, 0, 34, '#38BDF8', 0.22, 0, 'ring', '#BAE6FD');
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.3;
          this.spawn(ev.x, ev.y, Math.cos(a) * 200, Math.sin(a) * 200, 4.5, '#BAE6FD', 0.25, 220, 'crystal');
        }
        break;
      }
      case 'jump':
      case 'dash': {
        const dashShape = vfxStyle === 'retro_pixel' ? 'pixel' : vfxStyle === 'bubble_pop' ? 'bubble' : 'smoke';
        for (let i = 0; i < 6; i++) {
          this.spawn(
            ev.x + (Math.random() - 0.5) * 24,
            ev.y - 4,
            (Math.random() - 0.5) * 140,
            -20 - Math.random() * 70,
            6 + Math.random() * 6,
            skin && skin.id !== 'default' && i % 2 === 0 ? secColor : '#E2E8F0',
            0.3 + Math.random() * 0.2,
            -40,
            dashShape
          );
        }
        break;
      }
      case 'skill_fart': {
        const colA = skin && skin.id !== 'default' ? baseColor : '#84CC16';
        const colB = skin && skin.id !== 'default' ? secColor : '#BEF264';
        for (let i = 0; i < 16; i++) {
          const sh = vfxStyle === 'inferno' && i % 3 === 0 ? 'spark' : vfxStyle === 'sakura_blade' && i % 3 === 0 ? 'petal' : 'smoke';
          this.spawn(
            ev.x + (Math.random() - 0.5) * 35,
            ev.y + (Math.random() - 0.5) * 25,
            (Math.random() - 0.5) * 180,
            -40 - Math.random() * 90,
            10 + Math.random() * 14,
            i % 2 === 0 ? colA : colB,
            0.55 + Math.random() * 0.4,
            -65,
            sh
          );
        }
        break;
      }
      case 'skill_bomb':
      case 'ko': {
        const ringCol = ev.type === 'ko' ? '#F97316' : baseColor;
        this.spawn(ev.x, ev.y, 0, 0, 68, ringCol, 0.34, 0, 'ring', secColor);
        for (let i = 0; i < 24; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 140 + Math.random() * 380;
          const sh = shapeForVfxStyle(vfxStyle, i, i % 4 === 0 ? 'smoke' : 'spark');
          const col =
            vfxStyle === 'confetti_party'
              ? CONFETTI_COLORS[i % CONFETTI_COLORS.length]
              : i % 3 === 0
                ? '#FEF08A'
                : i % 3 === 1
                  ? ringCol
                  : secColor;
          this.spawn(
            ev.x,
            ev.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 90,
            6 + Math.random() * 9,
            col,
            0.35 + Math.random() * 0.35,
            450,
            sh,
            secColor,
            (Math.random() - 0.5) * 14
          );
        }
        break;
      }
      case 'skill_fangirl': {
        for (let i = 0; i < 12; i++) {
          const sh = vfxStyle === 'bubble_pop' && i % 2 === 0 ? 'bubble' : vfxStyle === 'golden_spark' && i % 3 === 0 ? 'star' : 'heart';
          this.spawn(
            ev.x + (Math.random() - 0.5) * 40,
            ev.y + (Math.random() - 0.5) * 30,
            (Math.random() - 0.5) * 160,
            -70 - Math.random() * 120,
            9 + Math.random() * 6,
            i % 2 === 0 ? baseColor : '#F9A8D4',
            0.6 + Math.random() * 0.35,
            -40,
            sh
          );
        }
        break;
      }
      case 'skill_sing':
      case 'skill_aerobics': {
        for (let i = 0; i < 10; i++) {
          const sh = vfxStyle === 'confetti_party' && i % 2 === 0 ? 'confetti' : 'note';
          this.spawn(
            ev.x + (Math.random() - 0.5) * 30,
            ev.y - 10,
            (Math.random() - 0.5) * 200,
            -80 - Math.random() * 130,
            10,
            i % 2 === 0 ? baseColor : '#FDE047',
            0.55 + Math.random() * 0.3,
            -30,
            sh,
            secColor,
            (Math.random() - 0.5) * 8
          );
        }
        break;
      }
      case 'skill_cow': {
        for (let i = 0; i < 12; i++) {
          this.spawn(
            ev.x + (Math.random() - 0.5) * 40,
            ev.y + 10,
            (Math.random() - 0.5) * 180,
            -30 - Math.random() * 80,
            8 + Math.random() * 6,
            i % 3 === 0 ? baseColor : '#D6D3D1',
            0.4,
            -30,
            i % 4 === 0 ? shapeForVfxStyle(vfxStyle, i, 'spark') : 'smoke'
          );
        }
        break;
      }
      case 'skill_lottery': {
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 100 + Math.random() * 210;
          this.spawn(
            ev.x,
            ev.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 90,
            6.5,
            i % 2 === 0 ? '#FDE047' : baseColor,
            0.5,
            280,
            i % 3 === 0 ? 'star' : 'confetti',
            secColor,
            (Math.random() - 0.5) * 14
          );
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
          this.spawn(
            ev.x,
            ev.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            6,
            i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#FDE047' : '#38BDF8',
            0.36,
            140,
            i % 2 === 0 ? 'star' : 'spark'
          );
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
        this.spawn(ev.x, ev.y, 0, 0, 88, baseColor, 0.42, 0, 'ring', secColor);
        this.spawn(ev.x, ev.y, 0, 0, 56, '#FFFFFF', 0.28, 0, 'ring', baseColor);
        for (let i = 0; i < 24; i++) {
          const a = (Math.PI * 2 * i) / 24;
          const sh = shapeForVfxStyle(vfxStyle, i, i % 3 === 0 ? 'star' : 'spark');
          const col =
            vfxStyle === 'confetti_party'
              ? CONFETTI_COLORS[i % CONFETTI_COLORS.length]
              : i % 2 === 0
                ? baseColor
                : secColor;
          this.spawn(
            ev.x + Math.cos(a) * 28,
            ev.y + Math.sin(a) * 28,
            Math.cos(a) * (240 + (i % 3) * 80),
            Math.sin(a) * (240 + (i % 3) * 80) - 50,
            8,
            col,
            0.55,
            -40,
            sh,
            secColor,
            (Math.random() - 0.5) * 10
          );
        }
        break;
      }
      default: {
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
          this.spawn(
            ev.x,
            ev.y,
            Math.cos(a) * 190,
            Math.sin(a) * 190,
            5.5,
            i % 2 === 0 ? baseColor : secColor,
            0.3,
            300,
            shapeForVfxStyle(vfxStyle, i, 'spark'),
            secColor
          );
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
      p.rot += p.spin * dt;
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
        const radius = p.size * (1.85 - ratio * 0.85);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, 6.5 * ratio);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = p.secondaryColor;
        ctx.lineWidth = Math.max(1, 2.2 * ratio);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius * 0.82, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'heart') {
        const s = p.size * (0.7 + ratio * 0.4);
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.6);
        ctx.bezierCurveTo(-s * 1.1, -s * 0.1, -s * 0.9, -s * 1.0, 0, -s * 0.35);
        ctx.bezierCurveTo(s * 0.9, -s * 1.0, s * 1.1, -s * 0.1, 0, s * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.shape === 'note') {
        const s = p.size * 0.85;
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.sin(p.life * 8) * 0.15);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(-s * 0.25, s * 0.38, s * 0.42, s * 0.28, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2.2, s * 0.2);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s * 0.08, s * 0.3);
        ctx.lineTo(s * 0.08, -s * 0.65);
        ctx.quadraticCurveTo(s * 0.65, -s * 0.5, s * 0.52, -s * 0.08);
        ctx.stroke();
      } else if (p.shape === 'smoke') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - ratio * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'bubble') {
        const r = p.size * (1.15 - ratio * 0.2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = ratio * 0.42;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = ratio * 0.92;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x - r * 0.32, p.y - r * 0.32, Math.max(1.5, r * 0.22), 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      } else if (p.shape === 'slash') {
        const r = p.size * (1.28 - ratio * 0.34);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(3, 10 * ratio);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = Math.max(1.5, 4 * ratio);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, -0.7, 0.7);
        ctx.stroke();
      } else if (p.shape === 'star') {
        const r = p.size * (0.9 + ratio * 0.45);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.4);
        ctx.lineTo(r * 0.36, -r * 0.36);
        ctx.lineTo(r * 1.4, 0);
        ctx.lineTo(r * 0.36, r * 0.36);
        ctx.lineTo(0, r * 1.4);
        ctx.lineTo(-r * 0.36, r * 0.36);
        ctx.lineTo(-r * 1.4, 0);
        ctx.lineTo(-r * 0.36, -r * 0.36);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'petal') {
        const s = p.size * (0.85 + ratio * 0.35);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.25, s * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'crystal') {
        const s = p.size * (0.8 + ratio * 0.4);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.3);
        ctx.lineTo(s * 0.75, 0);
        ctx.lineTo(0, s * 1.3);
        ctx.lineTo(-s * 0.75, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.shape === 'pixel') {
        const s = p.size * (0.75 + ratio * 0.4);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2);
      } else if (p.shape === 'confetti') {
        const s = p.size;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-s * 0.9, -s * 0.45, s * 1.8, s * 0.9);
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
