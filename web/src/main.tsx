/**
 * Browser entrypoint bootstrapping design tokens, base styles, theme DOM sync, and React 19 root.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/tokens.css';
import '@/styles/base.css';
import { App } from '@/app/App';
import { initThemeSync } from '@/lib/theme';

initThemeSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
