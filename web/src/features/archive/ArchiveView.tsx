/**
 * Match Archive screen (`#/archive`, 「对局档案」).
 *
 * Separates curated puzzle bookmarking (`收藏夹`) and filterable 100-entry match history
 * (`历史记录`) from the aggregate statistics ledger in `RecordsView`, powered by
 * `@ark-ui/react/tabs` and deterministic seed-based replay.
 */

import { useEffect, useRef, useState } from 'react';
import { Tabs } from '@ark-ui/react/tabs';
import {
  ArrowLeft,
  Check,
  Copy,
  History,
  Pencil,
  Play,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import type { PlayLaunchIntent } from '@/features/home';
import { formatClock, formatShortDate } from '@/features/play/model/dailySeed';
import {
  bookmarkKey,
  loadBookmarks,
  loadRecentMatches,
  removeBookmark,
  toggleBookmark,
  updateBookmarkNote,
  type BookmarkedPuzzle,
  type MatchRecord,
} from '@/features/play/model/storage';
import { ThemeToggleButton, type ThemeMode } from '@/ui/ThemeToggleButton';
import { VariantArtwork } from '@/ui/VariantArtwork';
import { DIFFICULTY_META, VARIANT_LIST } from '@/lib/variants';
import type { VariantKind } from '@/lib/types';
import styles from './ArchiveView.module.css';

type ArchiveTab = 'bookmarks' | 'history';
type VariantFilter = 'all' | VariantKind;
type StatusFilter = 'all' | 'won' | 'abandoned' | 'daily';

interface ArchiveViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackHome: () => void;
  onLaunchPlay: (intent: PlayLaunchIntent) => void;
  initialTab?: ArchiveTab;
}

const SHORT_VARIANT_LABEL: Record<VariantKind, string> = {
  Classic: '经典',
  Diagonal: '对角线',
  Killer: '杀手',
  Jigsaw: '不规则',
  AntiKnight: '骑士',
};

const STATUS_FILTER_OPTIONS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: '全部状态' },
  { id: 'won', label: '已通关' },
  { id: 'abandoned', label: '未完成' },
  { id: 'daily', label: '每日挑战' },
];

export function ArchiveView({
  theme,
  onToggleTheme,
  onBackHome,
  onLaunchPlay,
  initialTab = 'bookmarks',
}: ArchiveViewProps) {
  const [bookmarks, setBookmarks] = useState<BookmarkedPuzzle[]>(() => loadBookmarks());
  const [history] = useState<MatchRecord[]>(() => loadRecentMatches());
  const [variantFilter, setVariantFilter] = useState<VariantFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const noteInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (editingKey !== null) {
      noteInputRef.current?.focus();
    }
  }, [editingKey]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const bookmarkedKeySet = new Set(bookmarks.map((item) => item.key));

  const filteredHistory = history.filter((match) => {
    if (variantFilter !== 'all' && match.variant !== variantFilter) {
      return false;
    }

    if (statusFilter === 'won' && match.outcome !== 'won') {
      return false;
    }

    if (statusFilter === 'abandoned' && match.outcome !== 'abandoned') {
      return false;
    }

    if (statusFilter === 'daily' && !match.isDaily) {
      return false;
    }

    return true;
  });

  const handleCopySeed = (feedbackId: string, seed: number) => {
    navigator.clipboard?.writeText(String(seed)).catch(() => {});
    setCopiedId(feedbackId);

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }

    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedId(null);
    }, 1500);
  };

  const handleStartSeed = (
    variant: VariantKind,
    difficulty: MatchRecord['difficulty'],
    seed: number,
  ) => {
    onLaunchPlay({
      variant,
      difficulty,
      seed,
      resumeSaved: false,
    });
  };

  const handleToggleHistoryBookmark = (match: MatchRecord) => {
    if (match.seed === undefined) {
      return;
    }

    toggleBookmark({
      variant: match.variant,
      difficulty: match.difficulty,
      seed: match.seed,
    });
    setBookmarks(loadBookmarks());
  };

  const handleRemoveBookmark = (key: string) => {
    if (editingKey === key) {
      setEditingKey(null);
      setNoteDraft('');
    }
    setBookmarks(removeBookmark(key));
  };

  const handleStartEditNote = (item: BookmarkedPuzzle) => {
    setEditingKey(item.key);
    setNoteDraft(item.note);
  };

  const handleCommitNote = (key: string) => {
    setBookmarks(updateBookmarkNote(key, noteDraft));
    setEditingKey(null);
    setNoteDraft('');
  };

  const handleCancelEditNote = () => {
    setEditingKey(null);
    setNoteDraft('');
  };

  const hasActiveFilter = variantFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="subpage-shell">
      <header className="subpage-header">
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBackHome}>
            <ArrowLeft size={15} />
            首页
          </button>
          <h1 className="subpage-title">对局档案</h1>
        </div>

        <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
      </header>

      <main className="subpage-main">
        <Tabs.Root defaultValue={initialTab} lazyMount unmountOnExit className={styles.tabsRoot}>
          <Tabs.List className={styles.tabList} aria-label="对局档案分类">
            <Tabs.Trigger value="bookmarks" className={styles.tabTrigger}>
              <Star size={14} />
              <span>收藏夹</span>
              <span className={styles.tabCount}>{bookmarks.length}</span>
            </Tabs.Trigger>

            <Tabs.Trigger value="history" className={styles.tabTrigger}>
              <History size={14} />
              <span>历史记录</span>
              <span className={styles.tabCount}>{history.length}</span>
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="bookmarks" className={styles.tabPanel}>
            {bookmarks.length === 0 ? (
              <div className={styles.emptyCard}>
                <div className={styles.emptyIcon} aria-hidden="true">
                  <Star size={22} />
                </div>
                <div className={styles.emptyTitle}>还没有收藏的题目</div>
                <p className={styles.emptyDesc}>
                  在对局顶栏、通关弹窗或历史记录中点一下星标，就能把好题收进这里随时重刷。
                </p>
              </div>
            ) : (
              <div className={styles.bookmarkGrid}>
                {bookmarks.map((item) => {
                  const variantName =
                    VARIANT_LIST.find((v) => v.kind === item.variant)?.name ?? item.variant;
                  const isEditing = editingKey === item.key;
                  const isCopied = copiedId === `bm-${item.key}`;

                  return (
                    <article key={item.key} className={styles.bookmarkCard}>
                      <div className={styles.bookmarkHeader}>
                        <div className={styles.variantIcon}>
                          <VariantArtwork variant={item.variant} />
                        </div>

                        <div className={styles.bookmarkTitleBlock}>
                          <div className={styles.tagRow}>
                            <span className={styles.variantName}>{variantName}</span>
                            <span className={styles.diffChip}>
                              {DIFFICULTY_META[item.difficulty].label}
                            </span>
                            {item.bestSeconds !== null && (
                              <span className={styles.jadePill}>
                                最佳 {formatClock(item.bestSeconds)}
                              </span>
                            )}
                          </div>
                          <div className={styles.seedMeta}>#{item.seed}</div>
                        </div>

                        <button
                          type="button"
                          className={styles.removeBtn}
                          aria-label={`取消收藏 #${item.seed}`}
                          title="取消收藏"
                          onClick={() => handleRemoveBookmark(item.key)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className={styles.noteSlot}>
                        {isEditing ? (
                          <input
                            ref={noteInputRef}
                            type="text"
                            className={styles.noteInput}
                            value={noteDraft}
                            maxLength={80}
                            placeholder="写一句这道题的亮点或思路…"
                            aria-label="编辑题目备注"
                            onChange={(ev) => setNoteDraft(ev.target.value)}
                            onBlur={() => handleCommitNote(item.key)}
                            onKeyDown={(ev) => {
                              if (ev.key === 'Enter') {
                                ev.preventDefault();
                                handleCommitNote(item.key);
                              } else if (ev.key === 'Escape') {
                                ev.preventDefault();
                                handleCancelEditNote();
                              }
                            }}
                          />
                        ) : (
                          <button
                            type="button"
                            className={`${styles.noteButton} ${
                              item.note ? styles.noteButtonFilled : ''
                            }`}
                            onClick={() => handleStartEditNote(item)}
                          >
                            <Pencil size={12} className={styles.noteIcon} aria-hidden="true" />
                            <span>{item.note || '添加一句话备注…'}</span>
                          </button>
                        )}
                      </div>

                      <div className={styles.bookmarkActions}>
                        <button
                          type="button"
                          className={`${styles.subtleActionBtn} ${
                            isCopied ? styles.copiedActionBtn : ''
                          }`}
                          onClick={() => handleCopySeed(`bm-${item.key}`, item.seed)}
                        >
                          {isCopied ? <Check size={13} /> : <Copy size={13} />}
                          <span>{isCopied ? '已复制' : '复制种子'}</span>
                        </button>

                        <button
                          type="button"
                          className={`primary-btn ${styles.playActionBtn}`}
                          onClick={() => handleStartSeed(item.variant, item.difficulty, item.seed)}
                        >
                          <Play size={13} />
                          <span>开始挑战</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </Tabs.Content>

          <Tabs.Content value="history" className={styles.tabPanel}>
            <div className={styles.filterBar} aria-label="历史记录筛选">
              <fieldset className={styles.filterGroup} aria-label="按玩法筛选">
                <button
                  type="button"
                  className={`${styles.filterPill} ${
                    variantFilter === 'all' ? styles.filterPillActive : ''
                  }`}
                  aria-pressed={variantFilter === 'all'}
                  onClick={() => setVariantFilter('all')}
                >
                  全部玩法
                </button>
                {VARIANT_LIST.map((v) => (
                  <button
                    key={v.kind}
                    type="button"
                    className={`${styles.filterPill} ${
                      variantFilter === v.kind ? styles.filterPillActive : ''
                    }`}
                    aria-pressed={variantFilter === v.kind}
                    onClick={() => setVariantFilter(v.kind)}
                  >
                    {SHORT_VARIANT_LABEL[v.kind]}
                  </button>
                ))}
              </fieldset>

              <fieldset className={styles.filterGroup} aria-label="按状态筛选">
                {STATUS_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`${styles.filterPill} ${
                      statusFilter === opt.id ? styles.filterPillActive : ''
                    }`}
                    aria-pressed={statusFilter === opt.id}
                    onClick={() => setStatusFilter(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </fieldset>
            </div>

            {filteredHistory.length === 0 ? (
              <div className={styles.emptyCard}>
                <div className={styles.emptyIcon} aria-hidden="true">
                  <History size={22} />
                </div>
                <div className={styles.emptyTitle}>
                  {hasActiveFilter ? '当前筛选下没有对局记录' : '还没有历史对局'}
                </div>
                <p className={styles.emptyDesc}>
                  {hasActiveFilter
                    ? '换个玩法或状态条件看看，或重置全部筛选。'
                    : '通关后的对局以及中途放弃的有进度对局，都会自动归档在这里。'}
                </p>
                {hasActiveFilter && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => {
                      setVariantFilter('all');
                      setStatusFilter('all');
                    }}
                  >
                    重置筛选
                  </button>
                )}
              </div>
            ) : (
              <div className={styles.historyList}>
                {filteredHistory.map((match) => {
                  const variantName =
                    VARIANT_LIST.find((v) => v.kind === match.variant)?.name ?? match.variant;
                  const matchSeed = match.seed;
                  const starred =
                    matchSeed !== undefined &&
                    bookmarkedKeySet.has(bookmarkKey(match.variant, match.difficulty, matchSeed));
                  const isCopied = copiedId === `hist-${match.id}`;

                  return (
                    <div key={match.id} className={styles.historyRow}>
                      <div className={styles.historyMain}>
                        <div className={styles.variantIconSmall}>
                          <VariantArtwork variant={match.variant} />
                        </div>

                        <div className={styles.historyCopy}>
                          <div className={styles.tagRow}>
                            <span className={styles.variantName}>{variantName}</span>
                            <span className={styles.diffChip}>
                              {DIFFICULTY_META[match.difficulty].label}
                            </span>
                            {match.isDaily && <span className={styles.goldPill}>每日</span>}
                            {match.outcome === 'won' ? (
                              <span className={styles.jadePill}>已通关</span>
                            ) : (
                              <span className={styles.abandonedPill}>
                                未完成
                                {match.progressPct !== undefined ? ` ${match.progressPct}%` : ''}
                              </span>
                            )}
                          </div>

                          <div className={styles.historyMeta}>
                            {matchSeed !== undefined && (
                              <span className={styles.seedInline}>#{matchSeed}</span>
                            )}
                            <span>用时 {formatClock(match.seconds)}</span>
                            <span>失误 {match.mistakes}</span>
                            <span>提示 {match.hintsUsed}</span>
                            <span>{formatShortDate(match.date)}</span>
                          </div>
                        </div>
                      </div>

                      {matchSeed !== undefined && (
                        <div className={styles.historyActions}>
                          <button
                            type="button"
                            className={`${styles.iconActionBtn} ${
                              starred ? styles.starActionActive : ''
                            }`}
                            aria-label={starred ? '取消收藏此题' : '收藏此题'}
                            aria-pressed={starred}
                            title={starred ? '已收藏，点击取消' : '收藏此题'}
                            onClick={() => handleToggleHistoryBookmark(match)}
                          >
                            <Star size={14} fill={starred ? 'currentColor' : 'none'} />
                          </button>

                          <button
                            type="button"
                            className={`${styles.iconActionBtn} ${
                              isCopied ? styles.copiedActionBtn : ''
                            }`}
                            aria-label={`复制种子 #${matchSeed}`}
                            title="复制种子码"
                            onClick={() => handleCopySeed(`hist-${match.id}`, matchSeed)}
                          >
                            {isCopied ? <Check size={14} /> : <Copy size={14} />}
                          </button>

                          <button
                            type="button"
                            className={styles.replayBtn}
                            onClick={() =>
                              handleStartSeed(match.variant, match.difficulty, matchSeed)
                            }
                          >
                            <RotateCcw size={13} />
                            <span>重玩</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Tabs.Content>
        </Tabs.Root>
      </main>
    </div>
  );
}
