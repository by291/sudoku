/**
 * Techniques Academy Curriculum Hub (`#/academy`).
 *
 * Displays an illustrated, scannable map of all 14 solver-verified techniques grouped across
 * four progression tiers with bespoke geometric motif icons.
 */

import { useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { ThemeToggleButton, type ThemeMode } from '@/shared/components/ThemeToggleButton';
import { TechniqueMotifIcon } from './components/TechniqueMotifIcon';
import { ACADEMY_LESSONS } from './data';
import { LESSON_TIER_META, LESSON_TIER_ORDER, type LessonTier } from './data/types';
import { loadCompletedLessons } from './model/progressStorage';
import './AcademyView.css';

interface AcademyHubViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackHome: () => void;
  onSelectLesson: (lessonId: string) => void;
}

export function AcademyHubView({
  theme,
  onToggleTheme,
  onBackHome,
  onSelectLesson,
}: AcademyHubViewProps) {
  const [filterTier, setFilterTier] = useState<LessonTier | 'all'>('all');
  const [completedIds] = useState<Set<string>>(() => loadCompletedLessons());

  const visibleTiers =
    filterTier === 'all' ? LESSON_TIER_ORDER : LESSON_TIER_ORDER.filter((t) => t === filterTier);
  const progressPct = Math.round((completedIds.size / ACADEMY_LESSONS.length) * 100);

  return (
    <div className="subpage-shell">
      <header className="subpage-header">
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBackHome}>
            <ArrowLeft size={15} />
            首页
          </button>

          <h1 className="subpage-title">技巧学院</h1>

          <div
            className="academy-progress-inline"
            aria-label={`已完成 ${completedIds.size} / ${ACADEMY_LESSONS.length}`}
          >
            <span className="academy-progress-count">
              {completedIds.size} / {ACADEMY_LESSONS.length}
            </span>
            <div className="progress-track academy-progress-bar">
              <div
                className="progress-fill progress-fill--jade"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="subpage-header-right">
          <div className="tier-filter-row" role="tablist" aria-label="按阶段筛选">
            <button
              type="button"
              role="tab"
              aria-selected={filterTier === 'all'}
              className={`tier-filter-pill ${filterTier === 'all' ? 'is-active' : ''}`}
              onClick={() => setFilterTier('all')}
            >
              全部
            </button>

            {LESSON_TIER_ORDER.map((tier) => (
              <button
                key={tier}
                type="button"
                role="tab"
                aria-selected={filterTier === tier}
                className={`tier-filter-pill ${filterTier === tier ? 'is-active' : ''}`}
                onClick={() => setFilterTier(tier)}
              >
                {LESSON_TIER_META[tier].shortLabel}
              </button>
            ))}
          </div>

          <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>

      <main className="subpage-main">
        {visibleTiers.map((tier) => {
          const lessons = ACADEMY_LESSONS.filter((l) => l.tier === tier);
          return (
            <section key={tier} className="tier-section">
              <h2 className="tier-section-title">{LESSON_TIER_META[tier].label}</h2>

              <div className="lesson-card-grid">
                {lessons.map((lesson) => {
                  const isDone = completedIds.has(lesson.id);
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      className={`lesson-card ${isDone ? 'is-done' : ''}`}
                      onClick={() => onSelectLesson(lesson.id)}
                    >
                      <TechniqueMotifIcon lessonId={lesson.id} />

                      <div className="lesson-card-content">
                        <div className="lesson-card-top">
                          <span className="lesson-order-badge">
                            {String(lesson.order).padStart(2, '0')}
                          </span>
                          {isDone && (
                            <CheckCircle2
                              size={15}
                              className="lesson-done-icon"
                              aria-label="已掌握"
                            />
                          )}
                        </div>

                        <div className="lesson-card-title">{lesson.name}</div>
                        <div className="lesson-card-en">{lesson.englishName}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </main>
    </div>
  );
}
