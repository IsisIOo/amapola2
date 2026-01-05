import React, { useEffect, useState } from "react";
import { FaBars, FaTimes } from "react-icons/fa";
import { useApi } from "../hooks/useApi"; // Importar el hook

export default function Sidebar({ salas = [], onChangeVista, onSelectSala, isOpen, onToggle, selectedSala, selectedVista }) {
  // Eliminar nombres duplicados de salas
  const salasUnicas = Array.from(new Set((salas || []).map((s) => (s && (s.sala || s.SALA)) || '').filter(Boolean)));
  // Orden natural: números en orden lógico (1,2,3,10,11...)
  const salasUnicasOrdenadas = [...salasUnicas].sort((a, b) => String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' }));
  // Leer `user` una vez al montar para evitar que su referencia cambie cada render
  const [user] = useState(() => {
    try {
      return typeof window !== 'undefined' ? JSON.parse(sessionStorage.getItem("user") || 'null') : null;
    } catch (e) {
      return null;
    }
  });

  const { encargados: encargadosApi } = useApi();
  // Determinar si hay una sala seleccionada activa.
  const activeSalaName = (selectedVista === 'sala' && selectedSala) ? String(selectedSala).trim().toLowerCase() : null;

  const [assignedNames, setAssignedNames] = useState([]);

  // Cargar asignaciones para el usuario (solo para perfiles profesor/biblioteca)
  useEffect(() => {
    let cancelled = false;
    if (!user || !(user.perfil === 'profesor' || user.perfil === 'biblioteca')) {
      setAssignedNames([]);
      return;
    }

    const load = async () => {
      try {
        const data = await encargadosApi.obtener();
        if (!Array.isArray(data)) throw new Error('no encargado');
        if (cancelled) return;
        if (!Array.isArray(data)) return setAssignedNames([]);
        const names = data
          .filter(e => e && (e.encargado_id != null) && Number(e.encargado_id) === Number(user.id))
          .map(e => String(e.nombre || '').trim())
          .filter(n => n);
        setAssignedNames(Array.from(new Set(names)));
      } catch (e) {
        if (!cancelled) setAssignedNames([]);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [user, salas]);

  // Preparar listas para render
  const assignedSet = new Set(assignedNames.map(n => String(n).trim().toLowerCase()));
  const assignedObjs = assignedNames.map(nombre => {
    const keyNorm = String(nombre || '').trim().toLowerCase();
    const salaObj = (salas || []).find(s => String((s.sala || s.SALA || '')).trim().toLowerCase() === keyNorm);
    return salaObj || { sala: String(nombre || '').trim() };
  });
  const salasNoAsignadas = salasUnicasOrdenadas.filter(n => !assignedSet.has(String(n).trim().toLowerCase()));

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

            {/* Enlace a Información General: ocultarlo para perfiles profesor/biblioteca */}
            {!(user && (user.perfil === 'profesor' || user.perfil === 'biblioteca')) && (() => {
              const isActive = !activeSalaName && selectedVista === 'info-general';
              return (
                <li
                  style={{
                    padding: "12px 10px",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    borderRadius: "4px",
                    transition: "background-color 0.2s",
                    background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                    fontWeight: isActive ? 700 : 500
                  }}
                  onMouseOver={(e) => !isActive && (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)")}
                  onMouseOut={(e) => !isActive && (e.currentTarget.style.backgroundColor = "transparent")}
                  onClick={() => { onChangeVista("info-general"); }}
                >
                  Información General
                </li>
              );
            })()}

            {user?.perfil === "dirección" && (
              (() => {
                const isActive = !activeSalaName && selectedVista === 'usuarios';
                return (
                  <li
                    style={{
                      padding: "12px 10px",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      borderRadius: "4px",
                      transition: "background-color 0.2s",
                      background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                      fontWeight: isActive ? 700 : 500
                    }}
                    onMouseOver={(e) => !isActive && (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)")}
                    onMouseOut={(e) => !isActive && (e.currentTarget.style.backgroundColor = "transparent")}
                    onClick={() => { onChangeVista("usuarios"); }}
                  >
                    Usuarios Ingresados
                  </li>
                );
              })()
            )}

            {user?.perfil === "dirección" && (
              (() => {
                const isActive = !activeSalaName && selectedVista === 'materiales';
                return (
                  <li
                    style={{
                      padding: "12px 10px",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      borderRadius: "4px",
                      transition: "background-color 0.2s",
                      background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                      fontWeight: isActive ? 700 : 500
                    }}
                    onMouseOver={(e) => !isActive && (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)")}
                    onMouseOut={(e) => !isActive && (e.currentTarget.style.backgroundColor = "transparent")}
                    onClick={() => { onChangeVista("materiales"); }}
                  >
                    Listado de materiales
                  </li>
                );
              })()
            )}

            {(user?.perfil === "dirección" || user?.perfil === "biblioteca") && (
              (() => {
                const isActive = !activeSalaName && selectedVista === 'prestamos';
                return (
                  <li
                    style={{
                      padding: "12px 10px",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      borderRadius: "4px",
                      transition: "background-color 0.2s",
                      background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                      fontWeight: isActive ? 700 : 500
                    }}
                    onMouseOver={(e) => !isActive && (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)")}
                    onMouseOut={(e) => !isActive && (e.currentTarget.style.backgroundColor = "transparent")}
                    onClick={() => { onChangeVista("prestamos"); }}
                  >
                    Préstamos - Biblioteca
                  </li>
                );
              })()
            )}

            {/*{(user && (user.perfil === "dirección" || user.perfil === "profesor" || user.perfil === "biblioteca")) && (
              (() => {
                const isActive = !activeSalaName && selectedVista === 'salas';
                return (
                  <li
                    style={{
                      padding: "12px 10px",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      borderRadius: "4px",
                      transition: "background-color 0.2s",
                      background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                      fontWeight: isActive ? 700 : 500
                    }}
                    onMouseOver={(e) => !isActive && (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)")}
                    onMouseOut={(e) => !isActive && (e.currentTarget.style.backgroundColor = "transparent")}
                    onClick={() => { onChangeVista("salas"); }}
                  >
                    BORRAR
                  </li>
                );
              })()
            )}*/}

              {(user && (user.perfil === "dirección" || user.perfil === "profesor" || user.perfil === "biblioteca")) && (
                (() => {
                  const isActive = !activeSalaName && selectedVista === 'inventario_salas';
                  return (
                    <li
                      style={{
                        padding: "12px 10px",
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        borderRadius: "4px",
                        transition: "background-color 0.2s",
                        background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                        fontWeight: isActive ? 700 : 500
                      }}
                      onMouseOver={(e) => !isActive && (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)")}
                      onMouseOut={(e) => !isActive && (e.currentTarget.style.backgroundColor = "transparent")}
                      onClick={() => { onChangeVista("inventario_salas"); }}
                    >
                      Inventario de salas
                    </li>
                  );
                })()
              )}

            {user?.perfil === "dirección" && (
              (() => {
                const isActive = !activeSalaName && selectedVista === 'historial';
                return (
                  <li
                    style={{
                      padding: "12px 10px",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      borderRadius: "4px",
                      transition: "background-color 0.2s",
                      background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                      fontWeight: isActive ? 700 : 500
                    }}
                    onMouseOver={(e) => !isActive && (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)")}
                    onMouseOut={(e) => !isActive && (e.currentTarget.style.backgroundColor = "transparent")}
                    onClick={() => { onChangeVista("historial"); }}
                  >
                    Historial de acciones
                  </li>
                );
              })()
            )}

            {user?.perfil === "dirección" && (
              (() => {
                const isActive = !activeSalaName && selectedVista === 'asignaciones';
                return (
                  <li
                    style={{
                      padding: "12px 10px",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      borderRadius: "4px",
                      transition: "background-color 0.2s",
                      background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                      fontWeight: isActive ? 700 : 500
                    }}
                    onMouseOver={(e) => !isActive && (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)")}
                    onMouseOut={(e) => !isActive && (e.currentTarget.style.backgroundColor = "transparent")}
                    onClick={() => { onChangeVista("asignaciones"); }}
                  >
                    Asignación de Salas
                  </li>
                );
              })()
            )}

            {/* Salas asignadas (solo para profesor/biblioteca) */}
            {(user?.perfil === 'profesor' || user?.perfil === 'biblioteca') && assignedObjs.length > 0 && (
              <>
                <hr style={{ border: "0.5px solid rgba(255,255,255,0.15)", margin: "12px 0" }} />
                <h4 style={{ padding: "8px 10px", margin: "0 0 8px 0", fontSize: "13px", opacity: 0.9 }}>Salas asignadas</h4>
                {assignedObjs.map((s) => {
                  const nombre = String(s?.sala || s?.SALA || '').trim();
                  if (!nombre) return null;
                  const isActive = activeSalaName ? (String(nombre).trim().toLowerCase() === activeSalaName) : false;
                  return (
                    <li
                      key={`asig-${nombre}`}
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
                      onClick={() => onSelectSala(s)}
                      title={nombre}
                    >
                      {nombre}
                    </li>
                  );
                })}
              </>
            )}

            {/* Listado general de salas, excluyendo las asignadas al usuario */}
            {salasNoAsignadas.length > 0 && (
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
                {salasNoAsignadas.map((nombre) => {
                  const nombreNorm = String(nombre).trim().toLowerCase();
                  const isActive = activeSalaName ? (nombreNorm === activeSalaName) : false;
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
                        const salaObj = (salas || []).find((s) => s.sala === nombre) || { sala: nombre };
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