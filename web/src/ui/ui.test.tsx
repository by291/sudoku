/**
 * Unit tests for shared UI primitives (`SubpageLayout`, `BookmarkButton`, `CopySeedButton`, `Badge`).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { usePreferencesStore } from '@/stores';
import { Badge } from './Badge';
import { BookmarkButton } from './BookmarkButton';
import { CopySeedButton } from './CopySeedButton';
import { SubpageLayout } from './SubpageLayout';

describe('Shared UI primitives', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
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
