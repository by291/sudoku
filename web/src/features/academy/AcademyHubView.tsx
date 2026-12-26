/**
 * Techniques Academy Curriculum Hub (`#/academy`).
 *
 * Uses `SubpageLayout`, `@ark-ui/react/tabs` for accessible tier filtering, and Zustand
 * (`useRecordsStore`) for reactive mastery progress across all 23 solver-verified techniques.
 */

import { useState } from 'react';
import { Tabs } from '@ark-ui/react/tabs';
import { CheckCircle2 } from 'lucide-react';
import { getVariantMeta } from '@/lib/variants';
import { useRecordsStore } from '@/stores';
import { Badge } from '@/ui/Badge';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { TechniqueMotifIcon } from './components/TechniqueMotifIcon';
import { ACADEMY_LESSONS } from './data';
import { LESSON_TIER_META, LESSON_TIER_ORDER, type LessonTier } from './data/types';
import styles from './AcademyView.module.css';

interface AcademyHubViewProps {
  onBackHome: () => void;
  onSelectLesson: (lessonId: string) => void;
}

export function AcademyHubView({ onBackHome, onSelectLesson }: AcademyHubViewProps) {
  const [filterTier, setFilterTier] = useState<LessonTier | 'all'>('all');
  const completedLessons = useRecordsStore((s) => s.completedLessons);
  const completedSet = new Set(completedLessons);

  const visibleTiers =
    filterTier === 'all' ? LESSON_TIER_ORDER : LESSON_TIER_ORDER.filter((t) => t === filterTier);
  const progressPct = Math.round((completedSet.size / ACADEMY_LESSONS.length) * 100);

  return (
    <SubpageLayout
      title="技巧学院"
      onBack={onBackHome}
      headerLeft={
        <div
          className={styles.progressInline}
          aria-label={`已完成 ${completedSet.size} / ${ACADEMY_LESSONS.length}`}
        >
          <span className={styles.progressCount}>
            {completedSet.size} / {ACADEMY_LESSONS.length}
          </span>
          <div className={styles.progressTrack}>
            <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      }
      headerRight={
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
      }
    >
      {visibleTiers.map((tier) => {
        const lessons = ACADEMY_LESSONS.filter((l) => l.tier === tier);
        if (lessons.length === 0) {
          return null;
        }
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
                        {lesson.variant && lesson.variant !== 'Classic' && (
                          <Badge tone="gold">{getVariantMeta(lesson.variant).shortName}</Badge>
                        )}
                        {isDone && (
                          <CheckCircle2 size={15} className={styles.doneIcon} aria-label="已掌握" />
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
    </SubpageLayout>
  );
}
