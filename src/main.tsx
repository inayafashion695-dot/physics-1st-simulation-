import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import './index.css';
import App from './App.tsx';

// Register lightweight PWA service worker when supported
import('virtual:pwa-register')
  .then(({ registerSW }) => {
    registerSW({ immediate: true });
  })
  .catch(() => {
    // Gracefully skip if running in an environment without SW support
  });

createRoot(document.getElementById('root')!).render(<App />);
