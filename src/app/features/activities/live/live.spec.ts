import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SocketService } from '../../../core/services/socket.service';
import { ActivitiesApiService } from '../services/activities-api.service';
import { ActivityHostComponent } from './activity-host.component';
import { ActivityLiveComponent } from './activity-live.component';
import { LiveRound, LiveState } from './live.model';

class FakeSocket {
  connected = false;
  sent: [string, any][] = [];
  private handlers: Record<string, ((data?: any) => void)[]> = {};
  on(event: string, handler: (data?: any) => void) {
    (this.handlers[event] ??= []).push(handler);
  }
  emit(event: string, data: any) {
    this.sent.push([event, data]);
  }
  receive(event: string, data?: any) {
    if (event === 'connect') this.connected = true;
    if (event === 'disconnect') this.connected = false;
    this.handlers[event]?.forEach((handler) => handler(data));
  }
}

describe('Actividades en vivo', () => {
  let socket: FakeSocket;
  let sockets: jasmine.SpyObj<SocketService>;
  let api: jasmine.SpyObj<ActivitiesApiService>;
  let fixture: ComponentFixture<unknown>;

  const choice: LiveRound = { kind: 'choice', statement: 'Perú', options: ['Lima', 'Quito'], multiple: false };
  const state = (over: Partial<LiveState> = {}): LiveState => ({
    sessionId: 's1', title: 'Capitales', status: 'question', roundIndex: 0, totalRounds: 2, roundSeconds: 20,
    remainingMs: 20000, round: choice, reveal: null, ranking: null, ...over,
  });
  const reveal = { correct: ['Lima'], answerText: 'Lima', counts: [3, 1], correctCount: 3, answeredCount: 4 };

  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent!.replace(/\s+/g, ' ');
  const button = (label: string) => {
    const found = Array.from(root().querySelectorAll('button')).find((b) => b.textContent!.trim().startsWith(label));
    if (!found) throw new Error(`No hay botón "${label}" en: ${text()}`);
    return found;
  };
  const click = (label: string) => {
    button(label).click();
    fixture.detectChanges();
  };
  const receive = (event: string, data?: any) => {
    socket.receive(event, data);
    fixture.detectChanges();
  };

  beforeEach(() => {
    socket = new FakeSocket();
    sockets = jasmine.createSpyObj('SocketService', ['connect', 'disconnect']);
    sockets.connect.and.returnValue(socket as any);
    api = jasmine.createSpyObj('ActivitiesApiService', ['getOne', 'getActiveSession', 'createSession']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SocketService, useValue: sockets },
        { provide: ActivitiesApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'a1' }) } } },
      ],
    });
  });

  describe('alumno', () => {
    beforeEach(() => {
      const live = TestBed.createComponent(ActivityLiveComponent);
      fixture = live;
      live.componentInstance.pin.set('123456');
      fixture.detectChanges();
      live.componentInstance.join();
      receive('connect');
    });

    it('entra con el PIN, responde una vez y ve su resultado al cerrar', () => {
      expect(socket.sent).toEqual([['student:join', { pin: '123456' }]]);
      receive('session:state', state());
      click('Lima');
      expect(socket.sent[1]).toEqual(['student:answer', { sessionId: 's1', roundIndex: 0, values: ['Lima'] }]);
      receive('session:me', { roundIndex: 0, values: ['Lima'] });
      expect(text()).toContain('Respuesta enviada');
      expect(button('Quito').disabled).toBeTrue();

      receive('session:state', state({ status: 'reveal', remainingMs: 0, reveal }));
      expect(text()).not.toContain('Incorrecto');
      receive('session:me', { roundIndex: 0, values: ['Lima'], correct: true, points: 1400, score: 1400, rank: 1 });
      expect(text()).toContain('¡Correcto! +1400');
      expect(text()).toContain('Puesto 1');
    });

    it('la ronda nueva empieza sin la respuesta anterior', () => {
      receive('session:state', state());
      receive('session:me', { roundIndex: 0, values: ['Lima'] });
      receive('session:state', state({ roundIndex: 1 }));
      expect(text()).not.toContain('Respuesta enviada');
      expect(button('Lima').disabled).toBeFalse();
    });

    it('al reconectar vuelve por id y no envía nada mientras está sin conexión', () => {
      receive('session:state', state());
      receive('disconnect');
      click('Lima');
      expect(socket.sent.length).toBe(1);
      expect(text()).toContain('Sin conexión');
      receive('connect');
      expect(socket.sent[1]).toEqual(['student:rejoin', { sessionId: 's1' }]);
      receive('session:state', state());
      expect(text()).not.toContain('Sin conexión');
    });

    it('con un PIN equivocado muestra el motivo y deja reintentar', () => {
      receive('session:error', { code: 'PIN_INVALID', message: 'El PIN no corresponde' });
      expect(text()).toContain('El PIN no corresponde');
      expect(sockets.disconnect).toHaveBeenCalledWith('/activity');
      expect(button('Entrar').disabled).toBeFalse();
    });

    it('arma el anagrama con teclado, respetando espacios y tildes', () => {
      const round: LiveRound = {
        kind: 'anagram', statement: 'Eterno', options: [], multiple: false,
        cells: [null, null, ' ', null], tiles: ['Í', 'N', 'S'],
      };
      receive('session:state', state({ round }));
      for (const key of ['s', 'i', 'x', 'n']) document.dispatchEvent(new KeyboardEvent('keydown', { key }));
      fixture.detectChanges();
      click('Enviar');
      expect(socket.sent[1][1].values).toEqual(['SÍN']);
    });
  });

  describe('docente', () => {
    const enter = async (sessionId: string | null) => {
      api.getOne.and.returnValue(of({
        _id: 'a1', title: 'Capitales', contentType: 'pairs', templateKey: 'match',
        content: [{ left: 'Perú', right: 'Lima' }, { left: 'Ecuador', right: 'Quito' }],
        settings: { timerSeconds: 0, shuffle: false },
      }));
      api.getActiveSession.and.returnValue(of({ sessionId }));
      fixture = TestBed.createComponent(ActivityHostComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    it('configura, abre la sala y comienza cuando hay alumnos', async () => {
      await enter(null);
      expect(button('Anagrama').disabled).toBeTrue();
      api.createSession.and.returnValue(of({ sessionId: 's1' }));
      click('30 s');
      click('Abrir sala');
      await fixture.whenStable();
      expect(api.createSession).toHaveBeenCalledWith('a1', { mode: 'quiz', roundSeconds: 30 });
      receive('connect');
      expect(socket.sent[0]).toEqual(['teacher:open', { sessionId: 's1' }]);

      receive('session:state', state({ status: 'lobby', roundIndex: -1, round: null, remainingMs: 0 }));
      receive('session:roster', { pin: '654321', participants: [] });
      expect(text()).toContain('654321');
      expect(button('Comenzar').disabled).toBeTrue();
      receive('session:roster', {
        pin: '654321', participants: [{ userId: 'u1', name: 'Ana', online: true, answered: false }],
      });
      click('Comenzar');
      expect(socket.sent[1]).toEqual(['teacher:advance', { sessionId: 's1' }]);
    });

    it('al recargar vuelve a la partida en curso y muestra el reparto al cerrar', async () => {
      await enter('s1');
      receive('connect');
      receive('session:state', state());
      expect(button('Lima').disabled).toBeTrue();
      receive('session:state', state({
        status: 'reveal', remainingMs: 0, reveal, ranking: [{ rank: 1, name: 'Ana', score: 1400 }],
      }));
      expect(text()).toContain('Acertaron 3 de 4');
      expect(text()).toContain('1. Ana');
      expect(button('Lima').textContent).toContain('3');
    });
  });
});
