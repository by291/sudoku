/**
 * Focused single-lesson study page (`#/academy/:lessonId`).
 *
 * Uses `@ark-ui/react/tabs` for Demo / Practice switching and Zustand (`useAppStore`) for
 * persisting mastered drills.
 */

import { useEffect, useMemo, useState } from 'react';
import { Tabs } from '@ark-ui/react/tabs';
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Target } from 'lucide-react';
import { useAppStore } from '@/app/store';
import { ThemeToggleButton, type ThemeMode } from '@/shared/components/ThemeToggleButton';
import { LessonPlayer } from './components/LessonPlayer';
import { PracticeDrill } from './components/PracticeDrill';
import { ACADEMY_LESSONS } from './data';
import { LESSON_TIER_META } from './data/types';
import styles from './AcademyView.module.css';

interface LessonDetailViewProps {
  lessonId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHub: () => void;
  onNavigateLesson: (lessonId: string) => void;
}

export function LessonDetailView({
  lessonId,
  theme,
  onToggleTheme,
  onBackToHub,
  onNavigateLesson,
}: LessonDetailViewProps) {
  const [modeTab, setModeTab] = useState<'demo' | 'drill'>('demo');
  const completedLessons = useAppStore((s) => s.completedLessons);
  const markLessonCompleted = useAppStore((s) => s.markLessonCompleted);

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
  const isCompleted = completedLessons.includes(activeLesson.id);

  return (
    <div className="subpage-shell">
      <header className="subpage-header subpage-header--narrow">
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBackToHub}>
            <ArrowLeft size={15} />
            目录
          </button>

          <span className="status-pill">{LESSON_TIER_META[activeLesson.tier].shortLabel}</span>
          <h1 className={styles.lessonHeading}>{activeLesson.name}</h1>
          <span className={styles.lessonEnglish}>{activeLesson.englishName}</span>
        </div>

        <div className="subpage-header-right">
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

          <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>

      <main className="subpage-main subpage-main--narrow subpage-main--centered">
        <div className={`panel-card ${styles.stageCard}`}>
          {modeTab === 'demo' ? (
            <LessonPlayer lesson={activeLesson} />
          ) : (
            <PracticeDrill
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
              onClick={() => onNavigateLesson(prevLesson.id)}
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
              onClick={() => onNavigateLesson(nextLesson.id)}
            >
              {nextLesson.name}
              <ChevronRight size={15} />
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
