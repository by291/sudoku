/**
 * Geometric 3×3 NineGrid brand mark and lockup component.
 */

interface BrandLogoProps {
  compact?: boolean;
  onClick?: () => void;
}

export function BrandLogo({ compact = false, onClick }: BrandLogoProps) {
  const content = (
    <>
      <svg className="brand-glyph" viewBox="0 0 32 32" width={30} height={30} aria-hidden="true">
        <rect x="2" y="2" width="28" height="28" rx="7" fill="var(--ink-primary)" />
        <rect x="7" y="7" width="4.8" height="4.8" rx="1.2" fill="var(--bg-board)" />
        <rect x="13.6" y="7" width="4.8" height="4.8" rx="1.2" fill="var(--bg-board)" opacity="0.45" />
        <rect x="20.2" y="7" width="4.8" height="4.8" rx="1.2" fill="var(--bg-board)" />
        <rect x="7" y="13.6" width="4.8" height="4.8" rx="1.2" fill="var(--bg-board)" opacity="0.45" />
        <rect x="13.6" y="13.6" width="4.8" height="4.8" rx="1.2" fill="var(--accent-gold)" />
        <rect x="20.2" y="13.6" width="4.8" height="4.8" rx="1.2" fill="var(--bg-board)" opacity="0.45" />
        <rect x="7" y="20.2" width="4.8" height="4.8" rx="1.2" fill="var(--bg-board)" />
        <rect x="13.6" y="20.2" width="4.8" height="4.8" rx="1.2" fill="var(--bg-board)" opacity="0.45" />
        <rect x="20.2" y="20.2" width="4.8" height="4.8" rx="1.2" fill="var(--bg-board)" />
      </svg>

      <div className="brand-wordmark">
        <span className="brand-en">NineGrid</span>
        {!compact && <span className="brand-cn">九格</span>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" className="brand-button" onClick={onClick}>
        {content}
      </button>
    );
  }

  return <div className="brand-button">{content}</div>;
}
