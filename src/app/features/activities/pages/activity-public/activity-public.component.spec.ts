import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PublicActivity } from '../../models/activity.model';
import { PublicActivitiesService } from '../../services/public-activities.service';
import { ActivityPublicComponent } from './activity-public.component';

describe('ActivityPublicComponent', () => {
  let fixture: ComponentFixture<ActivityPublicComponent>;
  let api: jasmine.SpyObj<PublicActivitiesService>;
  const activity: PublicActivity = {
    title: 'Capitales',
    contentType: 'pairs',
    content: [{ left: 'Perú', right: 'Lima' }, { left: 'Chile', right: 'Santiago' }],
    templateKey: 'match',
    settings: { timerSeconds: 0, shuffle: false },
    showLeaderboard: true,
  };

  const root = () => fixture.nativeElement as HTMLElement;
  const settle = async () => {
    // El juego se carga con import(): whenStable no lo espera.
    for (let i = 0; i < 10; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      fixture.detectChanges();
    }
  };
  const click = async (text: string) => {
    const button = Array.from(root().querySelectorAll('button')).find((b) => b.textContent?.trim() === text);
    if (!button) throw new Error(`No hay botón "${text}" en: ${root().textContent}`);
    button.click();
    await settle();
  };
  const enter = async () => {
    fixture = TestBed.createComponent(ActivityPublicComponent);
    fixture.detectChanges();
    await settle();
    const input = root().querySelector('input')!;
    input.value = 'Ana';
    input.dispatchEvent(new Event('input'));
    await settle();
    await click('Entrar');
    await click('Comenzar');
  };
  const playAll = async () => {
    for (const text of ['Perú', 'Santiago', 'Perú', 'Lima', 'Chile', 'Santiago', 'Ver resultado']) await click(text);
  };

  beforeEach(() => {
    api = jasmine.createSpyObj('PublicActivitiesService', ['getActivity', 'startPlay', 'finishPlay', 'getLeaderboard']);
    api.getActivity.and.returnValue(of(activity));
    api.startPlay.and.returnValue(of({ playId: 'p1', token: 't1' }));
    api.finishPlay.and.returnValue(of({ score: 1, maxScore: 2, durationMs: 5000 }));
    api.getLeaderboard.and.returnValue(of([{ nickname: 'Beto', score: 2, maxScore: 2, durationMs: 4000 }]));
    TestBed.configureTestingModule({
      providers: [
        { provide: PublicActivitiesService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ slug: 's1' }) } } },
      ],
    });
  });

  it('registra la partida y manda la primera respuesta de cada elemento, no el puntaje', async () => {
    await enter();
    expect(api.startPlay).toHaveBeenCalledOnceWith('s1', 'Ana');
    await playAll();
    expect(api.finishPlay).toHaveBeenCalledOnceWith('p1', 't1', [
      { ref: '0', values: ['Santiago'] },
      { ref: '1', values: ['Santiago'] },
    ]);
    expect(root().textContent).toContain('Beto');

    await click('Jugar de nuevo');
    expect(api.startPlay).toHaveBeenCalledTimes(2);
  });

  it('si no se puede registrar, deja jugar y lo avisa', async () => {
    api.startPlay.and.returnValue(throwError(() => 'Elegí otro apodo'));
    await enter();
    expect(root().textContent).toContain('no se va a guardar');
    await playAll();
    expect(api.finishPlay).not.toHaveBeenCalled();
    await click('Cambiar apodo');
    expect(root().querySelector('input')).not.toBeNull();
  });

  it('muestra el mensaje del servidor cuando el link no sirve', async () => {
    api.getActivity.and.returnValue(throwError(() => 'ya no está disponible'));
    fixture = TestBed.createComponent(ActivityPublicComponent);
    fixture.detectChanges();
    await settle();
    expect(root().querySelector('[role=alert]')?.textContent).toContain('ya no está disponible');
  });
});
