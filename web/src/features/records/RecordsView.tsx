/**
 * Visual Personal Records & Mastery Ledger (`#/records`).
 *
 * Displays dual SVG mastery rings, a 28-day daily challenge ink-stamp grid, 5×4 visual
 * conquest tiles, and recent match pace bars backed by Zod-validated storage & Zustand.
 */

import { useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAppStore } from '@/app/store';
import { ACADEMY_LESSONS } from '@/features/academy/data';
import { VariantArtwork } from '@/features/home/components/VariantArtwork';
import {
  formatClock,
  formatShortDate,
  recentDateStrings,
  todayDateString,
} from '@/features/play/model/dailySeed';
import {
  loadDailyCompletedDates,
  loadRecentMatches,
  loadStats,
  statKey,
} from '@/features/play/model/storage';
import { ThemeToggleButton, type ThemeMode } from '@/shared/components/ThemeToggleButton';
import { DIFFICULTY_LIST, DIFFICULTY_META, VARIANT_LIST } from '@/shared/constants/variants';
import type { VariantKind } from '@/shared/types/sudoku';
import styles from './RecordsView.module.css';

interface RecordsViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackHome: () => void;
  onOpenAcademy: () => void;
}

function ProgressRing({ ratio, color }: { ratio: number; color: string }) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped);

  return (
    <svg className={styles.ring} viewBox="0 0 54 54" width={54} height={54} aria-hidden="true">
      <circle
        cx={27}
        cy={27}
        r={radius}
        fill="none"
        stroke="var(--bg-surface-alt)"
        strokeWidth={5}
      />
      <circle
        cx={27}
        cy={27}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

export function RecordsView({
  theme,
  onToggleTheme,
  onBackHome,
  onOpenAcademy,
}: RecordsViewProps) {
  const masteredLessons = useAppStore((s) => s.completedLessons.length);
  const stats = useMemo(() => loadStats(), []);
  const recentMatches = useMemo(() => loadRecentMatches(), []);
  const dailyDates = useMemo(() => loadDailyCompletedDates(), []);
  const today = useMemo(() => todayDateString(), []);
  const last28Days = useMemo(() => recentDateStrings(28), []);

  const summary = useMemo(() => {
    let totalSolved = 0;
    let conqueredSlots = 0;
    let fastestSeconds: number | null = null;
    let fastestVariant: VariantKind | null = null;

    for (const v of VARIANT_LIST) {
      for (const d of DIFFICULTY_LIST) {
        const bucket = stats[statKey(v.kind, d)];
        if (!bucket || bucket.completedCount === 0) continue;

        totalSolved += bucket.completedCount;
        conqueredSlots += 1;

        if (
          bucket.bestSeconds !== null &&
          (fastestSeconds === null || bucket.bestSeconds < fastestSeconds)
        ) {
          fastestSeconds = bucket.bestSeconds;
          fastestVariant = v.kind;
        }
      }
    }

    const dailyInWindow = last28Days.filter((date) => dailyDates.has(date)).length;
    return {
      totalSolved,
      conqueredSlots,
      fastestSeconds,
      fastestVariantName: fastestVariant
        ? (VARIANT_LIST.find((v) => v.kind === fastestVariant)?.name ?? null)
        : null,
      dailyInWindow,
    };
  }, [stats, dailyDates, last28Days]);

  const maxRecentSeconds = useMemo(() => {
    let maxVal = 300;
    for (const m of recentMatches) {
      if (m.seconds > maxVal) maxVal = m.seconds;
    }
    return maxVal;
  }, [recentMatches]);

  return (
    <div className="subpage-shell">
      <header className="subpage-header">
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBackHome}>
            <ArrowLeft size={15} />
            首页
          </button>
          <h1 className="subpage-title">我的纪录</h1>
        </div>

        <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
      </header>

      <main className="subpage-main">
        <section className={styles.heroGrid} aria-label="成就概览">
          <div className={styles.kpiGrid}>
            <div className={`${styles.card} ${styles.ringCard}`}>
              <ProgressRing ratio={summary.conqueredSlots / 20} color="var(--accent-primary)" />
              <div>
                <div className={styles.ringValue}>
                  {summary.conqueredSlots}
                  <span className={styles.ringDenom}> / 20</span>
                </div>
                <div className={styles.cardLabel}>模式征服</div>
              </div>
            </div>

            <button
              type="button"
              className={`${styles.card} ${styles.ringCard} ${styles.interactiveCard}`}
              onClick={onOpenAcademy}
            >
              <ProgressRing
                ratio={masteredLessons / ACADEMY_LESSONS.length}
                color="var(--accent-jade)"
              />
              <div>
                <div className={styles.ringValue}>
                  {masteredLessons}
                  <span className={styles.ringDenom}> / {ACADEMY_LESSONS.length}</span>
                </div>
                <div className={styles.cardLabel}>技巧掌握</div>
              </div>
            </button>

            <div className={`${styles.card} ${styles.metricCard}`}>
              <div>
                <div className={styles.cardLabel}>累计通关</div>
                <div className={styles.metricNum}>{summary.totalSolved}</div>
              </div>
              <div className={styles.miniBars} aria-hidden="true">
                <span style={{ height: '42%' }} />
                <span style={{ height: '68%' }} />
                <span style={{ height: '55%' }} />
                <span className={styles.miniBarAccent} style={{ height: '100%' }} />
              </div>
            </div>

            <div className={`${styles.card} ${styles.metricCard}`}>
              <div>
                <div className={styles.cardLabel}>最快通关</div>
                <div className={styles.metricNum}>
                  {summary.fastestSeconds !== null ? formatClock(summary.fastestSeconds) : '—'}
                </div>
              </div>
              {summary.fastestVariantName && (
                <span className={styles.goldPill}>{summary.fastestVariantName}</span>
              )}
            </div>
          </div>

          <div className={`${styles.card} ${styles.stampCard}`}>
            <div className={styles.stampHead}>
              <div>
                <div className={styles.sectionTitle}>每日挑战足迹</div>
                <div className={styles.cardSub}>近 28 天</div>
              </div>
              <div className={styles.stampTotal}>
                <span className={styles.stampCount}>{summary.dailyInWindow}</span>
                <span className={styles.cardSub}>天</span>
              </div>
            </div>

            <div className={styles.stampGrid} aria-label="近 28 天每日挑战完成情况">
              {last28Days.map((dateStr) => {
                const isDone = dailyDates.has(dateStr);
                const isToday = dateStr === today;
                const cls = [styles.stampCell];
                if (isDone) cls.push(styles.stampDone);
                if (isToday) cls.push(styles.stampToday);

                return (
                  <div
                    key={dateStr}
                    className={cls.join(' ')}
                    title={`${dateStr}${isDone ? ' · 已完成' : isToday ? ' · 今日' : ''}`}
                  />
                );
              })}
            </div>
          </div>
        </section>

        <section className={`${styles.card} ${styles.matrixCard}`} aria-label="五变体征服图鉴">
          <div className={styles.matrixHead}>
            <h2 className={styles.sectionTitle}>五变体征服图鉴</h2>
            <div className={styles.diffHeaders} aria-hidden="true">
              {DIFFICULTY_LIST.map((d) => (
                <span key={d}>{DIFFICULTY_META[d].label}</span>
              ))}
            </div>
          </div>

          <div className={styles.matrixRows}>
            {VARIANT_LIST.map((v) => {
              const conquered = DIFFICULTY_LIST.filter(
                (d) => (stats[statKey(v.kind, d)]?.completedCount ?? 0) > 0,
              ).length;

              return (
                <div key={v.kind} className={styles.matrixRow}>
                  <div className={styles.variantInfo}>
                    <div className={styles.variantIcon}>
                      <VariantArtwork variant={v.kind} />
                    </div>
                    <div>
                      <div className={styles.variantName}>{v.name}</div>
                      <div className={styles.variantPips}>
                        {DIFFICULTY_LIST.map((d) => {
                          const done = (stats[statKey(v.kind, d)]?.completedCount ?? 0) > 0;
                          return (
                            <span
                              key={d}
                              className={`${styles.pip} ${done ? styles.pipDone : ''}`}
                              title={DIFFICULTY_META[d].label}
                            />
                          );
                        })}
                        <span className={styles.pipCount}>{conquered}/4</span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.tileRow}>
                    {DIFFICULTY_LIST.map((d) => {
                      const bucket = stats[statKey(v.kind, d)];
                      if (!bucket || bucket.completedCount === 0) {
                        return (
                          <div
                            key={d}
                            className={`${styles.conquestTile} ${styles.tileEmpty}`}
                            aria-label={`${v.name} ${DIFFICULTY_META[d].label} 未通关`}
                          >
                            ·
                          </div>
                        );
                      }

                      return (
                        <div
                          key={d}
                          className={`${styles.conquestTile} ${styles.tileDone}`}
                          aria-label={`${v.name} ${DIFFICULTY_META[d].label} 最佳 ${formatClock(bucket.bestSeconds ?? 0)}`}
                        >
                          <span className={styles.tileTime}>
                            {formatClock(bucket.bestSeconds ?? 0)}
                          </span>
                          <span className={styles.tileCount}>{bucket.completedCount} 局</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className={`${styles.card} ${styles.recentCard}`} aria-label="近期对局节奏">
          <h2 className={styles.sectionTitle}>近期对局节奏</h2>

          {recentMatches.length === 0 ? (
            <div className={styles.emptyNote}>完成第一局后，这里会记录你的通关节奏</div>
          ) : (
            <div className={styles.recentList}>
              {recentMatches.slice(0, 8).map((match, idx) => {
                const variantName =
                  VARIANT_LIST.find((v) => v.kind === match.variant)?.name ?? match.variant;
                const pct = Math.max(14, Math.round((match.seconds / maxRecentSeconds) * 100));

                return (
                  <div key={`${match.date}-${idx}`} className={styles.recentItem}>
                    <div className={styles.variantIcon}>
                      <VariantArtwork variant={match.variant} />
                    </div>

                    <div className={styles.recentBody}>
                      <div className={styles.recentTop}>
                        <div className={styles.recentTags}>
                          <span className={styles.recentVariant}>{variantName}</span>
                          <span className={styles.diffChip}>
                            {DIFFICULTY_META[match.difficulty].label}
                          </span>
                          {match.isDaily && <span className={styles.goldPill}>今日</span>}
                        </div>

                        <div className={styles.recentMeta}>
                          <span>{formatShortDate(match.date)}</span>
                          <span className={styles.recentTime}>{formatClock(match.seconds)}</span>
                        </div>
                      </div>

                      <div className={styles.paceTrack}>
                        <div
                          className={`${styles.paceFill} ${match.isDaily ? styles.paceFillGold : ''}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
