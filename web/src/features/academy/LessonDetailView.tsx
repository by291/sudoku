/**
 * Focused single-lesson study page (`#/academy/:lessonId`).
 *
 * Centers the interactive 9×9 board and step walkthrough cleanly inside the viewport and tucks
 * concise reference notes into a quiet drawer inside the right-hand step column.
 */

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Target } from 'lucide-react';
import { ThemeToggleButton, type ThemeMode } from '@/shared/components/ThemeToggleButton';
import { LessonPlayer } from './components/LessonPlayer';
import { PracticeDrill } from './components/PracticeDrill';
import { ACADEMY_LESSONS } from './data';
import { LESSON_TIER_META } from './data/types';
import { loadCompletedLessons, saveCompletedLessons } from './model/progressStorage';
import './AcademyView.css';

interface LessonDetailViewProps {
  lessonId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHub: () => void;
  onNavigateLesson: (lessonId: string) => void;
}

export function LessonDetailView({
  lessonId,
  theme,
  onToggleTheme,
  onBackToHub,
  onNavigateLesson,
}: LessonDetailViewProps) {
  const [modeTab, setModeTab] = useState<'demo' | 'drill'>('demo');
  const [completedIds, setCompletedIds] = useState<Set<string>>(() => loadCompletedLessons());

  useEffect(() => {
    setModeTab('demo');
  }, [lessonId]);

  const lessonIdx = useMemo(() => {
    const idx = ACADEMY_LESSONS.findIndex((l) => l.id === lessonId);
    return idx >= 0 ? idx : 0;
  }, [lessonId]);

  const activeLesson = ACADEMY_LESSONS[lessonIdx];
  const prevLesson = lessonIdx > 0 ? ACADEMY_LESSONS[lessonIdx - 1] : null;
  const nextLesson = lessonIdx < ACADEMY_LESSONS.length - 1 ? ACADEMY_LESSONS[lessonIdx + 1] : null;

  const handleMarkCompleted = (id: string) => {
    setCompletedIds((prev) => {
      if (prev.has(id)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(id);
      saveCompletedLessons(next);
      return next;
    });
  };

  return (
    <div className="subpage-shell">
      <header className="subpage-header subpage-header--narrow">
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBackToHub}>
            <ArrowLeft size={15} />
            目录
          </button>

          <span className="status-pill">{LESSON_TIER_META[activeLesson.tier].shortLabel}</span>
          <h1 className="lesson-heading">{activeLesson.name}</h1>
          <span className="lesson-english-name">{activeLesson.englishName}</span>
        </div>

        <div className="subpage-header-right">
          <div className="nav-tabs" role="tablist" aria-label="学习模式切换">
            <button
              type="button"
              role="tab"
              aria-selected={modeTab === 'demo'}
              className={`nav-tab ${modeTab === 'demo' ? 'is-active' : ''}`}
              onClick={() => setModeTab('demo')}
            >
              <BookOpen size={15} />
              图解
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modeTab === 'drill'}
              className={`nav-tab ${modeTab === 'drill' ? 'is-active' : ''}`}
              onClick={() => setModeTab('drill')}
            >
              <Target size={15} />
              练习
            </button>
          </div>

          <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>

      <main className="subpage-main subpage-main--narrow subpage-main--centered">
        <div className="panel-card lesson-stage-card">
          {modeTab === 'demo' ? (
            <LessonPlayer lesson={activeLesson} />
          ) : (
            <PracticeDrill
              lesson={activeLesson}
              completed={completedIds.has(activeLesson.id)}
              onComplete={handleMarkCompleted}
            />
          )}
        </div>

        <div className="lesson-footer-nav">
          {prevLesson ? (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onNavigateLesson(prevLesson.id)}
            >
              <ChevronLeft size={15} />
              {prevLesson.name}
            </button>
          ) : (
            <span />
          )}

          {nextLesson && (
            <button
              type="button"
              className="primary-btn"
              onClick={() => onNavigateLesson(nextLesson.id)}
            >
              {nextLesson.name}
              <ChevronRight size={15} />
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
