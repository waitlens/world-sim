import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/base.css';
import './styles/components.css';
import './styles/toast.css';
import './styles/gallery.css';
import './styles/detail.css';
import './styles/game.css';
import './styles/story.css';
import './styles/composer.css';
import './styles/map.css';
import './styles/status.css';
import './styles/dialogs.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
