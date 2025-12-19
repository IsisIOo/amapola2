import React, { useState } from "react";

export default function CrearMaterialModal({ onClose, onCreated }) {
  const [nombre, setNombre] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleCreate = async () => {
    setError("");
    const valor = (nombre || "").trim();
    if (!valor) {
      setError("El nombre es requerido");
      return;
    }
    setLoading(true);
    try {
      // Verificar duplicados (case-insensitive) consultando el backend
      try {
        const listRes = await fetch("http://127.0.0.1:5000/materiales");
        if (listRes.ok) {
          const list = await listRes.json();
          if (Array.isArray(list) && list.some(m => (m.nombre_especies || '').trim().toLowerCase() === valor.toLowerCase())) {
            setError('Ya existe un material con ese nombre');
            try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'warning', message: 'Ya existe un material con ese nombre' } })); } catch(_) {}
            setLoading(false);
            return;
          }
        }
      } catch (e) {
        // si falla la verificación, continuar y dejar que el backend valide
      }
      const res = await fetch("http://127.0.0.1:5000/materiales/crear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre_especies: valor })
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Error al crear material");
      }
      const created = await res.json().catch(() => ({}));
      onCreated && onCreated();
      try { window.dispatchEvent(new Event('materiales:changed')); } catch(_) {}
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'success', message: 'Material creado correctamente' } })); } catch(_) {}
      // Registrar en historial (no bloquear flujo si falla)
      try {
        const user = JSON.parse(sessionStorage.getItem('user') || '{}');
        await fetch('http://127.0.0.1:5000/historial/registrar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accion: 'crear_material',
            usuario_id: user?.id || null,
            usuario_nombre: user?.nombre || null,
            sala: '',
            material_id: created?.id || null,
            material_nombre: valor,
            detalles: `Creado en catálogo`
          })
        });
      } catch (e) { /* ignore */ }
      onClose && onClose();
    } catch (e) {
      setError(e.message || String(e));
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'error', message: e.message || 'Error al crear material' } })); } catch(_) {}
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="backdrop">
      <div className="modal" style={{ minWidth: 420 }}>
        <h2 className="modal-title">Crear material</h2>
        <div className="field">
          <label>Nombre del material</label>
          <input value={nombre} onChange={e => setNombre(e.target.value)} />
        </div>
        {error && <p className="error-text">{error}</p>}
        <div className="form-actions">
          <button className="btn" onClick={onClose} disabled={loading}>Cancelar</button>
          <button className="btn btn-primary" onClick={handleCreate} disabled={loading}>{loading ? 'Creando...' : 'Crear'}</button>
        </div>
      </div>
    </div>
  );
}
