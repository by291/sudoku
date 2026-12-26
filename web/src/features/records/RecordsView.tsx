/**
 * Visual Personal Records & Mastery Ledger (`#/records`).
 *
 * Displays dual SVG mastery rings, a 28-day daily challenge ink-stamp grid, and 5×4 visual
 * conquest tiles backed reactively by `useRecordsStore`.
 */

import { clsx } from 'clsx';
import { ROUTES, useSmoothNavigate } from '@/app/routes';
import { ACADEMY_LESSON_COUNT } from '@/features/academy/data/catalog';
import { recentDateStrings, todayDateString } from '@/lib/date';
import { formatClock } from '@/lib/format';
import type { VariantKind } from '@/lib/types';
import { DIFFICULTY_LIST, DIFFICULTY_META, VARIANT_LIST, getVariantMeta } from '@/lib/variants';
import { getStatBucket, useRecordsStore } from '@/stores';
import { Badge } from '@/ui/Badge';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { VariantArtwork } from '@/ui/VariantArtwork';
import styles from './RecordsView.module.css';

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

export function RecordsView() {
  const navigateSmooth = useSmoothNavigate();
  const masteredLessons = useRecordsStore((s) => s.completedLessons.length);
  const stats = useRecordsStore((s) => s.stats);
  const dailyCompletedDates = useRecordsStore((s) => s.dailyCompletedDates);

  const dailyDateSet = new Set(dailyCompletedDates);
  const today = todayDateString();
  const last28Days = recentDateStrings(28);

  let totalSolved = 0;
  let conqueredSlots = 0;
  let fastestSeconds: number | null = null;
  let fastestVariant: VariantKind | null = null;

  for (const v of VARIANT_LIST) {
    for (const d of DIFFICULTY_LIST) {
      const bucket = getStatBucket(stats, v.kind, d);
      if (!bucket || bucket.completedCount === 0) {
        continue;
      }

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

  const fastestVariantName = fastestVariant ? getVariantMeta(fastestVariant).name : null;
  const dailyInWindow = last28Days.filter((date) => dailyDateSet.has(date)).length;

  return (
    <SubpageLayout title="我的纪录" onBack={() => navigateSmooth(ROUTES.home)}>
      <section className={styles.heroGrid} aria-label="成就概览">
        <div className={styles.kpiGrid}>
          <div className={clsx(styles.card, styles.ringCard)}>
            <ProgressRing ratio={conqueredSlots / 20} color="var(--accent-primary)" />
            <div>
              <div className={styles.ringValue}>
                {conqueredSlots}
                <span className={styles.ringDenom}> / 20</span>
              </div>
              <div className={styles.cardLabel}>模式征服</div>
            </div>
          </div>

          <button
            type="button"
            className={clsx(styles.card, styles.ringCard, styles.interactiveCard)}
            onClick={() => navigateSmooth(ROUTES.academy)}
          >
            <ProgressRing
              ratio={masteredLessons / ACADEMY_LESSON_COUNT}
              color="var(--accent-jade)"
            />
            <div>
              <div className={styles.ringValue}>
                {masteredLessons}
                <span className={styles.ringDenom}> / {ACADEMY_LESSON_COUNT}</span>
              </div>
              <div className={styles.cardLabel}>技巧掌握</div>
            </div>
          </button>

          <div className={clsx(styles.card, styles.metricCard)}>
            <div>
              <div className={styles.cardLabel}>累计通关</div>
              <div className={styles.metricNum}>{totalSolved}</div>
            </div>
            <div className={styles.miniBars} aria-hidden="true">
              <span style={{ height: '42%' }} />
              <span style={{ height: '68%' }} />
              <span style={{ height: '55%' }} />
              <span className={styles.miniBarAccent} style={{ height: '100%' }} />
            </div>
          </div>

          <div className={clsx(styles.card, styles.metricCard)}>
            <div>
              <div className={styles.cardLabel}>最快通关</div>
              <div className={styles.metricNum}>
                {fastestSeconds !== null ? formatClock(fastestSeconds) : '—'}
              </div>
            </div>
            {fastestVariantName && <Badge tone="gold">{fastestVariantName}</Badge>}
          </div>
        </div>

        <div className={clsx(styles.card, styles.stampCard)}>
          <div className={styles.stampHead}>
            <div>
              <div className={styles.sectionTitle}>每日挑战足迹</div>
              <div className={styles.cardSub}>近 28 天</div>
            </div>
            <div className={styles.stampTotal}>
              <span className={styles.stampCount}>{dailyInWindow}</span>
              <span className={styles.cardSub}>天</span>
            </div>
          </div>

          <div className={styles.stampGrid} aria-label="近 28 天每日挑战完成情况">
            {last28Days.map((dateStr) => {
              const isDone = dailyDateSet.has(dateStr);
              const isToday = dateStr === today;

              return (
                <div
                  key={dateStr}
                  className={clsx(
                    styles.stampCell,
                    isDone && styles.stampDone,
                    isToday && styles.stampToday,
                  )}
                  title={`${dateStr}${isDone ? ' · 已完成' : isToday ? ' · 今日' : ''}`}
                />
              );
            })}
          </div>
        </div>
      </section>

      <section className={clsx(styles.card, styles.matrixCard)} aria-label="五变体征服图鉴">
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
              (d) => (getStatBucket(stats, v.kind, d)?.completedCount ?? 0) > 0,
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
                        const done = (getStatBucket(stats, v.kind, d)?.completedCount ?? 0) > 0;
                        return (
                          <span
                            key={d}
                            className={clsx(styles.pip, done && styles.pipDone)}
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
                    const bucket = getStatBucket(stats, v.kind, d);
                    if (!bucket || bucket.completedCount === 0) {
                      return (
                        <div
                          key={d}
                          className={clsx(styles.conquestTile, styles.tileEmpty)}
                          aria-label={`${v.name} ${DIFFICULTY_META[d].label} 未通关`}
                        >
                          ·
                        </div>
                      );
                    }

                    return (
                      <div
                        key={d}
                        className={clsx(styles.conquestTile, styles.tileDone)}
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
    </SubpageLayout>
  );
}
