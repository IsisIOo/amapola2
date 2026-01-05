import React, { useEffect, useRef, useState } from "react";
import { FiUser, FiSettings, FiLogOut, FiChevronDown } from "react-icons/fi";
import "./Topbar.css";
import { useApi } from "../hooks/useApi";

export default function Topbar({ user, onAction }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const { usuarios: usuariosApi } = useApi();

  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [formData, setFormData] = useState({
    contrasena_actual: "",
    nueva_contrasena: "",
    confirmar_contrasena: ""
  });

  const name = user?.nombre || user?.name || "Invitado";
  const perfil = user?.perfil || "";
  const initials = (name || "?")
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // Cerrar al hacer click fuera
  useEffect(() => {
    const onDocClick = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        btnRef.current &&
        !btnRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handle = (action) => {
    setOpen(false); // cierra el menú

    if (action === "edit-profile") {
      setShowModal(true);
      // Resetear estado del modal
      setFormData({
        contrasena_actual: "",
        nueva_contrasena: "",
        confirmar_contrasena: ""
      });
      setError("");
      setSuccess("");
      return;
    }

    onAction?.(action); // otras acciones (por ejemplo logout)
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    // Limpiar errores al editar
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      // Validaciones básicas del cliente
      if (!formData.contrasena_actual || 
          !formData.nueva_contrasena || 
          !formData.confirmar_contrasena) {
        throw new Error("Todos los campos son obligatorios");
      }

      if (formData.nueva_contrasena !== formData.confirmar_contrasena) {
        throw new Error("Las contraseñas nuevas no coinciden");
      }

      if (formData.nueva_contrasena.length < 6) {
        throw new Error("La contraseña debe tener al menos 6 caracteres");
      }

      if (formData.contrasena_actual === formData.nueva_contrasena) {
        throw new Error("La nueva contraseña debe ser diferente a la actual");
      }

      // Llamar a la API
      const response = await usuariosApi.editarContrasena(formData);
      
      if (response.success) {
        setSuccess(response.mensaje || "Contraseña cambiada exitosamente");
        
        // Cerrar modal después de 2 segundos
        setTimeout(() => {
          setShowModal(false);
          setFormData({
            contrasena_actual: "",
            nueva_contrasena: "",
            confirmar_contrasena: ""
          });
        }, 2000);
      } else {
        setError(response.error || "Error al cambiar la contraseña");
      }
    } catch (err) {
      setError(err.message || "Error al procesar la solicitud");
    } finally {
      setLoading(false);
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setFormData({
      contrasena_actual: "",
      nueva_contrasena: "",
      confirmar_contrasena: ""
    });
    setError("");
    setSuccess("");
  };

  return (
    <header className="topbar">
      <h1 className="topbar-title"> Inventario Colegio Amapolas</h1>

      <div className="topbar-right">
        <button
          ref={btnRef}
          className="profile-btn"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open ? "true" : "false"}
          title="Perfil"
        >
          <div className="avatar">{initials}</div>
          <div className="profile-meta">
            <div className="profile-name">{name}</div>
            {perfil ? <div className="profile-role">{perfil}</div> : null}
          </div>
          <FiChevronDown className={`chev ${open ? "up" : ""}`} />
        </button>
      </div>

      {/* menú del perfil */}
      {open && (
        <div ref={menuRef} className="profile-menu" role="menu">
          <button className="menu-item" onClick={() => handle("edit-profile")}>
            <FiUser /> Cambiar contraseña
          </button>
          <div className="menu-sep" />
          <button className="menu-item danger" onClick={() => handle("logout")}>
            <FiLogOut /> Cerrar sesión
          </button>
        </div>
      )}

      {showModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0,0,0,0.5)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: "white",
              borderRadius: "12px",
              padding: "24px",
              width: "350px",
              boxShadow: "0 5px 25px rgba(0,0,0,0.2)",
            }}
          >
            <h2 style={{ fontSize: "20px", fontWeight: "600", marginBottom: "16px" }}>
              Cambiar contraseña
            </h2>

            {/* Mostrar error */}
            {error && (
              <div style={{
                backgroundColor: "#fee2e2",
                color: "#991b1b",
                padding: "10px",
                borderRadius: "6px",
                marginBottom: "16px",
                fontSize: "14px"
              }}>
                {error}
              </div>
            )}

            {/* Mostrar éxito */}
            {success && (
              <div style={{
                backgroundColor: "#d1fae5",
                color: "#065f46",
                padding: "10px",
                borderRadius: "6px",
                marginBottom: "16px",
                fontSize: "14px"
              }}>
                {success}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <label style={{ display: "block", marginBottom: "8px", fontSize: "14px" }}>
                Contraseña actual:
              </label>
              <input
                type="password"
                name="contrasena_actual"
                value={formData.contrasena_actual}
                onChange={handleChange}
                placeholder="Ingrese su contraseña actual"
                required
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "8px",
                  borderRadius: "6px",
                  border: error ? "1px solid #ef4444" : "1px solid #ccc",
                  marginBottom: "16px",
                  boxSizing: "border-box",
                }}
              />

              <label style={{ display: "block", marginBottom: "8px", fontSize: "14px" }}>
                Nueva contraseña:
              </label>
              <input
                type="password"
                name="nueva_contrasena"
                value={formData.nueva_contrasena}
                onChange={handleChange}
                placeholder="Escriba la nueva contraseña"
                required
                disabled={loading}
                minLength={6}
                style={{
                  width: "100%",
                  padding: "8px",
                  borderRadius: "6px",
                  border: "1px solid #ccc",
                  marginBottom: "8px",
                  boxSizing: "border-box",
                }}
              />
              <div style={{ fontSize: "12px", color: "#666", marginBottom: "16px" }}>
                Mínimo 6 caracteres
              </div>

              <label style={{ display: "block", marginBottom: "8px", fontSize: "14px" }}>
                Confirmar nueva contraseña:
              </label>
              <input
                type="password"
                name="confirmar_contrasena"
                value={formData.confirmar_contrasena}
                onChange={handleChange}
                placeholder="Confirme la nueva contraseña"
                required
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "8px",
                  borderRadius: "6px",
                  border: "1px solid #ccc",
                  marginBottom: "24px",
                  boxSizing: "border-box",
                }}
              />

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={loading}
                  style={{
                    backgroundColor: "#e0e0e0",
                    padding: "8px 16px",
                    borderRadius: "6px",
                    border: "none",
                    cursor: loading ? "not-allowed" : "pointer",
                    opacity: loading ? 0.6 : 1,
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    backgroundColor: "#2563eb",
                    color: "white",
                    padding: "8px 16px",
                    borderRadius: "6px",
                    border: "none",
                    cursor: loading ? "not-allowed" : "pointer",
                    opacity: loading ? 0.6 : 1,
                  }}
                >
                  {loading ? "Cambiando..." : "Guardar cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}