/**
 * Visual Personal Records & Mastery Ledger (`#/records`).
 *
 * Replaces dry text tables with graphic visualizers grounded in persisted localStorage stats:
 * - Dual SVG mastery rings (5×4 Mode Conquest + 14-lesson Academy Mastery);
 * - Key totals with mini bar accents & fastest-clear badge;
 * - 28-day Daily Challenge ink-stamp calendar grid;
 * - 5-Variant × 4-Difficulty tactile conquest tile matrix;
 * - Recent match pace bars.
 */

import { useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ACADEMY_LESSONS } from '@/features/academy/data';
import { loadCompletedLessons } from '@/features/academy/model/progressStorage';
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
import './RecordsView.css';

interface RecordsViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackHome: () => void;
  onOpenAcademy: () => void;
}

interface ProgressRingProps {
  ratio: number;
  color: string;
}

function ProgressRing({ ratio, color }: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped);

  return (
    <svg className="records-ring" viewBox="0 0 54 54" width={54} height={54} aria-hidden="true">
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
  const stats = useMemo(() => loadStats(), []);
  const recentMatches = useMemo(() => loadRecentMatches(), []);
  const dailyDates = useMemo(() => loadDailyCompletedDates(), []);
  const masteredLessons = useMemo(() => loadCompletedLessons().size, []);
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
        {/* Top visual summary: dual rings + hero counters + 28-day ink-stamp grid */}
        <section className="records-hero-grid" aria-label="成就概览">
          <div className="records-kpi-grid">
            <div className="records-card records-ring-card">
              <ProgressRing ratio={summary.conqueredSlots / 20} color="var(--accent-primary)" />
              <div>
                <div className="records-ring-value">
                  {summary.conqueredSlots}
                  <span className="records-ring-denom"> / 20</span>
                </div>
                <div className="records-card-label">模式征服</div>
              </div>
            </div>

            <button
              type="button"
              className="records-card records-ring-card records-card--interactive"
              onClick={onOpenAcademy}
            >
              <ProgressRing
                ratio={masteredLessons / ACADEMY_LESSONS.length}
                color="var(--accent-jade)"
              />
              <div>
                <div className="records-ring-value">
                  {masteredLessons}
                  <span className="records-ring-denom"> / {ACADEMY_LESSONS.length}</span>
                </div>
                <div className="records-card-label">技巧掌握</div>
              </div>
            </button>

            <div className="records-card records-metric-card">
              <div>
                <div className="records-card-label">累计通关</div>
                <div className="records-metric-num">{summary.totalSolved}</div>
              </div>
              <div className="records-mini-bars" aria-hidden="true">
                <span style={{ height: '42%' }} />
                <span style={{ height: '68%' }} />
                <span style={{ height: '55%' }} />
                <span className="is-accent" style={{ height: '100%' }} />
              </div>
            </div>

            <div className="records-card records-metric-card">
              <div>
                <div className="records-card-label">最快通关</div>
                <div className="records-metric-num">
                  {summary.fastestSeconds !== null ? formatClock(summary.fastestSeconds) : '—'}
                </div>
              </div>
              {summary.fastestVariantName && (
                <span className="records-gold-pill">{summary.fastestVariantName}</span>
              )}
            </div>
          </div>

          <div className="records-card records-stamp-card">
            <div className="records-stamp-head">
              <div>
                <div className="records-section-title">每日挑战足迹</div>
                <div className="records-card-sub">近 28 天</div>
              </div>
              <div className="records-stamp-total">
                <span className="records-stamp-count">{summary.dailyInWindow}</span>
                <span className="records-card-sub">天</span>
              </div>
            </div>

            <div className="records-stamp-grid" aria-label="近 28 天每日挑战完成情况">
              {last28Days.map((dateStr) => {
                const isDone = dailyDates.has(dateStr);
                const isToday = dateStr === today;
                const cls = ['records-stamp-cell'];
                if (isDone) cls.push('is-done');
                if (isToday) cls.push('is-today');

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

        {/* Visual 5-variant × 4-difficulty conquest tile matrix */}
        <section className="records-card records-matrix-card" aria-label="五变体征服图鉴">
          <div className="records-matrix-head">
            <h2 className="records-section-title">五变体征服图鉴</h2>
            <div className="records-diff-headers" aria-hidden="true">
              {DIFFICULTY_LIST.map((d) => (
                <span key={d}>{DIFFICULTY_META[d].label}</span>
              ))}
            </div>
          </div>

          <div className="records-matrix-rows">
            {VARIANT_LIST.map((v) => {
              const conquered = DIFFICULTY_LIST.filter(
                (d) => (stats[statKey(v.kind, d)]?.completedCount ?? 0) > 0,
              ).length;

              return (
                <div key={v.kind} className="records-matrix-row">
                  <div className="records-variant-info">
                    <div className="records-variant-icon">
                      <VariantArtwork variant={v.kind} />
                    </div>
                    <div>
                      <div className="records-variant-name">{v.name}</div>
                      <div className="records-variant-pips">
                        {DIFFICULTY_LIST.map((d) => {
                          const done = (stats[statKey(v.kind, d)]?.completedCount ?? 0) > 0;
                          return (
                            <span
                              key={d}
                              className={`records-pip ${done ? 'is-done' : ''}`}
                              title={DIFFICULTY_META[d].label}
                            />
                          );
                        })}
                        <span className="records-pip-count">{conquered}/4</span>
                      </div>
                    </div>
                  </div>

                  <div className="records-tile-row">
                    {DIFFICULTY_LIST.map((d) => {
                      const bucket = stats[statKey(v.kind, d)];
                      if (!bucket || bucket.completedCount === 0) {
                        return (
                          <div
                            key={d}
                            className="records-conquest-tile is-empty"
                            aria-label={`${v.name} ${DIFFICULTY_META[d].label} 未通关`}
                          >
                            ·
                          </div>
                        );
                      }

                      return (
                        <div
                          key={d}
                          className="records-conquest-tile is-done"
                          aria-label={`${v.name} ${DIFFICULTY_META[d].label} 最佳 ${formatClock(bucket.bestSeconds ?? 0)}`}
                        >
                          <span className="records-tile-time">
                            {formatClock(bucket.bestSeconds ?? 0)}
                          </span>
                          <span className="records-tile-count">{bucket.completedCount} 局</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Visual recent match pace bars */}
        <section className="records-card records-recent-card" aria-label="近期对局节奏">
          <h2 className="records-section-title">近期对局节奏</h2>

          {recentMatches.length === 0 ? (
            <div className="records-empty-note">完成第一局后，这里会记录你的通关节奏</div>
          ) : (
            <div className="records-recent-list">
              {recentMatches.slice(0, 8).map((match, idx) => {
                const variantName =
                  VARIANT_LIST.find((v) => v.kind === match.variant)?.name ?? match.variant;
                const pct = Math.max(14, Math.round((match.seconds / maxRecentSeconds) * 100));

                return (
                  <div key={`${match.date}-${idx}`} className="records-recent-item">
                    <div className="records-variant-icon">
                      <VariantArtwork variant={match.variant} />
                    </div>

                    <div className="records-recent-body">
                      <div className="records-recent-top">
                        <div className="records-recent-tags">
                          <span className="records-recent-variant">{variantName}</span>
                          <span className="records-diff-chip">
                            {DIFFICULTY_META[match.difficulty].label}
                          </span>
                          {match.isDaily && <span className="records-gold-pill">今日</span>}
                        </div>

                        <div className="records-recent-meta">
                          <span>{formatShortDate(match.date)}</span>
                          <span className="records-recent-time">{formatClock(match.seconds)}</span>
                        </div>
                      </div>

                      <div className="records-pace-track">
                        <div
                          className={`records-pace-fill ${match.isDaily ? 'is-gold' : ''}`}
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
