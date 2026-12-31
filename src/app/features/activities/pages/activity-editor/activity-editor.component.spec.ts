import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { ActivityPlayerComponent } from '../../shell/activity-player.component';
import { ActivityEditorComponent } from './activity-editor.component';

describe('ActivityEditorComponent', () => {
  let fixture: ComponentFixture<ActivityEditorComponent>;
  let http: HttpTestingController;
  const navigate = jasmine.createSpy('navigate');

  async function setup(id: string | null) {
    navigate.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
        { provide: Router, useValue: { navigate } },
      ],
    });
    // El breadcrumb del layout arrastra el router completo y no aporta a estas pruebas.
    TestBed.overrideComponent(ActivityEditorComponent, {
      set: { imports: [FormsModule, ActivityPlayerComponent], schemas: [NO_ERRORS_SCHEMA] },
    });
    fixture = TestBed.createComponent(ActivityEditorComponent);
    http = TestBed.inject(HttpTestingController);
    await render();
  }

  async function render() {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  const root = () => fixture.nativeElement as HTMLElement;
  const type = (selector: string, value: string) => {
    const input = root().querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const button = (text: string) =>
    Array.from(root().querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;

  afterEach(() => http.verify());

  it('crea una actividad escribiendo en el formulario', async () => {
    await setup(null);
    expect(button('Guardar').disabled).toBeTrue();

    type('input[name=title]', 'Capitales');
    type('[aria-label="Enunciado 1"]', '¿Capital de Perú?');
    type('[aria-label="Opción 1"]', 'Lima');
    type('[aria-label="Opción 2"]', 'Quito');
    await render();
    expect(button('Guardar').disabled).toBeFalse();

    button('Guardar').click();
    const request = http.expectOne((r) => r.method === 'POST');
    expect(request.request.body).toEqual({
      title: 'Capitales',
      contentType: 'questions',
      content: [{ statement: '¿Capital de Perú?', options: ['Lima', 'Quito'], correctAnswers: ['Lima'] }],
      templateKey: 'quiz',
      settings: { timerSeconds: 0, shuffle: true },
    });
    request.flush({});
    expect(navigate).toHaveBeenCalledWith(['/teacher/activities']);
  });

  it('edita, conserva lo escrito al cambiar de tipo y muestra el error del servidor', async () => {
    await setup('abc');
    http.expectOne((r) => r.url.endsWith('/abc')).flush({
      _id: 'abc',
      title: 'Capitales',
      contentType: 'pairs',
      content: [{ left: 'Perú', right: 'Lima' }, { left: 'Chile', right: 'Santiago' }],
      templateKey: 'match',
      settings: { timerSeconds: 30, shuffle: false },
    });
    await render();
    fixture.componentInstance.changeType('items');
    await render();
    fixture.componentInstance.changeType('pairs');
    fixture.componentInstance.templateKey = 'match';
    await render();
    expect((root().querySelector('[aria-label="Lado B 2"]') as HTMLInputElement).value).toBe('Santiago');

    fixture.componentInstance.save();
    http.expectOne((r) => r.method === 'PUT').flush({}, { status: 400, statusText: 'Bad Request' });
    await render();
    expect(root().querySelector('[role=alert]')).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('importa del banco e informa lo que quedó afuera', async () => {
    await setup(null);
    fixture.componentInstance.toggleBank();
    http.expectOne('/api/questions').flush([
      { _id: 'q1', type: 'single-choice', statement: 'Compatible' },
      { _id: 'q2', type: 'matching', statement: 'Incompatible' },
    ]);
    await render();
    expect(root().querySelector('.ed-bank')?.textContent).toContain('Compatible');
    expect(root().querySelector('.ed-bank')?.textContent).not.toContain('Incompatible');

    fixture.componentInstance.toggleQuestion('q1');
    fixture.componentInstance.importSelected();
    http.expectOne((r) => r.url.endsWith('/import-questions')).flush({
      content: [{ statement: 'Importada', options: ['a', 'b'], correctAnswers: ['b'] }],
      skipped: [{ questionId: 'q9', statement: 'Rara', reason: 'opciones repetidas' }],
    });
    await render();
    expect((root().querySelector('[aria-label="Enunciado 2"]') as HTMLInputElement).value).toBe('Importada');
    expect(root().textContent).toContain('opciones repetidas');
  });
});
