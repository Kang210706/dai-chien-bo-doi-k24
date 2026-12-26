import { emptyInput } from '../game/engine.ts';
import type { ClientMessage, FighterState, MatchState, ServerMessage } from '../game/types.ts';

function hydrateFighter(raw: Partial<FighterState>): FighterState {
  return {
    slot: raw.slot ?? 0,
    team: raw.team,
    fighterId: raw.fighterId ?? 'bo_khang',
    skinId: raw.skinId ?? 'default',
    x: raw.x ?? 580,
    y: raw.y ?? 560,
    vx: raw.vx ?? 0,
    vy: raw.vy ?? 0,
    facing: raw.facing ?? 1,
    grounded: raw.grounded ?? true,
    hp: raw.hp ?? 100,
    maxHp: raw.maxHp ?? 100,
    energy: raw.energy ?? 0,
    maxEnergy: raw.maxEnergy ?? 100,
    action: raw.action ?? 'idle',
    actionTimer: raw.actionTimer ?? 0,
    actionDuration: raw.actionDuration ?? 0,
    actionHitApplied: false,
    comboStep: raw.comboStep ?? 0,
    comboCount: raw.comboCount ?? 0,
    comboResetTimer: 0,
    cdSkill1: raw.cdSkill1 ?? 0,
    cdSkill2: raw.cdSkill2 ?? 0,
    cdDash: raw.cdDash ?? 0,
    invulnTimer: 0,
    hitFlashTimer: raw.hitFlashTimer ?? 0,
    armorTimer: raw.armorTimer ?? 0,
    reflectTimer: raw.reflectTimer ?? 0,
    speedBuffTimer: raw.speedBuffTimer ?? 0,
    slowTimer: raw.slowTimer ?? 0,
    confuseTimer: raw.confuseTimer ?? 0,
    hypnotizeTimer: raw.hypnotizeTimer ?? 0,
    specialForm: raw.specialForm ?? 'none',
    formTimer: raw.formTimer ?? 0,
    walkCycle: raw.walkCycle ?? 0,
    squashX: raw.squashX ?? 1,
    squashY: raw.squashY ?? 1,
    coyoteTimer: 0,
    jumpBufferedTimer: 0,
    doubleJumpUsed: Boolean(raw.doubleJumpUsed),
    flipTimer: raw.flipTimer ?? 0,
    prevInput: emptyInput(),
  };
}

function hydrateMatchState(raw: Partial<MatchState>): MatchState {
  return {
    tick: raw.tick ?? 0,
    round: raw.round ?? 1,
    maxRounds: raw.maxRounds ?? 3,
    wins: raw.wins ?? [0, 0],
    phase: raw.phase ?? 'fighting',
    phaseTimer: raw.phaseTimer ?? 0,
    roundTimer: raw.roundTimer ?? 99,
    hitstopTimer: raw.hitstopTimer ?? 0,
    shakeTrauma: raw.shakeTrauma ?? 0,
    ultFlashTimer: raw.ultFlashTimer ?? 0,
    ultFlashColor: raw.ultFlashColor ?? '#E11D48',
    ultBannerText: raw.ultBannerText ?? '',
    ultBannerSlot: raw.ultBannerSlot ?? 0,
    ultIntroTimer: raw.ultIntroTimer ?? 0,
    ultIntroMax: raw.ultIntroMax,
    ultIntroSlot: raw.ultIntroSlot,
    winnerSlot: raw.winnerSlot ?? null,
    roundWinnerSlot: raw.roundWinnerSlot ?? null,
    hpMultiplier: raw.hpMultiplier,
    teamSize: raw.teamSize,
    stageTheme: raw.stageTheme,
    items: raw.items ?? [],
    hazard: raw.hazard ?? null,
    crowdExcitement: raw.crowdExcitement ?? 0,
    lastHitZoomTimer: raw.lastHitZoomTimer ?? 0,
    lastHitFocusX: raw.lastHitFocusX,
    damageDealt: raw.damageDealt ?? [0, 0],
    maxCombo: raw.maxCombo ?? [0, 0],
    nextEntityId: 0,
    callouts: raw.callouts ?? [],
    events: [],
    projectiles: (raw.projectiles ?? []).map((p) => ({ ...p, hitSlots: [] })),
    fighters: (raw.fighters ?? []).map(hydrateFighter),
  };
}

const PROBE_TIMEOUT_MS = 2500;

export class RoomSocketClient {
  private ws: WebSocket | null = null;
  private onMessageCb: (msg: ServerMessage) => void;
  private onCloseCb: () => void;
  private probeTimer: number | null = null;
  private listenersAttached = false;

  constructor(onMessage: (msg: ServerMessage) => void, onClose: () => void) {
    this.onMessageCb = onMessage;
    this.onCloseCb = onClose;
  }

  private clearProbeTimer(): void {
    if (this.probeTimer !== null) {
      window.clearTimeout(this.probeTimer);
      this.probeTimer = null;
    }
  }

  private triggerHealthProbe = (): void => {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

    this.clearProbeTimer();
    try {
      ws.send(JSON.stringify({ type: 'client_ping', ts: performance.now() } satisfies ClientMessage));
    } catch {
      this.forceCloseStale(ws);
      return;
    }

    this.probeTimer = window.setTimeout(() => {
      this.probeTimer = null;
      if (this.ws === ws) {
        this.forceCloseStale(ws);
      }
    }, PROBE_TIMEOUT_MS);
  };

  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      this.triggerHealthProbe();
    }
  };

  private onBrowserOnline = (): void => {
    this.triggerHealthProbe();
  };

  private attachLifecycleListeners(): void {
    if (this.listenersAttached || typeof window === 'undefined') return;
    this.listenersAttached = true;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('online', this.onBrowserOnline);
  }

  private detachLifecycleListeners(): void {
    if (!this.listenersAttached || typeof window === 'undefined') return;
    this.listenersAttached = false;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('online', this.onBrowserOnline);
  }

  private forceCloseStale(ws: WebSocket): void {
    if (this.ws !== ws) return;
    this.clearProbeTimer();
    this.ws = null;
    try {
      ws.close(4002, 'stale_half_open');
    } catch {
      // ignore close errors
    }
    this.onCloseCb();
  }

  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    this.close();
    this.attachLifecycleListeners();

    return new Promise((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        reject(new Error('Không thể khởi tạo kết nối WebSocket tới máy chủ phòng đấu.'));
        return;
      }
      this.ws = ws;

      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.close();
          reject(new Error('Kết nối máy chủ quá thời gian. Vui lòng chạy máy chủ game (npm run dev) và thử lại.'));
        }
      }, 7000);

      ws.onopen = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve();
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(
            new Error(
              'Không thể kết nối tới máy chủ phòng đấu. Hãy đảm bảo máy chủ online (/ws) đang hoạt động.'
            )
          );
        }
      };

      ws.onmessage = (event) => {
        this.clearProbeTimer();
        try {
          const parsed = JSON.parse(String(event.data)) as ServerMessage;
          if (parsed.type === 'match_state' && parsed.state) {
            parsed.state = hydrateMatchState(parsed.state);
          }
          this.onMessageCb(parsed);
        } catch {
          // ignore malformed payload
        }
      };

      ws.onclose = () => {
        this.clearProbeTimer();
        if (this.ws === ws) {
          this.ws = null;
          this.onCloseCb();
        }
      };
    });
  }

  send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  isOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  close(): void {
    this.clearProbeTimer();
    this.detachLifecycleListeners();
    if (this.ws) {
      const target = this.ws;
      this.ws = null;
      try {
        target.close();
      } catch {
        // ignore close error
      }
    }
  }
}
