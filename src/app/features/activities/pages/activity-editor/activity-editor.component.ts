import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BreadcrumbComponent } from '@shared/components/breadcrumb/breadcrumb.component';
import { finalize } from 'rxjs';
import { Question, QuestionsService } from '../../../../teacher/questions/questions.service';
import {
  ActivityContent,
  ActivitySettings,
  CONTENT_LABELS,
  ContentType,
  errorMessage,
  ImportableType,
  ImportResult,
  SaveActivityPayload,
} from '../../models/activity.model';
import { ActivitiesApiService } from '../../services/activities-api.service';
import { ActivityPlayerComponent } from '../../shell/activity-player.component';
import { TEMPLATES, unavailableReason } from '../../templates/template-registry';
import { addToDraft, draftToContent, emptyDraft, firstProblem, newRow, QuestionRow } from './editor-draft';

const IMPORTABLE: Record<ImportableType, string[]> = {
  questions: ['single-choice', 'multiple-choice', 'true-false'],
  pairs: ['matching'],
  words: ['fill-blank'],
};

interface TemplateOption {
  key: string;
  label: string;
  description: string;
  reason: string | null;
}

@Component({
  selector: 'app-activity-editor',
  standalone: true,
  imports: [FormsModule, BreadcrumbComponent, ActivityPlayerComponent],
  templateUrl: './activity-editor.component.html',
  styleUrls: ['./activity-editor.component.css'],
})
export class ActivityEditorComponent implements OnInit {
  private api = inject(ActivitiesApiService);
  private questionsService = inject(QuestionsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly contentTypes = Object.entries(CONTENT_LABELS) as [ContentType, string][];

  id: string | null = null;
  title = '';
  contentType: ContentType = 'questions';
  templateKey = 'quiz';
  settings: ActivitySettings = { timerSeconds: 0, shuffle: true };
  draft = emptyDraft();

  loading = false;
  loadFailed = false;
  saving = false;
  error: string | null = null;

  /** Foto del borrador: la vista previa no se reinicia mientras se edita. */
  preview: { activity: ActivityContent; settings: ActivitySettings; templateKey: string } | null = null;

  bankOpen = false;
  bankLoading = false;
  bank: Question[] | null = null;
  selectedIds = new Set<string>();
  skipped: ImportResult['skipped'] = [];

  // Se recalculan juntas en refresh(): evaluar los conversores en cada ciclo de
  // detección de cambios sería trabajo repetido por cada tecla.
  templates: TemplateOption[] = [];
  problem: string | null = null;

  ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id');
    if (!this.id) {
      this.addRow();
      return;
    }
    this.loading = true;
    this.api
      .getOne(this.id)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (activity) => {
          this.title = activity.title;
          this.contentType = activity.contentType;
          this.templateKey = activity.templateKey;
          this.settings = { timerSeconds: activity.settings.timerSeconds, shuffle: activity.settings.shuffle };
          addToDraft(this.draft, activity.contentType, activity.content);
          this.refresh();
        },
        error: (err) => {
          this.loadFailed = true;
          this.error = errorMessage(err, 'No se pudo cargar la actividad');
        },
      });
  }

  refresh() {
    const activity = draftToContent(this.draft, this.contentType);
    this.problem = firstProblem(activity);
    this.templates = TEMPLATES.map((template) => ({
      key: template.key,
      label: template.label,
      description: template.description,
      reason: this.problem ?? unavailableReason(template, activity),
    }));
  }

  get canSave(): boolean {
    return !this.saving && !!this.title.trim() && !this.blocker;
  }

  /** Lo que falta para poder guardar, en palabras del docente. */
  get blocker(): string | null {
    if (this.problem) return this.problem;
    const template = this.templates.find((t) => t.key === this.templateKey);
    return template?.reason ? `${template.label}: ${template.reason}` : null;
  }

  get importableType(): ImportableType | null {
    return this.contentType in IMPORTABLE ? (this.contentType as ImportableType) : null;
  }

  get importableQuestions(): Question[] {
    const type = this.importableType;
    return type ? (this.bank ?? []).filter((q) => IMPORTABLE[type].includes(q.type)) : [];
  }

  changeType(type: ContentType) {
    this.contentType = type;
    this.preview = null;
    this.selectedIds.clear();
    this.skipped = [];
    if (this.draft[type].length === 0) this.addRow();
    this.refresh();
    if (this.templates.every((t) => t.key !== this.templateKey || t.reason) && type === 'items') {
      this.templateKey = 'wheel';
    }
  }

  addRow() {
    (this.draft[this.contentType] as unknown[]).push(newRow[this.contentType]());
    this.refresh();
  }

  removeRow(index: number) {
    this.draft[this.contentType].splice(index, 1);
    this.refresh();
  }

  addOption(row: QuestionRow) {
    row.options.push({ text: '', correct: false });
  }

  removeOption(row: QuestionRow, index: number) {
    row.options.splice(index, 1);
    this.refresh();
  }

  togglePreview() {
    this.preview = this.preview
      ? null
      : {
          activity: draftToContent(this.draft, this.contentType),
          settings: { ...this.settings },
          templateKey: this.templateKey,
        };
  }

  toggleBank() {
    this.bankOpen = !this.bankOpen;
    if (!this.bankOpen || this.bank) return;
    this.bankLoading = true;
    this.questionsService
      .getAllQuestions()
      .pipe(finalize(() => (this.bankLoading = false)))
      .subscribe({
        next: (questions) => (this.bank = questions),
        error: (err) => (this.error = errorMessage(err, 'No se pudo cargar el banco de preguntas')),
      });
  }

  toggleQuestion(id: string) {
    if (!this.selectedIds.delete(id)) this.selectedIds.add(id);
  }

  importSelected() {
    const type = this.importableType;
    if (!type || this.selectedIds.size === 0) return;
    this.bankLoading = true;
    this.error = null;
    this.api
      .importQuestions([...this.selectedIds], type)
      .pipe(finalize(() => (this.bankLoading = false)))
      .subscribe({
        next: ({ content, skipped }) => {
          addToDraft(this.draft, type, content);
          this.skipped = skipped;
          this.selectedIds.clear();
          this.refresh();
        },
        error: (err) => (this.error = errorMessage(err, 'No se pudieron importar las preguntas')),
      });
  }

  save() {
    if (!this.canSave) return;
    this.saving = true;
    this.error = null;
    const payload: SaveActivityPayload = {
      ...draftToContent(this.draft, this.contentType),
      title: this.title.trim(),
      templateKey: this.templateKey,
      settings: { timerSeconds: Math.round(Number(this.settings.timerSeconds) || 0), shuffle: this.settings.shuffle },
    };
    const request = this.id ? this.api.update(this.id, payload) : this.api.create(payload);
    request.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => this.back(),
      error: (err) => (this.error = errorMessage(err, 'No se pudo guardar la actividad')),
    });
  }

  back() {
    this.router.navigate(['/teacher/activities']);
  }
}
