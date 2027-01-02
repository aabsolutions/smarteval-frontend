import { computed, inject, Injectable, OnDestroy, signal } from '@angular/core';
import { Socket } from 'socket.io-client';
import { SocketService } from '../../../core/services/socket.service';
import { LiveError, LiveMe, LiveRoster, LiveState } from './live.model';

const NAMESPACE = '/activity';
const OFFLINE = 'Sin conexión. Reconectando…';

/**
 * Conexión a una partida en vivo. La provee cada página, así que muere con ella.
 * El servidor manda siempre el estado completo: reconectar es volver a entrar.
 */
@Injectable()
export class LiveSessionService implements OnDestroy {
  private sockets = inject(SocketService);
  private socket: Socket | null = null;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private deadline = 0;

  readonly state = signal<LiveState | null>(null);
  readonly roster = signal<LiveRoster | null>(null);
  readonly error = signal<string | null>(null);
  readonly connecting = signal(false);
  readonly secondsLeft = signal(0);
  private readonly lastMe = signal<LiveMe | null>(null);
  /** Un dato de la ronda anterior no se muestra sobre la nueva. */
  readonly me = computed(() => {
    const me = this.lastMe();
    return me && me.roundIndex === this.state()?.roundIndex ? me : null;
  });

  host(sessionId: string) {
    this.connect(() => this.socket?.emit('teacher:open', { sessionId }));
  }

  join(pin: string) {
    this.connect(() => {
      const sessionId = this.state()?.sessionId;
      // Ya adentro se vuelve por id: el PIN deja de servir cuando la partida termina.
      if (sessionId) this.socket?.emit('student:rejoin', { sessionId });
      else this.socket?.emit('student:join', { pin });
    });
  }

  advance() {
    this.send('teacher:advance');
  }

  closeRound() {
    this.send('teacher:close-round');
  }

  finish() {
    this.send('teacher:finish');
  }

  answer(values: string[]) {
    this.send('student:answer', { roundIndex: this.state()?.roundIndex, values });
  }

  ngOnDestroy() {
    this.stop();
  }

  /** Sin conexión no se envía: socket.io lo guardaría y llegaría antes de volver a entrar a la sala. */
  private send(event: string, data: object = {}) {
    const sessionId = this.state()?.sessionId;
    if (!sessionId || !this.socket?.connected) {
      this.error.set(OFFLINE);
      return;
    }
    this.error.set(null);
    this.socket.emit(event, { sessionId, ...data });
  }

  /** Desconecta y vuelve al estado inicial. */
  reset() {
    this.stop();
    this.state.set(null);
    this.lastMe.set(null);
    this.roster.set(null);
    this.error.set(null);
    this.connecting.set(false);
  }

  private connect(enter: () => void) {
    this.reset();
    this.connecting.set(true);

    const socket = this.sockets.connect(NAMESPACE);
    this.socket = socket;
    socket.on('connect', enter);
    socket.on('disconnect', () => this.error.set(OFFLINE));
    socket.on('connect_error', () => this.error.set(OFFLINE));
    socket.on('session:state', (state: LiveState) => {
      this.state.set(state);
      this.connecting.set(false);
      this.error.set(null);
      this.startCountdown(state.remainingMs);
    });
    socket.on('session:me', (me: LiveMe) => this.lastMe.set(me));
    socket.on('session:roster', (roster: LiveRoster) => this.roster.set(roster));
    socket.on('session:error', ({ code, message }: LiveError) => {
      this.connecting.set(false);
      // Sin sesión válida, socket.io reintentaría para siempre.
      if (code === 'AUTH_REQUIRED' || !this.state()) this.stop();
      this.error.set(code === 'AUTH_REQUIRED' ? 'Tu sesión expiró. Volvé a iniciar sesión' : message);
    });
    if (socket.connected) enter();
  }

  private startCountdown(remainingMs: number) {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    this.deadline = Date.now() + remainingMs;
    this.tick();
    if (remainingMs > 0) this.ticker = setInterval(() => this.tick(), 250);
  }

  private tick() {
    const left = Math.max(0, this.deadline - Date.now());
    this.secondsLeft.set(Math.ceil(left / 1000));
    if (left === 0 && this.ticker) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
  }

  private stop() {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    if (this.socket) this.sockets.disconnect(NAMESPACE);
    this.socket = null;
  }
}
