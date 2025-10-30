import React, { useEffect, useRef, useState } from "react";
import { FiUser, FiSettings, FiLogOut, FiChevronDown } from "react-icons/fi";
import "./Topbar.css";

export default function Topbar({ user, onAction }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const [showModal, setShowModal] = useState(false);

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
    setShowModal(true); // 🔹 abre el modal
    return; // no sigas llamando a onAction
  }

  onAction?.(action); // otras acciones (por ejemplo logout)
  };

  return (
    <header className="topbar">
      {/* Solo el título centrado */}
      <h1 className="topbar-title"> Inventario Colegio Amapolas</h1>

      {/* Usuario a la derecha */}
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
      <FiUser /> Editar contraseña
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
      inset: 0, // cubre toda la pantalla
      backgroundColor: "rgba(0,0,0,0.5)", // fondo semitransparente
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 1000, // se asegura de ir sobre todo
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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          alert("Contraseña cambiada ✅");
          setShowModal(false);
        }}
      >
        <label style={{ display: "block", marginBottom: "8px", fontSize: "14px" }}>
          Contraseña actual:
        </label>
        <input
          type="password"
          placeholder="Ingrese su contraseña actual"
          required
          style={{
            width: "100%",
            padding: "8px",
            borderRadius: "6px",
            border: "1px solid #ccc",
            marginBottom: "16px",
          }}
        />
        <label style={{ display: "block", marginBottom: "8px", fontSize: "14px" }}>
          Nueva contraseña:
        </label>
        <input
          type="password"
          placeholder="Escriba la nueva contraseña"
          required
          style={{
            width: "100%",
            padding: "8px",
            borderRadius: "6px",
            border: "1px solid #ccc",
            marginBottom: "16px",
          }}
        />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <button
            type="button"
            onClick={() => setShowModal(false)}
            style={{
              backgroundColor: "#e0e0e0",
              padding: "6px 12px",
              borderRadius: "6px",
              border: "none",
              cursor: "pointer",
            }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            style={{
              backgroundColor: "#2563eb",
              color: "white",
              padding: "6px 12px",
              borderRadius: "6px",
              border: "none",
              cursor: "pointer",
            }}
          >
            Guardar
          </button>
        </div>
      </form>
    </div>
  </div>
)}


  </header>
  );
}