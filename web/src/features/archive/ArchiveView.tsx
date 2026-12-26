/**
 * Match Archive screen (`#/archive`, 「对局档案」).
 *
 * Isolates `<BookmarksTab>` (with per-card local note editing in `<BookmarkCard>`) and
 * `<HistoryTab>` (with `SegmentedControl` variant/status filters) so typing a bookmark note never
 * re-filters 100 history rows or rebuilds sibling cards/tabs.
 */

import { useEffect, useRef, useState } from 'react';
import { Tabs } from '@ark-ui/react/tabs';
import { clsx } from 'clsx';
import { History, Pencil, Play, RotateCcw, Star, Trash2 } from 'lucide-react';
import { ROUTES, useLaunchPlay, useSmoothNavigate } from '@/app/routes';
import { formatShortDate } from '@/lib/date';
import { formatClock } from '@/lib/format';
import type { BookmarkedPuzzle, MatchRecord, PuzzleRef, VariantKind } from '@/lib/types';
import { DIFFICULTY_META, VARIANT_LIST, getVariantMeta } from '@/lib/variants';
import { useRecordsStore } from '@/stores';
import { Badge } from '@/ui/Badge';
import { BookmarkButton } from '@/ui/BookmarkButton';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { CopySeedButton } from '@/ui/CopySeedButton';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { SegmentedControl, type SegmentedOption } from '@/ui/SegmentedControl';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { VariantArtwork } from '@/ui/VariantArtwork';
import styles from './ArchiveView.module.css';

type ArchiveTab = 'bookmarks' | 'history';
type VariantFilter = 'all' | VariantKind;
type StatusFilter = 'all' | 'won' | 'abandoned' | 'daily';

interface ArchiveViewProps {
  initialTab?: ArchiveTab;
}

const VARIANT_FILTER_OPTIONS: readonly SegmentedOption<VariantFilter>[] = [
  { value: 'all', label: '全部玩法' },
  ...VARIANT_LIST.map((v) => ({ value: v.kind, label: v.shortName })),
];

const STATUS_FILTER_OPTIONS: readonly SegmentedOption<StatusFilter>[] = [
  { value: 'all', label: '全部状态' },
  { value: 'won', label: '已通关' },
  { value: 'abandoned', label: '未完成' },
  { value: 'daily', label: '每日挑战' },
];

interface BookmarkCardProps {
  item: BookmarkedPuzzle;
  onUpdateNote: (ref: PuzzleRef, note: string) => void;
  onRemove: (ref: PuzzleRef) => void;
  onStartSeed: (variant: VariantKind, difficulty: MatchRecord['difficulty'], seed: number) => void;
}

function BookmarkCard({ item, onUpdateNote, onRemove, onStartSeed }: BookmarkCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const noteInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      noteInputRef.current?.focus();
    }
  }, [isEditing]);

  const variantName = getVariantMeta(item.variant).name;
  const ref: PuzzleRef = {
    variant: item.variant,
    difficulty: item.difficulty,
    seed: item.seed,
  };

  const handleStartEdit = () => {
    setNoteDraft(item.note);
    setIsEditing(true);
  };

  const handleCommit = () => {
    onUpdateNote(ref, noteDraft);
    setIsEditing(false);
    setNoteDraft('');
  };

  const handleCancel = () => {
    setIsEditing(false);
    setNoteDraft('');
  };

  return (
    <Card as="article" className={styles.bookmarkCard}>
      <div className={styles.bookmarkHeader}>
        <VariantArtwork variant={item.variant} size={44} />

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

        <IconButton
          shape="square"
          size="sm"
          tone="danger"
          aria-label={`取消收藏 #${item.seed}`}
          title="取消收藏"
          onClick={() => onRemove(ref)}
        >
          <Trash2 size={14} />
        </IconButton>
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
            onBlur={handleCommit}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                handleCommit();
              } else if (ev.key === 'Escape') {
                ev.preventDefault();
                handleCancel();
              }
            }}
          />
        ) : (
          <button
            type="button"
            className={clsx(styles.noteButton, item.note && styles.noteButtonFilled)}
            onClick={handleStartEdit}
          >
            <Pencil size={12} className={styles.noteIcon} aria-hidden="true" />
            <span>{item.note || '添加一句话备注…'}</span>
          </button>
        )}
      </div>

      <div className={styles.bookmarkActions}>
        <CopySeedButton seed={item.seed} appearance="subtle" />

        <Button
          variant="primary"
          size="sm"
          onClick={() => onStartSeed(item.variant, item.difficulty, item.seed)}
        >
          <Play size={13} />
          <span>开始挑战</span>
        </Button>
      </div>
    </Card>
  );
}

interface BookmarksTabProps {
  bookmarks: readonly BookmarkedPuzzle[];
  onUpdateNote: (ref: PuzzleRef, note: string) => void;
  onRemove: (ref: PuzzleRef) => void;
  onStartSeed: (variant: VariantKind, difficulty: MatchRecord['difficulty'], seed: number) => void;
}

function BookmarksTab({ bookmarks, onUpdateNote, onRemove, onStartSeed }: BookmarksTabProps) {
  if (bookmarks.length === 0) {
    return (
      <EmptyState
        icon={<Star size={22} />}
        title="还没有收藏的题目"
        description="在对局顶栏、通关弹窗或历史记录中点一下星标，就能把好题收进这里随时重刷。"
      />
    );
  }

  return (
    <div className={styles.bookmarkGrid}>
      {bookmarks.map((item) => (
        <BookmarkCard
          key={`${item.variant}:${item.difficulty}:${item.seed}`}
          item={item}
          onUpdateNote={onUpdateNote}
          onRemove={onRemove}
          onStartSeed={onStartSeed}
        />
      ))}
    </div>
  );
}

interface HistoryTabProps {
  history: readonly MatchRecord[];
  bookmarks: readonly BookmarkedPuzzle[];
  onToggleBookmark: (payload: {
    variant: VariantKind;
    difficulty: MatchRecord['difficulty'];
    seed: number;
  }) => void;
  onStartSeed: (variant: VariantKind, difficulty: MatchRecord['difficulty'], seed: number) => void;
}

function HistoryTab({ history, bookmarks, onToggleBookmark, onStartSeed }: HistoryTabProps) {
  const [variantFilter, setVariantFilter] = useState<VariantFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Build an O(1) lookup set per render without persisting a redundant `key` field on bookmarks.
  const bookmarkedRefSet = new Set(
    bookmarks.map((item) => `${item.variant}:${item.difficulty}:${item.seed}`),
  );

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

  const hasActiveFilter = variantFilter !== 'all' || statusFilter !== 'all';

  return (
    <>
      <Card padding="sm" className={styles.filterBar} aria-label="历史记录筛选">
        <SegmentedControl
          ariaLabel="按玩法筛选"
          appearance="pill"
          options={VARIANT_FILTER_OPTIONS}
          value={variantFilter}
          onChange={setVariantFilter}
        />

        <SegmentedControl
          ariaLabel="按状态筛选"
          appearance="pill"
          options={STATUS_FILTER_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
        />
      </Card>

      {filteredHistory.length === 0 ? (
        <EmptyState
          icon={<History size={22} />}
          title={hasActiveFilter ? '当前筛选下没有对局记录' : '还没有历史对局'}
          description={
            hasActiveFilter
              ? '换个玩法或状态条件看看，或重置全部筛选。'
              : '通关后的对局以及中途放弃的有进度对局，都会自动归档在这里。'
          }
          action={
            hasActiveFilter ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setVariantFilter('all');
                  setStatusFilter('all');
                }}
              >
                重置筛选
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card padding="none" className={styles.historyList}>
          {filteredHistory.map((match) => {
            const variantName = getVariantMeta(match.variant).name;
            const starred = bookmarkedRefSet.has(
              `${match.variant}:${match.difficulty}:${match.seed}`,
            );

            return (
              <div key={match.id} className={styles.historyRow}>
                <div className={styles.historyMain}>
                  <VariantArtwork variant={match.variant} size={38} />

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
                      onToggleBookmark({
                        variant: match.variant,
                        difficulty: match.difficulty,
                        seed: match.seed,
                      })
                    }
                  />

                  <CopySeedButton seed={match.seed} appearance="icon" />

                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => onStartSeed(match.variant, match.difficulty, match.seed)}
                  >
                    <RotateCcw size={13} />
                    <span>重玩</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </>
  );
}

export function ArchiveView({ initialTab = 'bookmarks' }: ArchiveViewProps) {
  const navigateSmooth = useSmoothNavigate();
  const launchPlay = useLaunchPlay();
  const bookmarks = useRecordsStore((s) => s.bookmarks);
  const history = useRecordsStore((s) => s.history);
  const toggleBookmark = useRecordsStore((s) => s.toggleBookmark);
  const updateBookmarkNote = useRecordsStore((s) => s.updateBookmarkNote);
  const removeBookmark = useRecordsStore((s) => s.removeBookmark);

  const handleStartSeed = (
    variant: VariantKind,
    difficulty: MatchRecord['difficulty'],
    seed: number,
  ) => {
    launchPlay({
      variant,
      difficulty,
      seed,
      resumeSaved: false,
    });
  };

  return (
    <SubpageLayout title="对局档案" onBack={() => navigateSmooth(ROUTES.home)}>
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
          <BookmarksTab
            bookmarks={bookmarks}
            onUpdateNote={updateBookmarkNote}
            onRemove={removeBookmark}
            onStartSeed={handleStartSeed}
          />
        </Tabs.Content>

        <Tabs.Content value="history" className={styles.tabPanel}>
          <HistoryTab
            history={history}
            bookmarks={bookmarks}
            onToggleBookmark={toggleBookmark}
            onStartSeed={handleStartSeed}
          />
        </Tabs.Content>
      </Tabs.Root>
    </SubpageLayout>
  );
}
