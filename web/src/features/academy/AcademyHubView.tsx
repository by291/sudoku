/**
 * Techniques Academy Curriculum Hub (`#/academy`).
 *
 * Displays an editorial mastery progress header, tier filter pills, and a clean visual
 * card map of all 14 solver-verified techniques grouped across four progression tiers.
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
      <div className="academy-topbar">
        <button type="button" className="icon-btn" onClick={onBackHome}>
          <ArrowLeft size={15} />
          返回大厅
        </button>

        <span className="status-pill">
          已掌握 {completedIds.size} / {ACADEMY_LESSONS.length}
        </span>
      </div>

      <section className="academy-hero-card">
        <div className="academy-hero-top">
          <h1 className="academy-hero-title">技巧学院</h1>
          <span className="section-label">完成度 {progressPct}%</span>
        </div>

        <p className="academy-hero-sub">
          从最直观的宫内排除起步，一步步攻克区块、数对、鱼型结构、唯一矩形与大师链式推理。每节含交互分步演示与专项实战。
        </p>

        <div className="progress-track">
          <div className="progress-fill progress-fill--jade" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="tier-filter-row" role="tablist" aria-label="按难度筛选课程">
          <button
            type="button"
            role="tab"
            aria-selected={filterTier === 'all'}
            className={`tier-filter-pill ${filterTier === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilterTier('all')}
          >
            全部 14 课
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
              {LESSON_TIER_META[tier].label}
            </button>
          ))}
        </div>
      </section>

      {visibleTiers.map((tier) => {
        const lessons = ACADEMY_LESSONS.filter((l) => l.tier === tier);
        return (
          <section key={tier} className="tier-section">
            <div className="tier-section-head">
              <h2 className="tier-section-title">{LESSON_TIER_META[tier].label}</h2>
              <span className="tier-section-sub">{LESSON_TIER_META[tier].subtitle}</span>
            </div>

            <div className="lesson-card-grid">
              {lessons.map((lesson) => {
                const isDone = completedIds.has(lesson.id);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    className="lesson-card"
                    onClick={() => onSelectLesson(lesson.id)}
                  >
                    <div className="lesson-card-top">
                      <span className="lesson-order-badge">
                        {String(lesson.order).padStart(2, '0')}
                      </span>
                      {isDone && (
                        <span className="lesson-done-pill">
                          <CheckCircle2 size={14} />
                          已掌握
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="lesson-card-title">{lesson.name}</div>
                      <div className="lesson-card-en">{lesson.englishName}</div>
                      <div className="lesson-card-idea">{lesson.coreIdea}</div>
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
