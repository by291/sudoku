/**
 * Techniques Academy Curriculum Hub (`#/academy`).
 *
 * Uses `@ark-ui/react/tabs` for accessible tier filtering and Zustand (`useAppStore`) for
 * reactive mastery progress across all 14 solver-verified techniques.
 */

import { useMemo, useState } from 'react';
import { Tabs } from '@ark-ui/react/tabs';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useAppStore } from '@/app/store';
import { ThemeToggleButton, type ThemeMode } from '@/shared/components/ThemeToggleButton';
import { TechniqueMotifIcon } from './components/TechniqueMotifIcon';
import { ACADEMY_LESSONS } from './data';
import { LESSON_TIER_META, LESSON_TIER_ORDER, type LessonTier } from './data/types';
import styles from './AcademyView.module.css';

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
  const completedLessons = useAppStore((s) => s.completedLessons);
  const completedSet = useMemo(() => new Set(completedLessons), [completedLessons]);

  const visibleTiers =
    filterTier === 'all' ? LESSON_TIER_ORDER : LESSON_TIER_ORDER.filter((t) => t === filterTier);
  const progressPct = Math.round((completedSet.size / ACADEMY_LESSONS.length) * 100);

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
            className={styles.progressInline}
            aria-label={`已完成 ${completedSet.size} / ${ACADEMY_LESSONS.length}`}
          >
            <span className={styles.progressCount}>
              {completedSet.size} / {ACADEMY_LESSONS.length}
            </span>
            <div className={`progress-track ${styles.progressBar}`}>
              <div
                className="progress-fill progress-fill--jade"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="subpage-header-right">
          <Tabs.Root
            value={filterTier}
            activationMode="manual"
            onValueChange={(details) => setFilterTier(details.value as LessonTier | 'all')}
          >
            <Tabs.List className={styles.filterList} aria-label="按阶段筛选">
              <Tabs.Trigger value="all" className={styles.filterTrigger}>
                全部
              </Tabs.Trigger>
              {LESSON_TIER_ORDER.map((tier) => (
                <Tabs.Trigger key={tier} value={tier} className={styles.filterTrigger}>
                  {LESSON_TIER_META[tier].shortLabel}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
          </Tabs.Root>

          <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>

      <main className="subpage-main">
        {visibleTiers.map((tier) => {
          const lessons = ACADEMY_LESSONS.filter((l) => l.tier === tier);
          return (
            <section key={tier} className={styles.tierSection}>
              <h2 className={styles.tierTitle}>{LESSON_TIER_META[tier].label}</h2>

              <div className={styles.lessonGrid}>
                {lessons.map((lesson) => {
                  const isDone = completedSet.has(lesson.id);
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      className={styles.lessonCard}
                      onClick={() => onSelectLesson(lesson.id)}
                    >
                      <TechniqueMotifIcon lessonId={lesson.id} />

                      <div className={styles.lessonCardContent}>
                        <div className={styles.lessonCardTop}>
                          <span className={styles.orderBadge}>
                            {String(lesson.order).padStart(2, '0')}
                          </span>
                          {isDone && (
                            <CheckCircle2
                              size={15}
                              className={styles.doneIcon}
                              aria-label="已掌握"
                            />
                          )}
                        </div>

                        <div className={styles.cardTitle}>{lesson.name}</div>
                        <div className={styles.cardEn}>{lesson.englishName}</div>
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
