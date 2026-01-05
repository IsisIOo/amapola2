// src/Login.jsx (VERSIÓN MEJORADA CON VALIDACIÓN)
import { useState, useEffect } from "react";
import "./login.css";
import logo from "./assets/logo-amapolas.png";

function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [apiStatus, setApiStatus] = useState(null);

  // Verificar estado del backend al cargar
  useEffect(() => {
    const checkApiStatus = async () => {
      try {
        const response = await fetch('http://127.0.0.1:5000/');
        setApiStatus(response.ok ? 'online' : 'error');
      } catch (error) {
        setApiStatus('offline');
      }
    };
    
    checkApiStatus();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    
    // Validaciones básicas
    if (!email.trim()) {
      setError("El correo es requerido");
      return;
    }
    
    if (!contrasena.trim()) {
      setError("La contraseña es requerida");
      return;
    }
    
    if (!email.includes('@')) {
      setError("Ingresa un correo válido");
      return;
    }
    
    setLoading(true);

    try {
      const response = await fetch('http://127.0.0.1:5000/login', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ 
          email: email.trim(), 
          contrasena: contrasena 
        })
      });
      
      
      const data = await response.json().catch(() => {
        throw new Error(`Error ${response.status}: No se pudo procesar la respuesta`);
      });
      
      if (response.ok && data.success) {
        // GUARDAR CRÍTICO: Tokens en sessionStorage
        if (data.tokens) {
          sessionStorage.setItem('tokens', JSON.stringify(data.tokens));
        }
        
        // Guardar usuario
        const userComplete = {
          ...data.usuario,
          tokens: data.tokens
        };
        sessionStorage.setItem('user', JSON.stringify(userComplete));
        
        onLogin(userComplete);
        
      } else {
        // Manejo específico de errores del backend
        const errorMessage = data.error || data.message || `Error ${response.status}`;
        setError(errorMessage);
        
        // Si es 401, limpiar sessionStorage por seguridad
        if (response.status === 401) {
          sessionStorage.removeItem('tokens');
          sessionStorage.removeItem('user');
        }
      }
      
    } catch (err) {
      console.error("Login catch error:", err);
      
      // Manejo detallado de errores
      if (err.name === 'TypeError' && err.message.includes('fetch')) {
        setError("No se puede conectar al servidor. Verifica que el backend esté ejecutándose.");
      } else if (err.message.includes('Network')) {
        setError("Error de red. Verifica tu conexión a internet.");
      } else {
        setError(err.message || "Error inesperado. Intenta nuevamente.");
      }
      
      // Limpiar sessionStorage en caso de error
      sessionStorage.removeItem('tokens');
      sessionStorage.removeItem('user');
      
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-bg">
      <header className="login-header">
        <img src={logo} alt="Colegio Amapolas" className="logo" />
        <h1>
          <span>Inventario</span>
          <br/>
          <strong>Colegio Amapolas</strong>
        </h1>
        
        {/* Indicador de estado del backend */}
        {apiStatus && (
          <div style={{ 
            fontSize: '12px', 
            marginTop: '8px',
            padding: '4px 8px',
            borderRadius: '4px',
            backgroundColor: apiStatus === 'online' ? '#d4edda' : 
                           apiStatus === 'offline' ? '#f8d7da' : '#fff3cd',
            color: apiStatus === 'online' ? '#155724' : 
                   apiStatus === 'offline' ? '#721c24' : '#856404',
            display: 'inline-block'
          }}>
          </div>
        )}
      </header>

      <main className="cardINICIO">
        <h2 className="card-title">Iniciar Sesión</h2>
        
        {/* Credenciales de prueba para desarrollo */}
        {process.env.NODE_ENV === 'development' && (
          <div style={{ 
            backgroundColor: '#e8f4fd', 
            border: '1px solid #b6d4fe',
            borderRadius: '6px',
            padding: '12px',
            marginBottom: '20px',
            fontSize: '13px'
          }}>
            <div style={{ fontWeight: 'bold', marginBottom: '6px' }}>Credenciales de prueba:</div>
            <div>👑 <strong>Admin:</strong> admin@colegio.cl / admin123</div>
            <div>👨‍🏫 <strong>Profesor:</strong> profesor@colegio.cl / profesor123</div>
            <div>📚 <strong>Biblioteca:</strong> biblioteca@colegio.cl / biblioteca123</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form">
          <label className="field">
            <span>Correo electrónico</span>
            <input
              type="email"
              placeholder="ejemplo@colegio.cl"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
              autoComplete="username"
              autoFocus
            />
          </label>

          <label className="field">
            <span>Contraseña</span>
            <input
              type="password"
              placeholder="Ingresa tu contraseña"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              required
              disabled={loading}
              autoComplete="current-password"
            />
          </label>

          <button 
            type="submit" 
            className="btn"
            disabled={loading || apiStatus === 'offline'}
            style={{
              opacity: (loading || apiStatus === 'offline') ? 0.6 : 1,
              cursor: (loading || apiStatus === 'offline') ? 'not-allowed' : 'pointer'
            }}
          >
            {loading ? (
              <>
                Ingresando...
              </>
            ) : apiStatus === 'offline' ? (
              <>
                Servidor desconectado
              </>
            ) : (
              'Ingresar al sistema'
            )}
          </button>
        </form>

        {error && (
          <div className="error-message" style={{ 
            backgroundColor: '#fef2f2', 
            border: '1px solid #fecaca',
            borderRadius: '6px',
            padding: '14px',
            marginTop: '20px',
            color: '#991b1b'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ marginRight: '8px', fontSize: '18px' }}>⚠️</span>
              <strong style={{ fontSize: '14px' }}>Error de autenticación</strong>
            </div>
            <div style={{ fontSize: '13px', lineHeight: '1.4' }}>{error}</div>
          </div>
        )}

        <div className="footnote">
          <p>© {new Date().getFullYear()} Colegio Amapolas — Sistema de Gestión de Inventario</p>
          <p style={{ fontSize: '11px', opacity: 0.7, marginTop: '4px' }}>
            v{process.env.REACT_APP_VERSION || '1.0.0'}
          </p>
        </div>
      </main>
    </div>
  );
}

export default Login;