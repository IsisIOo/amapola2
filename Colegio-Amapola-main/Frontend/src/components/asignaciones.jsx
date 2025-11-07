import React, { useState, useEffect } from 'react';
import './asignaciones.css';

export default function Asignaciones() {
  const [encargados, setEncargados] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingMap, setSavingMap] = useState({});

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [encRes, usersRes] = await Promise.all([
          fetch('http://127.0.0.1:5000/encargados'),
          fetch('http://127.0.0.1:5000/usuarios')
        ]);
        const enc = encRes.ok ? await encRes.json() : [];
        const us = usersRes.ok ? await usersRes.json() : [];
        if (!cancelled) {
          setEncargados(Array.isArray(enc) ? enc : []);
          setUsuarios(Array.isArray(us) ? us : []);
        }
      } catch (e) {
        console.error('Error cargando asignaciones:', e);
        if (!cancelled) {
          setEncargados([]);
          setUsuarios([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const handleChange = async (nombre, nuevoId) => {
    setSavingMap(prev => ({ ...prev, [nombre]: true }));
    try {
      const res = await fetch('http://127.0.0.1:5000/encargados/actualizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, encargado_id: nuevoId ? Number(nuevoId) : null })
      });
      if (!res.ok) throw new Error('Error actualizando');
      const payload = await res.json();
      setEncargados(Array.isArray(payload.lista) ? payload.lista : encargados.map(x => x.nombre === nombre ? { ...x, encargado_id: nuevoId ? Number(nuevoId) : null } : x));
      try { window.dispatchEvent(new Event('encargados:changed')); } catch(_){}
    } catch (err) {
      console.error('Fallo actualizando asignación:', err);
      alert('No se pudo actualizar la asignación');
    } finally {
      setSavingMap(prev => ({ ...prev, [nombre]: false }));
    }
  };

  return (
    <div className="asignaciones-page">
      <h2>Asignaciones</h2>
      <p className="muted">Gestiona qué usuario está encargado de cada sala. Asignar un usuario le otorgará permisos de edición sobre esa sala.</p>

      {loading ? (
        <div>Cargando...</div>
      ) : (
        <div className="asignaciones-list">
          {encargados.length === 0 ? (
            <div>No hay asignaciones registradas.</div>
          ) : (
            encargados.map(e => (
              <div key={e.id} className="asignacion-row">
                <div className="asignacion-sala">{e.nombre}</div>
                <div className="asignacion-select">
                  <select value={e.encargado_id ?? ''} onChange={(ev) => handleChange(e.nombre, ev.target.value)}>
                    <option value="">-- Ninguno --</option>
                    {usuarios.map(u => (
                      <option key={u.id} value={u.id}>{u.nombre}</option>
                    ))}
                  </select>
                </div>
                <div className="asignacion-saving">
                  {savingMap[e.nombre] ? 'Guardando...' : ''}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
