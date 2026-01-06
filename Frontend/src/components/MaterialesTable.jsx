import React, { useMemo, useState } from "react";
import { IoClose } from "react-icons/io5";
import CrearMaterialModal from "./CrearMaterialModal";
import "./MaterialesTable.css";
import { useApi } from "../hooks/useApi"; // Importar el hook

function MaterialesTable({ materiales = [], catalogo = [], onMaterialActualizado }) {
  const getVal = (obj, keys) => {
    for (const k of keys) {
      if (obj[k] !== undefined && obj[k] !== null) return obj[k];
    }
    return undefined;
  };
  const fmt = (v) => (v === undefined || v === null || v === "" ? "-" : v);

  // Nombre visible: nombre_especies (backend) -> "NOMBRE ESPECIES" -> descripcion
  const resolveNombre = (item) =>
    getVal(item, ["nombre_especies", "NOMBRE ESPECIES"]) ||
    getVal(item, ["descripcion_especies", "descripcion_material", "DESCRIPCIÓN MATERIAL"]) ||
    "Sin descripción";

  const { materiales: materialesApi, historial: historialApi } = useApi();

  const [filtroNombre, setFiltroNombre] = useState("");

  // Normalizar texto para comparar (quita acentos, trim y lowercase)
  const normalize = (s) => {
    if (!s && s !== 0) return "";
    try {
      return String(s).normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
    } catch (e) {
      return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    }
  };

  // Agrupar por nombre visible
  // Queremos mostrar TODOS los materiales del catálogo incluso si no existen en el inventario
  const groups = useMemo(() => {
    const map = new Map();

    (catalogo || []).forEach((mat) => {
      const nombre = mat.nombre_especies || mat.nombre || "Sin descripción";
      const key = normalize(nombre);
      if (!map.has(key)) map.set(key, { nombre, items: [] });
    });

    // Luego, añadir los del inventario (pueden corresponder a un material del catálogo o ser libres)
    materiales.forEach((item) => {
      const nombre = resolveNombre(item);
      const key = normalize(nombre);
      if (!map.has(key)) map.set(key, { nombre, items: [] });
      map.get(key).items.push(item);
    });

    // 1. Convertir a array primero
    let arrayGrupos = Array.from(map.values());

    // 2. Aplicar el filtro SI HAY ALGO escrito en el buscador
    if (filtroNombre.trim() !== "") {
      arrayGrupos = arrayGrupos.filter(g => 
        g.nombre.toLowerCase().includes(filtroNombre.toLowerCase())
      );
    }

    // Finalmente, convertir a array y ordenar
    return arrayGrupos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [materiales, catalogo, filtroNombre]);

  // Mapa rápido del catálogo por nombre normalizado -> entrada de catálogo
  const catalogMapByName = useMemo(() => {
    const m = {};
    (catalogo || []).forEach(mat => {
      const nombre = (mat.nombre_especies || mat.nombre || '');
      const key = normalize(nombre);
      if (key) m[key] = mat;
    });
    return m;
  }, [catalogo]);

  // Paginación de grupos
  const [paginaActual, setPaginaActual] = useState(1);
  const materialesPorPagina = 15;
  React.useEffect(() => {
    setPaginaActual(1);
  }, [groups]);
  const indiceInicio = (paginaActual - 1) * materialesPorPagina;
  const indiceFin = indiceInicio + materialesPorPagina;
  const gruposVisibles = groups.slice(indiceInicio, indiceFin);

  const [open, setOpen] = useState(() => new Set());
  const toggle = (name) => {
    const next = new Set(open);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setOpen(next);
  };

  // Estados para modal de edición de nombre
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [groupEditing, setGroupEditing] = useState(null);
  const [editNombre, setEditNombre] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [editMaterialId, setEditMaterialId] = useState(null);

  const openEditModal = (group) => {
    const oldName = group?.nombre || '';
    const key = normalize(oldName);
    const mat = catalogMapByName[key];
    if (!mat || !mat.id) {
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'error', message: 'No se puede editar este material' } })); } catch(_) {}
      return;
    }
    setGroupEditing(group);
    setEditNombre(oldName);
    setEditMaterialId(mat.id);
    setEditError('');
    setEditModalVisible(true);
  };

  const confirmEditMaterial = async () => {
    const originalName = groupEditing?.nombre || '';
    const nuevoTrim = (editNombre || '').trim();
    if (!nuevoTrim) {
      setEditError('El nombre es requerido');
      return;
    }
    if (normalize(nuevoTrim) === normalize(originalName)) {
      // Sin cambios
      setEditModalVisible(false);
      return;
    }
    if (catalogMapByName[normalize(nuevoTrim)]) {
      setEditError('Ya existe un material con ese nombre');
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'warning', message: 'Nombre duplicado' } })); } catch(_) {}
      return;
    }
    setEditSaving(true);
    try {
      const body = await materialesApi.editar(editMaterialId, nuevoTrim);
      console.log('consolelog 26:', body);
      if (body.error || body.mensaje?.toLowerCase().includes("error")) {
        throw new Error(body.error || body.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!body.mensaje || !body.material) {
        console.warn("Estructura inesperada:", body);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }
      try { window.dispatchEvent(new Event('materiales:changed')); } catch(_){ }
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'success', message: 'Material editado correctamente' } })); } catch(_) {}
      // Historial
      try {
        const user = JSON.parse(sessionStorage.getItem('user') || '{}');
        await historialApi.registrar({
            accion: 'editar_material',
            usuario_id: user?.id || null,
            usuario_nombre: user?.nombre || null,
            sala: '',
            material_id: body?.id || editMaterialId,
            material_nombre: body?.nombre_especies || nuevoTrim,
            detalles: `Renombrado de '${originalName}' a '${nuevoTrim}'`
        });
      } catch (e) { /* ignore */ }
      onMaterialActualizado && onMaterialActualizado();
      setEditModalVisible(false);
      setGroupEditing(null);
      setEditMaterialId(null);
    } catch (e) {
      setEditError(e.message || String(e));
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'error', message: e.message || 'Error al editar material' } })); } catch(_) {}
    } finally {
      setEditSaving(false);
    }
  };

  // (Legacy) Eliminación directa reemplazada por modal - función original removida

  // Crear material
  const [showCrear, setShowCrear] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [creando, setCreando] = useState(false);
  const [errorCrear, setErrorCrear] = useState(null);

  const crearMaterial = async () => {
    setErrorCrear(null);
    const nombre = (nuevoNombre || "").trim();
    if (!nombre) {
      setErrorCrear("El nombre es requerido");
      return;
    }
    setCreando(true);
    try {
      const body = await materialesApi.crear(nombre);
      if (body.error || body.mensaje?.toLowerCase().includes("error")) {
        throw new Error(body.error || body.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!body.mensaje || !body.material) {
        console.warn("Estructura inesperada:", body);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }

      // Leer respuesta creada
      const created = await body;

      // Éxito: limpiar y notificar al padre para recargar datos
      setNuevoNombre("");
      setShowCrear(false);
      try { window.dispatchEvent(new Event('materiales:changed')); } catch(_) {}
      // Registrar en historial
      try {
        const user = JSON.parse(sessionStorage.getItem('user') || '{}');
        await historialApi.registrar({
            accion: 'crear_material',
            usuario_id: user?.id || null,
            usuario_nombre: user?.nombre || null,
            sala: '',
            material_id: created?.id || null,
            material_nombre: nombre,
            detalles: `Creado en catálogo`
        });
      } catch (e) { /* ignore */ }
      onMaterialActualizado && onMaterialActualizado();
    } catch (e) {
      setErrorCrear(e.message || String(e));
    } finally {
      setCreando(false);
    }
  };

  // Modal de eliminación
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState(null);
  const [materialIdToDelete, setMaterialIdToDelete] = useState(null);

  // Derivar ID real del material de catálogo para eliminar
  const deriveCatalogMaterialId = (group) => {
    if (!group) return null;
    const nombreKey = normalize(group.nombre || "");
    const direct = catalogMapByName[nombreKey];
    if (direct && direct.id) return direct.id;
    // buscar en items
    for (const it of group.items || []) {
      const nombreItem = getVal(it, ["nombre_especies", "NOMBRE ESPECIES"]) || resolveNombre(it);
      const candidate = catalogMapByName[normalize(nombreItem)];
      if (candidate && candidate.id) return candidate.id;
    }
    return null;
  };

  // Eliminar material usando materialIdToDelete
  const handleEliminarMaterial = async () => {
    if (!groupToDelete) return;
    const oldName = groupToDelete.nombre || "";
    const matId = materialIdToDelete ?? deriveCatalogMaterialId(groupToDelete);
    if (!matId) {
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'error', message: 'ID no encontrado. No se puede eliminar.' } })); } catch(_) {}
      return;
    }

    try {
      const body = await materialesApi.eliminar(matId); 
      if (body.error || body.mensaje?.toLowerCase().includes("error")) {
        throw new Error(body.error || body.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!body.mensaje || !body.registros_salas_eliminados) {
        console.warn("Estructura inesperada:", body);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }
      const count = body?.registros_salas_eliminados ?? 0;
      try { window.dispatchEvent(new Event('materiales:changed')); } catch(_){ }
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'success', message: `Material eliminado (registros en salas borrados: ${count})` } })); } catch(_) {}
      // Registrar en historial
      try {
        const user = JSON.parse(sessionStorage.getItem('user') || '{}');
        await historialApi.registrar({
            accion: 'eliminar_material',
            usuario_id: user?.id || null,
            usuario_nombre: user?.nombre || null,
            sala: '',
            material_id: matId,
            material_nombre: oldName,
            detalles: 'Eliminado del catálogo'
        });
      } catch (e) { /* ignore */ }
      onMaterialActualizado && onMaterialActualizado();
    } catch (e) {
      try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'error', message: e.message || 'Error al eliminar material' } })); } catch(_) {}
    } finally {
      setDeleteModalVisible(false);
      setGroupToDelete(null);
      setMaterialIdToDelete(null);
    }
  };

  // Renderizar aun cuando no hay materiales en inventario para permitir crear nuevos

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Materiales por especie</h2>
        <div>
          <button className="crear-material-btn" onClick={() => setShowCrear(true)}>+ Crear material</button>
        </div>
      </div>
      <p className="muted" style={{ margin:'6px 0 12px', fontSize:13, color:'#555', lineHeight:1.4 }}>Gestiona un listado de todos los materiales que han sido ingresados en el sistema y en qué salas se encuentra presente.</p>

      {showCrear && (
        <CrearMaterialModal onClose={() => setShowCrear(false)} onCreated={() => { setShowCrear(false); onMaterialActualizado && onMaterialActualizado(); }} />
      )}
  <br />

      {/* Barra de búsqueda horizontal pegada a la descripción */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        margin: '6px 0 10px',
        flexWrap: 'wrap'
      }}>
        <label style={{ fontWeight: 600, fontSize: 13 }}>Buscar material:</label>
        <input
          className="search-input"
          value={filtroNombre}
          onChange={(e) => setFiltroNombre(e.target.value)}
          placeholder="Escribe para buscar..."
          style={{
            flex: '0 1 280px',
            padding: '6px 10px',
            border: '1px solid #ccc',
            borderRadius: 6,
            fontSize: 13
          }}
        />
        {filtroNombre && (
          <button
            type="button"
            onClick={() => setFiltroNombre("")}
            style={{
              background: '#eaeef3',
              border: 'none',
              padding: '6px 10px',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600
            }}
            title="Limpiar filtro"
          >
            Limpiar
          </button>
        )}
      </div>

      <table
        border="1"
        cellPadding="0"
        style={{ width: "100%", borderCollapse: "collapse" }}
      >
        <thead>
          <tr style={{ background: "#f7f7f9" }}>
            <th style={{ textAlign: "left", padding: '4px 6px', lineHeight: '1.2', fontSize: 13 }}>Material</th>
            <th style={{ textAlign: "right", width: 120, padding: '4px 6px', lineHeight: '1.2', fontSize: 13 }}>Presencia</th>
            <th style={{ width: 140, padding: '4px 6px', lineHeight: '1.2', fontSize: 13 }}>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {gruposVisibles.map((g) => {
            const groupId = g.nombre || "grupo";
            return (
              <React.Fragment key={groupId}>
                <tr style={{ background: "#fff", fontWeight: 600 }}>
                  <td style={{ padding:'4px 6px', lineHeight:'1.2', fontSize:13 }}>{g.nombre}</td>
                  <td style={{ textAlign: "right", padding:'4px 6px', lineHeight:'1.2', fontSize:13 }}>{g.items.length}</td>
                  <td style={{ textAlign: "center", padding:'4px 6px', lineHeight:'1.2' }}>
                    {/* Edit / Delete cuando el material pertenece al catálogo */}
                    <div style={{ display: 'inline-flex', gap: 8 }}>
                      {(() => {
                        const rawName = g.nombre || '';
                        const nombreKey = normalize(rawName);
                        // Coincidencia directa por nombre en el catálogo
                        let belongsToCatalog = !!catalogMapByName[nombreKey];
                        // Coincidencia por cualquier ítem (nombre_especies real)
                        if (!belongsToCatalog) {
                          for (const it of g.items) {
                            const nombreItemReal = getVal(it, ["nombre_especies", "NOMBRE ESPECIES"]) || resolveNombre(it);
                            if (catalogMapByName[normalize(nombreItemReal)]) { belongsToCatalog = true; break; }
                          }
                        }
                        // Fallback adicional: si el grupo tiene ítems y el primer ítem posee nombre_especies mostramos botones
                        if (!belongsToCatalog && g.items.length > 0) {
                          const first = g.items[0];
                          const firstNameSpecies = getVal(first, ["nombre_especies", "NOMBRE ESPECIES"]);
                          if (firstNameSpecies) belongsToCatalog = true;
                        }
                        return belongsToCatalog;
                      })() && (
                        <>
                          <button
                            onClick={() => openEditModal(g)}
                            title="Editar nombre"
                            style={{ cursor: 'pointer', border: 'none', background: '#ffd54f', padding: '4px 8px', borderRadius: 6, fontWeight: 600, fontSize:12 }}
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => { 
                              setGroupToDelete(g); 
                              setMaterialIdToDelete(deriveCatalogMaterialId(g)); 
                              setDeleteModalVisible(true); 
                            }}
                            title="Eliminar material"
                            style={{ cursor: 'pointer', border: 'none', background: '#ff6b6b', padding: '4px 8px', borderRadius: 6, fontWeight: 600, color: '#fff', fontSize:12 }}
                          >
                            Eliminar
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => toggle(groupId)}
                        style={{
                          cursor: "pointer",
                          border: "none",
                          background: "#eaeef3",
                          padding: "4px 8px",
                          borderRadius: 6,
                          fontWeight: 600,
                          fontSize:12
                        }}
                      >
                        {open.has(groupId) ? "Ocultar" : "Ver detalles"}
                      </button>
                    </div>
                  </td>
                </tr>

                {open.has(groupId) && (
                  <tr>
                    <td colSpan={3} style={{ background: "#fafbfd" }}>
                      <div style={{ padding: "12px 6px" }}>
                        <div
                          style={{
                            fontWeight: 600,
                            marginBottom: 8,
                            color: "#444",
                          }}
                        >
                          Descripciones y salas
                        </div>

                        <div style={{ overflowX: "auto" }}>
                          <table
                            border="1"
                            cellPadding="5"
                            style={{
                              width: "100%",
                              borderCollapse: "collapse",
                              background: "#fff",
                            }}
                          >
                            <thead>
                              <tr style={{ background: "#f2f5f9" }}>
                                <th style={{ textAlign: "left", padding:'4px 6px', fontSize:12 }}>Descripción</th>
                                <th style={{ textAlign: "left", padding:'4px 6px', fontSize:12 }}>Sala</th>
                                <th style={{ textAlign: "left", padding:'4px 6px', fontSize:12 }}>Cantidad</th>
                              </tr>
                            </thead>
                            <tbody>
                              {g.items.map((it, idx) => {
                                const descripcion = getVal(it, [
                                  "descripcion_especies",
                                  "descripcion_material",
                                  "DESCRIPCIÓN MATERIAL",
                                ]);
                                const sala = getVal(it, ["sala", "SALA"]);
                                const cantidad = getVal(it, ["cantidad", "CANTIDAD"]);
                                return (
                                  <tr key={it.id ?? `${groupId}-${idx}`}>
                                    <td style={{ padding:'4px 6px', fontSize:12, lineHeight:'1.25' }}>{fmt(descripcion)}</td>
                                    <td style={{ padding:'4px 6px', fontSize:12, lineHeight:'1.25' }}>{fmt(sala)}</td>
                                    <td style={{ padding:'4px 6px', fontSize:12, lineHeight:'1.25' }}>{fmt(cantidad)}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
      {/* Paginación */}
      <div className="pagination" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "10px", margin: "15px 0" }}>
        {(() => {
          const btnStyle = (disabled) => ({
            background: disabled ? '#f5c2c7' : '#dc3545',
            color: disabled ? '#842029' : '#fff',
            border: 'none',
            borderRadius: '20px',
            padding: '6px 12px',
            fontSize: 13,
            fontWeight: 600,
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.6 : 1
          });
          return (
            <button
              style={btnStyle(paginaActual === 1)}
              disabled={paginaActual === 1}
              onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
            >
              ← Anterior
            </button>
          );
        })()}

        <span>
          Página {paginaActual} de {Math.max(1, Math.ceil(groups.length / materialesPorPagina))}
        </span>

        {(() => {
          const btnStyle = (disabled) => ({
            background: disabled ? '#f5c2c7' : '#dc3545',
            color: disabled ? '#842029' : '#fff',
            border: 'none',
            borderRadius: '20px',
            padding: '6px 12px',
            fontSize: 13,
            fontWeight: 600,
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.6 : 1
          });
          return (
            <button
              style={btnStyle(indiceFin >= groups.length)}
              disabled={indiceFin >= groups.length}
              onClick={() => setPaginaActual(p => p + 1)}
            >
              Siguiente →
            </button>
          );
        })()}
      </div>

      {/* Modal de confirmación de eliminación de material */}
      {deleteModalVisible && groupToDelete && (
        <div className="modal-backdrop" onClick={() => setDeleteModalVisible(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ position:'relative', maxWidth:480 }}>
            <button
              className="modal-close"
              aria-label="Cerrar"
              onClick={() => setDeleteModalVisible(false)}
            >
              <IoClose size={22} />
            </button>
            <h3 style={{ marginTop:0 }}>Eliminar material</h3>
            <div style={{ background:'#fff3cd', border:'1px solid #ffe08a', padding:'12px 14px', borderRadius:6, color:'#664d03', fontSize:14, lineHeight:1.5 }}>
              <strong>Advertencia:</strong> Esta acción eliminará definitivamente el material del catálogo y no se puede deshacer. Se registrará en el historial. ID: {materialIdToDelete ?? 'no encontrado'}
            </div>
            <div style={{ marginTop:16, fontSize:13, color:'#555' }}>
              <div><strong>Material:</strong> {groupToDelete?.nombre}</div>
              <div><strong>Variantes / registros en salas:</strong> {groupToDelete?.items?.length}</div>
            </div>
            <div className="modal-actions" style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:22 }}>
              <button className="btn btn-danger" onClick={handleEliminarMaterial}>Eliminar definitivamente</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de edición de nombre */}
      {editModalVisible && groupEditing && (
        <div className="modal-backdrop" onClick={() => setEditModalVisible(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ position:'relative', maxWidth:480 }}>
            <button
              className="modal-close"
              aria-label="Cerrar"
              onClick={() => setEditModalVisible(false)}
            >
              <IoClose size={22} />
            </button>
            <h3 style={{ marginTop:0 }}>Editar nombre de material</h3>
            <div style={{ marginTop:8, fontSize:13, color:'#555' }}>
              <div><strong>Nombre actual:</strong> {groupEditing?.nombre}</div>
              <div><strong>ID catálogo:</strong> {editMaterialId ?? 'desconocido'}</div>
            </div>
            <div style={{ marginTop:14 }}>
              <label style={{ fontWeight:600, fontSize:12 }}>Nuevo nombre</label>
              <input
                value={editNombre}
                onChange={e => setEditNombre(e.target.value)}
                style={{ width:'100%', padding:'8px 10px', marginTop:6, border:'1px solid #ccc', borderRadius:6, fontSize:13 }}
                placeholder="Escribe el nuevo nombre"
                disabled={editSaving}
              />
            </div>
            {editError && <div style={{ marginTop:10, color:'#b00020', fontSize:12 }}>{editError}</div>}
            <div className="modal-actions" style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:22 }}>

              <button
                className="btn btn-primary"
                onClick={confirmEditMaterial}
                disabled={editSaving}
                style={{ minWidth:140 }}
              >{editSaving ? 'Guardando...' : 'Guardar cambios'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MaterialesTable;