import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { startOutbox } from './lib/photos';

// les photos du public parties sans réseau attendent dans le téléphone : on les renvoie dès que possible
startOutbox();

// Anciens liens V1 (HashRouter) : /#/match/24 -> /match/24
if (location.hash.startsWith('#/')) {
  const legacy = location.hash.slice(1);
  const map: Record<string, string> = { '/schedule': '/matchs', '/leaderboard': '/classements', '/teams': '/equipes', '/bracket': '/matchs', '/highlights': '/', '/rules': '/' };
  history.replaceState(null, '', map[legacy] ?? legacy);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
