/**
 * Focused single-lesson study page (`#/academy/:lessonId`).
 *
 * Keeps the interactive board walkthrough and practice drill centered with generous breathing room
 * and provides sequential Prev / Next lesson pagination at the bottom.
 */

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Target } from 'lucide-react';
import { LessonPlayer } from './components/LessonPlayer';
import { PracticeDrill } from './components/PracticeDrill';
import { ACADEMY_LESSONS } from './data';
import { LESSON_TIER_META } from './data/types';
import { loadCompletedLessons, saveCompletedLessons } from './model/progressStorage';
import './AcademyView.css';

interface LessonDetailViewProps {
  lessonId: string;
  onBackToHub: () => void;
  onNavigateLesson: (lessonId: string) => void;
}

export function LessonDetailView({
  lessonId,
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
    <div className="academy-page">
      <div className="academy-topbar">
        <div className="academy-topbar-left">
          <button type="button" className="icon-btn" onClick={onBackToHub}>
            <ArrowLeft size={15} />
            课程列表
          </button>

          <span className="status-pill">{LESSON_TIER_META[activeLesson.tier].label}</span>
          <h1 className="lesson-heading">{activeLesson.name}</h1>
          <span className="lesson-english-name">{activeLesson.englishName}</span>
        </div>

        <div className="nav-tabs" role="tablist" aria-label="学习模式切换">
          <button
            type="button"
            role="tab"
            aria-selected={modeTab === 'demo'}
            className={`nav-tab ${modeTab === 'demo' ? 'is-active' : ''}`}
            onClick={() => setModeTab('demo')}
          >
            <BookOpen size={15} />
            分步图解
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modeTab === 'drill'}
            className={`nav-tab ${modeTab === 'drill' ? 'is-active' : ''}`}
            onClick={() => setModeTab('drill')}
          >
            <Target size={15} />
            趁热打铁
          </button>
        </div>
      </div>

      <div className="concept-grid">
        <div className="concept-card">
          <strong>核心思想</strong>
          {activeLesson.coreIdea}
        </div>
        <div className="concept-card">
          <strong>什么时候用</strong>
          {activeLesson.whenToUse}
        </div>
        <div className="concept-card">
          <strong>观察口诀</strong>
          {activeLesson.mnemonic}
        </div>
      </div>

      <div className="panel-card">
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
            上一课：{prevLesson.name}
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
            下一课：{nextLesson.name}
            <ChevronRight size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
