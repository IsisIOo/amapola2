import React, { useState, useEffect } from 'react';
import './asignaciones.css';
import { useApi } from "../hooks/useApi"; // Importar el hook

export default function Asignaciones() {
  const [encargados, setEncargados] = useState([]); // lista mostrada (fusionada y única)
  const [encargadosRaw, setEncargadosRaw] = useState([]); // lo que viene de /encargados
  const [salas, setSalas] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingMap, setSavingMap] = useState({});
  const [modalCrearSalaVisible, setModalCrearSalaVisible] = useState(false);
  const [crearForm, setCrearForm] = useState({ sala: "", responsable_actualizacion: "" });
  const [modalRenombrarVisible, setModalRenombrarVisible] = useState(false);
  const [renombrarForm, setRenombrarForm] = useState({ actual: "", nuevo: "" });
  const [toasts, setToasts] = useState([]);

  const { encargados: encargadosApi, historial: historialApi, salas: salasApi, usuarios: usuariosApi } = useApi();

  // Filtro por nombre de sala
  const [filtroSala, setFiltroSala] = useState('');
  // Paginación
  const [paginaActual, setPaginaActual] = useState(1);
  const elementosPorPagina = 15;

  const removeToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const showToast = (type, message) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => removeToast(id), 3500);
  };

  // Registrar acciones en historial (misma forma que en SalaTable)
  const registrarEnHistorial = async (accion, detallesExtra = {}) => {
    const user = JSON.parse(sessionStorage.getItem("user"));
    try {
      await historialApi.registrar({
        accion: accion,
        usuario_id: user?.id,
        usuario_nombre: user?.nombre,
        sala: detallesExtra.sala,
        material_id: detallesExtra.material_id,
        material_nombre: detallesExtra.material_nombre,
        detalles: detallesExtra.detalles
      });
    } catch (error) {
      console.error("Error registrando en historial:", error);
    }
  };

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

    // Convertir a array y ordenar alfabéticamente con orden natural (números en orden lógico)
    const merged = Array.from(mergedMap.values()).sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { sensitivity: 'base', numeric: true }));
    return merged;
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [encRes, usersRes, salasRes] = await Promise.all([
          encargadosApi.obtener(),
          usuariosApi.listar(),
          salasApi.listar()
        ]);
        const enc = encRes;
        const us = usersRes;
        const sls = salasRes;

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
    
    return () => {
      cancelled = true;
    };
  }, []);

  // Lista filtrada por nombre de sala
  const filtrados = React.useMemo(() => {
    const term = filtroSala.trim().toLowerCase();
    if (!term) return encargados;
    return encargados.filter(e => (e.nombre || '').toLowerCase().includes(term));
  }, [encargados, filtroSala]);

  // Reset página cuando cambia filtro o lista
  useEffect(() => { setPaginaActual(1); }, [filtroSala, encargados]);

  // Calcular página actual
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / elementosPorPagina));
  const inicio = (paginaActual - 1) * elementosPorPagina;
  const visibles = filtrados.slice(inicio, inicio + elementosPorPagina);

  const handleChange = async (nombre, nuevoId) => {
    setSavingMap(prev => ({ ...prev, [nombre]: true }));
    try {
      const payload = await encargadosApi.actualizar(nombre, Number(nuevoId));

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

      // Registrar en historial: cambio de encargado
      const uSel = usuarios.find(u => String(u.id) === String(nuevoId));
      registrarEnHistorial('asignar_encargado', {
        sala: nombre,
        detalles: uSel ? `Asignado a ${uSel.nombre} (id ${uSel.id})` : `Sin encargado`
      });
      try { window.dispatchEvent(new Event('historial:changed')); } catch(_) { }
    } catch (err) {
      console.error('Fallo actualizando asignación:', err);
      showToast('error', 'No se pudo actualizar la asignación');
    } finally {
      setSavingMap(prev => ({ ...prev, [nombre]: false }));
    }
  };

  const handleRename = (nombreActual) => {
    setRenombrarForm({ actual: nombreActual, nuevo: nombreActual });
    setModalRenombrarVisible(true);
  };

  const handleRenombrarFormChange = (campo, valor) => {
    setRenombrarForm(f => ({ ...f, [campo]: valor }));
  };

  const handleSubmitRenombrarSala = async () => {
    const actual = renombrarForm.actual || '';
    const nuevo = (renombrarForm.nuevo || '').trim();
    if (!nuevo) { showToast('error', "El nuevo nombre es obligatorio"); return; }
    if (nuevo.toLowerCase() === actual.trim().toLowerCase()) { setModalRenombrarVisible(false); return; }
    try {
      const data = await salasApi.renombrar(actual, nuevo);
      if (data.error || data.mensaje?.toLowerCase().includes("error")) {
        throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!data.mensaje || !data.filas_actualizadas) {
        console.warn("Estructura inesperada:", data);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }

      const nuevaTrim = nuevo;
      try { window.dispatchEvent(new Event('salas:changed')); } catch(_) { }

      const newSalas = (Array.isArray(salas) ? salas : []).map(s => {
        const rawNombre = s?.sala ?? s?.SALA ?? s?.nombre ?? s?.nombre_sala ?? '';
        const isMatch = String(rawNombre ?? '').trim().toLowerCase() === actual.trim().toLowerCase();
        if (!isMatch) return s;
        const copy = { ...s };
        if ('sala' in copy) copy.sala = nuevaTrim;
        else if ('SALA' in copy) copy.SALA = nuevaTrim;
        else if ('nombre' in copy) copy.nombre = nuevaTrim;
        else if ('nombre_sala' in copy) copy.nombre_sala = nuevaTrim;
        else copy.sala = nuevaTrim;
        return copy;
      });
      const newRaw = (Array.isArray(encargadosRaw) ? encargadosRaw : []).map(e => {
        const isMatch = String(e?.nombre || '').trim().toLowerCase() === actual.trim().toLowerCase();
        return isMatch ? { ...e, nombre: nuevaTrim } : e;
      });
      setSalas(newSalas);
      setEncargadosRaw(newRaw);
      setEncargados(buildMerged(newSalas, newRaw));
      setModalRenombrarVisible(false);
      showToast('success', 'Sala renombrada');
      // Historial: renombrar sala
      registrarEnHistorial('renombrar_sala', { sala: nuevaTrim, detalles: `De "${actual}" a "${nuevaTrim}"` });
      try { window.dispatchEvent(new Event('historial:changed')); } catch(_) { }
    } catch (e) {
      showToast('error', e.message || 'Error al renombrar sala');
    }
  };

  const handleDeleteSala = async (nombre) => {
    if (!confirm(`¿Eliminar TODA la sala "${nombre}" y sus registros?`)) return;
    try {
      const data = await salasApi.eliminarPorNombre(nombre);
      if (data.error || data.mensaje?.toLowerCase().includes("error")) {
        throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!data.mensaje || !data.filas_borradas) {
        console.warn("Estructura inesperada:", data);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }
      // Notificar a otras vistas y actualizar estados locales
      try { window.dispatchEvent(new Event('salas:changed')); } catch(_) { }
      const targetLc = nombre.trim().toLowerCase();
      const newSalas = (Array.isArray(salas) ? salas : []).filter(s => String((s?.sala ?? s?.SALA ?? s?.nombre ?? s?.nombre_sala) || '').trim().toLowerCase() !== targetLc);
      const newRaw = (Array.isArray(encargadosRaw) ? encargadosRaw : []).filter(e => String(e?.nombre || '').trim().toLowerCase() !== targetLc);
      setSalas(newSalas);
      setEncargadosRaw(newRaw);
      setEncargados(buildMerged(newSalas, newRaw));
      showToast('success', 'Sala eliminada');
      // Historial: eliminar sala
      registrarEnHistorial('eliminar_sala', { sala: nombre, detalles: 'Sala eliminada' });
      try { window.dispatchEvent(new Event('historial:changed')); } catch(_) { }
    } catch (e) {
      showToast('error', e.message || 'Error al eliminar sala');
    }
  };

  const handleCrearFormChange = (campo, valor) => {
    setCrearForm((f) => ({ ...f, [campo]: valor }));
  };

  const handleCrearSala = async () => {
    const hoy = new Date().toISOString().split('T')[0];
    const user = JSON.parse(sessionStorage.getItem('user'));
    if (!crearForm.sala || !crearForm.sala.trim()) {
      showToast('error', "El campo 'Sala' es obligatorio");
      return;
    }
    try {
      const responsableId = crearForm.responsable_actualizacion || user?.id || null;
      const data = await salasApi.crear({
          sala: crearForm.sala.trim(),
          fecha_incorporacion: hoy,
          responsable_incorporacion: user?.nombre || 'Usuario',
          responsable_actualizacion: responsableId,
          fecha_ultima_modificacion: hoy,
          estado: 'Crear Sala'
      });
      if (data.error || data.mensaje?.toLowerCase().includes("error")) {
        throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!data.mensaje || !data.sala) {
        console.warn("Estructura inesperada:", data);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }

      // Enlazar encargado en tabla Encargados
      if (responsableId != null) {
        try {
            await encargadosApi.actualizar(crearForm.sala.trim(), Number(responsableId));
          try { window.dispatchEvent(new Event('encargados:changed')); } catch(_){ }
        } catch (e) {
          console.warn('No se pudo enlazar encargado automáticamente:', e);
        }
      }

      // Cerrar y limpiar
      setModalCrearSalaVisible(false);
      setCrearForm({ sala: "", responsable_actualizacion: "" });

      // Actualizar estados locales y notificar sidebar (sin re-fetch)
      const nuevaSalaNombre = crearForm.sala.trim();
      const responsableIdNum = responsableId != null ? Number(responsableId) : null;

      try { window.dispatchEvent(new Event('salas:changed')); } catch(_) { }

      const newRaw = (() => {
        const nombreLc = nuevaSalaNombre.toLowerCase();
        const prev = Array.isArray(encargadosRaw) ? encargadosRaw : [];
        const idx = prev.findIndex(x => String(x?.nombre || '').trim().toLowerCase() === nombreLc);
        const updated = [...prev];
        if (idx >= 0) {
          updated[idx] = { ...updated[idx], nombre: nuevaSalaNombre, encargado_id: responsableIdNum };
        } else {
          updated.push({ nombre: nuevaSalaNombre, encargado_id: responsableIdNum });
        }
        return updated;
      })();

      const newSalas = [...(Array.isArray(salas) ? salas : []), { sala: nuevaSalaNombre }];

      setEncargadosRaw(newRaw);
      setSalas(newSalas);
      setEncargados(buildMerged(newSalas, newRaw));
      showToast('success', `Se ha creado la sala "${nuevaSalaNombre}"`);
      // Historial: crear sala (guardar nombre del responsable si está disponible)
      let detallesHist = undefined;
      if (responsableIdNum != null) {
        const u = (usuarios || []).find(u => Number(u.id) === Number(responsableIdNum));
        detallesHist = u ? `Responsable: ${u.nombre} (id ${u.id})` : `Responsable: ${responsableIdNum}`;
      }
      registrarEnHistorial('crear_sala', { sala: nuevaSalaNombre, detalles: detallesHist });
      try { window.dispatchEvent(new Event('historial:changed')); } catch(_) { }
    } catch (e) {
      showToast('error', e.message || 'Error al crear sala');
    }
  };

  return (
    <div className="asignaciones-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 8 }}>
        <div style={{ display:'flex', alignItems:'baseline', gap:12 }}>
          <h2 style={{ margin: 0 }}>Asignaciones</h2>
          <div style={{ fontSize:14, color:'#555' }}>Total salas: <strong>{encargados.length}</strong></div>
        </div>
        <button className="btn-nueva-sala" onClick={() => setModalCrearSalaVisible(true)} title="Crear nueva sala">+ Nueva sala</button>
      </div>
      <p className="muted">Gestiona qué usuario está encargado de cada sala. Asignar un usuario le otorgará permisos de edición sobre esa sala.</p>

      {/* Barra de búsqueda de salas */}
      <div style={{ display:'flex', alignItems:'center', gap:12, flexWrap:'wrap', margin:'10px 0 14px' }}>
        <label style={{ fontWeight:600, fontSize:13 }}>Buscar sala:</label>
        <input
          className="sala-search-input"
          value={filtroSala}
          onChange={e => setFiltroSala(e.target.value)}
          placeholder="Escribe para buscar..."
        />
        {filtroSala && (
          <button
            type="button"
            onClick={() => setFiltroSala('')}
            style={{ background:'#eaeef3', border:'none', padding:'6px 10px', borderRadius:6, cursor:'pointer', fontSize:12, fontWeight:600 }}
            title="Limpiar filtro"
          >Limpiar</button>
        )}
      </div>

      {loading ? (
        <div>Cargando...</div>
      ) : (
        <div className="asignaciones-list">
          {filtrados.length === 0 ? (
            <div>No hay salas que coincidan con el filtro.</div>
          ) : (
            visibles.map(e => (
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
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn-editar" onClick={() => handleRename(e.nombre)} title="Renombrar sala">Editar</button>
                  <button className="btn btn-ghost" onClick={() => handleDeleteSala(e.nombre)} title="Eliminar sala" style={{ color: '#ffffffff' }}>Eliminar</button>
                </div>
                <div className="asignacion-saving">
                  {savingMap[e.nombre] ? 'Guardando...' : ''}
                </div>
              </div>
            ))
          )}
        </div>
      )}
      {/* Paginación */}
      {!loading && filtrados.length > 0 && (
        <div style={{ display:'flex', justifyContent:'center', alignItems:'center', gap:12, margin:'16px 0' }}>
          <button
            className="btn"
            disabled={paginaActual === 1}
            onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
            style={{
              background: paginaActual === 1 ? '#f5c2c7' : '#dc3545',
              color: paginaActual === 1 ? '#842029' : '#fff',
              borderRadius: '20px',
              padding: '6px 12px',
              border: 'none',
              cursor: paginaActual === 1 ? 'not-allowed' : 'pointer',
              opacity: paginaActual === 1 ? 0.6 : 1
            }}
          >← Anterior</button>
          <span style={{ fontSize:13 }}>Página {paginaActual} de {totalPaginas}</span>
          <button
            className="btn"
            disabled={paginaActual >= totalPaginas}
            onClick={() => setPaginaActual(p => p + 1)}
            style={{
              background: paginaActual >= totalPaginas ? '#f5c2c7' : '#dc3545',
              color: paginaActual >= totalPaginas ? '#842029' : '#fff',
              borderRadius: '20px',
              padding: '6px 12px',
              border: 'none',
              cursor: paginaActual >= totalPaginas ? 'not-allowed' : 'pointer',
              opacity: paginaActual >= totalPaginas ? 0.6 : 1
            }}
          >Siguiente →</button>
        </div>
      )}
      {modalCrearSalaVisible && (
        <div className="modal-backdrop" onClick={() => setModalCrearSalaVisible(false)}>
          <div className="modal-content large-modal" onClick={e => e.stopPropagation()}>
            <h3>Crear Nueva Sala</h3>
            <div className="form-grid">
              <div className="field">
                <label>Sala *</label>
                <input
                  type="text"
                  value={crearForm.sala}
                  onChange={e => handleCrearFormChange('sala', e.target.value)}
                  placeholder="Nombre de la sala"
                  required
                />
              </div>
              <div className="field">
                <label>Responsable de actualización</label>
                <select
                  value={crearForm.responsable_actualizacion}
                  onChange={e => handleCrearFormChange('responsable_actualizacion', e.target.value)}
                >
                  <option value="">Selecciona responsable</option>
                  {usuarios.map(u => (
                    <option key={u.id} value={u.id}>{u.nombre}</option>
                  ))}
                </select>
              </div>
            </div>
          <div
            className="modal-actions"
            style={{
              display: 'flex',
              justifyContent: 'flex-end', 
              gap: '10px',               
              marginTop: '20px'           
            }}
          >
            <button
              className="btn btn-ghost"
              onClick={() => setModalCrearSalaVisible(false)}
            >
              Cancelar
            </button>
            <button
              className="btn btn-primary"
              onClick={handleCrearSala}
            >
              Crear Sala
            </button>
          </div>
          </div>
        </div>
      )}
      {modalRenombrarVisible && (
        <div className="modal-backdrop" onClick={() => setModalRenombrarVisible(false)}>
          <div className="modal-content large-modal" onClick={e => e.stopPropagation()}>
            <h3>Renombrar Sala</h3>
            <div className="form-grid">
              <div className="field">
                <label>Nombre actual</label>
                <input type="text" value={renombrarForm.actual} readOnly />
              </div>
              <div className="field">
                <label>Nuevo nombre *</label>
                <input
                  type="text"
                  value={renombrarForm.nuevo}
                  onChange={e => handleRenombrarFormChange('nuevo', e.target.value)}
                  placeholder="Nuevo nombre de la sala"
                  required
                />
              </div>
            </div>
            <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
              <button className="btn btn-ghost" onClick={() => setModalRenombrarVisible(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleSubmitRenombrarSala}>Guardar cambios</button>
            </div>
          </div>
        </div>
      )}
      {/* Toasts */}
      <div className="toast-container" aria-live="polite" aria-atomic="true">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type ? `toast-${t.type}` : ''}`}>
            <div className="toast-message">{t.message}</div>
            <button className="toast-close" onClick={() => removeToast(t.id)} aria-label="Cerrar">×</button>
          </div>
        ))}
      </div>
    </div>
  );
}