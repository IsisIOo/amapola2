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
      const res = await fetch("http://127.0.0.1:5000/materiales/crear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre_especies: valor })
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Error al crear material");
      }
      onCreated && onCreated();
      onClose && onClose();
    } catch (e) {
      setError(e.message || String(e));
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
