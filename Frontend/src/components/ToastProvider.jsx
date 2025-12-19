import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './asignaciones.css';

export default function ToastProvider() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const addToast = (raw) => {
      try {
        const d = raw || {};
        const id = Date.now() + Math.random().toString(16).slice(2);
        const message = typeof d === 'string' ? d : (d.message || d.msg || d.text || '');
        const type = (d && d.type) || 'info';
        const t = { id, type, message };
        setToasts(prev => [...prev, t]);
        setTimeout(() => setToasts(prev => prev.filter(x => x.id !== id)), 3500);
      } catch (err) {
        // no bloquear la app por toasts
        // eslint-disable-next-line no-console
        console.warn('addToast error', err);
      }
    };

    const onAppToast = (e) => {
      // soportar CustomEvent con detail y eventos simples
      try {
        const payload = e?.detail ?? e;
        addToast(payload);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn('ToastProvider onAppToast', err);
      }
    };

    const onSimpleToast = (e) => {
      try {
        // aceptar llamadas window.dispatchEvent(new Event('toast')) with global state, o plain object
        const payload = e?.detail ?? e;
        addToast(payload);
      } catch (_) {}
    };

    window.addEventListener('app:toast', onAppToast);
    window.addEventListener('toast', onSimpleToast);
    window.addEventListener('show-toast', onSimpleToast);

    return () => {
      window.removeEventListener('app:toast', onAppToast);
      window.removeEventListener('toast', onSimpleToast);
      window.removeEventListener('show-toast', onSimpleToast);
    };
  }, []);

  const remove = (id) => setToasts(prev => prev.filter(t => t.id !== id));

  if (!toasts || toasts.length === 0) return null;

  const container = (
    <div className="toast-container" aria-live="polite" aria-atomic="true" style={{ zIndex: 9999 }}>
      {toasts.map(t => (
        <div key={t.id} className={`toast ${t.type ? `toast-${t.type}` : ''}`}>
          <div className="toast-message">{t.message}</div>
          <button className="toast-close" onClick={() => remove(t.id)} aria-label="Cerrar">×</button>
        </div>
      ))}
    </div>
  );

  // Render en portal para asegurar visibilidad por encima de otros contenedores
  return createPortal(container, document.body);
}
