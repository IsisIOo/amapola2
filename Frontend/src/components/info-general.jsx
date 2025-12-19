import React, { useEffect, useState } from 'react';
import './info-general.css';
import { FiPackage, FiAlertCircle, FiTrash2, FiPlusCircle, FiEdit3, FiRepeat, FiUser, FiCheckCircle, FiXCircle  } from 'react-icons/fi';
import { AiFillCheckCircle } from "react-icons/ai";

export default function InfoGeneral() {
  const [hoyEventos, setHoyEventos] = useState([]);
  const [inventario, setInventario] = useState([]);
  const [loading, setLoading] = useState(true);
  const [salasCount, setSalasCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let reloadTimer = null;
    const parseFechaMs = (fecha) => {
      if (fecha == null) return NaN;
      if (typeof fecha === 'number') return fecha;
      if (typeof fecha === 'string') {
        const onlyDigits = /^\d+$/;
        if (onlyDigits.test(fecha)) {
          return fecha.length >= 13 ? parseInt(fecha, 10) : parseInt(fecha, 10) * 1000;
        }
        const d = new Date(fecha);
        return isNaN(d.getTime()) ? NaN : d.getTime();
      }
      const d = new Date(fecha);
      return isNaN(d.getTime()) ? NaN : d.getTime();
    };
    const load = async () => {
      setLoading(true);
      try {
        const [histRes, invRes, salasRes] = await Promise.all([
          fetch('http://127.0.0.1:5000/historial').then(r => r.ok ? r.json() : []),
          fetch('http://127.0.0.1:5000/inventario/total_id').then(r => r.ok ? r.json() : []),
          fetch('http://127.0.0.1:5000/salas/todas').then(r => r.ok ? r.json() : [])
        ]);

        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const end = start + 24 * 60 * 60 * 1000;
        const eventosHoy = Array.isArray(histRes) ? histRes.filter(it => {
          const t = parseFechaMs(it.fecha_accion) || 0;
          return t >= start && t < end;
        }) : [];

        if (!cancelled) {
          setHoyEventos(eventosHoy.slice(0, 20));
          setInventario(Array.isArray(invRes) ? invRes : []);
          // Contar salas únicas por nombre (sala / SALA)
          if (Array.isArray(salasRes)) {
            const setSalas = new Set();
            salasRes.forEach(s => {
              const nombre = s?.sala || s?.SALA;
              if (nombre) setSalas.add(String(nombre).trim());
            });
            setSalasCount(setSalas.size);
          } else {
            setSalasCount(0);
          }
        }
      } catch (e) {
        console.error('Error cargando info general:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    const onChanged = () => {
      if (cancelled) return;
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => { if (!cancelled) load(); }, 500);
    };
    try {
      window.addEventListener('historial:changed', onChanged);
    } catch(_) {}

    return () => {
      cancelled = true;
      if (reloadTimer) { try { clearTimeout(reloadTimer); } catch(_) {} }
      try {
        window.removeEventListener('historial:changed', onChanged);
      } catch(_) {}
    };
  }, []);

  // Mapeo de colores por acción (coincide con HistoryTable.jsx)
  const obtenerColorAccion = (accion) => {
    const colores = {
      crear_sala: '#16a34a',
      renombrar_sala: '#2563eb',
      eliminar_sala: '#dc2626',

      asignar_encargado: '#0ea5e9',

      crear_material: '#16a34a',
      asignar_material: '#3b82f6',
      editar_material: '#f59e0b',
      transferir_material: '#8b5cf6',
      dar_baja: '#ef4444',
      eliminar_material: '#dc2626',

      crear_usuario: '#16a34a',
      actualizar_usuario: '#f59e0b',
      eliminar_usuario: '#dc2626'
    };
    return colores[accion] || '#6b7280';
  };
/*Crear funcion para sumar los materiales de todos los elementos de las salas */
  const totalDeMateriales = () => {
    let total = 0;
    for (let i = inventario.length - 1; i >= 0; i--) {
      const it = inventario[i].cantidad;
      if (!it || isNaN(Number(it))) continue;
      total = Number(it) + total;
  }
    return total;
  }

  const totalDeBuenos = () => {
    let total = 0;
    for (let i = inventario.length - 1; i >= 0; i--) {
      if (inventario[i].estado.toLowerCase() !== 'bueno') continue;
      const it = inventario[i].cantidad;
      if (!it || isNaN(Number(it))) continue;
      total = Number(it) + total;
  }
    return total;
  }

  const totalDeMalo = () => {
    let total = 0;
    for (let i = inventario.length - 1; i >= 0; i--) {
      if (inventario[i].estado.toLowerCase() !== 'malo') continue;
      const it = inventario[i].cantidad;
      if (!it || isNaN(Number(it))) continue;
      total = Number(it) + total;
  }
    return total;
  }

  const totalDeRegular = () => {
    let total = 0;
    for (let i = inventario.length - 1; i >= 0; i--) {
      if (inventario[i].estado.toLowerCase() !== 'regular') continue;
      const it = inventario[i].cantidad;
      if (!it || isNaN(Number(it))) continue;
      total = Number(it) + total;
  }
    return total;
  }
  
  const totalMateriales = totalDeMateriales();
  const totalMalEstado = totalDeMalo();
  const totalBuenos = totalDeBuenos();
  const totalRegulares = totalDeRegular();
  const totalMalos = totalMalEstado; // reutiliza cálculo existente
  const currentYear = new Date().getFullYear();
  const totalDadoBajaYear = inventario.filter(it => {
    const fb = it.fecha_baja || it.fecha_baja || null;
    if (!fb) return false;
    try {
      const d = new Date(fb);
      return d.getFullYear() === currentYear;
    } catch (e) { return false; }
  }).length;

  return (
    <div className="info-general-page" style={{ padding: 18 }}>
      <h2>Información General</h2>
      <p style={{ margin: '4px 0 12px', fontSize: 13, color: '#555' }}>
        Bienvenido al panel general del sistema. Aquí puedes revisar los movimientos más recientes (historial del día) y ver métricas rápidas del inventario y las salas registradas.
      </p>

      

  <div className="info-general-grid" style={{ display: 'flex', gap: 4, marginTop: 12, justifyContent: 'flex-start' }}>
        {/* Historial */}
  <div className="info-general-left" style={{ flex: 1 }}>
          <div className="card">
            <h3>Historial - Hoy</h3>
            <div style={{ maxHeight: 560, overflowY: 'auto', width: '700px', boxShadow: '0 4px 10px rgba(0, 0, 0, 0.2)' }}>
              {loading ? (
                <div>Cargando...</div>
              ) : (
                hoyEventos.length === 0 ? (
                  <div style={{ color: '#666' }}>No han ocurrido cambios hoy</div>
                ) : (
                  hoyEventos.map(ev => {
                    const meta = ({
                      crear_sala: { label: 'Crear Sala', cls: 'action-crear', icon: <FiPlusCircle /> },
                      renombrar_sala: { label: 'Renombrar Sala', cls: 'action-editar', icon: <FiEdit3 /> },
                      eliminar_sala: { label: 'Eliminar Sala', cls: 'action-baja', icon: <FiTrash2 /> },
                      asignar_encargado: { label: 'Asignar Encargado', cls: 'action-asignar', icon: <FiUser /> },
                      asignar_material: { label: 'Asignar Material', cls: 'action-asignar', icon: <FiUser /> },
                      transferir_material: { label: 'Transferir Material', cls: 'action-transfer', icon: <FiRepeat /> },
                      editar_material: { label: 'Editar Material', cls: 'action-editar', icon: <FiEdit3 /> },
                      dar_baja: { label: 'Dar de Baja', cls: 'action-baja', icon: <FiTrash2 /> },
                      crear_material: { label: 'Crear Material', cls: 'action-crear', icon: <FiPlusCircle /> },
                      crear_usuario: { label: 'Crear Usuario', cls: 'action-crear', icon: <FiUser /> },
                      actualizar_usuario: { label: 'Actualizar Usuario', cls: 'action-editar', icon: <FiUser /> },
                      eliminar_usuario: { label: 'Eliminar Usuario', cls: 'action-baja', icon: <FiTrash2 /> },
                      eliminar_material: { label: 'Eliminar Material', cls: 'action-baja', icon: <FiTrash2 /> }
                    }[ev.accion]) || { label: ev.accion, cls: 'action-default', icon: null };

                    const color = obtenerColorAccion(ev.accion);
                    const iconEl = meta.icon ? React.cloneElement(meta.icon, { color: '#fff', size: 16 }) : null;
                    return (
                      <div
                        key={ev.id}
                        className={`hist-row ${meta.cls}`}
                        style={{ padding: 10, borderBottom: '1px solid #eee', borderLeft: `4px solid ${color}`, paddingLeft: 12 }}
                      >
                        <div className="hist-top" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div
                            className="hist-badge"
                            style={{ backgroundColor: color, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 8px', borderRadius: 6 }}
                          >
                            {iconEl}
                            <span className="hist-badge-label">{meta.label}</span>
                          </div>
                          <div style={{ fontSize: 13, color: '#333', fontWeight: 600 }}>{ev.usuario_nombre}</div>
                          <div style={{ fontSize: 12, color: '#999', marginLeft: 'auto' }}>{new Date(Number(ev.fecha_accion)).toLocaleTimeString()}</div>
                        </div>
                        <div style={{ fontSize: 13, color: '#666', marginTop: 6 }}>{ev.sala || ev.material_nombre || ''}</div>
                        <div style={{ fontSize: 13, marginTop: 8, whiteSpace: 'pre-wrap' }}>{ev.detalles}</div>
                      </div>
                    );
                  })
                )
              )}
            </div>
          </div>
        </div>

  <div className="info-general-right" style={{display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', marginLeft: '8px', marginTop: '42px'}}>
          <div className="stat-card card stat-total" >
            <div className="stat-icon"><FiPackage size={22} /></div>
            <div>
              <div className="stat-value" >{totalMateriales}</div>
              <div className="stat-label">Total materiales</div>
            </div>
          </div>

          <div className="stat-card card stat-warning">
            <div className="stat-icon"><FiUser size={22} /></div>
            <div>
              <div className="stat-value" >{salasCount}</div>
              <div className="stat-label">Total salas</div>
            </div>
          </div>

          <div className="stat-card card stat-danger">
            <div className="stat-icon"><FiTrash2 size={22} /></div>
            <div>
              <div className="stat-value">{totalDadoBajaYear}</div>
              <div className="stat-label">Dado de baja (año {currentYear})</div>
            </div>
          </div>
        </div>

        <div className="info-general-right" style={{display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', marginLeft: '8px', marginTop: '42px'}}>
          <div className="stat-card card stat-total">
            <div className="stat-icon"><FiCheckCircle size={22} /></div>
            <div>
              <div className="stat-value">{totalBuenos}</div>
              <div className="stat-label">Materiales "Buenos"</div>
            </div>
          </div>
          <div className="stat-card card stat-warning">
            <div className="stat-icon"><FiAlertCircle size={22} /></div>
            <div>
              <div className="stat-value">{totalRegulares}</div>
              <div className="stat-label">Materiales "Regulares"</div>
            </div>
          </div>
          <div className="stat-card card stat-danger">
            <div className="stat-icon"><FiXCircle  size={22} /></div>
            <div>
              <div className="stat-value">{totalMalos}</div>
              <div className="stat-label">Materiales "Malos"</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
