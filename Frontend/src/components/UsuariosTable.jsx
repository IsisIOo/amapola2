import React, { useState, useMemo } from "react";
import { FiEye, FiEyeOff } from "react-icons/fi";
import "./UsuariosTable.css";
import "./asignaciones.css";
import EditUserModal from "./EditUserModal";
import ConfirmDeleteModal from "./ConfirmDeleteModal";
import { useApi } from "../hooks/useApi"; // Importar el hook

export default function UsuariosTable({ usuarios = [], onRefresh, onUserEdited }) {
  const [editUser, setEditUser] = useState(null);
  const [localRows, setLocalRows] = useState([]);
  const [visiblePasswords, setVisiblePasswords] = useState(() => new Set());
  const [filtro, setFiltro] = useState("");
  const [paginaActual, setPaginaActual] = useState(1);
  const materialesPorPagina = 15;

  const { usuarios: usuariosApi, historial: historialApi } = useApi();
  React.useEffect(() => {
    setLocalRows(Array.isArray(usuarios) ? usuarios : []);
  }, [usuarios]);

  const normalize = (str) => {
    if (!str) return "";
    return str
      .toString()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  };

  React.useEffect(() => {
    setPaginaActual(1);
  }, [filtro]);

  const rawSource = (localRows && localRows.length > 0) ? localRows : usuarios;

  const filteredSource = useMemo(() => {
    if (!filtro.trim()) return rawSource;
    const term = normalize(filtro);
    return rawSource.filter((u) => {
      return (
        normalize(u.nombre).includes(term) || 
        normalize(u.email).includes(term)
      );
    });
  }, [rawSource, filtro]);

  const sortedSource = [...filteredSource].sort((a, b) => {
    const nameA = (a?.nombre || a?.email || "").toString();
    const nameB = (b?.nombre || b?.email || "").toString();
    return nameA.localeCompare(nameB, "es", { sensitivity: "base" });
  });

  const indiceInicio = (paginaActual - 1) * materialesPorPagina;
  const indiceFin = indiceInicio + materialesPorPagina;
  const usuariosVisibles = sortedSource.slice(indiceInicio, indiceFin);

  const handleDelete = async (email) => {
    if (!email) return alert("Email inválido");
    setDeletingEmail(email);
  };

  const [deletingEmail, setDeletingEmail] = useState(null);

  const performDelete = async (email) => {
    if (!email) return;
    try {
      const data = await usuariosApi.eliminar(email);
      if (data.error || data.mensaje?.toLowerCase().includes("error")) {
        throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!data.mensaje || !data.usuario) {
        console.warn("Estructura inesperada:", data);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }
      try {
        window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'success', message: `Usuario ${email} eliminado` } }));
      } catch (err) {}

      try {
        const actor = JSON.parse(sessionStorage.getItem('user')) || {};
        await historialApi.registrar({
          accion: 'eliminar_usuario',
          usuario_id: actor.id || 0,
          usuario_nombre: actor.nombre || actor.email || 'Desconocido',
          sala: null,
          material_id: null,
          material_nombre: null,
          detalles: `Usuario eliminado: ${email}`
        });
        try { window.dispatchEvent(new Event('historial:changed')); } catch(_) {}
      } catch (err) {}

      onRefresh?.();
    } catch (err) {
      alert("Error de red eliminando usuario");
    } finally {
      setDeletingEmail(null);
    }
  };

  return (
    <>
      <div style={{ marginBottom: '16px' }}>
        <input
          type="text"
          placeholder="Buscar usuario por nombre o email..."
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          style={{
            width: '100%',
            maxWidth: '350px',
            padding: '8px 12px',
            border: '2px solid #e0e0e0',
            borderRadius: '8px',
            fontSize: '14px',
            backgroundColor: '#fafafa',
            outline: 'none',
            transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
          }}
          onFocus={(e) => {
            e.target.style.borderColor = '#1e88e5';
            e.target.style.boxShadow = '0 0 0 3px rgba(30,136,229,0.1)';
            e.target.style.backgroundColor = '#fff';
          }}
          onBlur={(e) => {
            e.target.style.borderColor = '#e0e0e0';
            e.target.style.boxShadow = 'none';
            e.target.style.backgroundColor = '#fafafa';
          }}
        />
      </div>

      <div className="usuarios-table-card">
        <div className="usuarios-table-scroll">
          <table className="usuarios-table">
            <thead>
              <tr>
                <th>Contraseña</th>
                <th>Email</th>
                <th>Nombre</th>
                <th>Perfil</th>
                <th className="acciones-col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {usuariosVisibles.map((u, i) => (
                <tr key={u.email ?? i}>
                  {/* CORRECCIÓN AQUÍ: Se eliminó el estilo flex del <td> y se movió a un <div> interno */}
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontFamily: 'monospace' }}>
                        {visiblePasswords.has(u.email)
                          ? (u.contrasena ?? '')
                          : (u.contrasena ? '•'.repeat(Math.max(4, String(u.contrasena).length)) : '')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = new Set(visiblePasswords);
                          if (next.has(u.email)) next.delete(u.email);
                          else next.add(u.email);
                          setVisiblePasswords(next);
                        }}
                        title={visiblePasswords.has(u.email) ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          padding: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#374151'
                        }}
                      >
                        {visiblePasswords.has(u.email) ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                      </button>
                    </div>
                  </td>
                  <td>{u.email}</td>
                  <td>{u.nombre}</td>
                  <td>{u.perfil}</td>
                  <td className="acciones-col">
                    <div className="acciones-inline">
                      <button
                        type="button"
                        className="btn-user-edit"
                        onClick={() => setEditUser(u)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="btn-user-del"
                        onClick={() => handleDelete(u.email)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {sortedSource.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty">
                    {filtro ? "No se encontraron usuarios" : "Sin usuarios"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        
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
            Página {paginaActual} de {Math.max(1, Math.ceil((sortedSource.length || 0) / materialesPorPagina))}
          </span>

          <button
            className="btn"
            disabled={indiceFin >= (sortedSource.length)}
            onClick={() => setPaginaActual(p => p + 1)}
            style={{
              background: indiceFin >= (sortedSource.length) ? '#f5c2c7' : '#dc3545',
              color: indiceFin >= (sortedSource.length) ? '#842029' : '#fff',
              borderRadius: '20px',
              padding: '6px 12px',
              border: 'none',
              cursor: indiceFin >= (sortedSource.length) ? 'not-allowed' : 'pointer',
              opacity: indiceFin >= (sortedSource.length) ? 0.6 : 1
            }}
          >
            Siguiente →
          </button>
        </div>
      </div>

      {deletingEmail && (
        <ConfirmDeleteModal
          email={deletingEmail}
          onCancel={() => setDeletingEmail(null)}
          onConfirm={() => performDelete(deletingEmail)}
        />
      )}

      {editUser && (
        <EditUserModal
          user={editUser}
          onClose={() => setEditUser(null)}
          onSaved={async (userEditado) => {
             try {
                const datosActualizacion = {
                  nombre: userEditado.nombre,
                  perfil: userEditado.perfil,
                  // Solo incluye la contraseña si el usuario la cambió
                  ...(userEditado.contrasena && userEditado.contrasena.trim() !== '' && {
                    contrasena: userEditado.contrasena
                  }),
                  // Incluye otros campos que necesites
                  email: userEditado.email  // Por si acaso, aunque el email ya está en la URL
                };
                
                // Llama a la API con TODOS los datos
                const data = await usuariosApi.editar(userEditado.email, datosActualizacion);
                if (data.error || data.mensaje?.toLowerCase().includes("error")) {
                  throw new Error(data.error || data.mensaje || "No se pudo registrar el préstamo");
                }
                
                // También puedes verificar que tenga la estructura esperada
                if (!data.mensaje || !data.usuario) {
                  console.warn("Estructura inesperada:", data);
                  // No lances error si la operación fue exitosa aunque la estructura sea diferente
                }

                setEditUser(null);
                onRefresh?.();
                onUserEdited?.(userEditado);
                try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'success', message: `Usuario ${userEditado.email} actualizado` } })); } catch(_) {}
             } catch (e) {
                alert(e.message || "Error al actualizar");
             }
          }}
        />
      )}
    </>
  );
}