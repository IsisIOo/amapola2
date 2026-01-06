import React, { useEffect, useMemo, useState } from "react";
import { IoClose } from "react-icons/io5";
import "./SalaTable.css";
import { useApi } from "../hooks/useApi"; // Importar el hook

export default function SalaTable({ 
  salas = [], 
  materialMap = {},
  usuarioMap = {},
  onEdit, 
  onDelete,
  onSalaActualizada,
  onMaterialEliminado 
}) {
  // Usar el hook de API
  const { salas: salasApi, historial: historialApi, inventario: inventarioApi, usuarios: usuariosApi, materiales: materialesApi, encargados: encargadosApi, prestamos: prestamosApi } = useApi();
  const [modalVisible, setModalVisible] = useState(false);
  const [modalTransferVisible, setModalTransferVisible] = useState(false);
  const [modalEditVisible, setModalEditVisible] = useState(false);
  const [modalCrearSalaVisible, setModalCrearSalaVisible] = useState(false);
  const [modalAsignarMaterialVisible, setModalAsignarMaterialVisible] = useState(false);
  const [modalBajaVisible, setModalBajaVisible] = useState(false);
  const [filaSeleccionada, setFilaSeleccionada] = useState(null);
  const [motivoCambio, setMotivoCambio] = useState("");
  const [salasDisponibles, setSalasDisponibles] = useState([]);
  const [lugarCambio, setLugarCambio] = useState("");
  const [usuarios, setUsuarios] = useState([]);
  const [encargadosMap, setEncargadosMap] = useState({});
  const [materialesDisponibles, setMaterialesDisponibles] = useState([]);
  const [crearForm, setCrearForm] = useState({
    sala: "",
    id_material: "",
    descripcion_material: "",
    cantidad: "",
    estado: "",
    observaciones: "",
    item: "",
    empresa: "",
    fecha: "",
    nro_factura: "",
    responsable_actualizacion: ""
  });
  const [asignarForm, setAsignarForm] = useState({
    id_material: "",
    descripcion_material: "",
    cantidad: "",
    estado: "",
    observaciones: "",
    item: "",
    empresa: "",
    fecha: "",
    nro_factura: ""
  });
  const [editForm, setEditForm] = useState(null);
  const [paginaActual, setPaginaActual] = useState(1);
  const materialesPorPagina = 15;

  // Para préstamos
  const [modalPrestamoVisible, setModalPrestamoVisible] = useState(false);
  const [prestamoForm, setPrestamoForm] = useState({
      nombre: "",
      contacto: "",
      fecha: "",
      cantidad: 1,
  });

  // Estados para filtros
  const [filtroSala, setFiltroSala] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [filtroResponsable, setFiltroResponsable] = useState("");
  const [filtroNombre, setFiltroNombre] = useState("");

  // Obtener usuario desde sessionStorage
  const [usuarioActual, setUsuarioActual] = useState(null);

  useEffect(() => {
    const userData = sessionStorage.getItem("user");
    if (userData) {
      try {
        setUsuarioActual(JSON.parse(userData));
      } catch (error) {
        console.error("Error parsing user data:", error);
      }
    }
  }, []);

  // Helpers
  const getVal = (obj, keys) => {
    for (const k of keys) {
      if (obj?.[k] !== undefined && obj?.[k] !== null) return obj[k];
    }
    return undefined;
  };
  
  const fmt = (v) => (v === undefined || v === null || v === "" ? "-" : v);

  // Función para verificar si el usuario actual es responsable de alguna sala
  const usuarioEsResponsableDeAlgunaSala = useMemo(() => {
    if (!usuarioActual || !usuarioActual.id) return false;

    // Buscar si alguna sala tiene asociado al usuario como encargado según encargados.json
    return salas.some(sala => {
      const nombreSala = getVal(sala, ["sala", "SALA"]) || "";
      const norm = String(nombreSala).trim().toLowerCase();
      const encargadoId = encargadosMap?.[norm];
      return encargadoId != null && Number(encargadoId) === Number(usuarioActual.id);
    });
  }, [salas, usuarioActual, encargadosMap]);

  // Función para verificar si el usuario actual es responsable de una sala específica
  const usuarioEsResponsableDeEstaSala = (sala) => {
    if (!usuarioActual || !usuarioActual.id) return false;

    // Permitir editar solo si el usuario es el encargado según encargados.json
    const nombreSala = getVal(sala, ["sala", "SALA"]) || getVal(sala, ["SALA", "sala"]) || "";
    const norm = String(nombreSala).trim().toLowerCase();
    const encargadoId = encargadosMap?.[norm];
    return encargadoId != null && Number(encargadoId) === Number(usuarioActual.id);
  };

  // Función para registrar acciones en el historial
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

  // Resolver nombre visible del material - USANDO CACHE
  const resolveNombreMaterial = (row) => {
    const idMat = row?.id_material;

    if (idMat != null && materialMap[idMat]) {
      return materialMap[idMat];
    }
    
    return getVal(row, ["nombre_especies", "NOMBRE ESPECIES"]) || "Sin nombre";
  };

  const nombreUsuarioPorId = (id) => {
    if (id == null) return null;
    const keyStr = String(id);
    if (usuarioMap) {
      const val = usuarioMap[id] ?? usuarioMap[keyStr];
      if (val) {
        if (typeof val === "string") return val;
        if (typeof val === "object" && val.nombre) return val.nombre;
      }
    }
    const u = usuarios.find(x => Number(x.id) === Number(id));
    return u ? u.nombre : null;
  };
  const resolverNombreUsuario = (row) => {
    const val = row?.responsable_actualizacion ?? row?.RESPONSABLE_DE_ACTUALIZACIÓN ?? row?.['RESPONSABLE DE ACTUALIZACIÓN'];
    if (val == null || val === '') return "-";
    // Si es numérico o string numérico, mapear por id
    const maybeId = typeof val === 'number' ? val : (typeof val === 'string' && /^\d+$/.test(val) ? Number(val) : null);
    if (maybeId != null) {
      const nombre = nombreUsuarioPorId(maybeId);
      return nombre || "-";
    }
    // Si es un string no numérico, asumir que ya es un nombre almacenado
    if (typeof val === 'string') return val;
    return "-";
  };

  // Obtener el nombre visible del responsable para una fila, priorizando encargados.json
  const getDisplayResponsable = (r) => {
    const raw = r?.raw || r || {};
    const nombreSala = getVal(raw, ["sala", "SALA"]) || "";
    const norm = String(nombreSala).trim().toLowerCase();
    const encargadoId = encargadosMap?.[norm];
    if (encargadoId != null) {
      if (usuarioMap && usuarioMap[encargadoId]) return usuarioMap[encargadoId];
      const u = usuarios.find(x => x.id === encargadoId);
      if (u) return u.nombre || String(encargadoId);
      return String(encargadoId);
    }
    // fallback: use responsable_actualizacion mapped name
    return resolverNombreUsuario(raw);
  };

  // Función para formatear nombres de columnas
  const formatearNombreColumna = (columna) => {
    const nombres = {
      'sala': 'Sala',
      'descripcion_material': 'Descripción',
      'observaciones': 'Observaciones',
      'fecha_incorporacion': 'Fecha Incorporación',
      'responsable_incorporacion': 'Responsable Incorporación',
      'item': 'Item',
      'empresa': 'Empresa',
      'fecha': 'Fecha',
      'nro_factura': 'N° Factura',
      'fecha_baja': 'Fecha Baja',
      'motivo_cambio': 'Motivo Cambio',
      'fecha_cambio': 'Fecha Cambio',
      'lugar_cambio': 'Lugar Cambio',
      'responsable_actualizacion': 'Responsable Actualización',
      'fecha_ultima_modificacion': 'Última Modificación'
    };
    
    return nombres[columna.toLowerCase()] || 
           columna.replace(/_/g, ' ')
                 .replace(/\b\w/g, l => l.toUpperCase());
  };

  // Detectar automáticamente las columnas disponibles (excluyendo las básicas)
  const columnasAdicionales = useMemo(() => {
  if (!salas.length) return [];
  
  const todasLasColumnas = new Set();
  
  // Recorrer todas las filas para encontrar todas las columnas posibles
  salas.forEach(row => {
    Object.keys(row).forEach(key => {
      // Excluir columnas básicas y columnas internas
      const columnasBasicas = [
        'id', 'raw', 'id_material', 'material', 'cantidad', 'estado', 
        'descripcion', 'observaciones', 'descripcion_material',
        'sala', 'fecha_incorporacion', 'responsable_incorporacion',
        'fecha_baja', 'motivo_cambio', 'fecha_cambio', 'lugar_cambio',
        'responsable_actualizacion', 'fecha_ultima_modificacion',
        'item', 'empresa', 'fecha', 'nro_factura' // EXCLUIR ESTAS COLUMNAS QUE YA SON FIJAS
      ];
      if (!columnasBasicas.includes(key.toLowerCase())) {
        todasLasColumnas.add(key);
      }
    });
  });
  
  return Array.from(todasLasColumnas);
}, [salas]);

  // Normaliza las filas a lo esencial - FILTRANDO ELEMENTOS CON ESTADO "CREAR SALA"
  const rows = useMemo(() => {
    return (Array.isArray(salas) ? salas : [])
      .map((row, idx) => {
        const id = row.id ?? `row-${idx}`;
        return {
          id,
          raw: row,
          material: resolveNombreMaterial(row),
          cantidad: getVal(row, ["cantidad", "CANTIDAD"]),
          estado: getVal(row, ["estado", "ESTADO"]),
          descripcion: getVal(row, ["descripcion_material", "DESCRIPCIÓN MATERIAL"]) || "-",
          observaciones: getVal(row, ["observaciones", "OBSERVACIONES"]),
          responsable_actualizacion: resolverNombreUsuario(row),
          sala: getVal(row, ["sala", "SALA"]), // Agregar sala para filtros
        };
      });
  }, [salas, materialMap, usuarioMap]);

  // Filtrar datos
  const datosFiltrados = useMemo(() => {
    let filtrados = rows.filter(r => fmt(r.estado).toLowerCase() !== "crear sala");

    if (filtroNombre) {
      const fn = filtroNombre.toLowerCase();
      filtrados = filtrados.filter(r =>
        (r.material || "").toLowerCase().includes(fn) ||
        (r.descripcion || "").toLowerCase().includes(fn)
      );
    }

    if (filtroSala) {
      filtrados = filtrados.filter(r => 
        r.sala?.toLowerCase().includes(filtroSala.toLowerCase())
      );
    }

    if (filtroEstado) {
      filtrados = filtrados.filter(r => 
        r.estado?.toLowerCase().includes(filtroEstado.toLowerCase())
      );
    }

    if (filtroResponsable) {
      filtrados = filtrados.filter(r => 
        (getDisplayResponsable(r) || '').toLowerCase().includes(filtroResponsable.toLowerCase())
      );
    }

    // Ordenar los materiales mostrados por nombre de material (alfabético, case-insensitive)
    filtrados.sort((a, b) => {
      const ma = String(a.material || "");
      const mb = String(b.material || "");
      return ma.localeCompare(mb, "es", { sensitivity: "base" });
    });

    return filtrados;
  }, [rows, filtroSala, filtroEstado, filtroResponsable, filtroNombre]);

  // Paginación
  const indiceInicio = (paginaActual - 1) * materialesPorPagina;
  const indiceFin = indiceInicio + materialesPorPagina;
  const materialesVisibles = datosFiltrados.slice(indiceInicio, indiceFin);

  // Obtener valores únicos para los filtros
  const salasUnicas = useMemo(() => {
    const salasSet = new Set();
    rows.forEach(r => {
      if (r.sala) salasSet.add(r.sala);
    });
    return Array.from(salasSet).sort((a, b) => String(a).localeCompare(String(b), "es", { sensitivity: "base" }));
  }, [rows]);

  const estadosUnicos = useMemo(() => {
    const estadosSet = new Set();
    rows.forEach(r => {
      if (r.estado) estadosSet.add(r.estado);
    });
    return Array.from(estadosSet).sort((a, b) => String(a).localeCompare(String(b), "es", { sensitivity: "base" }));
  }, [rows]);

  const responsablesUnicos = useMemo(() => {
    const responsablesSet = new Set();
    rows.forEach(r => {
      const nombre = getDisplayResponsable(r);
      if (nombre) responsablesSet.add(nombre);
    });
    return Array.from(responsablesSet).sort((a, b) => String(a).localeCompare(String(b), "es", { sensitivity: "base" }));
  }, [rows, encargadosMap, usuarios, usuarioMap]);

  // Cargar salas disponibles para transferir
  useEffect(() => {
    salasApi.listar()
      .then((data) => {
        const arr = Array.isArray(data) ? data : [];
        const seen = new Set();
        const filtradas = arr.filter((s) => {
          const nombre = s.sala || s.SALA;
          if (!nombre) return false;
          if (seen.has(nombre)) return false;
          seen.add(nombre);
          return true;
        });
        // Ordenar salas disponibles alfabéticamente antes de setear
        filtradas.sort((a, b) => {
          const na = String(a.sala || a.SALA || "");
          const nb = String(b.sala || b.SALA || "");
          return na.localeCompare(nb, "es", { sensitivity: "base" });
        });
        setSalasDisponibles(filtradas);
      })
      .catch((err) => console.error("Error cargando salas:", err));
  }, []);

  // Cargar usuarios para edición
  useEffect(() => {
    usuariosApi.listar()
      .then((data) => Array.isArray(data) && setUsuarios(data))
      .catch(() => setUsuarios([]));
  }, []);

  // Cargar encargados (si el backend expone /encargados)
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      encargadosApi.obtener()
        .then(data => {
          if (cancelled) return;
          if (!Array.isArray(data)) return setEncargadosMap({});
          const mapa = {};
          data.forEach(item => {
            if (item && item.nombre) {
              const key = String(item.nombre).trim().toLowerCase();
              // Preferir el nombre del encargado si el backend lo provee; si no, usar el ID
              const display = item.encargado_nombre || item.encargado_email || null;
              mapa[key] = display ?? item.encargado_id;
            }
          });
          setEncargadosMap(mapa);
        })
        .catch(() => {
          if (!cancelled) setEncargadosMap({});
        });
    };
    load();

    // Re-cargar si se detecta un evento de actualización global
    const handler = () => { if (!cancelled) load(); };
    window.addEventListener('encargados:changed', handler);

    return () => { cancelled = true; window.removeEventListener('encargados:changed', handler); };
  }, []);

  const getEncargadoBySalaName = (salaNombre) => {
    if (!salaNombre) return "-";
    const norm = String(salaNombre).trim().toLowerCase();
    const val = encargadosMap[norm];
    if (val != null) {
      // Si el valor ya es un nombre/email, retornarlo directamente
      if (typeof val === 'string' && !/^\d+$/.test(val)) return val;
      // Si es ID, resolver a nombre
      const idNum = Number(val);
      if (!Number.isNaN(idNum)) {
        if (usuarioMap && usuarioMap[idNum]) return usuarioMap[idNum];
        const u = usuarios.find(x => Number(x.id) === idNum);
        if (u) return u.nombre || String(idNum);
        return String(idNum);
      }
    }
    // fallback: intentar por responsable_actualizacion de la fila
    const fila = rows.find(r => (r.sala || "").toString().trim().toLowerCase() === norm);
    if (fila) {
      const resp = fila.raw?.responsable_actualizacion ?? fila.raw?.RESPONSABLE_DE_ACTUALIZACIÓN ?? fila.raw?.['RESPONSABLE DE ACTUALIZACIÓN'];
      if (resp == null) return "-";
      if (typeof resp === 'number' || /^\d+$/.test(String(resp))) {
        const id2 = Number(resp);
        if (usuarioMap && usuarioMap[id2]) return usuarioMap[id2];
        const u2 = usuarios.find(x => Number(x.id) === id2);
        if (u2) return u2.nombre || String(id2);
        return String(id2);
      }
      return String(resp);
    }
    return "-";
  };

  // Cargar materiales disponibles
  useEffect(() => {
    materialesApi.listar()
      .then((data) => {
        if (Array.isArray(data)) {
          setMaterialesDisponibles(data);
        }
      })
      .catch((err) => console.error("Error cargando materiales:", err));
  }, []);

  // Abrir modal de transferencia para una fila
  const onTransferClick = (row) => {
    setFilaSeleccionada(row.raw || row);
    setMotivoCambio("");
    setLugarCambio(getVal(row.raw || row, ["sala", "SALA"]) || "");
    setModalTransferVisible(true);
  };

  // Confirmar transferencia (PUT /salas/editar/:id)
  const handleTransferSubmit = async () => {
    if (!filaSeleccionada) return;

    const hoy = new Date();
    const fechaISO = hoy.toISOString().split("T")[0];

    try {
      const usuarioActual = JSON.parse(sessionStorage.getItem("user")) || {};
      const data = await salasApi.editar(
        filaSeleccionada.id,
        {
            motivo_cambio: motivoCambio,
            fecha_cambio: fechaISO,
            lugar_cambio: lugarCambio,
            fecha_ultima_modificacion: fechaISO,
            responsable_actualizacion: usuarioActual.id || null,
        }
      );
      if (data.error || data.mensaje?.toLowerCase().includes("error")) {
        throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!data.mensaje || !data.sala) {
        console.warn("Estructura inesperada:", data);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }
      
      // Registrar en historial
      await registrarEnHistorial("transferir_material", {
        sala: lugarCambio,
        material_id: filaSeleccionada.id_material,
        material_nombre: materialMap[filaSeleccionada.id_material],
        detalles: `Transferido de ${filaSeleccionada.sala} a ${lugarCambio}. Motivo: ${motivoCambio}`
      });
      
      if (onSalaActualizada) {
        onSalaActualizada();
      }
      
      setModalVisible(false);
      setModalTransferVisible(false);
    } catch (err) {
      console.error("Error al transferir:", err);
      alert("No se pudo transferir este registro");
    }
  };

  // Abrir modal de edición
  const onEditClick = (row) => {
    const editData = { 
      ...row,
      // Asegurarse de que los campos adicionales estén presentes
      item: row.item || getVal(row, ["item", "Item"]) || "",
      empresa: row.empresa || getVal(row, ["empresa", "Empresa"]) || "",
      fecha: row.fecha || getVal(row, ["fecha", "Fecha"]) || "",
      nro_factura: row.nro_factura || getVal(row, ["nro_factura", "nº de Factura"]) || ""
    };

    // Agregar columnas adicionales dinámicamente
    columnasAdicionales.forEach(col => {
      if (!editData.hasOwnProperty(col)) {
        editData[col] = getVal(row, [col]) || "";
      }
    });

    setEditForm(editData);
    setModalEditVisible(true);
  };

  // Guardar edición - CORREGIDO: Ahora incluye todos los campos
  const handleEditSubmit = async () => {
    if (!editForm || !editForm.id) return;

    try {
      // Preparar datos para enviar (incluyendo columnas adicionales)
      const datosEnvio = {
        descripcion_material: editForm.descripcion_material,
        cantidad: editForm.cantidad,
        estado: editForm.estado,
        observaciones: editForm.observaciones,
        item: editForm.item,
        empresa: editForm.empresa,
        fecha: editForm.fecha,
        nro_factura: editForm.nro_factura
      };

      // Agregar columnas adicionales dinámicamente
      columnasAdicionales.forEach(col => {
        if (editForm.hasOwnProperty(col)) {
          datosEnvio[col] = editForm[col];
        }
      });

      // Añadir responsable de actualización (usuario actual de la sesión)
      const usuarioActual = JSON.parse(sessionStorage.getItem("user")) || {};
      datosEnvio.responsable_actualizacion = usuarioActual.id || null;

      const data = await salasApi.editarMaterialEnSala(
        editForm.id, datosEnvio
      );
      if (data.error || data.mensaje?.toLowerCase().includes("error")) {
        throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!data.mensaje || !data.material) {
        console.warn("Estructura inesperada:", data);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }
      // Registrar en historial
      await registrarEnHistorial("editar_material", {
        sala: editForm.sala,
        material_id: editForm.id_material,
        material_nombre: materialMap[editForm.id_material],
        detalles: `Se editó el material en la sala ${editForm.sala}`
      });

      // Cerrar modales
      setModalEditVisible(false);
      setModalVisible(false);
      
      // ACTUALIZACIÓN: Llamar a onSalaActualizada para refrescar los datos del servidor
      if (onSalaActualizada) {
        onSalaActualizada();
      }
      
      // También llamar a onEdit si existe
      if (onEdit && typeof onEdit === "function") {
        onEdit(editForm);
      }
      
      // Limpiar estados
      setEditForm(null);
      setFilaSeleccionada(null);
      
    } catch (err) {
      console.error("Error al editar:", err);
      alert("No se pudo editar este registro");
    }
  };

  // Llamada al backend para eliminar material en sala
  const handleEliminarMaterialSala = async (row) => {
    const fila = row?.raw || row;
    if (!fila) return alert("Fila inválida");

    try {
      const user = JSON.parse(sessionStorage.getItem("user")) || {};
      
      const data = await salasApi.eliminarMaterialEnSala(fila.id, user.id || null);
      
      if (data.error || (data.mensaje && data.mensaje.toLowerCase().includes("error"))) {
        throw new Error(data.error || data.mensaje || "No se pudo dar de baja el material");
      }
        
      if (!data.mensaje || !data.sala) {
        console.warn("Estructura inesperada:", data);
      }

      await registrarEnHistorial("dar_baja", {
        sala: fila.sala,
        material_id: fila.id_material,
        material_nombre: materialMap[fila.id_material],
        detalles: `Se dio de baja el material de la sala`
      });

      if (onMaterialEliminado) {
        onMaterialEliminado();
      }
      
      setModalVisible(false);
      setModalBajaVisible(false);
      

    } catch (err) {
      console.error("Error eliminando material en sala:", err);
      alert(err.message || "Ocurrió un error al intentar dar de baja el material.");
    }
  };

  // Función para crear nueva sala
  const handleCrearSala = async () => {
    const hoy = new Date();
    const fechaISO = hoy.toISOString().split("T")[0];
    const user = JSON.parse(sessionStorage.getItem("user"));

    if (!crearForm.sala) {
      alert("El campo 'Sala' es obligatorio");
      return;
    }

    try {
      const data = await salasApi.crear({
          sala: crearForm.sala,
          fecha_incorporacion: fechaISO,
          responsable_incorporacion: user?.nombre || "Usuario",
          id_material: crearForm.id_material || null,
          descripcion_material: null,
          cantidad:  null,
          estado: "Crear Sala" || "",
          observaciones: null,
          item:  null,
          empresa: null,
          fecha: null,
          nro_factura: null,
          motivo_cambio: null,
          fecha_cambio: null,
          lugar_cambio: null,
          responsable_actualizacion: crearForm.responsable_actualizacion?.id || user?.id || null,
          fecha_ultima_modificacion: fechaISO
      });
      if (data.error || data.mensaje?.toLowerCase().includes("error")) {
        throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!data.mensaje || !data.sala) {
        console.warn("Estructura inesperada:", data);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }

      // Registrar en historial
      await registrarEnHistorial("crear_sala", {
        sala: crearForm.sala,
        detalles: `Se creó la sala: ${crearForm.sala}`
      });

      // Cerrar modal y limpiar formulario
      setModalCrearSalaVisible(false);
      setCrearForm({
        sala: "",
        id_material: "",
        descripcion_material: "",
        cantidad: "",
        estado: "",
        observaciones: "",
        item: "",
        empresa: "",
        fecha: "",
        nro_factura: "",
        responsable_actualizacion: ""
      });

      // Si se asignó un responsable en el formulario al crear la sala,
      // actualizar/crear también la entrada en la tabla 'encargados' para enlazar la sala -> encargado
      try {
        const encargadoId = crearForm.responsable_actualizacion?.id ?? crearForm.responsable_actualizacion ?? user?.id ?? null;
        if (encargadoId != null) {
          await encargadosApi.actualizar(crearForm.sala, Number(encargadoId))
          .catch(err => console.error('Error actualizando encargados tras crear sala:', err));
          try { window.dispatchEvent(new Event('encargados:changed')); } catch(_){}
        }
      } catch (e) {
        console.error('No se pudo enlazar encargado al crear sala:', e);
      }

      // Actualizar la lista de salas
      if (onSalaActualizada) {
        onSalaActualizada();
      }

      alert(`Se ha creado la sala "${crearForm.sala}"`);

    } catch (err) {
      console.error("Error al crear sala:", err);
      alert("No se pudo crear la sala: " + err.message);
    }
  };

  // Función para asignar material a una sala existente
  const handleAsignarMaterial = async () => {
    if (!filaSeleccionada) return;

    const hoy = new Date();
    const fechaISO = hoy.toISOString().split("T")[0];
    const user = JSON.parse(sessionStorage.getItem("user"));

    // Validar campos requeridos
    const missing = [];
    if (!asignarForm.id_material) missing.push("Material");
    if (!asignarForm.descripcion_material || String(asignarForm.descripcion_material).trim() === "") missing.push("Descripción");
    // cantidad debe ser número y mayor que 0
    const cantidadNum = Number(asignarForm.cantidad);
    if (asignarForm.cantidad === "" || asignarForm.cantidad == null || Number.isNaN(cantidadNum) || cantidadNum <= 0) missing.push("Cantidad (>= 0)");
    if (!asignarForm.estado || String(asignarForm.estado).trim() === "") missing.push("Estado");

    if (missing.length > 0) {
      alert('Complete los campos obligatorios: ' + missing.join(', '));
      return;
    }

    try {
      // Preparar datos para enviar (incluyendo columnas adicionales)
      const datosEnvio = {
        sala: getVal(filaSeleccionada, ["sala", "SALA"]), // Toma la sala de la fila seleccionada
        fecha_incorporacion: fechaISO,
        responsable_incorporacion: user?.nombre || "Usuario",
        id_material: asignarForm.id_material,
        descripcion_material: asignarForm.descripcion_material || "",
        cantidad: cantidadNum,
        estado: asignarForm.estado || "",
        observaciones: asignarForm.observaciones || "",
        item: asignarForm.item || "",
        empresa: asignarForm.empresa || "",
        fecha: asignarForm.fecha || null,
        nro_factura: asignarForm.nro_factura || "",
        motivo_cambio: null,
        fecha_cambio: null,
        lugar_cambio: null,
        // Toma el responsable de actualización de la sala existente
        responsable_actualizacion: Number(getVal(filaSeleccionada, ["responsable_actualizacion", "RESPONSABLE DE ACTUALIZACIÓN"])) || user?.id || null,
        fecha_ultima_modificacion: fechaISO
      };

      // Agregar columnas adicionales dinámicamente
      columnasAdicionales.forEach(col => {
        if (asignarForm.hasOwnProperty(col)) {
          datosEnvio[col] = asignarForm[col];
        }
      });

      const data = await salasApi.crear(datosEnvio);
      if (data.error || data.mensaje?.toLowerCase().includes("error")) {
        throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!data.mensaje || !data.sala) {
        console.warn("Estructura inesperada:", data);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }

      // Registrar en historial
      await registrarEnHistorial("asignar_material", {
        sala: getVal(filaSeleccionada, ["sala", "SALA"]),
        material_id: asignarForm.id_material,
        material_nombre: materialesDisponibles.find(m => m.id == asignarForm.id_material)?.nombre_especies,
        detalles: `Se asignó material ID ${asignarForm.id_material} a la sala`
      });

      // Cerrar modal y limpiar formulario
      setModalAsignarMaterialVisible(false);
      setAsignarForm({
        id_material: "",
        descripcion_material: "",
        cantidad: "",
        estado: "",
        observaciones: "",
        item: "",
        empresa: "",
        fecha: "",
        nro_factura: "",
        // Limpiar también las columnas adicionales
        ...Object.fromEntries(columnasAdicionales.map(col => [col, ""]))
      });

      // Actualizar la lista de salas
      if (onSalaActualizada) {
        onSalaActualizada();
      }

      alert("Material asignado exitosamente");

    } catch (err) {
      console.error("Error al asignar material:", err);
      alert("No se pudo asignar el material: " + err.message);
    }
  };

  // Préstamos
  const abrirModalPrestamo = (fila) => {
      setFilaSeleccionada(fila);
      setPrestamoForm({ nombre: "", contacto: "", fecha: "", cantidad: 1 });
      setModalPrestamoVisible(true);
  };

  const handlePrestamoSubmit = async () => {
    if (!filaSeleccionada || !prestamoForm.nombre || !prestamoForm.fecha) {
        alert("El nombre del prestatario y la fecha de devolución son obligatorios.");
        return;
    }

    const user = JSON.parse(sessionStorage.getItem("user"));
    const materialNombre = resolveNombreMaterial(filaSeleccionada);

    try {
        const data = await prestamosApi.crear({
                sala_item_id: filaSeleccionada.id,
                cantidad_prestada: parseInt(prestamoForm.cantidad, 10),
                prestatario_nombre: prestamoForm.nombre,
                prestatario_contacto: prestamoForm.contacto,
                fecha_devolucion_esperada: prestamoForm.fecha,
                usuario_id_bibliotecario: user?.id,
                // Datos para el historial
                usuario_nombre_bibliotecario: user?.nombre,
                sala_nombre: filaSeleccionada.sala,
                material_id: filaSeleccionada.id_material,
                material_nombre: materialNombre,
        });
        if (data.error || data.mensaje?.toLowerCase().includes("error")) {
          throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
        }
        
        // También puedes verificar que tenga la estructura esperada
        if (!data.mensaje || !data.prestamo) {
          console.warn("Estructura inesperada:", data);
          // No lances error si la operación fue exitosa aunque la estructura sea diferente
        }
        alert("Préstamo registrado exitosamente.");
        setModalPrestamoVisible(false);
        onSalaActualizada();
    } catch (err) {
        console.error("Error al registrar préstamo:", err);
        alert(`Error: ${err.message}`);
    }
};

  // Función para manejar cambios en el formulario de crear sala
  const handleCrearFormChange = (field, value) => {
    setCrearForm(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Función para manejar cambios en el formulario de asignar material
  const handleAsignarFormChange = (field, value) => {
    setAsignarForm(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Función para manejar cambios en el formulario de edición
  const handleEditFormChange = (field, value) => {
    setEditForm(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Abrir modal para crear sala
  const abrirModalCrearSala = () => {
    setCrearForm({
      sala: "",
      id_material: "",
      descripcion_material: "",
      cantidad: "",
      estado: "",
      observaciones: "",
      item: "",
      empresa: "",
      fecha: "",
      nro_factura: "",
      responsable_actualizacion: ""
    });
    setModalCrearSalaVisible(true);
  };

  // Abrir modal para asignar material
  const abrirModalAsignarMaterial = (row) => {
    setFilaSeleccionada(row.raw || row);
    setAsignarForm({
      id_material: "",
      descripcion_material: "",
      cantidad: "",
      estado: "",
      observaciones: "",
      item: "",
      empresa: "",
      fecha: "",
      nro_factura: "",
      // Inicializar columnas adicionales vacías
      ...Object.fromEntries(columnasAdicionales.map(col => [col, ""]))
    });
    setModalAsignarMaterialVisible(true);
  };

  // Función para limpiar filtros
  const limpiarFiltros = () => {
    setFiltroSala("");
    setFiltroEstado("");
    setFiltroResponsable("");
    setPaginaActual(1);
  };

  if (!rows.length) {
    return (
      <div className="salas-table-card">
        <div className="salas-table-header">
          <h3>Inventario de Salas</h3>
          {usuarioActual?.perfil === "dirección" && (
            <button 
              className="btn btn-primary"
              onClick={abrirModalCrearSala}
            >
              + Agregar Salas
            </button>
          )}
        </div>
        <p className="empty">No hay registros</p>
      </div>
    );
  }

  // Encabezado contextual
  const esTodasLasSalas = salas.length > 0 && salas.some(s => s.sala && s.sala !== salas[0].sala);
  const tituloSala = esTodasLasSalas ? "Inventario de Salas" : (getVal(rows[0]?.raw, ["sala", "SALA"]) || "Inventario de salas");

  return (
    <div className="salas-table-card">
      {/* Header con botón para crear sala (solo en vista de todas las salas) */}
      <div className="salas-table-header">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h3 style={{ padding: "14px", margin: 0 }}>{tituloSala}</h3>
            {!esTodasLasSalas && (
              <div style={{ fontSize: 12, color: '#666', marginLeft: 4 }}>
                Encargado: {getEncargadoBySalaName(tituloSala)}
              </div>
            )}
          </div>
          <div style={{ padding: '0 14px 10px' }}>
            <input
              className="inventario-search-input"
              placeholder="Buscar material..."
              value={filtroNombre}
              onChange={(e) => { setFiltroNombre(e.target.value); setPaginaActual(1); }}
              style={{ width: '280px' }}
            />
          </div>
        </div>
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          {/* Botón de Asignar Material - solo visible si el usuario es responsable de alguna sala */}
          {!esTodasLasSalas && (usuarioEsResponsableDeAlgunaSala || usuarioActual?.perfil === "dirección") && (
            <button
              className="btn-assign"
              onClick={() => {
                // En vista de sala individual, usar la primera fila
                abrirModalAsignarMaterial(rows[0].raw);
              }}
              title="Asignar material a esta sala"
            >
              + Asignar Material
            </button>
          )}
          
          {/* Botón de Agregar Sala - solo en vista de todas las salas y solo para Dirección */}
          {esTodasLasSalas && usuarioActual?.perfil === "dirección" && (
            <button 
              className="btn btn-primary"
              onClick={abrirModalCrearSala}
            >
              + Agregar Sala
            </button>
          )}
        </div>
      </div>

      {/* Filtros - solo mostrar en vista de todas las salas */}
      {esTodasLasSalas && (
        <div className="filters-container">
          <div className="filter-group">
            <label>Filtrar por sala:</label>
            <select
              value={filtroSala}
              onChange={(e) => {
                setFiltroSala(e.target.value);
                setPaginaActual(1);
              }}
            >
              <option value="">Todas las salas</option>
              {salasUnicas.map(sala => (
                <option key={sala} value={sala}>
                  {sala}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label>Filtrar por estado:</label>
            <select
              value={filtroEstado}
              onChange={(e) => {
                setFiltroEstado(e.target.value);
                setPaginaActual(1);
              }}
            >
              <option value="">Todos los estados</option>
              {estadosUnicos.map(estado => (
                <option key={estado} value={estado}>
                  {estado}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label>Filtrar por responsable:</label>
            <select
              value={filtroResponsable}
              onChange={(e) => {
                setFiltroResponsable(e.target.value);
                setPaginaActual(1);
              }}
            >
              <option value="">Todos los responsables</option>
              {responsablesUnicos.map(responsable => (
                <option key={responsable} value={responsable}>
                  {responsable}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-info">
            Mostrando {materialesVisibles.length} de {datosFiltrados.length} registros
            {(filtroSala || filtroEstado || filtroResponsable) && (
              <button 
                className="btn-clear-filters"
                onClick={limpiarFiltros}
                style={{
                  marginLeft: '10px',
                  background: 'transparent',
                  border: '1px solid #dc3545',
                  color: '#dc3545',
                  borderRadius: '4px',
                  padding: '2px 8px',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>
      )}
      
      <div className="salas-table-scroll">
        <table className="salas-table">
          <thead>
            <tr>
              <th>Material</th>
              <th style={{ textAlign: "right", width: 100 }}>Cantidad</th>
              <th style={{ width: 140 }}>Estado</th>
              <th>Descripción</th>
              <th>Observaciones</th>
            </tr>
          </thead>
          <tbody>
            {materialesVisibles.length === 0 ? (
              <tr>
                <td colSpan="5" className="empty">
                  {datosFiltrados.length === 0 ? 
                    "No hay registros" : 
                    "No se encontraron registros con los filtros aplicados"
                  }
                </td>
              </tr>
            ) : (
              materialesVisibles.map((r) => {
                let estado = fmt(r.estado).toLowerCase();
                let estadoClass = "estado-pill ";
                if (estado === "bueno") estadoClass += "estado-bueno";
                else if (estado === "regular") estadoClass += "estado-regular";
                else if (estado === "malo") estadoClass += "estado-malo";
                else if (estado === "dado de baja") estadoClass += "estado-baja";
                else estadoClass += "";
                return (
                  <tr
                    key={r.id}
                    className="selectable-row"
                    onClick={() => {
                      setFilaSeleccionada(r.raw);
                      setModalVisible(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setFilaSeleccionada(r.raw);
                        setModalVisible(true);
                      }
                    }}
                    tabIndex={0}
                    style={{ cursor: "pointer" }}
                    title="Ver detalles"
                  >
                    <td>{r.material}</td>
                    <td style={{ textAlign: "right" }}>{fmt(r.cantidad)}</td>
                    <td><span className={estadoClass}>{fmt(r.estado)}</span></td>
                    <td>{fmt(r.descripcion)}</td>
                    <td>{fmt(r.observaciones)}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Paginación */}
      <div className="pagination" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "10px", margin: "15px 0" }}>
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
        >
          ← Anterior
        </button>

        <span>
          Página {paginaActual} de {Math.max(1, Math.ceil(datosFiltrados.length / materialesPorPagina))}
        </span>

        <button
          className="btn"
          disabled={indiceFin >= datosFiltrados.length}
          onClick={() => setPaginaActual(p => p + 1)}
          style={{
            background: indiceFin >= datosFiltrados.length ? '#f5c2c7' : '#dc3545',
            color: indiceFin >= datosFiltrados.length ? '#842029' : '#fff',
            borderRadius: '20px',
            padding: '6px 12px',
            border: 'none',
            cursor: indiceFin >= datosFiltrados.length ? 'not-allowed' : 'pointer',
            opacity: indiceFin >= datosFiltrados.length ? 0.6 : 1
          }}
        >
          Siguiente →
        </button>
      </div>

      {/* Los modales permanecen igual... */}
      {/* Modal de detalles */}
      {modalVisible && filaSeleccionada && (
        <div className="modal-backdrop" onClick={() => setModalVisible(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ position: "relative" }}>
            <button
              className="modal-close"
              aria-label="Cerrar"
              onClick={() => setModalVisible(false)}
            >
              <IoClose size={22} />
            </button>
            <h3 className="modal-title">Detalles del material</h3>

            {/* Sección: Identificación */}
            <div className="modal-section">
              <div className="modal-section-header">Identificación</div>
              <div className="modal-section-body">
                <div className="details-item"><b>Material:</b> {resolveNombreMaterial(filaSeleccionada)}</div>
                <div className="details-item"><b>Sala:</b> {fmt(getVal(filaSeleccionada, ["sala", "SALA"]))}</div>
                <div className="details-item"><b>Cantidad:</b> {fmt(getVal(filaSeleccionada, ["cantidad", "CANTIDAD"]))}</div>
                <div className="details-item"><b>Estado:</b> {fmt(getVal(filaSeleccionada, ["estado", "ESTADO"]))}</div>
                <div className="details-item" style={{ gridColumn: '1 / -1' }}><b>Descripción:</b> {fmt(getVal(filaSeleccionada, ["descripcion_material", "DESCRIPCIÓN MATERIAL"]))}</div>
                <div className="details-item" style={{ gridColumn: '1 / -1' }}><b>Observaciones:</b> {fmt(getVal(filaSeleccionada, ["observaciones", "OBSERVACIONES"]))}</div>
                <div className="details-item"><b>Fecha incorporación:</b> {fmt(getVal(filaSeleccionada, ["fecha_incorporacion", "FECHA DE INCORPORACION"]))}</div>
                <div className="details-item"><b>Responsable incorporación:</b> {fmt(getVal(filaSeleccionada, ["responsable_incorporacion", "RESPONSABLE DE LA INCORORACIÓN"]))}</div>
              </div>
            </div>

            {/* Sección: Factura / Item */}
            <div className="modal-section">
              <div className="modal-section-header">Factura / Item</div>
              <div className="modal-section-body">
                <div className="details-item"><b>Item:</b> {fmt(getVal(filaSeleccionada, ["item", "Item"]))}</div>
                <div className="details-item"><b>Empresa:</b> {fmt(getVal(filaSeleccionada, ["empresa", "Empresa"]))}</div>
                <div className="details-item"><b>Fecha:</b> {fmt(getVal(filaSeleccionada, ["fecha", "Fecha"]))}</div>
                <div className="details-item"><b>N° Factura:</b> {fmt(getVal(filaSeleccionada, ["nro_factura", "nº de Factura"]))}</div>
              </div>
            </div>

            {/* Sección: Movimientos / bajas */}
            <div className="modal-section">
              <div className="modal-section-header">Movimientos / Bajas</div>
              <div className="modal-section-body">
                <div className="details-item"><b>Fecha baja:</b> {fmt(getVal(filaSeleccionada, ["fecha_baja", "FECHA DE BAJA"]))}</div>
                <div className="details-item"><b>Motivo de cambio:</b> {fmt(getVal(filaSeleccionada, ["motivo_cambio", "MOTIVO DE CAMBIO"]))}</div>
                <div className="details-item"><b>Fecha de cambio:</b> {fmt(getVal(filaSeleccionada, ["fecha_cambio", "FECHA DE CAMBIO"]))}</div>
                <div className="details-item"><b>Lugar de cambio:</b> {fmt(getVal(filaSeleccionada, ["lugar_cambio", "LUGAR DE CAMBIO"]))}</div>
              </div>
            </div>

            {/* Sección: Responsable y última modificación */}
            <div className="modal-section">
              <div className="modal-section-header">Responsable y última modificación</div>
              <div className="modal-section-body">
                <div className="details-item"><b>Responsable actualización:</b> {fmt(resolverNombreUsuario(filaSeleccionada))}</div>
                <div className="details-item"><b>Última modificación:</b> {formatDateFull(getVal(filaSeleccionada, ["fecha_ultima_modificacion", "FECHA DE ULTIMA MODIFICACION DEL ELEMENTO"])) || "-"}</div>
              </div>
            </div>

            {/* Sección: Campos adicionales dinámicos */}
            {columnasAdicionales.length > 0 && (
              <div className="modal-section">
                <div className="modal-section-header">Campos adicionales</div>
                <div className="modal-section-body">
                  {columnasAdicionales.map(col => (
                    <div key={col} className="details-item">
                      <b>{formatearNombreColumna(col)}:</b> {fmt(getVal(filaSeleccionada, [col]))}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="details-actions">
              {/* Botón Editar - solo visible si el usuario es responsable de esta sala */}
              {(usuarioEsResponsableDeEstaSala(filaSeleccionada) || usuarioActual?.perfil === "dirección") && (
                <button className="btn2 btn-primary-editar" onClick={() => onEditClick(filaSeleccionada)}>Editar</button>
              )}
              
              {/* Botón Transferir - solo visible si el usuario es responsable de esta sala */}
              {(usuarioEsResponsableDeEstaSala(filaSeleccionada) || usuarioActual?.perfil === "dirección") && (
                <button className="btn4 .btn-primary-transferir" onClick={() => { setModalVisible(false); onTransferClick(filaSeleccionada); }}>Transferir</button>
              )}
              
              {/* Botón Dar de Baja - solo visible si el usuario es responsable de esta sala y el estado no es "Dado de baja" */}
              {(usuarioEsResponsableDeEstaSala(filaSeleccionada) || usuarioActual?.perfil === "dirección") && filaSeleccionada.estado !== "Dado de baja" && (
                <button
                  className="btn3 btn-danger"
                  onClick={() => {
                    setFilaSeleccionada(filaSeleccionada);
                    setModalVisible(false);
                    setModalBajaVisible(true);
                  }}
                  disabled={filaSeleccionada.estado == "Dado de baja"}
                >
                  Dar de baja
                </button>
              )}

              {/* Botón Prestar (Externo) - solo visible si el usuario es de biblioteca o dirección */}
              {(usuarioActual?.perfil === "biblioteca" || usuarioActual?.perfil === "dirección") && (
                <button 
                  className="btn" 
                  style={{ background: '#ffc107', color: '#212529' }} 
                  onClick={() => {
                      setModalVisible(false);
                      abrirModalPrestamo(filaSeleccionada); 
                  }}>
                  Prestar (Externo)
                </button>
              )}
              
              {/* Botón de cierre reemplazado por la X en la esquina superior derecha */}
            </div>
          </div>
        </div>
      )}

      {/* Modal de transferencia */}
      {modalTransferVisible && filaSeleccionada && (
        <div className="modal-backdrop" onClick={() => setModalTransferVisible(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ position: "relative" }}>
            <button
              className="modal-close"
              aria-label="Cerrar"
              onClick={() => setModalTransferVisible(false)}
              style={{ position: "absolute", top: 8, right: 8, background: "transparent", border: "none", fontSize: 18, cursor: "pointer", lineHeight: 1 }}
            >
              &times;
            </button>
            <h3>Transferir material</h3>
            <div className="field" style={{ marginBottom: 14 }}>
              <label>Motivo de cambio</label>
              <input
                type="text"
                value={motivoCambio}
                onChange={(e) => setMotivoCambio(e.target.value)}
                placeholder="Escribe el motivo"
                style={{ width: "100%", padding: "7px", borderRadius: "6px", border: "1px solid #ccc" }}
              />
            </div>
            <div className="field" style={{ marginBottom: 14 }}>
              <label>Nueva sala</label>
              <select
                value={lugarCambio}
                onChange={(e) => setLugarCambio(e.target.value)}
                style={{ width: "100%", padding: "7px", borderRadius: "6px", border: "1px solid #ccc" }}
              >
                {salasDisponibles.map((s) => (
                  <option key={s.id} value={s.sala}>
                    {s.sala}
                  </option>
                ))}
              </select>
            </div>
            <div className="details-actions">
              <button className="btn btn-ghost" onClick={() => setModalTransferVisible(false)}>
                Cancelar
              </button>
              <button className="btn btn-primary" onClick={async () => { await handleTransferSubmit(); setModalTransferVisible(false); }}>
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de edición de material - AHORA INCLUYE CAMPOS DINÁMICOS */}
      {modalEditVisible && editForm && (
        <div className="modal-backdrop" onClick={() => setModalEditVisible(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ position: "relative" }}>
            <button
              className="modal-close"
              aria-label="Cerrar"
              onClick={() => setModalEditVisible(false)}
            >
              <IoClose size={22} />
            </button>
            <h3>Editar material</h3>

            <div className="field">
              <label>Descripción</label>
              <textarea
                name="descripcion_material"
                value={editForm.descripcion_material || ""}
                onChange={e => handleEditFormChange("descripcion_material", e.target.value)}
                rows={3}
                style={{ width: "100%", resize: "vertical" }}
              />
            </div>

            <div className="field">
              <label>Cantidad</label>
              <input
                name="cantidad"
                type="number"
                value={editForm.cantidad ?? ""}
                onChange={e => handleEditFormChange("cantidad", e.target.value)}
              />
            </div>

            <div className="field">
              <label>Estado</label>
              <select name="estado" value={editForm.estado || ""} onChange={e => handleEditFormChange("estado", e.target.value)}>
                <option value="">Selecciona estado</option>
                <option value="Bueno">Bueno</option>
                <option value="Regular">Regular</option>
                <option value="Malo">Malo</option>
              </select>
            </div>

            <div className="field">
              <label>Observaciones</label>
              <textarea
                name="observaciones"
                value={editForm.observaciones || ""}
                onChange={e => handleEditFormChange("observaciones", e.target.value)}
                rows={3}
                style={{ width: "100%", resize: "vertical" }}
              />
            </div>

            <div className="field">
              <label>Item</label>
              <input
                name="item"
                type="text"
                value={editForm.item || ""}
                onChange={e => handleEditFormChange("item", e.target.value)}
              />
            </div>

            <div className="field">
              <label>Empresa</label>
              <input
                name="empresa"
                type="text"
                value={editForm.empresa || ""}
                onChange={e => handleEditFormChange("empresa", e.target.value)}
              />
            </div>

            <div className="field">
              <label>Fecha</label>
              <input
                name="fecha"
                type="date"
                value={editForm.fecha ? formatDateInput(editForm.fecha) : ""}
                onChange={e => handleEditFormChange("fecha", e.target.value)}
              />
            </div>

            <div className="field">
              <label>N° Factura</label>
              <input
                name="nro_factura"
                type="text"
                value={editForm.nro_factura || ""}
                onChange={e => handleEditFormChange("nro_factura", e.target.value)}
              />
            </div>

            {/* Campos adicionales dinámicos */}
            {columnasAdicionales.map(col => (
              <div key={col} className="field">
                <label>{formatearNombreColumna(col)}</label>
                <input
                  type="text"
                  value={editForm[col] || ""}
                  onChange={e => handleEditFormChange(col, e.target.value)}
                  placeholder={`Ingrese ${formatearNombreColumna(col).toLowerCase()}`}
                />
              </div>
            ))}

            <div className="modal-actions" style={{display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px"}}>
              <button className="btn btn-primary" style={{ background:'#2563eb' }} onClick={handleEditSubmit}>Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para crear nueva sala */}
      {modalCrearSalaVisible && (
        <div className="modal-backdrop" onClick={() => setModalCrearSalaVisible(false)}>
          <div className="modal-content large-modal" onClick={e => e.stopPropagation()} style={{ position: "relative" }}>
            <button
              className="modal-close"
              aria-label="Cerrar"
              onClick={() => setModalCrearSalaVisible(false)}
              style={{ position: "absolute", top: 8, right: 8, background: "transparent", border: "none", fontSize: 18, cursor: "pointer", lineHeight: 1 }}
            >
              &times;
            </button>
            <h3>Crear Nueva Sala</h3>
            
            <div className="form-grid">
              <div className="field">
                <label>Sala *</label>
                <input
                  type="text"
                  value={crearForm.sala}
                  onChange={(e) => handleCrearFormChange("sala", e.target.value)}
                  placeholder="Nombre de la sala"
                  required
                />
              </div>

              <div className="field">
                <label>Responsable de actualización</label>
                <select
                  value={crearForm.responsable_actualizacion ? JSON.stringify(crearForm.responsable_actualizacion) : ""}
                  onChange={(e) => {
                    const usuarioSeleccionado = e.target.value ? JSON.parse(e.target.value) : null;
                    handleCrearFormChange("responsable_actualizacion", usuarioSeleccionado);
                  }}
                >
                  <option value="">Selecciona responsable</option>
                  {usuarios.map((usuario) => (
                    <option key={usuario.id} value={JSON.stringify(usuario)}> {/* Objeto completo */}
                      {usuario.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="modal-actions" >
              <button className="btn btn-ghost" onClick={() => setModalCrearSalaVisible(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleCrearSala}>Crear Sala</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para asignar material a sala existente - AHORA INCLUYE CAMPOS DINÁMICOS */}
      {modalAsignarMaterialVisible && filaSeleccionada && (
        <div className="modal-backdrop" onClick={() => setModalAsignarMaterialVisible(false)}>
          <div className="modal-content large-modal" onClick={e => e.stopPropagation()} style={{ position: "relative" }}>
            <button
              className="modal-close"
              aria-label="Cerrar"
              onClick={() => setModalAsignarMaterialVisible(false)}
              style={{ position: "absolute", top: 8, right: 8, background: "transparent", border: "none", fontSize: 18, cursor: "pointer", lineHeight: 1 }}
            >
              &times;
            </button>
            <h3 className="modal-title">Asignar Material a Sala</h3>

            {/* Sección: Identificación de la sala */}
            <div className="modal-section">
              <div className="modal-section-header">Identificación</div>
              <div className="modal-section-body">
                <div className="details-item"><b>Sala:</b> {getVal(filaSeleccionada, ["sala", "SALA"])}</div>
                <div className="details-item"><b>Responsable actualización:</b> {resolverNombreUsuario(filaSeleccionada) || "Usuario"}</div>
              </div>
            </div>

            {/* Sección: Material */}
            <div className="modal-section">
              <div className="modal-section-header">Material</div>
              <div className="modal-section-body">
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>Material *</label>
                  <select
                    value={asignarForm.id_material}
                    onChange={(e) => handleAsignarFormChange("id_material", e.target.value)}
                    required
                  >
                    <option value="">Selecciona un material</option>
                    {materialesDisponibles.map((material) => (
                      <option key={material.id} value={material.id}>
                        {material.nombre_especies || `Material ${material.id}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Sección: Detalle */}
            <div className="modal-section">
              <div className="modal-section-header">Detalle</div>
              <div className="modal-section-body">
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>Descripción del material</label>
                  <textarea
                    value={asignarForm.descripcion_material}
                    onChange={(e) => handleAsignarFormChange("descripcion_material", e.target.value)}
                    rows={2}
                    placeholder="Descripción del material"
                  />
                </div>
                <div className="field">
                  <label>Cantidad</label>
                  <input
                    type="number"
                    value={asignarForm.cantidad}
                    onChange={(e) => handleAsignarFormChange("cantidad", e.target.value)}
                    placeholder="0"
                    min="0"
                  />
                </div>
                <div className="field">
                  <label>Estado</label>
                  <select
                    value={asignarForm.estado}
                    onChange={(e) => handleAsignarFormChange("estado", e.target.value)}
                  >
                    <option value="">Selecciona estado</option>
                    <option value="Bueno">Bueno</option>
                    <option value="Regular">Regular</option>
                    <option value="Malo">Malo</option>
                  </select>
                </div>
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>Observaciones</label>
                  <textarea
                    value={asignarForm.observaciones}
                    onChange={(e) => handleAsignarFormChange("observaciones", e.target.value)}
                    rows={2}
                    placeholder="Observaciones"
                  />
                </div>
              </div>
            </div>

            {/* Sección: Factura / Compra */}
            <div className="modal-section">
              <div className="modal-section-header">Factura / Compra</div>
              <div className="modal-section-body">
                <div className="field">
                  <label>Item</label>
                  <input
                    type="text"
                    value={asignarForm.item}
                    onChange={(e) => handleAsignarFormChange("item", e.target.value)}
                    placeholder="Item"
                  />
                </div>
                <div className="field">
                  <label>Empresa</label>
                  <input
                    type="text"
                    value={asignarForm.empresa}
                    onChange={(e) => handleAsignarFormChange("empresa", e.target.value)}
                    placeholder="Empresa"
                  />
                </div>
                <div className="field">
                  <label>Fecha</label>
                  <input
                    type="date"
                    value={asignarForm.fecha}
                    onChange={(e) => handleAsignarFormChange("fecha", e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>N° Factura</label>
                  <input
                    type="text"
                    value={asignarForm.nro_factura}
                    onChange={(e) => handleAsignarFormChange("nro_factura", e.target.value)}
                    placeholder="Número de factura"
                  />
                </div>
              </div>
            </div>

            {/* Sección: Campos adicionales dinámicos */}
            {columnasAdicionales.length > 0 && (
              <div className="modal-section">
                <div className="modal-section-header">Campos adicionales</div>
                <div className="modal-section-body">
                  {columnasAdicionales.map(col => (
                    <div key={col} className="field" style={{ gridColumn: '1 / -1' }}>
                      <label>{formatearNombreColumna(col)}</label>
                      <input
                        type="text"
                        value={asignarForm[col] || ""}
                        onChange={e => handleAsignarFormChange(col, e.target.value)}
                        placeholder={`Ingrese ${formatearNombreColumna(col).toLowerCase()}`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn btn-ghost" onClick={() => setModalAsignarMaterialVisible(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleAsignarMaterial}>Asignar Material</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación de baja */}
      {modalBajaVisible && filaSeleccionada && (
        <div className="modal-backdrop" onClick={() => setModalBajaVisible(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ position: 'relative', maxWidth: 480 }}>
            <button
              className="modal-close"
              aria-label="Cerrar"
              onClick={() => setModalBajaVisible(false)}
            >
              <IoClose size={22} />
            </button>
            <h3 style={{ marginTop: 0 }}>Dar de baja material</h3>
            <div style={{ background:'#fff3cd', border:'1px solid #ffe0a3', padding:'12px 14px', borderRadius:6, color:'#664d03', fontSize:14, lineHeight:1.5 }}>
              <strong>Advertencia:</strong> Esta acción registrará la baja del material y podría establecer su cantidad a 0 según la lógica del sistema. No se puede deshacer y quedará registrada en el historial.
            </div>
            <div style={{ marginTop:16, fontSize:13, color:'#555' }}>
              <div><strong>Material:</strong> {resolveNombreMaterial(filaSeleccionada)}</div>
              <div><strong>Sala:</strong> {getVal(filaSeleccionada, ["sala", "SALA"])}</div>
              <div><strong>Cantidad actual:</strong> {fmt(getVal(filaSeleccionada, ["cantidad", "CANTIDAD"]))}</div>
              <div><strong>Estado:</strong> {fmt(getVal(filaSeleccionada, ["estado", "ESTADO"]))}</div>
            </div>
            <div className="modal-actions" style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:22 }}>
              <button className="btn btn-ghost" onClick={() => setModalBajaVisible(false)}>Cancelar</button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  if (onDelete) {
                    onDelete(filaSeleccionada);
                    setModalBajaVisible(false);
                  } else {
                    handleEliminarMaterialSala(filaSeleccionada);
                  }
                }}
              >
                Confirmar Baja
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de préstamo externo */}
      {modalPrestamoVisible && filaSeleccionada && (
        <div className="modal-backdrop" onClick={() => setModalPrestamoVisible(false)}>
          <div className="modal-content large-modal" onClick={(e) => e.stopPropagation()} style={{ position: "relative" }}>
            <button
              className="modal-close"
              aria-label="Cerrar"
              onClick={() => setModalPrestamoVisible(false)}
              style={{ position: "absolute", top: 8, right: 8, background: "transparent", border: "none", fontSize: 18, cursor: "pointer", lineHeight: 1 }}
            >
              &times;
            </button>
            <h3>Préstamo Externo</h3>
            <p style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#f8f9fa', borderRadius: '4px' }}>
              Estás prestando: <strong>{resolveNombreMaterial(filaSeleccionada)}</strong>
              <br />
              <small>Disponibles en esta sala: {getVal(filaSeleccionada, ["cantidad", "CANTIDAD"])}</small>
            </p>

            <div className="form-grid">
              <div className="field">
                <label>Nombre del Apoderado (Prestatario) *</label>
                <input
                  type="text"
                  value={prestamoForm.nombre}
                  onChange={(e) => setPrestamoForm((p) => ({ ...p, nombre: e.target.value }))}
                  placeholder="Ej: Juan Pérez"
                />
              </div>
              <div className="field">
                <label>Contacto (Email o Teléfono)</label>
                <input
                  type="text"
                  value={prestamoForm.contacto}
                  onChange={(e) => setPrestamoForm((p) => ({ ...p, contacto: e.target.value }))}
                  placeholder="Ej: +569..."
                />
              </div>
              <div className="field">
                <label>Cantidad a prestar *</label>
                <input
                  type="number"
                  value={prestamoForm.cantidad}
                  onChange={(e) => setPrestamoForm((p) => ({ ...p, cantidad: e.target.value }))}
                  min="1"
                  max={getVal(filaSeleccionada, ["cantidad", "CANTIDAD"])}
                  placeholder="1"
                />
              </div>
              <div className="field">
                <label>Fecha Devolución Esperada *</label>
                <input
                  type="date"
                  value={prestamoForm.fecha}
                  onChange={(e) => setPrestamoForm((p) => ({ ...p, fecha: e.target.value }))}
                />
              </div>
            </div>
            {/* --- FIN DEL FORMULARIO --- */}

            <div className="details-actions" style={{ marginTop: '24px' }}>
              <button className="btn btn-ghost" onClick={() => setModalPrestamoVisible(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handlePrestamoSubmit}>Confirmar Préstamo</button>
            </div>
          </div>
        </div>
      )}



    </div>  
  );
}

// Formatear fecha a dd-mm-yy
function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

// Formatear fecha completa (día nombreMes año) en español, p.ej. "7 de noviembre de 2025"
function formatDateFull(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("es-ES", { day: "2-digit", month: "long", year: "numeric" });
  } catch (e) {
    return String(iso);
  }
}

// Formatear fecha a yyyy-mm-dd para input type date
function formatDateInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}