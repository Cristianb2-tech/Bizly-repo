import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Aplicar tema guardado antes del primer render para evitar parpadeos
try {
  const temaGuardado = localStorage.getItem('bizly_theme');
  if (temaGuardado === 'dark' || temaGuardado === 'light') {
    document.documentElement.setAttribute('data-theme', temaGuardado);
  }
} catch {
  // Ignorar si localStorage no está disponible
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Registrar Service Worker ligero (estrategia Network-First, sin interceptar /api/ ni orígenes externos)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        registration.update().catch(() => {});
      })
      .catch((err) => {
        console.warn('No se pudo registrar el Service Worker:', err);
      });
  });
}
