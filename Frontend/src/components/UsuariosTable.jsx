import React, { useState } from "react";
import { FiEye, FiEyeOff } from "react-icons/fi";
import "./UsuariosTable.css";
import EditUserModal from "./EditUserModal";

export default function UsuariosTable({ usuarios = [], onRefresh, onUserEdited }) {
  const [editUser, setEditUser] = useState(null);   // objeto usuario para editar
  const [localRows, setLocalRows] = useState([]);
  const [visiblePasswords, setVisiblePasswords] = useState(() => new Set());
  const [paginaActual, setPaginaActual] = useState(1);
  const materialesPorPagina = 15;

  // Sincronizar localRows con la prop 'usuarios' y resetear la página cuando cambian
  React.useEffect(() => {
    setLocalRows(Array.isArray(usuarios) ? usuarios : []);
    setPaginaActual(1);
  }, [usuarios]);

  const indiceInicio = (paginaActual - 1) * materialesPorPagina;
  const indiceFin = indiceInicio + materialesPorPagina;
  const rawSource = (localRows && localRows.length > 0) ? localRows : usuarios;
  const sortedSource = Array.isArray(rawSource)
    ? [...rawSource].sort((a, b) => {
        const nameA = (a?.nombre || a?.email || "").toString();
        const nameB = (b?.nombre || b?.email || "").toString();
        return nameA.localeCompare(nameB, "es", { sensitivity: "base" });
      })
    : [];
  const usuariosVisibles = sortedSource.slice(indiceInicio, indiceFin);

  const buildUrlForEmail = (email) =>
    `http://127.0.0.1:5000/usuarios/${encodeURIComponent((email ?? "").trim())}`;

  const tryWithEmailVariants = async (method, email, options = {}) => {
    const e1 = (email ?? "").trim();
    let res = await fetch(buildUrlForEmail(e1), { method, ...options });
    if (res.ok) return res;
    if (res.status === 404) {
      const e2 = e1.toLowerCase();
      if (e2 !== e1) {
        const res2 = await fetch(buildUrlForEmail(e2), { method, ...options });
        if (res2.ok) return res2;
        return res2;
      }
    }
    return res;
  };

  const handleDelete = async (email) => {
    if (!email) return alert("Email inválido");
    if (!confirm("¿Eliminar este usuario?")) return;
    try {
      const res = await tryWithEmailVariants("DELETE", email);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return alert(data?.error || "No se pudo eliminar");
      onRefresh?.();
    } catch {
      alert("Error de red eliminando usuario");
    }
  };

  return (
    <>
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
                  <td style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
                      aria-label={visiblePasswords.has(u.email) ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      title={visiblePasswords.has(u.email) ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#374151' /* gris profesional */
                      }}
                    >
                      {visiblePasswords.has(u.email) ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                    </button>
                  </td>
                  <td>{u.email}</td>
                  <td>{u.nombre}</td>
                  <td>{u.perfil}</td>
                  <td className="acciones-col">
                    <div className="acciones-inline">
                      <button
                        type="button"
                        className="link-edit"
                        onClick={() => setEditUser(u)}
                      >
                        Editar
                      </button>
                      <span className="sep">|</span>
                      <button
                        type="button"
                        className="link-del"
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
                  <td colSpan={5} className="empty">Sin usuarios</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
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
            Página {paginaActual} de {Math.max(1, Math.ceil((sortedSource.length || 0) / materialesPorPagina))}
          </span>

          <button
            className="btn btn-ghost"
            disabled={indiceFin >= (sortedSource.length)}
            onClick={() => setPaginaActual(p => p + 1)}
          >
            Siguiente →
          </button>
        </div>
      </div>

      {/* Modal de edición */}
      {editUser && (
      <EditUserModal
        user={editUser}
        onClose={() => setEditUser(null)}
        // 👇 HEMOS MODIFICADO ESTA FUNCIÓN onSaved
        onSaved={async (userEditado) => {
          try {
            // 1. Construimos la URL (igual que en tu función handleDelete)
            const url = `http://127.0.0.1:5000/usuarios/${encodeURIComponent(userEditado.email)}`;

            // 2. Enviamos la petición PUT al backend
            const res = await fetch(url, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(userEditado), // Enviamos el formulario editado
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw new Error(data.error || "No se pudo actualizar el usuario");
            }

            // 3. Si todo sale bien, cerramos el modal y refrescamos
            setEditUser(null);
            onRefresh?.(); // Esto recarga la tabla
            onUserEdited?.(userEditado); // Esto actualiza el estado global (si es necesario)

          } catch (e) {
            alert(e.message || "Error al actualizar");
            // Nota: El modal se quedará abierto si hay un error
          }
        }}
      />
    )}
    </>
  );
}