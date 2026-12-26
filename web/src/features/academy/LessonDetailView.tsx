/**
 * Focused single-lesson study page (`#/academy/:lessonId`).
 *
 * Reads `:lessonId` directly from React Router (`useParams`), renders header metadata and
 * prev/next navigation synchronously from `ACADEMY_CATALOG` (zero layout shift), and loads
 * only the lesson's owning tier chunk on demand via `getCachedLesson` + `loadLessonById`
 * with cancellation guards and error retry. Wraps both `<Tabs.List>` and `<Tabs.Content>`
 * under one `<Tabs.Root>` so WAI-ARIA `tablist` / `tab` / `tabpanel` roles remain valid.
 */

import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Tabs } from '@ark-ui/react/tabs';
import { BookOpen, ChevronLeft, ChevronRight, Target } from 'lucide-react';
import { ROUTES, useSmoothNavigate } from '@/app/routes';
import { getVariantMeta } from '@/lib/variants';
import { useRecordsStore } from '@/stores';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { LessonPlayer } from './components/LessonPlayer';
import { PracticeDrill } from './components/PracticeDrill';
import {
  ACADEMY_CATALOG,
  findLessonSummary,
  getAdjacentLessonSummaries,
  type LessonId,
  type LessonSummary,
} from './data/catalog';
import { getCachedLesson, loadLessonById, preloadLessonTier } from './data/loader';
import { LESSON_TIER_META, type TechniqueLesson } from './data/types';
import styles from './AcademyView.module.css';

export type LessonLoaderFn = (id: LessonId) => Promise<TechniqueLesson | null>;

interface LessonDetailContentProps {
  summary: LessonSummary;
  loadLesson: LessonLoaderFn;
}

function LessonDetailContent({ summary, loadLesson }: LessonDetailContentProps) {
  const navigateSmooth = useSmoothNavigate();
  const [modeTab, setModeTab] = useState<'demo' | 'drill'>('demo');

  // Hydrate synchronously when the lesson's tier was preloaded on Hub hover or prev/next navigation.
  const [lesson, setLesson] = useState<TechniqueLesson | null>(() =>
    loadLesson === loadLessonById ? getCachedLesson(summary.id) : null,
  );
  const [loadError, setLoadError] = useState(false);

  const completedLessons = useRecordsStore((s) => s.completedLessons);
  const markLessonCompleted = useRecordsStore((s) => s.markLessonCompleted);

  const { prev: prevLesson, next: nextLesson } = getAdjacentLessonSummaries(summary.id);
  const isCompleted = completedLessons.includes(summary.id);

  useEffect(() => {
    // Pause fetching once loaded or awaiting explicit user retry (`setLoadError(false)` re-triggers).
    if (lesson !== null || loadError) {
      return;
    }

    let cancelled = false;

    void loadLesson(summary.id)
      .then((loaded) => {
        if (cancelled) {
          return;
        }

        if (loaded) {
          setLesson(loaded);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [lesson, loadError, loadLesson, summary.id]);

  const handleRetry = () => {
    setLoadError(false);
  };

  const renderLessonStatus = () => {
    if (loadError) {
      return (
        <div className={styles.lessonStatus} role="alert">
          <span>课程加载失败，请检查网络后重试。</span>
          <Button variant="secondary" onClick={handleRetry}>
            重试
          </Button>
        </div>
      );
    }

    return <output className={styles.lessonStatus}>课程加载中…</output>;
  };

  return (
    <Tabs.Root
      value={modeTab}
      lazyMount
      unmountOnExit
      activationMode="manual"
      className={styles.lessonTabsRoot}
      onValueChange={(details) => setModeTab(details.value as 'demo' | 'drill')}
    >
      <SubpageLayout
        backLabel="目录"
        onBack={() => navigateSmooth(ROUTES.academy)}
        centered
        headerLeft={
          <>
            <Badge size="md">{LESSON_TIER_META[summary.tier].shortLabel}</Badge>
            {summary.variant !== 'Classic' && (
              <Badge size="md" tone="gold">
                {getVariantMeta(summary.variant).name}
              </Badge>
            )}
            <h1 className={styles.lessonHeading}>{summary.name}</h1>
            <span className={styles.lessonEnglish}>{summary.englishName}</span>
          </>
        }
        headerRight={
          <Tabs.List className={styles.modeTabsList} aria-label="学习模式切换">
            <Tabs.Trigger value="demo" className={styles.modeTabTrigger}>
              <BookOpen size={15} />
              图解
            </Tabs.Trigger>
            <Tabs.Trigger value="drill" className={styles.modeTabTrigger}>
              <Target size={15} />
              练习
            </Tabs.Trigger>
          </Tabs.List>
        }
      >
        <Card padding="lg">
          <Tabs.Content value="demo" className={styles.tabPanel}>
            {lesson ? <LessonPlayer key={lesson.id} lesson={lesson} /> : renderLessonStatus()}
          </Tabs.Content>

          <Tabs.Content value="drill" className={styles.tabPanel}>
            {lesson ? (
              <PracticeDrill
                key={lesson.id}
                lesson={lesson}
                completed={isCompleted}
                onComplete={markLessonCompleted}
              />
            ) : (
              renderLessonStatus()
            )}
          </Tabs.Content>
        </Card>

        <div className={styles.footerNav}>
          {prevLesson ? (
            <Button
              variant="secondary"
              onPointerEnter={() => preloadLessonTier(prevLesson.tier)}
              onFocus={() => preloadLessonTier(prevLesson.tier)}
              onClick={() => navigateSmooth(ROUTES.lesson(prevLesson.id))}
            >
              <ChevronLeft size={15} />
              {prevLesson.name}
            </Button>
          ) : (
            <span />
          )}

          {nextLesson && (
            <Button
              variant="primary"
              onPointerEnter={() => preloadLessonTier(nextLesson.tier)}
              onFocus={() => preloadLessonTier(nextLesson.tier)}
              onClick={() => navigateSmooth(ROUTES.lesson(nextLesson.id))}
            >
              {nextLesson.name}
              <ChevronRight size={15} />
            </Button>
          )}
        </div>
      </SubpageLayout>
    </Tabs.Root>
  );
}

export interface LessonDetailViewProps {
  lessonId?: string;
  /** Optional loader override used by tests to exercise async cancellation and error recovery. */
  loadLesson?: LessonLoaderFn;
}

export function LessonDetailView({ lessonId, loadLesson = loadLessonById }: LessonDetailViewProps) {
  const { lessonId: routeLessonId = '' } = useParams();
  const targetId = lessonId ?? routeLessonId;
  const summary = findLessonSummary(targetId) ?? ACADEMY_CATALOG[0];

  return <LessonDetailContent key={summary.id} summary={summary} loadLesson={loadLesson} />;
}
