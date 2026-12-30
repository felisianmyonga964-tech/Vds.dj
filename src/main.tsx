import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { registerOfflineServiceWorker } from './hooks/usePWAInstall.ts';
import './index.css';

registerOfflineServiceWorker();

createRoot(document.getElementById('root')!).render(<App />);
