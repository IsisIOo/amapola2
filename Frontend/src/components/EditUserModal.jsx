import React, { useState } from "react";
import { FiEye, FiEyeOff } from "react-icons/fi";
import { useApi } from "../hooks/useApi"; // Importar el hook

export default function EditUserModal({ user, onClose, onSaved }) {
  const [showPassword, setShowPassword] = useState(false);
  // Roles permitidos (desplegable) - evita que el usuario escriba cualquier cosa
  const allowedRoles = ["profesor", "biblioteca", "dirección"];
  const [form, setForm] = useState(() => {
    const base = { ...user };
    // si el perfil existente no está en la lista, inicializar vacío para forzar selección
    if (!allowedRoles.includes(base?.perfil)) base.perfil = "";
    return base;
  });
  const esNuevo = !user?.email;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { usuarios: usuariosApi } = useApi();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const handleSave = async () => {
    setLoading(true);
    setError("");
    // Validación básica
    if (!form.email || !form.nombre || !form.perfil || !form.contrasena) {
      setError("Todos los campos son obligatorios");
      setLoading(false);
      return;
    }
    try {
      // Si el componente padre nos pasó onSaved, delegamos la persistencia al padre
      // Esto evita doble POST cuando el padre ya realiza la petición (como en Usuarios.jsx)
      if (typeof onSaved === "function") {
        // Permitir que el padre devuelva una promesa y esperar su resolución
        await onSaved(form);
        onClose();
      } else {
        // Comportamiento por defecto: el modal realiza la petición al backend
        let res;
        if (esNuevo) {
          res = await usuariosApi.crear(form);
        } else {
          res = await usuariosApi.editar(form.email, form);
        } 
      }
      if (res.error || res.mensaje?.toLowerCase().includes("error")) {
        throw new Error(res.error || res.mensaje || "No se pudo registrar el préstamo");
      }
        
      // También puedes verificar que tenga la estructura esperada
      if (!res.mensaje || !res.usuario) {
        console.warn("Estructura inesperada:", res);
        // No lances error si la operación fue exitosa aunque la estructura sea diferente
      }
        onSaved?.(form);
        onClose();
    } catch (e) {
      setError(e.message || (esNuevo ? "Error al crear usuario" : "Error al guardar"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="backdrop">
      <div className="modal" style={{ minWidth: 400 }}>
        <h2 className="modal-title">{esNuevo ? "Crear usuario" : "Editar usuario"}</h2>
        <div className="form-grid">
          <div className="field">
            <label>Email</label>
            <input name="email" value={form.email} onChange={handleChange} disabled={!esNuevo} />
          </div>
          <div className="field">
            <label>Nombre</label>
            <input name="nombre" value={form.nombre} onChange={handleChange} />
          </div>
          <div className="field">
            <label>Perfil</label>
            <select name="perfil" value={form.perfil} onChange={handleChange}>
              <option value="">-- seleccionar --</option>
              {allowedRoles.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ position: "relative" }}>
            <label>Contraseña</label>
            <input
              name="contrasena"
              value={form.contrasena}
              onChange={handleChange}
              type={showPassword ? "text" : "password"}
              style={{ paddingRight: 32 }}
            />
            <button
              type="button"
              tabIndex={-1}
              style={{
                position: "absolute",   
                right: 6,
                top: 41,
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 0,
                fontSize: 18,
                color: "#888"
              }}
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            >
              {showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
            </button>
          </div>
        </div>
        {error && <p className="error-text">{error}</p>}
        <div className="form-actions">
          <button className="btn" onClick={onClose} disabled={loading}>Cancelar</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={loading}>{esNuevo ? "Crear" : "Guardar"}</button>
        </div>
      </div>
    </div>
  );
}
