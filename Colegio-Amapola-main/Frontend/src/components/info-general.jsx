import React, { useEffect, useState } from 'react';
import './info-general.css';
import { FiPackage, FiAlertCircle, FiTrash2, FiPlusCircle, FiEdit3, FiRepeat, FiUser } from 'react-icons/fi';

export default function InfoGeneral() {
  const [hoyEventos, setHoyEventos] = useState([]);
  const [inventario, setInventario] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [histRes, invRes] = await Promise.all([
          fetch('http://127.0.0.1:5000/historial').then(r => r.ok ? r.json() : []),
          fetch('http://127.0.0.1:5000/inventario/total_id').then(r => r.ok ? r.json() : [])
        ]);

        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const end = start + 24 * 60 * 60 * 1000;
        const eventosHoy = Array.isArray(histRes) ? histRes.filter(it => {
          const t = Number(it.fecha_accion) || 0;
          return t >= start && t < end;
        }) : [];

        if (!cancelled) {
          setHoyEventos(eventosHoy.slice(0, 20));
          setInventario(Array.isArray(invRes) ? invRes : []);
        }
      } catch (e) {
        console.error('Error cargando info general:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, []);

  const totalMateriales = inventario.length;
  const totalMalEstado = inventario.filter(it => (String(it.estado || '').toLowerCase() === 'malo')).length;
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

      

  <div className="info-general-grid" style={{ display: 'flex', gap: 4, marginTop: 12, justifyContent: 'flex-start' }}>
        {/* Historial */}
  <div className="info-general-left" style={{ flex: 2.2 }}>
          <div className="card">
            <h3>Historial - Hoy</h3>
            <div style={{ maxHeight: 560, overflowY: 'auto' }}>
              {loading ? (
                <div>Cargando...</div>
              ) : (
                hoyEventos.length === 0 ? (
                  <div style={{ color: '#666' }}>No hay eventos para hoy</div>
                ) : (
                  hoyEventos.map(ev => {
                    const meta = {
                      crear_sala: { label: 'Creación', cls: 'action-crear', icon: <FiPlusCircle /> },
                      asignar_material: { label: 'Asignación', cls: 'action-asignar', icon: <FiUser /> },
                      transferir_material: { label: 'Transferencia', cls: 'action-transfer', icon: <FiRepeat /> },
                      editar_material: { label: 'Edición', cls: 'action-editar', icon: <FiEdit3 /> },
                      dar_baja: { label: 'Baja', cls: 'action-baja', icon: <FiTrash2 /> }
                    }[ev.accion] || { label: ev.accion, cls: 'action-default', icon: null };

                    return (
                      <div key={ev.id} className={`hist-row ${meta.cls}`} style={{ padding: 10, borderBottom: '1px solid #eee' }}>
                        <div className="hist-top" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div className="hist-badge">{meta.icon} <span className="hist-badge-label">{meta.label}</span></div>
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

  <div className="info-general-right" style={{ flex: 0.9, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="stat-card card stat-total" style={{ minHeight: 84 }}>
            <div className="stat-icon"><FiPackage size={22} /></div>
            <div>
              <div className="stat-value" style={{ fontSize: 22, fontWeight: 700 }}>{totalMateriales}</div>
              <div className="stat-label">Total materiales</div>
            </div>
          </div>

          <div className="stat-card card stat-warning" style={{ minHeight: 76 }}>
            <div className="stat-icon"><FiAlertCircle size={22} /></div>
            <div>
              <div className="stat-value" style={{ fontSize: 22, fontWeight: 700 }}>{totalMalEstado}</div>
              <div className="stat-label">Materiales en mal estado</div>
            </div>
          </div>

          <div className="stat-card card stat-danger" style={{ minHeight: 76 }}>
            <div className="stat-icon"><FiTrash2 size={22} /></div>
            <div>
              <div className="stat-value" style={{ fontSize: 22, fontWeight: 700 }}>{totalDadoBajaYear}</div>
              <div className="stat-label">Dado de baja (año {currentYear})</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
