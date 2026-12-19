import type { ClientMessage, ServerMessage } from '../game/types.ts';

export class RoomSocketClient {
  private ws: WebSocket | null = null;
  private onMessageCb: (msg: ServerMessage) => void;
  private onCloseCb: () => void;

  constructor(onMessage: (msg: ServerMessage) => void, onClose: () => void) {
    this.onMessageCb = onMessage;
    this.onCloseCb = onClose;
  }

  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    this.close();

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
        try {
          const parsed = JSON.parse(String(event.data)) as ServerMessage;
          this.onMessageCb(parsed);
        } catch {
          // ignore malformed payload
        }
      };

      ws.onclose = () => {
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
