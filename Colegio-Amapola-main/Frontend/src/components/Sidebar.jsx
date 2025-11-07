import React from "react";
import { FaBars, FaTimes } from "react-icons/fa";

export default function Sidebar({ salas = [], onChangeVista, onSelectSala, isOpen, onToggle, selectedSala }) {
  // Eliminar nombres duplicados de salas
  const salasUnicas = Array.from(new Set(salas.map((s) => s.sala)));
  const user = JSON.parse(sessionStorage.getItem("user"));
  
  
  return (
    <>
      {/* Botón flotante para abrir/cerrar - ÚNICO que controla el estado del sidebar */}
      <button
        className="sidebar-toggle-btn"
        onClick={onToggle}
        aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
        style={{
          position: "fixed",
          top: "10px",
          left: "20px",
          background: "#cc316a",
          color: "white",
          border: "none",
          borderRadius: "50%",
          width: "40px",
          height: "40px",
          cursor: "pointer",
          zIndex: 1000,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {isOpen ? <FaTimes /> : <FaBars />}
      </button>

      {/* Sidebar superpuesto con animación */}
      <div
        className={`sidebar-overlay${isOpen ? " open" : ""}`}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "220px",
          height: "100%",
          background: "#cc316a",
          color: "white",
          padding: "60px 10px 20px 10px",
          transition: "transform 0.3s ease",
          transform: isOpen ? "translateX(0)" : "translateX(-100%)",
          zIndex: 999,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Contenedor scrollable para el contenido */}
        <div className="sidebar-scroll" style={{
          flex: 1,
          overflowY: "auto",
          paddingRight: "5px",
        }}>
          <ul style={{ 
            listStyle: "none", 
            padding: 0, 
            marginTop: 0,
            marginBottom: "20px"
          }}>
            <h4 style={{ 
                  padding: "10px", 
                  margin: "0 0 10px 0",
                  fontSize: "14px",
                  opacity: 0.9
                }}>
                  General
            </h4>
            {/* Enlace a Información General visible para todos */}
            <li
              style={{
                padding: "12px 10px",
                cursor: "pointer",
                whiteSpace: "nowrap",
                overflow: "hidden",
                borderRadius: "4px",
                transition: "background-color 0.2s",
              }}
              onMouseOver={(e) => e.target.style.backgroundColor = "rgba(255,255,255,0.1)"}
              onMouseOut={(e) => e.target.style.backgroundColor = "transparent"}
              onClick={() => { onChangeVista("info-general"); }}
            >
              Información General
            </li>
            {user?.perfil === "dirección" && (
              <li
                style={{
                  padding: "12px 10px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  borderRadius: "4px",
                  transition: "background-color 0.2s",
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = "rgba(255,255,255,0.1)"}
                onMouseOut={(e) => e.target.style.backgroundColor = "transparent"}
                onClick={() => {
                  onChangeVista("usuarios");
                  // REMOVED: onToggle() - No cerrar el sidebar al cambiar vista
                }}
              >
                Usuarios
              </li>
            )}
            {user?.perfil === "dirección" && (
              <li
                style={{
                  padding: "12px 10px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  borderRadius: "4px",
                  transition: "background-color 0.2s",
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = "rgba(255,255,255,0.1)"}
                onMouseOut={(e) => e.target.style.backgroundColor = "transparent"}
                onClick={() => {
                  onChangeVista("materiales");
                  // REMOVED: onToggle() - No cerrar el sidebar al cambiar vista
                }}
              >
                Materiales
              </li>
            )}
            {user?.perfil === "dirección" && (
              <li
                style={{
                  padding: "12px 10px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  borderRadius: "4px",
                  transition: "background-color 0.2s",
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = "rgba(255,255,255,0.1)"}
                onMouseOut={(e) => e.target.style.backgroundColor = "transparent"}
                onClick={() => {
                  onChangeVista("salas");
                  // REMOVED: onToggle() - No cerrar el sidebar al cambiar vista
                }}
              >
                Todas las Salas
              </li>
            )}
            {user?.perfil === "dirección" && (
              <li
                style={{
                  padding: "12px 10px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  borderRadius: "4px",
                  transition: "background-color 0.2s",
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = "rgba(255,255,255,0.1)"}
                onMouseOut={(e) => e.target.style.backgroundColor = "transparent"}
                onClick={() => {
                  onChangeVista("historial");
                  // REMOVED: onToggle() - No cerrar el sidebar al cambiar vista
                }}
              >
                Historial
              </li>
            )}
            {user?.perfil === "dirección" && (
              <li
                style={{
                  padding: "12px 10px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  borderRadius: "4px",
                  transition: "background-color 0.2s",
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = "rgba(255,255,255,0.1)"}
                onMouseOut={(e) => e.target.style.backgroundColor = "transparent"}
                onClick={() => {
                  onChangeVista("asignaciones");
                }}
              >
                Asignaciones
              </li>
            )}
            
            {/* Listado dinámico de salas */}
            {salasUnicas.length > 0 && (
              <>
                <hr style={{ 
                  border: "0.5px solid rgba(255,255,255,0.3)", 
                  margin: "15px 0" 
                }} />
                <h4 style={{ 
                  padding: "10px", 
                  margin: "0 0 10px 0",
                  fontSize: "14px",
                  opacity: 0.9
                }}>
                  Salas
                </h4>
                {salasUnicas.map((nombre) => {
                  const isActive = selectedSala && String(nombre).trim().toLowerCase() === String(selectedSala).trim().toLowerCase();
                  return (
                    <li
                      key={nombre}
                      style={{
                        padding: "10px 10px 10px 15px",
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        borderRadius: "4px",
                        transition: "background-color 0.2s",
                        fontSize: "14px",
                        background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                        fontWeight: isActive ? 700 : 500,
                      }}
                      onMouseOver={(e) => !isActive && (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)")}
                      onMouseOut={(e) => !isActive && (e.currentTarget.style.backgroundColor = "transparent")}
                      onClick={() => {
                        const salaObj = salas.find((s) => s.sala === nombre);
                        // Pasar el objeto original (sin codificar). El componente padre decide cómo solicitar el inventario.
                        onSelectSala(salaObj);
                      }}
                      title={nombre}
                    >
                      {nombre}
                    </li>
                  );
                })}

                
              </>
            )}
          </ul>
        </div>

        {/* Footer fijo en la parte inferior */}
        <div style={{
          padding: "10px",
          borderTop: "1px solid rgba(255,255,255,0.2)",
          fontSize: "12px",
          opacity: 0.7,
          textAlign: "center"
        }}>
          Colegio Amapolas
        </div>
      </div>
    </>
  );
}