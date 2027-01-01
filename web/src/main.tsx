import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { signIn } from './session.ts';
import './styles.css';

// Sign in first if the address carries a code, so the first request already has the key.
await signIn();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
