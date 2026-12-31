import { InputSignal, OutputEmitterRef, Type } from '@angular/core';
import {
  buildAnagram,
  buildHangman,
  buildMatch,
  buildMemory,
  BuildOptions,
  buildQuiz,
  BuildResult,
  buildSort,
  buildWheel,
  PlayAnswer,
} from '../engine/game-models';
import { ActivityContent } from '../models/activity.model';

export interface GameProgress {
  score: number;
  total: number;
}

/**
 * Contrato de todo juego. El juego no conoce la actividad, ni el timer, ni la
 * modalidad: recibe su modelo ya armado, avisa el progreso y avisa que terminó.
 */
export interface GameComponent {
  model: InputSignal<any>;
  progress: OutputEmitterRef<GameProgress>;
  /** Una vez por elemento, con la primera respuesta: es lo que corrige el servidor. */
  answered: OutputEmitterRef<PlayAnswer>;
  finished: OutputEmitterRef<void>;
}

export interface GameTemplate {
  key: string;
  label: string;
  description: string;
  /** Sin puntaje no hay timer ni pantalla final (ruleta). */
  scored: boolean;
  build: (activity: ActivityContent, options: BuildOptions) => BuildResult<unknown>;
  load: () => Promise<Type<GameComponent>>;
}

/** Agregar un juego = una entrada acá + una en template-registry.ts del backend. */
export const TEMPLATES: readonly GameTemplate[] = [
  {
    key: 'quiz',
    label: 'Quiz',
    description: 'Elegir la respuesta correcta',
    scored: true,
    build: buildQuiz,
    load: () => import('./quiz/quiz-game.component').then((m) => m.QuizGameComponent),
  },
  {
    key: 'match',
    label: 'Unir parejas',
    description: 'Conectar cada elemento con su par',
    scored: true,
    build: buildMatch,
    load: () => import('./match/match-game.component').then((m) => m.MatchGameComponent),
  },
  {
    key: 'memory',
    label: 'Memoria',
    description: 'Encontrar las parejas dando vuelta cartas',
    scored: true,
    build: buildMemory,
    load: () => import('./memory/memory-game.component').then((m) => m.MemoryGameComponent),
  },
  {
    key: 'sort',
    label: 'Ordenar por categorías',
    description: 'Llevar cada elemento a su categoría',
    scored: true,
    build: buildSort,
    load: () => import('./sort/sort-game.component').then((m) => m.SortGameComponent),
  },
  {
    key: 'hangman',
    label: 'Ahorcado',
    description: 'Adivinar la palabra letra por letra',
    scored: true,
    build: buildHangman,
    load: () => import('./hangman/hangman-game.component').then((m) => m.HangmanGameComponent),
  },
  {
    key: 'anagram',
    label: 'Anagrama',
    description: 'Ordenar las letras para formar la palabra',
    scored: true,
    build: buildAnagram,
    load: () => import('./anagram/anagram-game.component').then((m) => m.AnagramGameComponent),
  },
  {
    key: 'wheel',
    label: 'Ruleta',
    description: 'Girar y sacar un elemento al azar',
    scored: false,
    build: buildWheel,
    load: () => import('./wheel/wheel-game.component').then((m) => m.WheelGameComponent),
  },
];

export function findTemplate(key: string): GameTemplate | undefined {
  return TEMPLATES.find((template) => template.key === key);
}

/** Razón por la que no se puede jugar, o null si está disponible. */
export function unavailableReason(template: GameTemplate, activity: ActivityContent): string | null {
  const result = template.build(activity, { shuffle: false, rng: Math.random });
  return 'reason' in result ? result.reason : null;
}
