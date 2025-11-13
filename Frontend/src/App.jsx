import React, { useState, useEffect } from "react";
import { UiProvider, useUi } from "./context/UiContext";
import Topbar from "./components/Topbar";
import Dashboard from "./Dashboard";
import Login from "./Login";

// Shell con Topbar global
function AppShell({ user, onLogout, onUserUpdate }) {
  const { title } = useUi();

  const handleTopbarAction = (action) => {
    if (action === "edit-profile") {
      alert("Editar perfil (pendiente)");
    } else if (action === "settings") {
      alert("Configuración (pendiente)");
    } else if (action === "logout") {
      onLogout?.();
    }
  };

  return (
    <div style={{ minHeight: "100vh", width: "100vw", margin: 0, padding: 0, boxSizing: "border-box" }}>
      {/* El Sidebar vive dentro de Dashboard como hasta ahora */}
      <div style={{ width: "100%", minHeight: "100vh", margin: 0, padding: 0, boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
        <Topbar title={title} user={user} onAction={handleTopbarAction} />
        <Dashboard onUserUpdate={onUserUpdate} />
      </div>
    </div>
  );
}

export default function App() {
  // Estado del usuario que guarda toda la información incluyendo ID
  const [user, setUser] = useState(null);

  // Restaurar usuario desde sessionStorage al cargar
  useEffect(() => {
    const raw = sessionStorage.getItem("user");
    if (raw) {
      try { 
        const userData = JSON.parse(raw);
        setUser(userData);
      } catch (error) {
        console.error("Error parsing user data from sessionStorage:", error);
        sessionStorage.removeItem("user");
      }
    }
  }, []);

  // Guardar usuario completo en sessionStorage cuando cambie
  useEffect(() => {
    if (user) {
      sessionStorage.setItem("user", JSON.stringify(user));
    } else {
      sessionStorage.removeItem("user");
    }
  }, [user]);

  // Función para manejar el login - ahora recibe el ID correctamente del backend
  const handleLogin = (userData) => {
    // Guardamos toda la información que viene del backend
    // Ahora userData.id viene definido correctamente
    const userComplete = {
      id: userData.id,           //  ID del usuario (ahora viene del backend)
      nombre: userData.nombre,   // Nombre completo
      email: userData.email,     // Email
      perfil: userData.perfil,   // Perfil (dirección, profesor, etc.)
      // ... cualquier otra propiedad que venga del backend
      ...userData // Mantener todas las propiedades originales
    };
    
    setUser(userComplete);
  };

  const logout = () => {
    setUser(null);
  };

  if (!user) return <Login onLogin={handleLogin} />;

  return (
    <UiProvider>
      <AppShell user={user} onLogout={logout} onUserUpdate={setUser} />
    </UiProvider>
  );
}