import React, { useState } from "react";
import { useApi } from "../hooks/useApi"; // Importar el hook

export default function CrearMaterialModal({ onClose, onCreated }) {
  const [nombre, setNombre] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { materiales: materialesApi, historial: historialApi } = useApi();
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
        const list = await materialesApi.listar();
        if (Array.isArray(list)) {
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
      const body = await materialesApi.crear(valor);
      if (body.error || body.mensaje?.toLowerCase().includes("error")) {
        throw new Error(body.error || body.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!body.mensaje || !body.material) {
        console.warn("Estructura inesperada:", body);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }
      const created = body;
      onCreated && onCreated();
      try { window.dispatchEvent(new Event('materiales:changed')); } catch(_) {}
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'success', message: 'Material creado correctamente' } })); } catch(_) {}
      // Registrar en historial (no bloquear flujo si falla)
      try {
        const user = JSON.parse(sessionStorage.getItem('user') || '{}');
        await historialApi.registrar({
          accion: 'crear_material',
          usuario_id: user?.id || null,
          usuario_nombre: user?.nombre || null,
          sala: '',
          material_id: created?.id || null,
          material_nombre: valor,
          detalles: `Creado en catálogo`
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
