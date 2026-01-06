import React, { useState, useEffect } from "react";
import Sidebar from "./components/Sidebar";
import MaterialesTable from "./components/MaterialesTable";
import NuevoInventario from "./components/nuevo-inventario";
import SalaTable from "./components/SalaTable";
import UsuariosTable from "./components/UsuariosTable";
import HistoryTable from "./components/HistoryTable";
import Asignaciones from "./components/asignaciones";
import InfoGeneral from "./components/info-general";
import EditUserModal from "./components/EditUserModal";
import PrestamosActivos from "./components/PrestamosActivos";
import ToastProvider from "./components/ToastProvider";
import { useUi } from "./context/UiContext";
import { useApi } from "./hooks/useApi"; // Importar el hook
import "./Dashboard.css";

function Dashboard({ onUserUpdate }) {
  const [inventario, setInventario] = useState([]);
  const [salas, setSalas] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  
  // Usar el hook de API
  const { inventario: inventarioApi, salas: salasApi, usuarios: usuariosApi, materiales: materialesApi, historial: historialApi, getValidToken } = useApi();
  
  // Leer user de ambos storages
  const userRaw = sessionStorage.getItem("user") || localStorage.getItem("user");
  const user = userRaw ? JSON.parse(userRaw) : null;
  
  console.log("Dashboard montado, user:", user?.email, "tokens en session:", !!sessionStorage.getItem("tokens"), "tokens en local:", !!localStorage.getItem("tokens"));
  
  // Determinar vista inicial basada en el perfil del usuario
  const getVistaInicial = () => {
    if (user?.perfil === "dirección") {
      return "info-general";
    } else if (user?.perfil === "profesor" || user?.perfil === "biblioteca") {
      return "inventario_salas";
    }
    return "materiales"; // Vista por defecto para otros perfiles
  };
  
  const [vista, setVista] = useState(getVistaInicial());
  const [salaSeleccionada, setSalaSeleccionada] = useState(null);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [materialesMap, setMaterialesMap] = useState({});
  const [usuariosMap, setUsuariosMap] = useState({});
  const [materialesCatalogo, setMaterialesCatalogo] = useState([]);
  const [cargando, setCargando] = useState(true);

  const { setTitle } = useUi();

  // Cargar catálogo completo de materiales (desde tabla 'materiales')
  const cargarTodosLosMateriales = async () => {
    try {
      const materiales = await materialesApi.listar();
      if (Array.isArray(materiales)) {
        // materiales es un array de objetos {id, nombre_especies}
        const map = {};
        materiales.forEach(material => {
          if (material.id) {
            map[material.id] = material.nombre_especies || material.nombre || "Sin nombre";
          }
        });
        setMaterialesMap(map);
        setMaterialesCatalogo(Array.isArray(materiales) ? materiales : []);
        return map;
      }
    } catch (error) {
      console.error("Error cargando materiales:", error);
      setMaterialesCatalogo([]);
      return {};
    }
  };

  // Función para cargar el mapa de usuarios
  const cargarMapaUsuarios = async () => {
    try {
      // Solo perfiles de dirección/admin pueden listar usuarios
      if (!user || !['dirección', 'admin', 'administrador'].includes(String(user.perfil).toLowerCase())) {
        setUsuariosMap({});
        return {};
      }
      const usuario = await usuariosApi.listar();
      if (Array.isArray(usuario)) {
        const map = {};
        usuario.forEach(usuario => {
          if (usuario.id) {
            map[usuario.id] = usuario.nombre || "Sin nombre";
          }
        });
        setUsuariosMap(map);
        return map;
      }
    } catch (error) {
      console.error("Error cargando usuarios:", error);
      setUsuariosMap({});
      return {};
    }
  };

  // Función para recargar el inventario
  const recargarInventario = async () => {
    try {
      const inventarioData = await inventarioApi.obtenerCompleto();
      if (Array.isArray(inventarioData)) {
        setInventario(inventarioData);
      }
    } catch (err) {
      console.error("Error inventario:", err);
    }
  };

  // Función para recargar salas
  const recargarSalas = async () => {
    try {
      const salasData = await salasApi.listar();
      if (Array.isArray(salasData)) {
        // Ordenar las salas por nombre antes de guardarlas en el estado
        const sorted = [...salasData].sort((a, b) => {
          const na = String(a.sala || a.SALA || "");
          const nb = String(b.sala || b.SALA || "");
          return na.localeCompare(nb, "es", { sensitivity: "base" });
        });
        setSalas(sorted);
        try { window.dispatchEvent(new Event('salas:changed')); } catch(_){}
      }
    } catch (err) {
      console.error("Error salas:", err);
    }
  };

  // Recarga rápida solo del listado de usuarios (sin bloquear toda la app)
  const recargarUsuariosRapido = async () => {
    try {
      if (!user || !['dirección', 'admin', 'administrador'].includes(String(user.perfil).toLowerCase())) {
        // No intentar cargar usuarios si el perfil no tiene permisos
        setUsuarios([]);
        return;
      }
      const usuariosData = await usuariosApi.listar();
      if (Array.isArray(usuariosData)) setUsuarios(usuariosData);
    } catch (err) {
      console.error("Error usuarios:", err);
    }
  };

  // Cargar todos los datos iniciales
  const cargarDatosIniciales = async () => {
    setCargando(true);
    console.log("Iniciando carga de datos...");
    try {
      // Construir llamadas según permisos del perfil
      const esAdmin = user && ['dirección', 'admin', 'administrador'].includes(String(user.perfil).toLowerCase());

      const promMaterialesMap = cargarTodosLosMateriales();
      const promUsuariosMap = cargarMapaUsuarios();
      const promInventario = inventarioApi.obtenerCompleto();
      const promSalas = salasApi.listar();
      const promUsuarios = esAdmin ? usuariosApi.listar() : Promise.resolve([]);

      const resultados = await Promise.allSettled([
        promMaterialesMap,
        promUsuariosMap,
        promInventario,
        promSalas,
        promUsuarios
      ]);

      console.log("Resultados de carga:", resultados);

      const materialesMap = resultados[0].status === 'fulfilled' ? resultados[0].value : {};
      const usuariosMap = resultados[1].status === 'fulfilled' ? resultados[1].value : {};
      const inventarioData = resultados[2].status === 'fulfilled' ? resultados[2].value : [];
      const salasData = resultados[3].status === 'fulfilled' ? resultados[3].value : [];
      const usuariosData = resultados[4].status === 'fulfilled' ? resultados[4].value : [];

      console.log("Salas cargadas:", salasData?.length || 0);
      console.log("Inventario cargado:", inventarioData?.length || 0);

      if (Array.isArray(inventarioData)) setInventario(inventarioData);
      if (Array.isArray(salasData)) {
        const sortedSalas = [...salasData].sort((a, b) => {
          const na = String(a.sala || a.SALA || "");
          const nb = String(b.sala || b.SALA || "");
          return na.localeCompare(nb, "es", { sensitivity: "base" });
        });
        setSalas(sortedSalas);
        try { window.dispatchEvent(new Event('salas:changed')); } catch(_){}
      }
      if (Array.isArray(usuariosData)) setUsuarios(usuariosData);
      // Considerar éxito si se obtuvo alguna lista con elementos
      const okInventario = Array.isArray(inventarioData) && inventarioData.length > 0;
      const okSalas = Array.isArray(salasData) && salasData.length > 0;
      const okUsuarios = Array.isArray(usuariosData) && usuariosData.length > 0;
      return (okInventario || okSalas || okUsuarios);
    } catch (err) {
      // No bloquear la app por fallos parciales (p.e. permisos 403)
      console.error("Error cargando datos iniciales:", err);
      return false;
    } finally {
      setCargando(false);
    }
  };

  //  Establecer título inicial y cambiar según la vista
  useEffect(() => {
    // Para la vista "salas", siempre usar "Inventario de Salas"
    if (vista === "salas") {
      setTitle("Inventario de Salas");
      return;
    }

    // Para las demás vistas, usar la lógica normal
    const titulos = {
      materiales: "Colegio Amapolas - Materiales",
      sala: "Colegio Amapolas - Detalle de Sala",
      usuarios: "Colegio Amapolas - Usuarios",
      historial: "Colegio Amapolas - Historial de Acciones"
    };

    if (titulos[vista]) {
      setTitle(titulos[vista]);
    } else {
      setTitle("Colegio Amapolas - Inventario");
    }
  }, [vista, setTitle]);

  // Cargar datos iniciales Y restaurar sala guardada (en secuencia)
  useEffect(() => {
    console.log("useEffect de carga ejecutándose...");
    const inicializar = async () => {
      // Verificar que hay sesión antes de cargar
      const hasSessionStorage = sessionStorage.getItem('tokens');
      const hasLocalStorage = localStorage.getItem('tokens');
      console.log("Tokens en sessionStorage:", !!hasSessionStorage, "en localStorage:", !!hasLocalStorage);
      
      if (!hasSessionStorage && !hasLocalStorage) {
        console.log("No hay sesión, abortando carga");
        setCargando(false);
        return;
      }
      
      console.log("Sesión encontrada, iniciando carga de datos...");
      // Primero cargar datos iniciales
      await cargarDatosIniciales();
      
      // Después de cargar, restaurar la sala guardada si existe
      const isRememberedRole = user && (user.perfil === "biblioteca" || user.perfil === "profesor");
      const vistaGuardada = isRememberedRole
        ? (localStorage.getItem(`vistaActual_user_${user.id}`) || localStorage.getItem("vistaActual"))
        : localStorage.getItem("vistaActual");

      const salaGuardada = isRememberedRole
        ? (localStorage.getItem(`salaSeleccionada_user_${user.id}`) || localStorage.getItem("salaSeleccionada"))
        : localStorage.getItem("salaSeleccionada");

      if (vistaGuardada) setVista(vistaGuardada);
      if (salaGuardada) {
        try {
          await obtenerInventarioSala(salaGuardada);
        } catch (e) {
          console.warn("No se pudo restaurar sala:", e);
        }
      }
    };
    
    inicializar();
  }, []);

  // Escuchar eventos globales para refrescar salas cuando otros módulos las cambian
  useEffect(() => {
    const onSalasChanged = () => {
      recargarSalas();
    };
    window.addEventListener('salas:changed', onSalasChanged);
    return () => {
      window.removeEventListener('salas:changed', onSalasChanged);
    };
  }, []);

  const obtenerInventarioSala = async (nombreSala) => {
    try {
      // Evitar doble-encoding: si el nombre ya contiene secuencias %xx, intentamos decodificarlo primero
      let salaRaw = nombreSala;
      try {
        if (typeof nombreSala === 'string' && /%[0-9A-Fa-f]{2}/.test(nombreSala)) {
          salaRaw = decodeURIComponent(nombreSala);
        }
      } catch (e) {
        // si falla la decodificación, usar el valor original
        salaRaw = nombreSala;
      }

      // Usar encodeURI en lugar de encodeURIComponent para preservar '/' en el path (Flask <path:>)
      const safeName = encodeURI(salaRaw);
      const data = await salasApi.obtenerInventarioPorSala(salaRaw);
      setSalaSeleccionada(Array.isArray(data) ? data : []);
      
      if (nombreSala) {
        setTitle(`Colegio Amapolas - ${nombreSala}`);
      }
    } catch (error) {
      console.error("Error sala:", error);
      setSalaSeleccionada([]);
    }
  };

  const cambiarVista = (nuevaVista) => {
    setVista(nuevaVista);
  };

  // Función para manejar cuando se actualiza una sala
  const handleSalaActualizada = async () => {
    await Promise.all([recargarSalas(), recargarInventario()]);
    
    if (vista === "sala" && salaSeleccionada && salaSeleccionada[0]?.sala) {
      obtenerInventarioSala(salaSeleccionada[0].sala);
    }
  };

  // Función para manejar cuando se elimina un material
  const handleMaterialEliminado = () => {
    handleSalaActualizada();
  };

  // Actualizar usuario global si se edita el usuario actual
  const handleUserEdited = (userEditado) => {
    try {
      const actualSS = JSON.parse(sessionStorage.getItem("user"));
      if (actualSS && userEditado && userEditado.email === actualSS.email) {
        // Conservar id y otros campos que no vengan en la edición
        const actualizado = { ...actualSS, ...userEditado };
        sessionStorage.setItem("user", JSON.stringify(actualizado));
        onUserUpdate?.(actualizado);
      }
    } catch (e) {
      console.warn("No se pudo actualizar sessionStorage del usuario:", e);
      // fallback mínimo: propagar lo que tenemos
      onUserUpdate?.(userEditado);
    }

    // Recargar usuarios
    usuariosApi.listar()
      .then((data) => Array.isArray(data) && setUsuarios(data))
      .catch((err) => console.error("Error usuarios:", err));
  };

  const handleSelectSala = (obj) => {
    const nombre = typeof obj === "string" ? obj : obj?.sala;
    if (nombre) {
      obtenerInventarioSala(nombre);
      setVista("sala");
    }
  };

  const handleToggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  // Guardar vista y sala seleccionada cada vez que cambian
  useEffect(() => {
    localStorage.setItem("vistaActual", vista);
    if (vista === "sala" && salaSeleccionada && salaSeleccionada[0]?.sala) {
      localStorage.setItem("salaSeleccionada", salaSeleccionada[0].sala);
    }
    // Guardado por usuario para perfiles específicos
    try {
      if (user && (user.perfil === "biblioteca" || user.perfil === "profesor")) {
        localStorage.setItem(`vistaActual_user_${user.id}`, vista);
        if (vista === "sala" && salaSeleccionada && salaSeleccionada[0]?.sala) {
          localStorage.setItem(`salaSeleccionada_user_${user.id}`, salaSeleccionada[0].sala);
        }
      }
    } catch (e) {
      // localStorage puede fallar en contextos restringidos; no crítico
      console.warn('No se pudo guardar vista por usuario:', e);
    }
  }, [vista, salaSeleccionada]);

  if (cargando) {
    return (
      <div className="dashboard-layout">
        <ToastProvider />
        <div className="dashboard-content" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '200px' }}>
          <div style={{ fontSize: '18px', color: '#666' }}>Cargando datos...</div>
        </div>
      </div>
    );
  }

  return (
    <div className={`dashboard-layout ${sidebarOpen ? 'sidebar-open' : ''}`}>
      {/* Nombre de la sala seleccionada (si hay) se pasa al Sidebar para marcar el item activo */}
      <Sidebar
        salas={salas}
        onChangeVista={cambiarVista}
        onSelectSala={handleSelectSala}
        isOpen={sidebarOpen}
        onToggle={handleToggleSidebar}
        selectedSala={salaSeleccionada && Array.isArray(salaSeleccionada) && salaSeleccionada[0] ? (salaSeleccionada[0].sala || salaSeleccionada[0].SALA) : null}
        selectedVista={vista}
      />

      <ToastProvider />

      <main className="dashboard-content">
        {vista === "materiales" && user?.perfil === "dirección" && (
          <MaterialesTable 
            materiales={inventario} 
            catalogo={materialesCatalogo}
            onMaterialActualizado={cargarDatosIniciales}
          />
        )}

        {vista === "salas" && (user?.perfil === "dirección" || user?.perfil === "profesor" || user?.perfil === "biblioteca") && (
          <SalaTable 
            salas={salas} 
            materialMap={materialesMap}
            usuarioMap={usuariosMap}
            onSalaActualizada={handleSalaActualizada}
            onMaterialEliminado={handleMaterialEliminado}
          />
        )}

        {vista === "sala" && salaSeleccionada && (
          <SalaTable 
            salas={salaSeleccionada} 
            materialMap={materialesMap}
            usuarioMap={usuariosMap}
            onSalaActualizada={handleSalaActualizada}
            onMaterialEliminado={handleMaterialEliminado}
          />
        )}

        {vista === "historial" && user?.perfil === "dirección" && (
          <HistoryTable />
        )}

        {vista === "prestamos" && (user?.perfil === "biblioteca" || user?.perfil === "dirección") && (
          <PrestamosActivos />
        )}

        {vista === "asignaciones" && user?.perfil === "dirección" && (
          <Asignaciones />
        )}

        {vista === "inventario_salas" && (
          <NuevoInventario
            materiales={inventario}
            catalogo={materialesCatalogo}
            onMaterialActualizado={cargarDatosIniciales}
            usuarioMap={usuariosMap}
          />
        )}

        {vista === "info-general" && user?.perfil === "dirección" && (
          <InfoGeneral />
        )}


        {vista === "usuarios" && user?.perfil === "dirección" && (
        <div className="usuarios-page">
          <div className="usuarios-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <h2 className="page-title" style={{ margin: 0 }}>Usuarios</h2>
              <div style={{ fontSize: 14, color: '#555' }}>Total usuarios: <strong>{usuarios.length}</strong></div>
            </div>
            <button
              className="btn-add-user2"
              onClick={() => setShowCreateUser(true)}
              title="Crear nuevo usuario"
            >
              + Nuevo usuario
            </button>
          </div>

          <div className="info" style={{ marginTop: 8, marginBottom: 8 }}>
            <p style={{ margin: 0, fontSize: '14px', color: '#555' }}>Se muestra la información de los usuarios ingresados en el sistema</p>
          </div>

          <UsuariosTable
            usuarios={usuarios}
            onRefresh={recargarUsuariosRapido}
            onUserEdited={handleUserEdited}
          />

          {showCreateUser && (
            <EditUserModal
              user={{ nombre: "", email: "", perfil: "", contrasena: "" }}
              onClose={() => setShowCreateUser(false)}
              onSaved={async (nuevoUsuario) => {
                try {
                  const creado = await usuariosApi.crear(nuevoUsuario);
                  if (creado.error || creado.mensaje?.toLowerCase().includes("error")) {
                    throw new Error(creado.error || creado.mensaje || "No se pudo registrar el préstamo");
                  }
                  
                  // También puedes verificar que tenga la estructura esperada
                  if (!creado.mensaje || !creado.usuario) {
                    console.warn("Estructura inesperada:", creado);
                    // No lances error si la operación fue exitosa aunque la estructura sea diferente
                  }
                  setShowCreateUser(false);
                  // Actualizar listado local sin recargar toda la app
                  if (creado && (creado.email || creado.id)) {
                    setUsuarios((prev) => {
                      const idx = prev.findIndex(u => u.email === creado.email);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = { ...copy[idx], ...creado };
                        return copy;
                      }
                      return [creado, ...prev];
                    });
                  } else {
                    // Si el backend no devolvió el objeto, refrescar solo usuarios
                    recargarUsuariosRapido();
                  }
                  try { window.dispatchEvent(new CustomEvent('app:toast', { detail: { type: 'success', message: `Usuario ${nuevoUsuario.email} creado` } })); } catch(_) {}
                  // Registrar en historial (usar usuario que realiza la acción desde sessionStorage)
                  try {
                    const actor = JSON.parse(sessionStorage.getItem('user')) || {};
                    await historialApi.registrar({
                      accion: 'crear_usuario',
                      usuario_id: actor.id || 0,
                      usuario_nombre: actor.nombre || actor.email || 'Desconocido',
                      sala: null,
                      material_id: null,
                      material_nombre: null,
                      detalles: `Usuario creado: ${nuevoUsuario.email}`
                    });
                    try { window.dispatchEvent(new Event('historial:changed')); } catch(_) {}
                  } catch (err) { console.warn('No se pudo registrar historial crear_usuario', err); }
                } catch (e) {
                  alert(e.message || "Error al crear usuario");
                }
              }}
            />
          )}

  </div>
)}

      </main>
    </div>
  );
}

export default Dashboard;