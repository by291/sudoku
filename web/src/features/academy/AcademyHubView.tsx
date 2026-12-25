/**
 * Techniques Academy Curriculum Hub (`#/academy`).
 *
 * Presents a clean, scannable map of all 14 solver-verified techniques grouped across four
 * progression tiers without promotional slogans or text walls.
 */

import { useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { ACADEMY_LESSONS } from './data';
import { LESSON_TIER_META, LESSON_TIER_ORDER, type LessonTier } from './data/types';
import { loadCompletedLessons } from './model/progressStorage';
import './AcademyView.css';

interface AcademyHubViewProps {
  onBackHome: () => void;
  onSelectLesson: (lessonId: string) => void;
}

export function AcademyHubView({ onBackHome, onSelectLesson }: AcademyHubViewProps) {
  const [filterTier, setFilterTier] = useState<LessonTier | 'all'>('all');
  const [completedIds] = useState<Set<string>>(() => loadCompletedLessons());

  const visibleTiers =
    filterTier === 'all' ? LESSON_TIER_ORDER : LESSON_TIER_ORDER.filter((t) => t === filterTier);
  const progressPct = Math.round((completedIds.size / ACADEMY_LESSONS.length) * 100);

  return (
    <div className="academy-page">
      <div className="academy-hub-header">
        <div className="academy-hub-head-left">
          <button type="button" className="icon-btn" onClick={onBackHome}>
            <ArrowLeft size={15} />
            返回
          </button>

          <h1 className="academy-hub-title">技巧学院</h1>

          <div className="academy-progress-inline" aria-label={`已完成 ${completedIds.size} / ${ACADEMY_LESSONS.length}`}>
            <span className="academy-progress-count">
              {completedIds.size} / {ACADEMY_LESSONS.length}
            </span>
            <div className="progress-track academy-progress-bar">
              <div className="progress-fill progress-fill--jade" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        </div>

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
      </div>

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

                    <div className="lesson-card-body">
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
    </div>
  );
}
