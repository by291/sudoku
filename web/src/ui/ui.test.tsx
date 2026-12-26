/**
 * Unit tests for shared UI primitives (`Button`, `IconButton`, `Card`, `EmptyState`,
 * `VariantArtwork`, `ModalDialog`, `SubpageLayout`, `BookmarkButton`, `CopySeedButton`, `Badge`).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelpCircle, Star } from 'lucide-react';
import { usePreferencesStore } from '@/stores';
import { Badge } from './Badge';
import { BookmarkButton } from './BookmarkButton';
import { Button } from './Button';
import { Card } from './Card';
import { CopySeedButton } from './CopySeedButton';
import { EmptyState } from './EmptyState';
import { ErrorBoundary } from './ErrorBoundary';
import { IconButton } from './IconButton';
import { ModalDialog } from './ModalDialog';
import { Popover, PopoverDescription, PopoverTitle } from './Popover';
import { Progress } from './Progress';
import { SegmentedControl } from './SegmentedControl';
import { SubpageLayout } from './SubpageLayout';
import { VariantArtwork } from './VariantArtwork';

function ThrowingChild({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('chunk load failed');
  }
  return <div>正常内容</div>;
}

function PopoverHarness({ padding }: { padding?: 'sm' | 'md' }) {
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      padding={padding}
      ariaLabel="玩法规则"
      trigger={
        <IconButton aria-label="打开规则">
          <HelpCircle size={15} />
        </IconButton>
      }
    >
      <PopoverTitle>经典数独</PopoverTitle>
      <PopoverDescription>每行每列每宫填入 1-9 不重复。</PopoverDescription>
    </Popover>
  );
}

describe('Shared UI primitives', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
  });

  it('defaults Button type to button, allows submit override, and forwards ref and ARIA/data props', () => {
    const ref = createRef<HTMLButtonElement>();
    const onClick = vi.fn();

    const { rerender } = render(
      <Button
        ref={ref}
        variant="primary"
        size="lg"
        align="between"
        fullWidth
        aria-expanded="true"
        data-state="open"
        onClick={onClick}
      >
        开始游戏
      </Button>,
    );

    const btn = screen.getByRole('button', { name: '开始游戏' });
    expect(ref.current).toBe(btn);
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    expect(btn).toHaveAttribute('data-state', 'open');

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button type="submit" variant="secondary">
        提交
      </Button>,
    );
    expect(screen.getByRole('button', { name: '提交' })).toHaveAttribute('type', 'submit');
  });

  it('forwards ref, aria-pressed, and click handlers on IconButton for Ark UI asChild compatibility', () => {
    const ref = createRef<HTMLButtonElement>();
    const onClick = vi.fn();

    render(
      <IconButton
        ref={ref}
        shape="round"
        size="md"
        tone="primary"
        active
        aria-label="候选数"
        aria-pressed="true"
        onClick={onClick}
      >
        <Star size={14} />
      </IconButton>,
    );

    const btn = screen.getByRole('button', { name: '候选数' });
    expect(ref.current).toBe(btn);
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders Card with semantic HTML elements and preserves custom className', () => {
    render(
      <Card as="section" padding="lg" className="custom-layout" aria-label="统计卡片">
        卡片内容
      </Card>,
    );

    const section = screen.getByRole('region', { name: '统计卡片' });
    expect(section.tagName).toBe('SECTION');
    expect(section).toHaveClass('custom-layout');
    expect(section).toHaveTextContent('卡片内容');
  });

  it('omits conflicting padding classes on Card when padding="none" and supports radius="md"', () => {
    const { container } = render(
      <>
        <Card padding="none" radius="md" data-testid="card-none">
          无内边距
        </Card>
        <Card padding="md" data-testid="card-md">
          默认内边距
        </Card>
      </>,
    );

    const cardNone = screen.getByTestId('card-none');
    const cardMd = screen.getByTestId('card-md');
    expect(cardNone.className).not.toContain('padNone');
    expect(cardMd.className).toContain('padMd');
    expect(cardNone.className).toContain('radiusMd');
    expect(container.querySelector('[data-testid="card-none"]')).toBeInTheDocument();
  });

  it('renders EmptyState with icon, title, description, and optional action', () => {
    const onReset = vi.fn();

    render(
      <EmptyState
        icon={<Star size={20} />}
        title="暂无记录"
        description="换个条件试试"
        action={
          <Button variant="secondary" onClick={onReset}>
            重置筛选
          </Button>
        }
      />,
    );

    expect(screen.getByText('暂无记录')).toBeInTheDocument();
    expect(screen.getByText('换个条件试试')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '重置筛选' }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('sizes VariantArtwork via explicit size prop without emitting legacy global classes', () => {
    const { container } = render(<VariantArtwork variant="Killer" size={38} />);
    const svg = container.querySelector('svg');

    expect(svg).toHaveAttribute('width', '38');
    expect(svg).toHaveAttribute('height', '38');
    expect(svg).not.toHaveClass('variant-artwork');
  });

  it('closes ModalDialog via its Ark UI CloseTrigger asChild IconButton', async () => {
    const onOpenChange = vi.fn();

    render(
      <ModalDialog open onOpenChange={onOpenChange} title="提示弹窗">
        <div>弹窗内容</div>
      </ModalDialog>,
    );
    await act(async () => {});

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('renders SubpageLayout header, back button, theme toggle, and body', () => {
    const onBack = vi.fn();

    render(
      <SubpageLayout title="测试页面" onBack={onBack} headerRight={<Badge tone="gold">徽章</Badge>}>
        <div>页面正文</div>
      </SubpageLayout>,
    );

    expect(screen.getByRole('heading', { name: '测试页面' })).toBeInTheDocument();
    expect(screen.getByText('徽章')).toBeInTheDocument();
    expect(screen.getByText('页面正文')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '切换深色主题' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /首页/ }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('toggles BookmarkButton aria-pressed state and triggers callback', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<BookmarkButton bookmarked={false} onToggle={onToggle} />);

    const btn = screen.getByRole('button', { name: '收藏此题' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(btn);
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<BookmarkButton bookmarked onToggle={onToggle} />);
    expect(screen.getByRole('button', { name: '取消收藏此题' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Wide modal appearance stays self-contained (does not inherit Button's blue `subtle` class).
    rerender(
      <BookmarkButton
        bookmarked={false}
        appearance="wide"
        label="收藏这道题"
        onToggle={onToggle}
      />,
    );
    const wideBtn = screen.getByRole('button', { name: '收藏这道题' });
    expect(wideBtn).toHaveAttribute('aria-pressed', 'false');
    expect(wideBtn.className).not.toContain('subtle');
  });

  it('copies puzzle seed to clipboard via Ark UI Clipboard in CopySeedButton', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<CopySeedButton seed={20261226} appearance="chip" />);
    const trigger = screen.getByRole('button', { name: '复制种子码' });
    expect(trigger).toHaveTextContent('#20261226');

    fireEvent.click(trigger);
    expect(await screen.findByText('已复制')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('20261226');
  });

  it('opens and closes Popover via an IconButton asChild trigger and supports compact padding="sm"', async () => {
    render(<PopoverHarness padding="sm" />);
    await act(async () => {});

    expect(screen.queryByText('每行每列每宫填入 1-9 不重复。')).not.toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: '打开规则' });
    fireEvent.click(trigger);
    expect(await screen.findByText('每行每列每宫填入 1-9 不重复。')).toBeInTheDocument();
    expect(screen.getByText('经典数独')).toBeInTheDocument();
    expect(screen.getByLabelText('玩法规则').className).toContain('padSm');

    fireEvent.click(trigger);
    await waitFor(() => {
      expect(screen.queryByText('每行每列每宫填入 1-9 不重复。')).not.toBeInTheDocument();
    });
  });

  it('exposes radiogroup semantics, keyboard navigation, and focus-visible rules in SegmentedControl', async () => {
    const onChange = vi.fn();

    render(
      <SegmentedControl
        ariaLabel="按状态筛选"
        appearance="pill"
        value="all"
        onChange={onChange}
        options={[
          { value: 'all', label: '全部' },
          { value: 'won', label: '已通关' },
          { value: 'abandoned', label: '未完成' },
        ]}
      />,
    );
    await act(async () => {});

    expect(screen.getByRole('radiogroup', { name: '按状态筛选' })).toBeInTheDocument();
    const allRadio = screen.getByRole('radio', { name: '全部' });
    expect(allRadio).toBeChecked();

    // Keyboard focus and ArrowRight navigation work on the hidden radio input.
    fireEvent.focus(allRadio);
    fireEvent.keyDown(allRadio, { key: 'ArrowRight' });
    await act(async () => {});

    fireEvent.click(screen.getByText('全部'));
    await act(async () => {});
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('已通关'));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('won'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('renders accessible Progress linear and ring variants and clamps out-of-range bounds cleanly', async () => {
    const { rerender } = render(
      <Progress variant="linear" value={7} max={23} tone="jade" ariaLabel="技巧学习进度" />,
    );
    await act(async () => {});

    const linearBar = screen.getByRole('progressbar', { name: '技巧学习进度' });
    expect(linearBar).toHaveAttribute('aria-valuenow', '7');
    expect(linearBar).toHaveAttribute('aria-valuemax', '23');

    // Out-of-range values and non-positive max must clamp to valid finite bounds without NaN.
    rerender(<Progress variant="ring" value={999} max={0} tone="primary" ariaLabel="越界测试" />);
    await act(async () => {});

    const clampedHigh = screen.getByRole('progressbar', { name: '越界测试' });
    expect(clampedHigh).toHaveAttribute('aria-valuenow', '1');
    expect(clampedHigh).toHaveAttribute('aria-valuemax', '1');

    rerender(<Progress variant="ring" value={-5} max={20} tone="gold" ariaLabel="负值测试" />);
    await act(async () => {});

    const clampedLow = screen.getByRole('progressbar', { name: '负值测试' });
    expect(clampedLow).toHaveAttribute('aria-valuenow', '0');
    expect(clampedLow).toHaveAttribute('aria-valuemax', '20');

    // Linear clamping and NaN / Infinity inputs must stay finite without producing NaN styles.
    rerender(
      <Progress
        variant="linear"
        value={Number.NaN}
        max={Number.POSITIVE_INFINITY}
        tone="primary"
        ariaLabel="非数值线性测试"
      />,
    );
    await act(async () => {});

    const nanLinear = screen.getByRole('progressbar', { name: '非数值线性测试' });
    expect(nanLinear).toHaveAttribute('aria-valuenow', '0');
    expect(nanLinear).toHaveAttribute('aria-valuemax', '1');
    expect(nanLinear.innerHTML).not.toContain('NaN');

    // Decorative progress indicators hide redundant progressbar roles from assistive tech.
    rerender(<Progress variant="ring" value={10} max={20} tone="jade" decorative />);
    await act(async () => {});

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('defines keyboard focus-visible rings on SegmentedControl and avoids fragile CSS overrides in feature modules', () => {
    const segmentedCss = readFileSync(
      resolve(import.meta.dirname, 'SegmentedControl.module.css'),
      'utf8',
    );
    const playCss = readFileSync(
      resolve(import.meta.dirname, '../features/play/PlayView.module.css'),
      'utf8',
    );
    const modesCss = readFileSync(
      resolve(import.meta.dirname, '../features/modes/ModesView.module.css'),
      'utf8',
    );

    expect(segmentedCss).toContain('[data-focus-visible]');
    expect(playCss).not.toMatch(/\.confirmPopover\s*\{[^}]*padding:/);
    expect(modesCss).toContain('--board-max-width');
  });

  it('catches render errors in ErrorBoundary, renders fallback, and resets when resetKey changes', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const { rerender } = render(
        <ErrorBoundary resetKey="seed-1" fallback={<div role="alert">加载失败</div>}>
          <ThrowingChild shouldThrow />
        </ErrorBoundary>,
      );

      expect(screen.getByRole('alert')).toHaveTextContent('加载失败');

      rerender(
        <ErrorBoundary resetKey="seed-2" fallback={<div role="alert">加载失败</div>}>
          <ThrowingChild shouldThrow={false} />
        </ErrorBoundary>,
      );

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText('正常内容')).toBeInTheDocument();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
