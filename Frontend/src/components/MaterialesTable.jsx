import React, { useMemo, useState } from "react";
import CrearMaterialModal from "./CrearMaterialModal";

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

  const [filtroNombre, setFiltroNombre] = useState("");

  // Agrupar por nombre visible
  // Queremos mostrar TODOS los materiales del catálogo incluso si no existen en el inventario
  const groups = useMemo(() => {
    const map = new Map();

    // Primero, agregar todos los del catálogo con items vacíos
    (catalogo || []).forEach((mat) => {
      const nombre = mat.nombre_especies || mat.nombre || "Sin descripción";
      const key = String(nombre).trim().toLowerCase();
      if (!map.has(key)) map.set(key, { nombre, items: [] });
    });

    // Luego, añadir los del inventario (pueden corresponder a un material del catálogo o ser libres)
    materiales.forEach((item) => {
      const nombre = resolveNombre(item);
      const key = String(nombre).trim().toLowerCase();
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
      const res = await fetch("http://127.0.0.1:5000/materiales/crear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre_especies: nombre })
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Error creando material");
      }

      // Éxito: limpiar y notificar al padre para recargar datos
      setNuevoNombre("");
      setShowCrear(false);
      onMaterialActualizado && onMaterialActualizado();
    } catch (e) {
      setErrorCrear(e.message || String(e));
    } finally {
      setCreando(false);
    }
  };

  if (!materiales || materiales.length === 0) {
    return <p>No hay materiales registrados</p>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>Materiales por especie</h3>
        <div>
          <button className="btn btn-primary" onClick={() => setShowCrear(true)}>{'+ Crear material'}</button>
        </div>
      </div>
      {showCrear && (
        <CrearMaterialModal onClose={() => setShowCrear(false)} onCreated={() => { setShowCrear(false); onMaterialActualizado && onMaterialActualizado(); }} />
      )}
  <br />

      <div className="field" style={{ margin: "10px 0", maxWidth: "400px" }}>
        <label>Buscar material por nombre</label>
        <input
          type="text"
          placeholder="Escribe para buscar..."
          value={filtroNombre}
          onChange={(e) => setFiltroNombre(e.target.value)}
          style={{ width: '100%', padding: '8px 12px', border: '1px solid #ddd', borderRadius: '4px' }}
        />
      </div>

      <table
        border="1"
        cellPadding="5"
        style={{ width: "100%", borderCollapse: "collapse" }}
      >
        <thead>
          <tr style={{ background: "#f7f7f9" }}>
            <th style={{ textAlign: "left" }}>Material</th>
            <th style={{ textAlign: "left", width: 120 }}>Presencia</th>
            <th style={{ width: 140 }}>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {gruposVisibles.map((g) => {
            const groupId = g.nombre || "grupo";
            return (
              <React.Fragment key={groupId}>
                <tr style={{ background: "#fff", fontWeight: 600 }}>
                  <td>{g.nombre}</td>
                  <td style={{ textAlign: "right" }}>{g.items.length}</td>
                  <td style={{ textAlign: "center" }}>
                    <button
                      onClick={() => toggle(groupId)}
                      style={{
                        cursor: "pointer",
                        border: "none",
                        background: "#eaeef3",
                        padding: "6px 10px",
                        borderRadius: 6,
                        fontWeight: 600,
                      }}
                    >
                      {open.has(groupId) ? "Ocultar" : "Ver detalles"}
                    </button>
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
                                <th style={{ textAlign: "left" }}>
                                  Descripción
                                </th>
                                <th style={{ textAlign: "left" }}>Sala</th>
                                <th style={{ textAlign: "left" }}>Cantidad</th>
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
                                    <td>{fmt(descripcion)}</td>
                                    <td>{fmt(sala)}</td>
                                    <td>{fmt(cantidad)}</td>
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
        <button
          className="btn btn-ghost"
          disabled={paginaActual === 1}
          onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
        >
          ← Anterior
        </button>

        <span>
          Página {paginaActual} de {Math.max(1, Math.ceil(groups.length / materialesPorPagina))}
        </span>

        <button
          className="btn btn-ghost"
          disabled={indiceFin >= groups.length}
          onClick={() => setPaginaActual(p => p + 1)}
        >
          Siguiente →
        </button>
      </div>
    </div>
  );
}

export default MaterialesTable;