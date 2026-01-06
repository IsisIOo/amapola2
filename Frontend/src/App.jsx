// src/App.jsx (modificaciones)
import React, { useState, useEffect } from "react";
import { UiProvider, useUi } from "./context/UiContext";
import Topbar from "./components/Topbar";
import Dashboard from "./Dashboard";
import Login from "./Login";
import * as api from "./services/api"; // Importar las funciones de API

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
      <div style={{ width: "100%", minHeight: "100vh", margin: 0, padding: 0, boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
        <Topbar title={title} user={user} onAction={handleTopbarAction} />
        <Dashboard onUserUpdate={onUserUpdate} />
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [tokens, setTokens] = useState(null);

  // Restaurar usuario y tokens desde storage (sessionStorage/localStorage)
  useEffect(() => {
    const userData = sessionStorage.getItem("user") || localStorage.getItem("user");
    const tokenData = sessionStorage.getItem("tokens") || localStorage.getItem("tokens");
    
    if (userData) {
      try { 
        setUser(JSON.parse(userData));
      } catch (error) {
        console.error("Error parsing user data:", error);
        sessionStorage.removeItem("user");
      }
    }
    
    if (tokenData) {
      try {
        setTokens(JSON.parse(tokenData));
      } catch (error) {
        console.error("Error parsing token data:", error);
        sessionStorage.removeItem("tokens");
      }
    }
  }, []);

  // Guardar usuario y tokens cuando cambien (en ambas storage)
  useEffect(() => {
    if (user) {
      const serializedUser = JSON.stringify(user);
      try { sessionStorage.setItem("user", serializedUser); } catch (_) {}
      try { localStorage.setItem("user", serializedUser); } catch (_) {}
    } else {
      try { sessionStorage.removeItem("user"); } catch (_) {}
      try { localStorage.removeItem("user"); } catch (_) {}
    }
    
    if (tokens) {
      const serializedTokens = JSON.stringify(tokens);
      try { sessionStorage.setItem("tokens", serializedTokens); } catch (_) {}
      try { localStorage.setItem("tokens", serializedTokens); } catch (_) {}
    } else {
      try { sessionStorage.removeItem("tokens"); } catch (_) {}
      try { localStorage.removeItem("tokens"); } catch (_) {}
    }
  }, [user, tokens]);

  // Función para manejar el login con JWT
  const handleLogin = async (userData) => {
    // userData ahora viene con tokens del backend
    const userComplete = {
      id: userData.id,
      nombre: userData.nombre,
      email: userData.email,
      perfil: userData.perfil,
      ...userData
    };
    
    // Los tokens están en userData.tokens según el backend
    if (userData.tokens) {
      setTokens(userData.tokens);
    }
    
    setUser(userComplete);
  };

  // Función para refrescar el token
  const refreshAuthToken = async () => {
    if (!tokens?.refresh_token) {
      logout();
      return null;
    }
    
    try {
      const response = await api.refreshToken(tokens.refresh_token);
      if (response.success) {
        const newTokens = {
          ...tokens,
          access_token: response.access_token,
          access_token_expires: response.access_token_expires
        };
        setTokens(newTokens);
        return newTokens.access_token;
      } else {
        logout();
        return null;
      }
    } catch (error) {
      console.error("Error refreshing token:", error);
      logout();
      return null;
    }
  };

  const logout = () => {
    setUser(null);
    setTokens(null);
    try { sessionStorage.clear(); } catch (_) {}
    try { localStorage.removeItem("user"); } catch (_) {}
    try { localStorage.removeItem("tokens"); } catch (_) {}
  };

  if (!user) return <Login onLogin={handleLogin} />;

  return (
    <UiProvider>
      <AppShell 
        user={user} 
        onLogout={logout} 
        onUserUpdate={setUser} 
      />
    </UiProvider>
  );
}