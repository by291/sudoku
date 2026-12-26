/**
 * Unit tests for shared UI primitives (`Button`, `IconButton`, `Card`, `EmptyState`,
 * `VariantArtwork`, `ModalDialog`, `SubpageLayout`, `BookmarkButton`, `CopySeedButton`, `Badge`).
 */

import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Star } from 'lucide-react';
import { usePreferencesStore } from '@/stores';
import { Badge } from './Badge';
import { BookmarkButton } from './BookmarkButton';
import { Button } from './Button';
import { Card } from './Card';
import { CopySeedButton } from './CopySeedButton';
import { EmptyState } from './EmptyState';
import { IconButton } from './IconButton';
import { ModalDialog } from './ModalDialog';
import { SubpageLayout } from './SubpageLayout';
import { VariantArtwork } from './VariantArtwork';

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
});
