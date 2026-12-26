/**
 * Techniques Academy Curriculum Hub (`#/academy`).
 *
 * Uses `ACADEMY_CATALOG` (~2 kB static metadata, zero 81-cell board payloads) together with
 * `SubpageLayout`, `SegmentedControl` (valid `radiogroup` tier filtering), `Progress`
 * (accessible `progressbar`), and `useRecordsStore`. Speculatively preloads both
 * `LessonDetailView` and the hovered/focused lesson's tier chunk for instant navigation.
 */

import { useState } from 'react';
import { clsx } from 'clsx';
import { CheckCircle2 } from 'lucide-react';
import { ROUTES, preloadLessonDetailView, useSmoothNavigate } from '@/app/routes';
import { getVariantMeta } from '@/lib/variants';
import { useRecordsStore } from '@/stores';
import { Badge } from '@/ui/Badge';
import { cardVariants } from '@/ui/Card';
import { Progress } from '@/ui/Progress';
import { SegmentedControl, type SegmentedOption } from '@/ui/SegmentedControl';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { TechniqueMotifIcon } from './components/TechniqueMotifIcon';
import { ACADEMY_CATALOG, ACADEMY_LESSON_COUNT } from './data/catalog';
import { preloadLessonTier } from './data/loader';
import { LESSON_TIER_META, LESSON_TIER_ORDER, type LessonTier } from './data/types';
import styles from './AcademyView.module.css';

type TierFilter = LessonTier | 'all';

const TIER_FILTER_OPTIONS: readonly SegmentedOption<TierFilter>[] = [
  { value: 'all', label: '全部' },
  ...LESSON_TIER_ORDER.map((tier) => ({
    value: tier,
    label: LESSON_TIER_META[tier].shortLabel,
  })),
];

function warmLesson(tier: LessonTier): void {
  void preloadLessonDetailView();
  preloadLessonTier(tier);
}

export function AcademyHubView() {
  const navigateSmooth = useSmoothNavigate();
  const [filterTier, setFilterTier] = useState<TierFilter>('all');
  const completedLessons = useRecordsStore((s) => s.completedLessons);
  const completedSet = new Set(completedLessons);

  const visibleTiers =
    filterTier === 'all' ? LESSON_TIER_ORDER : LESSON_TIER_ORDER.filter((t) => t === filterTier);

  return (
    <SubpageLayout
      title="技巧学院"
      onBack={() => navigateSmooth(ROUTES.home)}
      headerLeft={
        <div className={styles.progressInline}>
          <span className={styles.progressCount}>
            {completedSet.size} / {ACADEMY_LESSON_COUNT}
          </span>
          <Progress
            variant="linear"
            value={completedSet.size}
            max={ACADEMY_LESSON_COUNT}
            tone="jade"
            ariaLabel={`已完成 ${completedSet.size} / ${ACADEMY_LESSON_COUNT}`}
          />
        </div>
      }
      headerRight={
        <SegmentedControl
          ariaLabel="按阶段筛选"
          appearance="surface"
          options={TIER_FILTER_OPTIONS}
          value={filterTier}
          onChange={setFilterTier}
        />
      }
    >
      {visibleTiers.map((tier) => {
        const lessons = ACADEMY_CATALOG.filter((l) => l.tier === tier);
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
                    className={clsx(
                      cardVariants({ padding: 'none', radius: 'md', interactive: true }),
                      styles.lessonCard,
                    )}
                    onPointerEnter={() => warmLesson(lesson.tier)}
                    onFocus={() => warmLesson(lesson.tier)}
                    onClick={() => navigateSmooth(ROUTES.lesson(lesson.id))}
                  >
                    <TechniqueMotifIcon lessonId={lesson.id} />

                    <div className={styles.lessonCardContent}>
                      <div className={styles.lessonCardTop}>
                        <span className={styles.orderBadge}>
                          {String(lesson.order).padStart(2, '0')}
                        </span>
                        {lesson.variant !== 'Classic' && (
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
