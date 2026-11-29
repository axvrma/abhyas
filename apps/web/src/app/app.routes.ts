import { Routes } from '@angular/router';

export const APP_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'roadmap',
    loadComponent: () =>
      import('./features/roadmap/roadmap.component').then((m) => m.RoadmapComponent),
  },
  {
    path: 'roadmap/curriculum/:id',
    loadComponent: () =>
      import('./features/roadmap/roadmap.component').then((m) => m.RoadmapComponent),
  },
  {
    path: 'roadmap/week/:id',
    loadComponent: () =>
      import('./features/roadmap/roadmap.component').then((m) => m.RoadmapComponent),
  },
  {
    path: 'knowledge',
    loadComponent: () =>
      import('./features/knowledge/knowledge.component').then((m) => m.KnowledgeComponent),
  },
  {
    path: 'knowledge/concepts/:id',
    loadComponent: () =>
      import('./features/knowledge/knowledge.component').then((m) => m.KnowledgeComponent),
  },
  {
    path: 'knowledge/patterns/:id',
    loadComponent: () =>
      import('./features/knowledge/knowledge.component').then((m) => m.KnowledgeComponent),
  },
  {
    path: 'knowledge/resources',
    loadComponent: () =>
      import('./features/knowledge/knowledge.component').then((m) => m.KnowledgeComponent),
  },
  {
    path: 'practice',
    loadComponent: () =>
      import('./features/practice/practice.component').then((m) => m.PracticeComponent),
  },
  {
    path: 'practice/:problemId',
    loadComponent: () =>
      import('./features/practice/practice.component').then((m) => m.PracticeComponent),
  },
  {
    path: 'revision',
    loadComponent: () =>
      import('./features/revision/revision.component').then((m) => m.RevisionComponent),
  },
  {
    path: 'interview',
    loadComponent: () =>
      import('./features/interview/interview.component').then((m) => m.InterviewComponent),
  },
  {
    path: 'interview/session/:id',
    loadComponent: () =>
      import('./features/interview/interview.component').then((m) => m.InterviewComponent),
  },
  {
    path: 'analytics',
    loadComponent: () =>
      import('./features/analytics/analytics.component').then((m) => m.AnalyticsComponent),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./features/settings/settings.component').then((m) => m.SettingsComponent),
  },
  {
    path: 'settings/imports',
    loadComponent: () =>
      import('./features/settings/settings.component').then((m) => m.SettingsComponent),
  },
  {
    path: 'settings/integrations',
    loadComponent: () =>
      import('./features/settings/settings.component').then((m) => m.SettingsComponent),
  },
  {
    path: 'settings/backups',
    loadComponent: () =>
      import('./features/settings/settings.component').then((m) => m.SettingsComponent),
  },
  { path: '**', redirectTo: '' },
];
