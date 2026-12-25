/**
 * Standalone Techniques Academy workspace (`AcademyView`).
 *
 * Organizes 14 solver-verified Sudoku techniques across four mastery tiers (Beginner -> Master),
 * pairing a concise conceptual breakdown with interactive step playback and single-step drills.
 */

import { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Target } from 'lucide-react';
import { LessonPlayer } from './components/LessonPlayer';
import { PracticeDrill } from './components/PracticeDrill';
import { ACADEMY_LESSONS } from './data';
import { LESSON_TIER_META, LESSON_TIER_ORDER } from './data/types';
import { loadCompletedLessons, saveCompletedLessons } from './model/progressStorage';
import './AcademyView.css';

export function AcademyView() {
  const [selectedId, setSelectedId] = useState<string>(ACADEMY_LESSONS[0]?.id ?? '');
  const [modeTab, setModeTab] = useState<'demo' | 'drill'>('demo');
  const [completedIds, setCompletedIds] = useState<Set<string>>(() => loadCompletedLessons());

  const activeLesson = useMemo(
    () => ACADEMY_LESSONS.find((l) => l.id === selectedId) ?? ACADEMY_LESSONS[0],
    [selectedId],
  );

  const handleMarkCompleted = (lessonId: string) => {
    setCompletedIds((prev) => {
      if (prev.has(lessonId)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(lessonId);
      saveCompletedLessons(next);
      return next;
    });
  };

  if (!activeLesson) {
    return null;
  }

  return (
    <div className="academy-layout">
      <aside className="curriculum-sidebar" aria-label="数独技巧课程目录">
        <div className="curriculum-header">
          <span className="section-label">技巧进阶路径</span>
          <span className="status-pill">
            {completedIds.size} / {ACADEMY_LESSONS.length}
          </span>
        </div>

        {LESSON_TIER_ORDER.map((tier) => {
          const items = ACADEMY_LESSONS.filter((l) => l.tier === tier);
          return (
            <div key={tier}>
              <h4 className="tier-group-title">{LESSON_TIER_META[tier].label}</h4>
              <div className="lesson-nav-list">
                {items.map((lesson) => {
                  const isDone = completedIds.has(lesson.id);
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      className={`lesson-nav-item ${lesson.id === activeLesson.id ? 'is-active' : ''}`}
                      onClick={() => {
                        setSelectedId(lesson.id);
                        setModeTab('demo');
                      }}
                    >
                      <span>
                        {String(lesson.order).padStart(2, '0')}. {lesson.name}
                      </span>
                      {isDone && <CheckCircle2 size={15} color="var(--accent-jade)" />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </aside>

      <section className="lesson-main">
        <div className="panel-card">
          <div className="lesson-header-row">
            <div className="lesson-title-group">
              <span className="status-pill">{LESSON_TIER_META[activeLesson.tier].label}</span>
              <h2 className="lesson-heading">{activeLesson.name}</h2>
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
      </section>
    </div>
  );
}
