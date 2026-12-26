/**
 * Match Archive screen (`#/archive`, 「对局档案」).
 *
 * Separates curated puzzle bookmarking (`收藏夹`) and filterable 100-entry match history
 * (`历史记录`) from the aggregate statistics ledger in `RecordsView`, backed by Zustand
 * (`useRecordsStore`), `@ark-ui/react/tabs`, `@ark-ui/react/radio-group`, and shared UI primitives.
 */

import { useEffect, useRef, useState } from 'react';
import { RadioGroup } from '@ark-ui/react/radio-group';
import { Tabs } from '@ark-ui/react/tabs';
import { clsx } from 'clsx';
import { History, Pencil, Play, RotateCcw, Star, Trash2 } from 'lucide-react';
import { formatClock, formatShortDate } from '@/lib/dailySeed';
import type { BookmarkedPuzzle, MatchRecord, PlayLaunchIntent, VariantKind } from '@/lib/types';
import { DIFFICULTY_META, VARIANT_LIST, getVariantMeta } from '@/lib/variants';
import { bookmarkKey, useRecordsStore } from '@/stores';
import { Badge } from '@/ui/Badge';
import { BookmarkButton } from '@/ui/BookmarkButton';
import { CopySeedButton } from '@/ui/CopySeedButton';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { VariantArtwork } from '@/ui/VariantArtwork';
import styles from './ArchiveView.module.css';

type ArchiveTab = 'bookmarks' | 'history';
type VariantFilter = 'all' | VariantKind;
type StatusFilter = 'all' | 'won' | 'abandoned' | 'daily';

interface ArchiveViewProps {
  onBackHome: () => void;
  onLaunchPlay: (intent: PlayLaunchIntent) => void;
  initialTab?: ArchiveTab;
}

const STATUS_FILTER_OPTIONS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: '全部状态' },
  { id: 'won', label: '已通关' },
  { id: 'abandoned', label: '未完成' },
  { id: 'daily', label: '每日挑战' },
];

export function ArchiveView({
  onBackHome,
  onLaunchPlay,
  initialTab = 'bookmarks',
}: ArchiveViewProps) {
  const bookmarks = useRecordsStore((s) => s.bookmarks);
  const history = useRecordsStore((s) => s.history);
  const toggleBookmark = useRecordsStore((s) => s.toggleBookmark);
  const updateBookmarkNote = useRecordsStore((s) => s.updateBookmarkNote);
  const removeBookmark = useRecordsStore((s) => s.removeBookmark);

  const [variantFilter, setVariantFilter] = useState<VariantFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const noteInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingKey !== null) {
      noteInputRef.current?.focus();
    }
  }, [editingKey]);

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

  const handleRemoveBookmark = (key: string) => {
    if (editingKey === key) {
      setEditingKey(null);
      setNoteDraft('');
    }
    removeBookmark(key);
  };

  const handleStartEditNote = (item: BookmarkedPuzzle) => {
    setEditingKey(item.key);
    setNoteDraft(item.note);
  };

  const handleCommitNote = (key: string) => {
    updateBookmarkNote(key, noteDraft);
    setEditingKey(null);
    setNoteDraft('');
  };

  const handleCancelEditNote = () => {
    setEditingKey(null);
    setNoteDraft('');
  };

  const hasActiveFilter = variantFilter !== 'all' || statusFilter !== 'all';

  return (
    <SubpageLayout title="对局档案" onBack={onBackHome}>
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
                const variantName = getVariantMeta(item.variant).name;
                const isEditing = editingKey === item.key;

                return (
                  <article key={item.key} className={styles.bookmarkCard}>
                    <div className={styles.bookmarkHeader}>
                      <div className={styles.variantIcon}>
                        <VariantArtwork variant={item.variant} />
                      </div>

                      <div className={styles.bookmarkTitleBlock}>
                        <div className={styles.tagRow}>
                          <span className={styles.variantName}>{variantName}</span>
                          <Badge tone="neutral">{DIFFICULTY_META[item.difficulty].label}</Badge>
                          {item.bestSeconds !== null && (
                            <Badge tone="jade">最佳 {formatClock(item.bestSeconds)}</Badge>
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
                          className={clsx(styles.noteButton, item.note && styles.noteButtonFilled)}
                          onClick={() => handleStartEditNote(item)}
                        >
                          <Pencil size={12} className={styles.noteIcon} aria-hidden="true" />
                          <span>{item.note || '添加一句话备注…'}</span>
                        </button>
                      )}
                    </div>

                    <div className={styles.bookmarkActions}>
                      <CopySeedButton seed={item.seed} appearance="subtle" />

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
            <RadioGroup.Root
              className={styles.filterGroup}
              value={variantFilter}
              onValueChange={(details) => {
                if (details.value) {
                  setVariantFilter(details.value as VariantFilter);
                }
              }}
              aria-label="按玩法筛选"
            >
              <RadioGroup.Item value="all" className={styles.filterPill}>
                <RadioGroup.ItemHiddenInput />
                <RadioGroup.ItemText>全部玩法</RadioGroup.ItemText>
              </RadioGroup.Item>
              {VARIANT_LIST.map((v) => (
                <RadioGroup.Item key={v.kind} value={v.kind} className={styles.filterPill}>
                  <RadioGroup.ItemHiddenInput />
                  <RadioGroup.ItemText>{v.shortName}</RadioGroup.ItemText>
                </RadioGroup.Item>
              ))}
            </RadioGroup.Root>

            <RadioGroup.Root
              className={styles.filterGroup}
              value={statusFilter}
              onValueChange={(details) => {
                if (details.value) {
                  setStatusFilter(details.value as StatusFilter);
                }
              }}
              aria-label="按状态筛选"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <RadioGroup.Item key={opt.id} value={opt.id} className={styles.filterPill}>
                  <RadioGroup.ItemHiddenInput />
                  <RadioGroup.ItemText>{opt.label}</RadioGroup.ItemText>
                </RadioGroup.Item>
              ))}
            </RadioGroup.Root>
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
                const variantName = getVariantMeta(match.variant).name;
                const starred = bookmarkedKeySet.has(
                  bookmarkKey(match.variant, match.difficulty, match.seed),
                );

                return (
                  <div key={match.id} className={styles.historyRow}>
                    <div className={styles.historyMain}>
                      <div className={styles.variantIconSmall}>
                        <VariantArtwork variant={match.variant} />
                      </div>

                      <div className={styles.historyCopy}>
                        <div className={styles.tagRow}>
                          <span className={styles.variantName}>{variantName}</span>
                          <Badge tone="neutral">{DIFFICULTY_META[match.difficulty].label}</Badge>
                          {match.isDaily && <Badge tone="gold">每日</Badge>}
                          {match.outcome === 'won' ? (
                            <Badge tone="jade">已通关</Badge>
                          ) : (
                            <Badge tone="muted">未完成 {match.progressPct}%</Badge>
                          )}
                        </div>

                        <div className={styles.historyMeta}>
                          <span className={styles.seedInline}>#{match.seed}</span>
                          <span>用时 {formatClock(match.seconds)}</span>
                          <span>失误 {match.mistakes}</span>
                          <span>提示 {match.hintsUsed}</span>
                          <span>{formatShortDate(match.date)}</span>
                        </div>
                      </div>
                    </div>

                    <div className={styles.historyActions}>
                      <BookmarkButton
                        bookmarked={starred}
                        appearance="square"
                        title={starred ? '已收藏，点击取消' : '收藏此题'}
                        onToggle={() =>
                          toggleBookmark({
                            variant: match.variant,
                            difficulty: match.difficulty,
                            seed: match.seed,
                          })
                        }
                      />

                      <CopySeedButton seed={match.seed} appearance="icon" />

                      <button
                        type="button"
                        className={styles.replayBtn}
                        onClick={() => handleStartSeed(match.variant, match.difficulty, match.seed)}
                      >
                        <RotateCcw size={13} />
                        <span>重玩</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Tabs.Content>
      </Tabs.Root>
    </SubpageLayout>
  );
}
