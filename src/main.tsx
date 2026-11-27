import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// 在網頁／手機 PWA 環境下註冊 Service Worker 實現離線快取
if (
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // 忽略本機開發或非 HTTPS 環境註冊失敗
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
