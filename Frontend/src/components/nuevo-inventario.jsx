import React, { useEffect, useMemo, useState } from "react";
import "./SalaTable.css";
import CrearMaterialModal from "./CrearMaterialModal";
import { useApi } from "../hooks/useApi"; // Importar el hook

export default function MaterialesTable({
  materiales: salas = [],
  catalogo = [],
  onMaterialActualizado,
  usuarioMap = {},
}) {
  // --- Estados para Modales ---
  const [modalVisible, setModalVisible] = useState(false);
  const [modalTransferVisible, setModalTransferVisible] = useState(false);
  const [modalEditVisible, setModalEditVisible] = useState(false);
  const [modalPrestamoVisible, setModalPrestamoVisible] = useState(false);
  const [showCrear, setShowCrear] = useState(false);
  const { encargados: encargadosApi, usuarios: usuariosApi, historial: historialApi } = useApi();

  // --- Estados ---
  const [filaSeleccionada, setFilaSeleccionada] = useState(null);
  const [motivoCambio, setMotivoCambio] = useState("");
  const [lugarCambio, setLugarCambio] = useState("");
  const [editForm, setEditForm] = useState(null);
  const [prestamoForm, setPrestamoForm] = useState({
    nombre: "",
    contacto: "",
    fecha: "",
    cantidad: 1,
  });

  // --- Carga ---
  const [salasDisponibles, setSalasDisponibles] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [encargadosMap, setEncargadosMap] = useState({});
  const [localUsuarioMap, setLocalUsuarioMap] = useState({});

  // --- Filtros ---
  const [filtroNombre, setFiltroNombre] = useState("");
  const [filtroSala, setFiltroSala] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [filtroResponsable, setFiltroResponsable] = useState("");

  // --- Paginación ---
  const [paginaActual, setPaginaActual] = useState(1);
  const materialesPorPagina = 15;

  // --- Usuario actual ---
  const [usuarioActual, setUsuarioActual] = useState(null);
  useEffect(() => {
    try {
      const userData = sessionStorage.getItem("user");
      if (userData) setUsuarioActual(JSON.parse(userData));
    } catch {}
  }, []);

  // Cargar usuarios desde backend para poder resolver nombres de responsables
  useEffect(() => {
    let cancelled = false;
    const loadUsers = async () => {
      try {
        const data = await usuariosApi.obtener();
        if (!Array.isArray(data)) return;
        const list = Array.isArray(data) ? data : [];
        setUsuarios(list);
        const map = {};
        list.forEach((u) => {
          if (u?.id != null) map[String(u.id)] = u.nombre || u.nombre || "";
        });
        setLocalUsuarioMap(map);
      } catch (err) {
        // ignore
      }
    };
    loadUsers();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadEncargados = async () => {
      try {
        const data = await encargadosApi.obtener();
        if (!Array.isArray(data)) return setEncargadosMap({});
        if (cancelled) return;
        const mapa = {};
        data.forEach((item) => {
          if (item && item.nombre) mapa[String(item.nombre).trim().toLowerCase()] = item.encargado_id;
        });
        setEncargadosMap(mapa);
      } catch (err) {
        if (!cancelled) setEncargadosMap({});
      }
    };

    loadEncargados();
    return () => { cancelled = true; };
  }, []);

  // --- Mapa de nombres del catálogo ---
  const { materialMap } = useMemo(() => {
    const matMap = {};
    (catalogo || []).forEach((mat) => {
      if (mat.id) {
        matMap[mat.id] = mat.nombre_especies;
      }
    });
    return { materialMap: matMap };
  }, [catalogo]);

  // --- Helpers ---
  const getVal = (obj, keys) => {
    for (const k of keys) if (obj?.[k] != null) return obj[k];
    return undefined;
  };

  const fmt = (v) => (v == null || v === "" ? "-" : v);

  const resolveNombreMaterial = (row) =>
    materialMap[row?.id_material] ||
    getVal(row, ["nombre_especies", "NOMBRE ESPECIES"]) ||
    "Sin nombre";

  const resolverNombreUsuario = (row) => {
    const idUsuario = row?.responsable_actualizacion;
    if (usuarioMap && usuarioMap[idUsuario]) return usuarioMap[idUsuario];
    if (localUsuarioMap && localUsuarioMap[idUsuario]) return localUsuarioMap[idUsuario];
    return getVal(row, ["nombre", "NOMBRE"]) || "-";
  };

  const resolverNombreIncorporacion = (row) => {
    const raw = row || {};
    const val = getVal(raw, ["responsable_incorporacion", "RESPONSABLE DE LA INCORORACIÓN", "RESPONSABLE DE LA INCORPORACIÓN"]);
    if (val == null) return "-";
    if (typeof val === "number" || (/^\d+$/.test(String(val)))) {
      const id = String(val);
      if (usuarioMap && usuarioMap[id]) return usuarioMap[id];
      if (localUsuarioMap && localUsuarioMap[id]) return localUsuarioMap[id];
      return String(val);
    }
    return String(val);
  };

  const usuarioEsResponsableDeEstaSala = (row) => {
    try {
      const usuarioId = usuarioActual?.id;
      const sala = String(getVal(row, ["sala", "SALA"]) || "").toLowerCase();
      const encargadoId = encargadosMap[sala];
      return Number(encargadoId) === Number(usuarioId);
    } catch {
      return false;
    }
  };

  const getEncargadoNombre = (row) => {
    try {
      const sala = String(getVal(row, ["sala", "SALA"]) || "").toLowerCase();
      const encargadoId = encargadosMap?.[sala];
      if (encargadoId != null) {
        const name = localUsuarioMap?.[String(encargadoId)];
        if (name) return name;
        return String(encargadoId);
      }
      return "-";
    } catch {
      return "-";
    }
  };

  // --- Historial ---
  const registrarEnHistorial = async (accion, detallesExtra = {}) => {
    const user = JSON.parse(sessionStorage.getItem("user"));
    try {
      await historialApi.registrar({
          accion,
          usuario_id: user?.id,
          usuario_nombre: user?.nombre,
          sala: detallesExtra.sala,
          material_id: detallesExtra.material_id,
          material_nombre: detallesExtra.material_nombre,
          detalles: detallesExtra.detalles,
      });
    } catch {}
  };

  // --- Procesar filas ---
  const rows = useMemo(() => {
    return salas.map((row, idx) => ({
      id: row.id ?? `row-${idx}`,
      raw: row,
      material: resolveNombreMaterial(row),
      cantidad: getVal(row, ["cantidad", "CANTIDAD"]),
      estado: getVal(row, ["estado", "ESTADO"]),
      descripcion: getVal(row, ["descripcion_material", "DESCRIPCIÓN MATERIAL"]),
      observaciones: getVal(row, ["observaciones", "OBSERVACIONES"]),
      responsable_actualizacion: resolverNombreUsuario(row),
      responsable_incorporacion: resolverNombreIncorporacion(row),
      sala: getVal(row, ["sala", "SALA"]),
    }));
  }, [salas, materialMap, usuarioMap, localUsuarioMap]);

  // --- Filtros ---
  const datosFiltrados = useMemo(() => {
    let arr = rows.filter((r) => r.estado?.toLowerCase() !== "crear sala");

    if (filtroNombre)
      arr = arr.filter((r) =>
        r.material?.toLowerCase().includes(filtroNombre.toLowerCase())
      );

    if (filtroSala)
      arr = arr.filter((r) =>
        r.sala?.toLowerCase().includes(filtroSala.toLowerCase())
      );

    if (filtroEstado)
      arr = arr.filter((r) =>
        r.estado?.toLowerCase().includes(filtroEstado.toLowerCase())
      );

    if (filtroResponsable)
      arr = arr.filter((r) =>
        String(r.responsable_incorporacion || "")
          .toLowerCase()
          .includes(filtroResponsable.toLowerCase())
      );

    return arr.sort((a, b) =>
      String(a.material).localeCompare(String(b.material), "es")
    );
  }, [rows, filtroNombre, filtroSala, filtroEstado, filtroResponsable]);

  // --- Paginación ---
  const inicio = (paginaActual - 1) * materialesPorPagina;
  const fin = inicio + materialesPorPagina;
  const materialesVisibles = datosFiltrados.slice(inicio, fin);

  const salasUnicas = [...new Set(rows.map((r) => r.sala).filter(Boolean))].sort((a, b) =>
    String(a).localeCompare(String(b), "es", { sensitivity: "base" })
  );
  const estadosUnicos = [...new Set(rows.map((r) => r.estado).filter(Boolean))];
  const responsablesUnicos = [...new Set(
    rows.map((r) => r.responsable_incorporacion).filter((s) => s && s !== "-")
  )].sort((a, b) => String(a).localeCompare(String(b), "es", { sensitivity: "base" }));


  return (
    <div className="salas-table-card">
      <div className="salas-table-header" style={{ display:'flex', flexDirection:'column', alignItems:'flex-start' }}>
        <h2 style={{ padding: "14px", margin: 0 }}>Inventario</h2>
        <p style={{ margin: "0 14px 12px", fontSize: 14, color: "#555" }}>
          Consolidación del inventario: filtra por nombre, sala, estado o responsable y haz clic en una fila para ver detalles del material.
        </p>
      </div>

      <div className="filters-container">
        {/* Nombre */}
        <div className="filter-group">
          <label>Nombre:</label>
          <input
            value={filtroNombre}
            onChange={(e) => setFiltroNombre(e.target.value)}
            placeholder="Buscar..."
          />
        </div>

        {/* Sala */}
        <div className="filter-group">
          <label>Sala:</label>
          <select
            value={filtroSala}
            onChange={(e) => setFiltroSala(e.target.value)}
          >
            <option value="">Todas</option>
            {salasUnicas.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>

        {/* Estado */}
        <div className="filter-group">
          <label>Estado:</label>
          <select
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
          >
            <option value="">Todos</option>
            {estadosUnicos.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>

        {/* Responsable */}
        <div className="filter-group">
          <label>Responsable:</label>
          <select
            value={filtroResponsable}
            onChange={(e) => setFiltroResponsable(e.target.value)}
          >
            <option value="">Todos</option>
            {responsablesUnicos.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="salas-table-scroll">
        <table className="salas-table">
          <thead>
            <tr>
              <th>Material</th>
              <th>Sala</th>
              <th style={{ textAlign: "right" }}>Cantidad</th>
              <th>Estado</th>
              <th>Descripción</th>
              <th>Observaciones</th>
            </tr>
          </thead>
          <tbody>
            {materialesVisibles.length === 0 ? (
              <tr>
                <td colSpan="6" className="empty">
                  Sin resultados
                </td>
              </tr>
            ) : (
              materialesVisibles.map((r) => (
                <tr
                  key={r.id}
                  className="selectable-row"
                  onClick={() => {
                    setFilaSeleccionada(r.raw);
                    setModalVisible(true);
                  }}
                  tabIndex={0}
                  style={{ cursor: "pointer" }}
                >
                  <td>{r.material}</td>
                  <td>{fmt(r.sala)}</td>
                  <td style={{ textAlign: "right" }}>{fmt(r.cantidad)}</td>
                  <td>{fmt(r.estado)}</td>
                  <td>{fmt(r.descripcion)}</td>
                  <td>{fmt(r.observaciones)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Paginación */}
      <div className="pagination" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "10px", margin: "15px 0" }}>
        <button
          disabled={paginaActual === 1}
          onClick={() => setPaginaActual((p) => p - 1)}
          style={{
            background: paginaActual === 1 ? '#f5c2c7' : '#dc3545',
            color: paginaActual === 1 ? '#842029' : '#fff',
            border: 'none',
            borderRadius: '20px',
            padding: '6px 12px',
            fontSize: 13,
            fontWeight: 600,
            cursor: paginaActual === 1 ? 'not-allowed' : 'pointer',
            opacity: paginaActual === 1 ? 0.6 : 1
          }}
        >
          ← Anterior
        </button>
        <span>
          Página {paginaActual} de {Math.ceil(datosFiltrados.length / materialesPorPagina)}
        </span>
        <button
          disabled={fin >= datosFiltrados.length}
          onClick={() => setPaginaActual((p) => p + 1)}
          style={{
            background: fin >= datosFiltrados.length ? '#f5c2c7' : '#dc3545',
            color: fin >= datosFiltrados.length ? '#842029' : '#fff',
            border: 'none',
            borderRadius: '20px',
            padding: '6px 12px',
            fontSize: 13,
            fontWeight: 600,
            cursor: fin >= datosFiltrados.length ? 'not-allowed' : 'pointer',
            opacity: fin >= datosFiltrados.length ? 0.6 : 1
          }}
        >
          Siguiente →
        </button>
      </div>

      {/* Modal crear material */}
      {showCrear && (
        <CrearMaterialModal
          onClose={() => setShowCrear(false)}
          onCreated={() => {
            setShowCrear(false);
            onMaterialActualizado && onMaterialActualizado();
          }}
        />
      )}

      {/* Modal detalles */}
      {modalVisible && filaSeleccionada && (
        <div className="modal-backdrop" onClick={() => setModalVisible(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>

            <h3 style={{
              margin: 0,
              marginBottom: 12,
              fontSize: 20,
              fontWeight: 800,
              lineHeight: 1.1,
              borderBottom: '1px solid rgba(0,0,0,0.06)',
              paddingBottom: 8
            }}>
              {resolveNombreMaterial(filaSeleccionada)}
            </h3>

            <div className="details-grid">
              <div><b>Descripción:</b> {fmt(getVal(filaSeleccionada, ["descripcion_material"]))}</div>
              <div><b>Cantidad:</b> {fmt(getVal(filaSeleccionada, ["cantidad"]))}</div>
              <div><b>Estado:</b> {fmt(getVal(filaSeleccionada, ["estado"]))}</div>
              <div><b>Sala:</b> {fmt(getVal(filaSeleccionada, ["sala"]))}</div>
              <div><b>Responsable incorporación:</b> {fmt(resolverNombreIncorporacion(filaSeleccionada))}</div>
              <div><b>Observaciones:</b> {fmt(getVal(filaSeleccionada, ["observaciones"]))}</div>
            </div>

            <div className="details-actions">
              <button className="btn btn-ghost" onClick={() => setModalVisible(false)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal editar */}
      {modalEditVisible && editForm && (
        <div className="modal-backdrop" onClick={() => setModalEditVisible(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Editar material</h3>

            <label>Descripción</label>
            <textarea
              value={editForm.descripcion_material || ""}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, descripcion_material: e.target.value }))
              }
            />

            <label>Cantidad</label>
            <input
              type="number"
              value={editForm.cantidad || ""}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, cantidad: e.target.value }))
              }
            />

            <label>Estado</label>
            <select
              value={editForm.estado || ""}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, estado: e.target.value }))
              }
            >
              <option value="">Selecciona...</option>
              <option value="Bueno">Bueno</option>
              <option value="Regular">Regular</option>
              <option value="Malo">Malo</option>
            </select>

            <label>Observaciones</label>
            <textarea
              value={editForm.observaciones || ""}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, observaciones: e.target.value }))
              }
            />

            <div className="details-actions">
              <button className="btn btn-ghost" onClick={() => setModalEditVisible(false)}>
                Cancelar
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setModalEditVisible(false);
                  onMaterialActualizado && onMaterialActualizado();
                  try {
                    const nombreMat = resolveNombreMaterial(filaSeleccionada) || (editForm && (editForm.descripcion_material || '')); 
                    const salaNombre = getVal(filaSeleccionada, ['sala', 'SALA']) || '-';
                    const detalles = `Sala: ${salaNombre}; Descripción: ${editForm?.descripcion_material || '-'}; Cantidad: ${editForm?.cantidad || '-'}; Estado: ${editForm?.estado || '-'}`;
                    registrarEnHistorial('editar_material', { material_id: filaSeleccionada?.id, material_nombre: nombreMat, detalles });
                  } catch (e) { /* ignore */ }
                }}
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal transferir */}
      {modalTransferVisible && filaSeleccionada && (
        <div className="modal-backdrop" onClick={() => setModalTransferVisible(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Transferir Material</h3>

            <label>Motivo</label>
            <input value={motivoCambio} onChange={(e) => setMotivoCambio(e.target.value)} />

            <label>Nueva Sala</label>
            <select
              value={lugarCambio}
              onChange={(e) => setLugarCambio(e.target.value)}
            >
              {salasDisponibles.map((s) => (
                <option key={s.id} value={s.sala}>
                  {s.sala}
                </option>
              ))}
            </select>

            <div className="details-actions">
              <button className="btn btn-ghost" onClick={() => setModalTransferVisible(false)}>
                Cancelar
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setModalTransferVisible(false);
                  onMaterialActualizado && onMaterialActualizado();
                  try {
                    const nombreMat = resolveNombreMaterial(filaSeleccionada);
                    const desde = getVal(filaSeleccionada, ['sala', 'SALA']) || '-';
                    const detalles = `De: ${desde} → ${lugarCambio || '-'}${motivoCambio ? `; Motivo: ${motivoCambio}` : ''}`;
                    registrarEnHistorial('transferir_material', { material_id: filaSeleccionada?.id, material_nombre: nombreMat, detalles });
                  } catch (e) { /* ignore */ }
                }}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Helpers de fecha
function formatDateInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}
