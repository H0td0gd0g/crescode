import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './i18n';
import { loadPlugins, startMarks } from './plugins/store';
import { startAutosave } from './store/autosave';
import { start } from './store/projects';
import './styles/base.css';

startAutosave();
startMarks();
void start();
void loadPlugins();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
