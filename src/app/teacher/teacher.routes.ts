import { Page404Component } from '../authentication/page404/page404.component';
import { Route } from '@angular/router';
import { DashboardComponent } from './dashboard/dashboard.component';
import { AssessmentsComponent } from './assessments/assessments.component';
import { LateRequestsComponent } from './late-requests/late-requests.component';

export const TEACHER_ROUTE: Route[] = [
  {
    path: 'dashboard',
    component: DashboardComponent,
  },
  {
    path: 'topics',
    loadChildren: () =>
      import('./topics/topics.routes').then((m) => m.TOPICS_ROUTE),
  },
  {
    path: 'teacher-groups',
    loadComponent: () => import('./teacher-groups/teacher-groups.component').then(m => m.TeacherGroupsComponent)
  },
  {
    path: 'questions',
    loadChildren: () =>
      import('./questions/questions.routes').then((m) => m.QUESTIONS_ROUTE),
  },
  {
    path: 'assessments',
    component: AssessmentsComponent,
  },
  {
    path: 'late-requests',
    component: LateRequestsComponent,
  },
  {
    path: 'assessments/:id/results',
    loadComponent: () => import('./assessments/results/assessment-results.component').then(m => m.AssessmentResultsComponent)
  },
  {
    path: 'paper-grading/:attemptId',
    loadComponent: () => import('./assessments/paper-grading/paper-grading.component').then(m => m.PaperGradingComponent)
  },
  {
    path: 'profile',
    loadComponent: () => import('@shared/components/profile/profile.component').then(m => m.ProfileComponent)
  },
  {
    path: 'live-quizzes',
    loadComponent: () => import('../features/live-quizzes/pages/teacher-live-quizzes/teacher-live-quizzes.component').then(m => m.TeacherLiveQuizzesComponent)
  },
  {
    path: 'live-quizzes/create',
    loadComponent: () => import('../features/live-quizzes/pages/live-quiz-creator/live-quiz-creator.component').then(m => m.LiveQuizCreatorComponent)
  },
  {
    path: 'word-clouds',
    loadComponent: () => import('../features/word-clouds/pages/teacher-word-clouds/teacher-word-clouds.component').then(m => m.TeacherWordCloudsComponent)
  },
  {
    path: 'word-clouds/create',
    loadComponent: () => import('../features/word-clouds/pages/word-cloud-creator/word-cloud-creator.component').then(m => m.WordCloudCreatorComponent)
  },
  {
    path: 'activities',
    loadComponent: () => import('../features/activities/pages/teacher-activities/teacher-activities.component').then(m => m.TeacherActivitiesComponent)
  },
  {
    path: 'activities/create',
    loadComponent: () => import('../features/activities/pages/activity-editor/activity-editor.component').then(m => m.ActivityEditorComponent)
  },
  {
    path: 'activities/:id/edit',
    loadComponent: () => import('../features/activities/pages/activity-editor/activity-editor.component').then(m => m.ActivityEditorComponent)
  },
  {
    path: 'activities/:id/share',
    loadComponent: () => import('../features/activities/pages/activity-share/activity-share.component').then(m => m.ActivityShareComponent)
  },
  { path: '**', component: Page404Component },
];
