/**
 * Focused single-lesson study page (`#/academy/:lessonId`).
 *
 * Reads `:lessonId` directly from React Router (`useParams`), keys inner study state by
 * `activeLesson.id` so prev/next navigation cleanly resets demo/drill tabs without wrapper
 * components in `App.tsx`, and persists mastered drills via `useRecordsStore`.
 */

import { useState } from 'react';
import { useParams } from 'react-router';
import { Tabs } from '@ark-ui/react/tabs';
import { BookOpen, ChevronLeft, ChevronRight, Target } from 'lucide-react';
import { ROUTES, useSmoothNavigate } from '@/app/routes';
import { getVariantMeta } from '@/lib/variants';
import { useRecordsStore } from '@/stores';
import { Badge } from '@/ui/Badge';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { LessonPlayer } from './components/LessonPlayer';
import { PracticeDrill } from './components/PracticeDrill';
import { ACADEMY_LESSONS } from './data';
import { LESSON_TIER_META } from './data/types';
import styles from './AcademyView.module.css';

interface LessonDetailContentProps {
  lessonIdx: number;
}

function LessonDetailContent({ lessonIdx }: LessonDetailContentProps) {
  const navigateSmooth = useSmoothNavigate();
  const [modeTab, setModeTab] = useState<'demo' | 'drill'>('demo');
  const completedLessons = useRecordsStore((s) => s.completedLessons);
  const markLessonCompleted = useRecordsStore((s) => s.markLessonCompleted);

  const activeLesson = ACADEMY_LESSONS[lessonIdx];
  const prevLesson = lessonIdx > 0 ? ACADEMY_LESSONS[lessonIdx - 1] : null;
  const nextLesson = lessonIdx < ACADEMY_LESSONS.length - 1 ? ACADEMY_LESSONS[lessonIdx + 1] : null;
  const isCompleted = completedLessons.includes(activeLesson.id);

  return (
    <SubpageLayout
      backLabel="目录"
      onBack={() => navigateSmooth(ROUTES.academy)}
      centered
      headerLeft={
        <>
          <Badge size="md">{LESSON_TIER_META[activeLesson.tier].shortLabel}</Badge>
          {activeLesson.variant !== 'Classic' && (
            <Badge size="md" tone="gold">
              {getVariantMeta(activeLesson.variant).name}
            </Badge>
          )}
          <h1 className={styles.lessonHeading}>{activeLesson.name}</h1>
          <span className={styles.lessonEnglish}>{activeLesson.englishName}</span>
        </>
      }
      headerRight={
        <Tabs.Root
          value={modeTab}
          activationMode="manual"
          onValueChange={(details) => setModeTab(details.value as 'demo' | 'drill')}
        >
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
        </Tabs.Root>
      }
    >
      <div className={`panel-card ${styles.stageCard}`}>
        {modeTab === 'demo' ? (
          <LessonPlayer key={activeLesson.id} lesson={activeLesson} />
        ) : (
          <PracticeDrill
            key={activeLesson.id}
            lesson={activeLesson}
            completed={isCompleted}
            onComplete={markLessonCompleted}
          />
        )}
      </div>

      <div className={styles.footerNav}>
        {prevLesson ? (
          <button
            type="button"
            className="secondary-btn"
            onClick={() => navigateSmooth(ROUTES.lesson(prevLesson.id))}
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
            onClick={() => navigateSmooth(ROUTES.lesson(nextLesson.id))}
          >
            {nextLesson.name}
            <ChevronRight size={15} />
          </button>
        )}
      </div>
    </SubpageLayout>
  );
}

export interface LessonDetailViewProps {
  lessonId?: string;
}

export function LessonDetailView({ lessonId }: LessonDetailViewProps) {
  const { lessonId: routeLessonId = '' } = useParams();
  const targetId = lessonId ?? routeLessonId;
  const foundIdx = ACADEMY_LESSONS.findIndex((l) => l.id === targetId);
  const lessonIdx = foundIdx >= 0 ? foundIdx : 0;

  return <LessonDetailContent key={ACADEMY_LESSONS[lessonIdx].id} lessonIdx={lessonIdx} />;
}
