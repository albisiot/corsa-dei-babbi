import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isValidSave, loadLocal } from './persistence/storage';
import type { SaveFile } from './persistence/storage';
import { App } from './ui/App';
import './styles.css';

function pickSave(data: unknown): SaveFile | null {
  const hot = data && typeof data === 'object' ? (data as { save?: unknown }).save : undefined;
  if (isValidSave(hot)) return hot;
  return loadLocal();
}

let started = false;
function start(data: unknown) {
  if (started) return;
  started = true;
  const el = document.getElementById('root');
  if (!el) return;
  createRoot(el).render(
    <StrictMode>
      <App initial={pickSave(data)} />
    </StrictMode>,
  );
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
