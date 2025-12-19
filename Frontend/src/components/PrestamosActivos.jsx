import React, { useState, useEffect } from "react";
import "./HistoryTable.css"; // Reutiliza los estilos

export default function PrestamosActivos() {
    const [prestamos, setPrestamos] = useState([]);
    const [loading, setLoading] = useState(true);

    const cargarPrestamos = async () => {
        setLoading(true);
        try {
            const res = await fetch("http://127.0.0.1:5000/api/prestamos/activos");
            if (!res.ok) throw new Error("No se pudieron cargar los préstamos");
            const data = await res.json();
            setPrestamos(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
            alert(err.message);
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
            const res = await fetch(`http://127.0.0.1:5000/api/prestamos/${prestamoId}/devolver`, {
                method: "POST"
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "No se pudo marcar como devuelto");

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
                Registro de los préstamos de materiales a personas externas al colegio. Incluye fechas comprometidas de devolución y marca en rojo aquellos ya vencidos.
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
                            <tr><td colSpan="8" className="empty-history">No hay préstamos activos.</td></tr>
                        )}
                        {!loading && prestamos.map(p => {
                            const vencido = isVencido(p.fecha_devolucion_esperada);
                            return (
                                <tr key={p.id} className="history-row" style={vencido ? {backgroundColor: '#fffbe6'} : {}}>
                                    <td className="material-col">{p.nombre_especies || (p.sala_item_id ? `ID ${p.sala_item_id}` : '-')}</td>
                                    <td className="sala-col">{p.sala || '-'}</td>
                                    <td className="usuario-col">{p.prestatario_nombre}</td>
                                    <td>{p.prestatario_contacto || '-'}</td>
                                    <td className="fecha-col">{formatearFecha(p.fecha_prestamo)}</td>
                                    <td className="fecha-col" style={vencido ? {color: 'red', fontWeight: 'bold'} : {}}>
                                        {formatearFecha(p.fecha_devolucion_esperada)}
                                        {vencido && " (Vencido)"}
                                    </td>
                                    <td>{p.nombre_bibliotecario || '-'}</td>
                                    <td>
                                        <button 
                                            className="btn btn-primary" 
                                            style={{background: '#28a745'}} // Color verde
                                            onClick={() => handleDevolver(p.id)}
                                        >
                                            Devolver
                                        </button>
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