import React, { useState, useEffect } from "react";
import "./HistoryTable.css"; // Reutiliza los estilos
import { useApi } from "../hooks/useApi"; // Importar el hook

export default function PrestamosActivos() {
    const [prestamos, setPrestamos] = useState([]);
    const [loading, setLoading] = useState(true);
    const { prestamos: prestamoApi } = useApi();
    const cargarPrestamos = async () => {
        setLoading(true);
        try {        
            const data = await prestamoApi.obtenerActivos();
            if (!Array.isArray(data)) {
                throw new Error("No se pudieron cargar los préstamos: respuesta inválida");
            }
            setPrestamos(data);
        } catch (err) {
            console.error("Error al cargar préstamos:", err);
            alert("Error al cargar préstamos: " + err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        cargarPrestamos();
    }, []);

    const handleDevolver = async (prestamoId) => {
        if (!confirm("¿Confirmar la devolución de este material?")) return;

        try {
            const data = await prestamoApi.devolver(prestamoId);
            if (Array.isArray(data)) throw new Error(data?.error || "No se pudo marcar como devuelto");

            alert("¡Material devuelto con éxito!");
            cargarPrestamos(); // Recarga la lista
        } catch (err) {
            alert(`Error: ${err.message}`);
        }
    };

    // Función para formatear fecha (dd-mm-yyyy)
    const formatearFecha = (fechaISO) => {
        if (!fechaISO) return "-";
        try {
            const d = new Date(fechaISO);
            // Asegurarse de que la fecha es válida
            if (isNaN(d.getTime())) return "-";
            return d.toLocaleDateString('es-CL', {
                day: '2-digit', month: '2-digit', year: 'numeric'
            });
        } catch (e) { 
            return fechaISO; // Devuelve el string original si falla
        }
    };

    // Revisa si la fecha de devolución ya pasó
    const isVencido = (fechaEsperada) => {
        if (!fechaEsperada) return false;
        try {
            const hoy = new Date();
            hoy.setHours(0, 0, 0, 0); // Ignora la hora de hoy
            
            // Crea la fecha de devolución (puede ser 'YYYY-MM-DD')
            const [year, month, day] = fechaEsperada.split('T')[0].split('-').map(Number);
            const fechaDev = new Date(year, month - 1, day); // Mes es 0-indexado
            fechaDev.setHours(0, 0, 0, 0); // Ignora la hora
            
            return fechaDev < hoy; // Es vencido si la fecha de dev es anterior a hoy
        } catch(e) { 
            return false; 
        }
    };

    return (
        <div className="history-table-card">
            <div className="history-table-header" style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12 }}>
                <h3 style={{ margin:0 }}>Préstamos</h3>
                <button
                    className="btn btn-primary"
                    onClick={cargarPrestamos}
                    disabled={loading}
                >
                    {loading ? "Cargando..." : "Actualizar"}
                </button>
            </div>
            <p style={{ margin:'6px 0 12px', fontSize:13, color:'#555', lineHeight:1.4 }}>
                Registro de los préstamos de materiales a personas externas al colegio. Incluye fechas comprometidas de devolución y marca en rojo aquellos ya vencidos. 2.0
            </p>
            <div className="history-table-scroll">
                <table className="history-table">
                    <thead>
                        <tr>
                            <th>Material</th>
                            <th>Sala Origen</th>
                            <th>Prestado A</th>
                            <th>Contacto</th>
                            <th>Fecha Préstamo</th>
                            <th>Fecha Devolución</th>
                            <th>Bibliotecario/a</th>
                            <th style={{width: 120}}>Acción</th>
                        </tr>
                    </thead>

                    <tbody>
                        {loading && (
                            <tr><td colSpan="8" className="loading">Cargando...</td></tr>
                        )}
                        {!loading && prestamos.length === 0 && (
                            <tr><td colSpan="8" className="empty-history">No hay préstamos registrados.</td></tr>
                        )}
                        {!loading && prestamos.map(p => {
                            const estaDevuelto = !!p.fecha_devolucion_real;
                            const vencido = !estaDevuelto && isVencido(p.fecha_devolucion_esperada);

                            let rowStyle = {};
                            if (estaDevuelto) {
                                rowStyle = { 
                                    backgroundColor: '#f1f3f5', 
                                    color: '#6c757d'
                                };
                            } else if (vencido) {
                                rowStyle = { backgroundColor: '#fffbe6' };
                            }

                            return (
                                <tr key={p.id} className="history-row" style={rowStyle}>
                                    <td className="material-col">{p.nombre_especies || (p.sala_item_id ? `ID ${p.sala_item_id}` : '-')}</td>
                                    <td className="sala-col">{p.sala || '-'}</td>
                                    <td className="usuario-col">{p.prestatario_nombre}</td>
                                    <td>{p.prestatario_contacto || '-'}</td>
                                    <td className="fecha-col">{formatearFecha(p.fecha_prestamo)}</td>
                                    
                                    <td className="fecha-col" style={vencido ? {color: '#d32f2f', fontWeight: 'bold'} : {}}>
                                        {estaDevuelto ? (
                                            <div>
                                                
                                                <span style={{fontSize: '11px', fontWeight: 700, display:'block'}}>DEVUELTO EL:</span>
                                                {formatearFecha(p.fecha_devolucion_real)}
                                            </div>
                                        ) : (
                                            <>
                                                {formatearFecha(p.fecha_devolucion_esperada)}
                                                {vencido && <div style={{fontSize:'11px'}}>(Vencido)</div>}
                                            </>
                                        )}
                                    </td>

                                    <td>{p.nombre_bibliotecario || '-'}</td>
                                    
                                    <td style={{ textAlign: 'center' }}>
                                        {estaDevuelto ? (
                                    
                                            <div 
                                                style={{ 
                                                    backgroundColor: '#6c757d',
                                                    color: 'white',
                                                    padding: '10px 14px',
                                                    borderRadius: '8px',
                                                    fontSize: '14px',
                                                    fontWeight: 600,
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    cursor: 'default',
                                                    boxShadow: 'none',
                                                    minWidth: '100px'
                                                }}
                                            >
                                                Completado
                                            </div>
                                        ) : (
                                            /* BOTÓN "DEVOLVER" (Estilo botón verde) */
                                            <button 
                                                className="btn btn-primary" 
                                                style={{
                                                    background: '#28a745', 
                                                    border: 'none',
                                                    minWidth: '100px'
                                                }} 
                                                onClick={() => handleDevolver(p.id)}
                                            >
                                                Devolver
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}