import React, { useState, useEffect } from 'react';
import './asignaciones.css';

export default function Asignaciones() {
  const [encargados, setEncargados] = useState([]); // lista mostrada (fusionada y única)
  const [encargadosRaw, setEncargadosRaw] = useState([]); // lo que viene de /encargados
  const [salas, setSalas] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingMap, setSavingMap] = useState({});

  // Construye la lista fusionada única a partir de salas y encargadosRaw
  const buildMerged = (salasArr = [], encargadosArr = []) => {
    const encMap = {};
    encargadosArr.forEach(item => {
      if (item && item.nombre) encMap[String(item.nombre).trim().toLowerCase()] = item.encargado_id ?? null;
    });

    const mergedMap = new Map();

    // Primero añadir las salas (para priorizar la información de salas cuando existan duplicados)
    (Array.isArray(salasArr) ? salasArr : []).forEach((s, idx) => {
      const rawNombre = s?.sala ?? s?.SALA ?? s?.nombre ?? s?.nombre_sala ?? '';
      const nombre = String(rawNombre ?? '').trim();
      if (!nombre) return; // ignorar entradas sin nombre
      const key = nombre.toLowerCase();
      if (!mergedMap.has(key)) {
        mergedMap.set(key, { id: s?.id ?? `s-${idx}`, nombre, encargado_id: encMap[key] ?? null });
      }
    });

    // Luego asegurar que cualquier entrada en encargados que no esté en salas también quede
    (Array.isArray(encargadosArr) ? encargadosArr : []).forEach((e, idx) => {
      const nombre = e && e.nombre ? String(e.nombre).trim() : '';
      if (!nombre) return;
      const key = nombre.toLowerCase();
      if (!mergedMap.has(key)) {
        mergedMap.set(key, { id: e?.id ?? `e-${idx}`, nombre, encargado_id: e.encargado_id ?? null });
      }
    });

    // Convertir a array y ordenar alfabéticamente (español, case-insensitive)
    const merged = Array.from(mergedMap.values()).sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { sensitivity: 'base' }));
    return merged;
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [encRes, usersRes, salasRes] = await Promise.all([
          fetch('http://127.0.0.1:5000/encargados'),
          fetch('http://127.0.0.1:5000/usuarios'),
          fetch('http://127.0.0.1:5000/salas/todas')
        ]);

        const enc = encRes.ok ? await encRes.json() : [];
        const us = usersRes.ok ? await usersRes.json() : [];
        const sls = salasRes.ok ? await salasRes.json() : [];

        if (!cancelled) {
          const rawEnc = Array.isArray(enc) ? enc : [];
          const salasArr = Array.isArray(sls) ? sls : [];
          setEncargadosRaw(rawEnc);
          setUsuarios(Array.isArray(us) ? us : []);
          setSalas(salasArr);

          const merged = buildMerged(salasArr, rawEnc);
          setEncargados(merged);
        }
      } catch (e) {
        console.error('Error cargando asignaciones:', e);
        if (!cancelled) {
          setEncargados([]);
          setEncargadosRaw([]);
          setUsuarios([]);
          setSalas([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    // carga inicial
    load();

    // Re-cargar si se crean o actualizan salas o encargados en otra parte de la app
    const onSalasChanged = () => { if (!cancelled) load(); };
    const onEncargadosChanged = () => { if (!cancelled) load(); };

    window.addEventListener('salas:changed', onSalasChanged);
    window.addEventListener('encargados:changed', onEncargadosChanged);

    return () => {
      cancelled = true;
      window.removeEventListener('salas:changed', onSalasChanged);
      window.removeEventListener('encargados:changed', onEncargadosChanged);
    };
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

      // payload.lista expected to be la lista actualizada de encargados (raw)
      if (Array.isArray(payload.lista)) {
        const newRaw = payload.lista;
        setEncargadosRaw(newRaw);
        const merged = buildMerged(salas, newRaw);
        setEncargados(merged);
      } else {
        // fallback mínimo: actualizar el entry correspondiente en la vista
        setEncargados(prev => prev.map(x => x.nombre === nombre ? { ...x, encargado_id: nuevoId ? Number(nuevoId) : null } : x));
      }

      try { window.dispatchEvent(new Event('encargados:changed')); } catch(_){ }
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
