import React, { useEffect, useMemo, useState } from "react";
import { PiMicrosoftExcelLogoFill } from "react-icons/pi";
import { useApi } from "../hooks/useApi"; // Importar el hook

import "./HistoryTable.css";

export default function HistoryTable() {
  const [historial, setHistorial] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [paginaActual, setPaginaActual] = useState(1);
  const [filtroAccion, setFiltroAccion] = useState("");
  const [filtroUsuario, setFiltroUsuario] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const registrosPorPagina = 15;
  const { historial: historialApi } = useApi();
  // Cargar historial desde el backend
  const cargarHistorial = async () => {
    try {
      setCargando(true);
      const data = await historialApi.obtener();
      if (Array.isArray(data)) {
        setHistorial(data);
      } else {
        console.error("Error cargando historial");
        setHistorial([]);
      }
    } catch (error) {
      console.error("Error:", error);
      setHistorial([]);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarHistorial();
    const onChanged = () => { cargarHistorial(); };
    window.addEventListener('historial:changed', onChanged);
    return () => window.removeEventListener('historial:changed', onChanged);
  }, []);

  // Filtrar y paginar datos
  const datosFiltrados = useMemo(() => {
    let filtrados = historial;

    if (filtroAccion) {
      filtrados = filtrados.filter(item => 
        item.accion.toLowerCase().includes(filtroAccion.toLowerCase())
      );
    }

    if (filtroUsuario) {
      filtrados = filtrados.filter(item => 
        (item.usuario_nombre || "").toLowerCase().includes(filtroUsuario.toLowerCase())
      );
    }

    if (filtroCategoria) {
      const accionesUsuario = new Set(['crear_usuario','actualizar_usuario','eliminar_usuario']);
      const accionesMaterial = new Set(['crear_material','asignar_material','editar_material','transferir_material','dar_baja','eliminar_material']);
      const accionesSala = new Set(['crear_sala','renombrar_sala','eliminar_sala','asignar_encargado']);
      filtrados = filtrados.filter(item => {
        const a = item.accion;
        const categoria = accionesUsuario.has(a) ? 'usuario' : accionesMaterial.has(a) ? 'material' : accionesSala.has(a) ? 'sala' : 'otro';
        return categoria === filtroCategoria;
      });
    }

    return filtrados;
  }, [historial, filtroAccion, filtroUsuario, filtroCategoria]);

  // Paginación
  const indiceInicio = (paginaActual - 1) * registrosPorPagina;
  const indiceFin = indiceInicio + registrosPorPagina;
  const historialVisible = datosFiltrados.slice(indiceInicio, indiceFin);
  const totalPaginas = Math.ceil(datosFiltrados.length / registrosPorPagina);

  // Función para formatear fecha
  const formatearFecha = (fechaISO) => {
      if (!fechaISO && fechaISO !== 0) return "-";

      // Si el backend envía epoch milliseconds (número), usarlo directamente
      let fechaObj = null;
      if (typeof fechaISO === 'number') {
        fechaObj = new Date(fechaISO);
      } else if (typeof fechaISO === 'string') {
        // Intentar parseo robusto: si es dígitos largos, tratar como ms
        const onlyDigits = /^\d+$/;
        if (onlyDigits.test(fechaISO)) {
          // si tiene 13 dígitos -> ms, 10 dígitos -> s
          if (fechaISO.length >= 13) {
            fechaObj = new Date(parseInt(fechaISO, 10));
          } else {
            fechaObj = new Date(parseInt(fechaISO, 10) * 1000);
          }
        } else {
          // Intentar crear Date desde ISO; Date will interpret as local or UTC depending on string
          fechaObj = new Date(fechaISO);
        }
      } else {
        // fechaISO podría ser un objeto Date ya serializado
        try { fechaObj = new Date(fechaISO); } catch (e) { return "-"; }
      }

      if (!fechaObj || isNaN(fechaObj.getTime())) return "-";

      return fechaObj.toLocaleString('es-CL', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
      });
  };

  // Función para exportar a Excel
  const exportarAExcel = async () => {
    try {
      const blob = await historialApi.exportarExcel();
      
      // Verificar que sea un blob válido
      if (blob && blob.size > 0 && blob.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `historial_amapolas_${new Date().toISOString().split('T')[0]}.xlsx`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        console.error("Blob inválido o vacío:", blob);
        alert("Error al exportar el historial: archivo inválido");
      }
    } catch (error) {
      console.error("Error exportando:", error);
      alert("Error al exportar el historial");
    }
  };

  // Función para obtener el color según la acción
  // Ajusta aquí los colores por acción
  const obtenerColorAccion = (accion) => {
    const colores = {
      // Salas
      'crear_sala': '#16a34a',        // verde éxito
      'renombrar_sala': '#2563eb',    // azul informativo
      'eliminar_sala': '#dc2626',     // rojo peligro

      // Encargados / asignaciones
      'asignar_encargado': '#0ea5e9', // celeste info

      // Materiales
      'crear_material': '#16a34a',
      'asignar_material': '#3b82f6',
      'editar_material': '#f59e0b',
      'transferir_material': '#8b5cf6',
      'dar_baja': '#ef4444',
      'eliminar_material': '#dc2626',

      // Usuarios
      'crear_usuario': '#16a34a',
      'actualizar_usuario': '#f59e0b',
      'eliminar_usuario': '#dc2626',
    };
    return colores[accion] || '#6b7280';
  };

  // Función para formatear el texto de la acción. Mejora el como se ve en el historial
  const formatearAccion = (accion) => {
    const acciones = {
      // Salas
      'crear_sala': 'Crear Sala',
      'renombrar_sala': 'Renombrar Sala',
      'eliminar_sala': 'Eliminar Sala',

      // Encargados / asignaciones
      'asignar_encargado': 'Asignar Encargado',

      // Materiales
      'crear_material': 'Crear Material',
      'asignar_material': 'Asignar Material',
      'editar_material': 'Editar Material',
      'transferir_material': 'Transferir Material',   
      'eliminar_material': 'Eliminar Material',
      'dar_baja': 'Dar de Baja',

      // Usuarios
      'crear_usuario': 'Crear Usuario',
      'actualizar_usuario': 'Actualizar Usuario',
      'eliminar_usuario': 'Eliminar Usuario'
    };
    return acciones[accion] || accion;
  };

  // Opciones de acciones para el select, ordenadas alfabéticamente por etiqueta
  const accionesOptions = useMemo(() => {
    const items = [
      { value: 'crear_sala', label: 'Crear Sala' },
      { value: 'renombrar_sala', label: 'Renombrar Sala' },
      { value: 'eliminar_sala', label: 'Eliminar Sala' },

      { value: 'asignar_encargado', label: 'Asignar Encargado' },

      { value: 'crear_material', label: 'Crear Material' },
      { value: 'asignar_material', label: 'Asignar Material' },
      { value: 'editar_material', label: 'Editar Material' },
      { value: 'transferir_material', label: 'Transferir Material' },
      { value: 'dar_baja', label: 'Dar de Baja' },
      { value: 'eliminar_material', label: 'Eliminar Material' },

      { value: 'crear_usuario', label: 'Crear Usuario' },
      { value: 'actualizar_usuario', label: 'Actualizar Usuario' },
      { value: 'eliminar_usuario', label: 'Eliminar Usuario' }
    ];

    return items.sort((a, b) => a.label.localeCompare(b.label, 'es', { numeric: true }));
  }, []);

  if (cargando) {
    return (
      <div className="history-table-card">
        <div className="history-table-header">
          <h2>Historial de Acciones</h2>
        </div>
        <div className="loading">Cargando historial...</div>
      </div>
    );
  }

  return (
    <div className="history-table-card">
      <div className="history-table-header">
        <h3>Historial de Acciones</h3>
        <div className="header-actions">
          <button 
            className="btnExcel btn-excel"
            onClick={exportarAExcel}
            title="Exportar a Excel"
          >
            <PiMicrosoftExcelLogoFill size={19} style={{ marginRight: "4px" }} />
            Exportar Excel
          </button>
          <button 
            className="btn btn-primary"
            onClick={cargarHistorial}
            title="Actualizar historial"
          >
            Actualizar
          </button>
        </div>
      </div>
      <p style={{ margin: '6px 0 14px', fontSize: 13, color: '#555' }}>
        Se muestra un registro cronológico de las acciones realizadas sobre salas, materiales y usuarios. Puedes filtrar por tipo de acción, usuario y categoría, además de exportar el listado completo a Excel para respaldo.
      </p>

      {/* Filtros */}
      <div className="filters-container">
        <div className="filter-group">
          <label>Filtrar por tipo:</label>
          <select
            value={filtroCategoria}
            onChange={(e) => {
              setFiltroCategoria(e.target.value);
              setPaginaActual(1);
            }}
          >
            <option value="">Todos</option>
            <option value="sala">Sala</option>
            <option value="material">Material</option>
            <option value="usuario">Usuario</option>
          </select>
        </div>
        <div className="filter-group">
          <label>Filtrar por acción:</label>
          <select
            value={filtroAccion}
            onChange={(e) => {
              setFiltroAccion(e.target.value);
              setPaginaActual(1);
            }}
          >
            <option value="">Todas las acciones</option>
            {accionesOptions.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>Filtrar por usuario:</label>
          <input
            type="text"
            placeholder="Buscar usuario..."
            value={filtroUsuario}
            onChange={(e) => {
              setFiltroUsuario(e.target.value);
              setPaginaActual(1);
            }}
          />
        </div>

        <div className="filter-info">
          Mostrando {historialVisible.length} de {datosFiltrados.length} registros
        </div>
      </div>

      {/* Tabla de historial */}
      <div className="history-table-scroll">
        <table className="history-table">
          <thead>
            <tr>
              <th style={{ width: '160px' }}>Fecha y Hora</th>
              <th style={{ width: '140px' }}>Acción</th>
              <th style={{ width: '120px' }}>Usuario</th>
              <th style={{ width: '120px' }}>Sala</th>
              <th>Material</th>
              <th>Detalles</th>
            </tr>
          </thead>
          <tbody>
            {historialVisible.length === 0 ? (
              <tr>
                <td colSpan="6" className="empty-history">
                  {datosFiltrados.length === 0 ? 
                    "No hay registros en el historial" : 
                    "No se encontraron registros con los filtros aplicados"
                  }
                </td>
              </tr>
            ) : (
              historialVisible.map((registro) => (
                <tr key={registro.id} className="history-row">
                  <td className="fecha-col">
                    {formatearFecha(registro.fecha_accion)}
                  </td>
                  <td>
                    <span 
                      className="accion-badge"
                      style={{ backgroundColor: obtenerColorAccion(registro.accion) }}
                    >
                      {formatearAccion(registro.accion)}
                    </span>
                  </td>
                  <td className="usuario-col">
                    {registro.usuario_nombre || '-'}
                  </td>
                  <td className="sala-col">
                    {registro.sala || '-'}
                  </td>
                  <td className="material-col">
                    {registro.material_nombre || '-'}
                  </td>
                  <td className="detalles-col">
                    {registro.detalles || '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Paginación */}
      {totalPaginas > 1 && (
        <div className="pagination">
          <button
            className="btn btn-ghost"
            disabled={paginaActual === 1}
            onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
          >
            ← Anterior
          </button>

          <span className="pagination-info">
            Página {paginaActual} de {totalPaginas}
          </span>

          <button
            className="btn btn-ghost"
            disabled={paginaActual >= totalPaginas}
            onClick={() => setPaginaActual(p => p + 1)}
          >
            Siguiente →
          </button>
        </div>
      )}
    </div>
  );
}