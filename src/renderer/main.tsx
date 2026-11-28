import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { DesktopLyricApp } from './components/DesktopLyricApp';
import { TrayMenuApp } from './components/TrayMenuApp';
import './index.css';

const hash = window.location.hash;

if (hash === '#tray-menu' || hash === '#desktop-lyric') {
  document.documentElement.classList.add('transparent-window');
}

function RootEntry() {
  if (hash === '#tray-menu') return <TrayMenuApp />;
  if (hash === '#desktop-lyric') return <DesktopLyricApp />;
  return <App />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootEntry />
  </React.StrictMode>
);
