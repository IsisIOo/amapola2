import React, { useEffect, useMemo, useState } from "react";
import "./HistoryTable.css";

export default function HistoryTable() {
  const [historial, setHistorial] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [paginaActual, setPaginaActual] = useState(1);
  const [filtroAccion, setFiltroAccion] = useState("");
  const [filtroUsuario, setFiltroUsuario] = useState("");
  const registrosPorPagina = 15;

  // Cargar historial desde el backend
  const cargarHistorial = async () => {
    try {
      setCargando(true);
      const response = await fetch("http://127.0.0.1:5000/historial");
      if (response.ok) {
        const data = await response.json();
        setHistorial(Array.isArray(data) ? data : []);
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
        item.usuario_nombre.toLowerCase().includes(filtroUsuario.toLowerCase())
      );
    }

    return filtrados;
  }, [historial, filtroAccion, filtroUsuario]);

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
      const response = await fetch("http://127.0.0.1:5000/historial/exportar/excel");
      if (response.ok) {
        const blob = await response.blob();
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
        alert("Error al exportar el historial");
      }
    } catch (error) {
      console.error("Error exportando:", error);
      alert("Error al exportar el historial");
    }
  };

  // Función para obtener el color según la acción
  const obtenerColorAccion = (accion) => {
    const colores = {
      'crear_sala': '#10b981',
      'asignar_material': '#3b82f6',
      'editar_material': '#f59e0b',
      'transferir_material': '#8b5cf6',
      'dar_baja': '#ef4444',
      'eliminar_material': '#dc2626'
    };
    return colores[accion] || '#6b7280';
  };

  // Función para formatear el texto de la acción
  const formatearAccion = (accion) => {
    const acciones = {
      'crear_sala': 'Crear Sala',
      'asignar_material': 'Asignar Material',
      'editar_material': 'Editar Material',
      'transferir_material': 'Transferir Material',
      'dar_baja': 'Dar de Baja',
      'eliminar_material': 'Eliminar Material'
    };
    return acciones[accion] || accion;
  };

  if (cargando) {
    return (
      <div className="history-table-card">
        <div className="history-table-header">
          <h3>Historial de Acciones</h3>
        </div>
        <div className="loading">Cargando historial...</div>
      </div>
    );
  }

  return (
    <div className="history-table-card">
      {/* Header con botones de exportación */}
      <div className="history-table-header">
        <h3>Historial de Acciones</h3>
        <div className="header-actions">
          <button 
            className="btn btn-secondary"
            onClick={exportarAExcel}
            title="Exportar a Excel"
          >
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

      {/* Filtros */}
      <div className="filters-container">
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
            <option value="crear_sala">Crear Sala</option>
            <option value="asignar_material">Asignar Material</option>
            <option value="editar_material">Editar Material</option>
            <option value="transferir_material">Transferir Material</option>
            <option value="dar_baja">Dar de Baja</option>
            <option value="eliminar_material">Eliminar Material</option>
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