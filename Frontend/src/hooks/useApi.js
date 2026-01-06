// src/hooks/useApi.js
import { useState, useEffect, useCallback } from 'react';
import * as api from '../services/api';

export const useApi = () => {
  const [tokens, setTokens] = useState(() => {
    // Intentar leer primero de sessionStorage, luego de localStorage como respaldo
    const storedSession = sessionStorage.getItem('tokens');
    if (storedSession) return JSON.parse(storedSession);
    const storedLocal = localStorage.getItem('tokens');
    return storedLocal ? JSON.parse(storedLocal) : null;
  });

  // Estado para controlar refresh en curso
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshPromise, setRefreshPromise] = useState(null);

  // Guardar tokens en sessionStorage
  const saveTokens = useCallback((newTokens) => {
    setTokens(newTokens);
    const serialized = JSON.stringify(newTokens);
    // Guardar en ambas para soportar distintos contextos
    try { sessionStorage.setItem('tokens', serialized); } catch (_) {}
    try { localStorage.setItem('tokens', serialized); } catch (_) {}
  }, []);

  // Logout
  const logout = useCallback(() => {
    try { sessionStorage.removeItem('tokens'); } catch (_) {}
    try { sessionStorage.removeItem('user'); } catch (_) {}
    try { localStorage.removeItem('tokens'); } catch (_) {}
    try { localStorage.removeItem('user'); } catch (_) {}
    setTokens(null);
    // Redirigir al login si estamos en una ruta protegida
    if (window.location.pathname !== '/') {
      window.location.href = '/';
    }
  }, []);

  // Verificar si el token está expirado
  const isTokenExpired = useCallback((token) => {
    if (!token) return true;
    
    try {
      // Decodificar el JWT (parte payload)
      const payload = JSON.parse(atob(token.split('.')[1]));
      const exp = payload.exp * 1000; // Convertir a milisegundos
      const now = Date.now();
      const buffer = 30 * 1000; // 30 segundos de buffer (evita refresh agresivo)
      
      return exp - now < buffer; // Considerar expirado si falta menos de 5 minutos
    } catch (error) {
      console.error('Error verificando token:', error);
      return true;
    }
  }, []);

  // Función para obtener token válido (NO hace logout automático)
  const getValidToken = useCallback(async () => {
    const currentTokens = tokens
      || JSON.parse(sessionStorage.getItem('tokens') || 'null')
      || JSON.parse(localStorage.getItem('tokens') || 'null');
    
    if (!currentTokens?.access_token) {
      // Solo retornar null, no hacer logout
      return null;
    }

    // Si el token está expirado, refrescar
    if (isTokenExpired(currentTokens.access_token)) {
      try {
        return await refreshAccessToken();
      } catch (error) {
        console.error('Error obteniendo token válido:', error);
        // Solo retornar null, no hacer logout
        return null;
      }
    }

    return currentTokens.access_token;
  }, [tokens, isTokenExpired, logout]);

  // Función para refrescar el access token
  const refreshAccessToken = useCallback(async () => {
    // Si ya hay un refresh en curso, retornar esa promesa
    if (refreshPromise) {
      return refreshPromise;
    }

    const currentTokens = tokens
      || JSON.parse(sessionStorage.getItem('tokens') || 'null')
      || JSON.parse(localStorage.getItem('tokens') || 'null');
    
    if (!currentTokens?.refresh_token) {
      logout();
      throw new Error('No hay refresh token disponible');
    }

    setIsRefreshing(true);
    console.log('Refrescando token de acceso...');

    const promise = (async () => {
      try {
        const response = await api.refreshToken(currentTokens.refresh_token);
        
        if (response.success) {
          const newTokens = {
            ...currentTokens,
            access_token: response.access_token,
            access_token_expires: response.access_token_expires
          };
          
          saveTokens(newTokens);
          console.log('Token refrescado exitosamente');
          return response.access_token;
        } else {
          throw new Error(response.error || 'Error refrescando token');
        }
      } catch (error) {
        console.error('Error en refreshAccessToken:', error);
        logout();
        throw error;
      } finally {
        setIsRefreshing(false);
        setRefreshPromise(null);
      }
    })();

    setRefreshPromise(promise);
    return promise;
  }, [tokens, refreshPromise, logout, saveTokens]);

  // Función para hacer llamadas API con manejo automático de token
  const apiCall = useCallback(async (apiFunction, ...args) => {
    // Intentar obtener token de múltiples fuentes
    let token = await getValidToken();
    
    // Si getValidToken falló, intentar leer directamente del storage
    if (!token) {
      const storedTokens = JSON.parse(sessionStorage.getItem('tokens') || 'null')
        || JSON.parse(localStorage.getItem('tokens') || 'null');
      token = storedTokens?.access_token;
    }
    
    if (!token) {
      throw new Error('No hay token válido disponible');
    }

    try {
      // Primera intento con el token actual
      return await apiFunction(token, ...args);
    } catch (error) {
      // Si es error 401, intentar refrescar y reintentar
      if (error.status === 401 || error.message?.includes('Token') || error.message?.includes('Unauthorized')) {
        console.log('Token inválido o expirado, intentando refrescar...');
        
        try {
          // Refrescar token
          token = await refreshAccessToken();
          
          if (!token) {
            throw new Error('No se pudo refrescar el token');
          }
          
          // Reintentar con nuevo token
          return await apiFunction(token, ...args);
          
        } catch (refreshError) {
          console.error('Error en refresh o reintento:', refreshError);
          logout();
          throw new Error('Sesión expirada. Por favor, inicie sesión nuevamente.');
        }
      }
      
      // Si no es error 401, re-lanzar el error
      throw error;
    }
  }, [getValidToken, refreshAccessToken, logout]);

  // Función fetch genérica con manejo de token
  const fetchWithAuth = useCallback(async (url, options = {}) => {
    let token = await getValidToken();
    
    if (!token) {
      throw new Error('No hay token válido disponible');
    }

    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...options.headers,
    };

    const config = {
      ...options,
      headers,
    };

    try {
      const response = await fetch(url, config);
      
      // Si es 401, intentar refrescar
      if (response.status === 401) {
        console.log('Respuesta 401, refrescando token...');
        
        try {
          token = await refreshAccessToken();
          
          if (!token) {
            return response; // Retornar respuesta original si no se pudo refrescar
          }
          
          // Reintentar con nuevo token
          config.headers['Authorization'] = `Bearer ${token}`;
          return await fetch(url, config);
          
        } catch (refreshError) {
          console.error('No se pudo refrescar el token:', refreshError);
          return response;
        }
      }

      return response;
      
    } catch (error) {
      console.error('Error en fetchWithAuth:', error);
      throw error;
    }
  }, [getValidToken, refreshAccessToken]);

  // Funciones específicas para usar en componentes
  const auth = {
    login: api.login,
    refreshToken: api.refreshToken,
    obtenerPerfil: () => apiCall(api.obtenerPerfil),
    cambiarContrasena: (data) => apiCall(api.cambiarContrasena, data),
    logout,
  };

  const usuarios = {
    crear: (data) => apiCall(api.crearUsuario, data),
    listar: () => apiCall(api.listarUsuarios),
    editar: (email, data) => apiCall(api.editarUsuario, email, data),
    eliminar: (email) => apiCall(api.eliminarUsuario, email),
    obtenerTodos: () => apiCall(api.obtenerTodosUsuarios),
    editarContrasena: (data) => apiCall(api.cambiarContrasena, data),
  };

  const materiales = {
    crear: (nombre) => apiCall(api.crearMaterial, nombre),
    listar: () => apiCall(api.listarMateriales),
    obtenerPorId: (id) => apiCall(api.obtenerMaterialPorId, id),
    editar: (id, nombre) => apiCall(api.editarMaterial, id, nombre),
    eliminar: (id) => apiCall(api.eliminarMaterial, id),
  };

  const salas = {
    crear: (data) => apiCall(api.crearSala, data),
    listar: () => apiCall(api.listarSalas),
    obtenerPorId: (id) => apiCall(api.obtenerSalaPorId, id),
    obtenerInventarioPorSala: (sala) => apiCall(api.obtenerInventarioPorSala, sala),
    editarGeneral: (id, data) => apiCall(api.editarSalaGeneral, id, data),
    editar: (id, data) => apiCall(api.editarSala, id, data),
    editarMaterialEnSala: (id, data) => apiCall(api.editarMaterialEnSala, id, data),
    eliminarMaterialEnSala: (id, usuarioId) => apiCall(api.eliminarMaterialEnSala, id, usuarioId),
    renombrar: (actual, nueva) => apiCall(api.renombrarSala, actual, nueva),
    eliminarPorNombre: (nombre) => apiCall(api.eliminarSalaPorNombre, nombre),
  };

  const inventario = {
    obtenerCompleto: () => apiCall(api.obtenerInventarioCompleto),
    obtenerTodas: () => apiCall(api.obtenerTodasSalas),
    registrarMaterial: (sala, data) => apiCall(api.registrarMaterial, sala, data),
    asignarMaterialProfesor: (sala, data) => apiCall(api.asignarMaterialProfesor, sala, data),
  };

  const encargados = {
    obtener: () => apiCall(api.obtenerEncargados),
    actualizar: (nombre, encargadoId) => apiCall(api.actualizarEncargado, nombre, encargadoId),
  };

  const historial = {
    obtener: () => apiCall(api.obtenerHistorial),
    registrar: (data) => apiCall(api.registrarEnHistorial, data),
    exportarExcel: () => apiCall(api.exportarHistorialExcel),
  };

  const prestamos = {
    crear: (data) => apiCall(api.crearPrestamo, data),
    obtenerActivos: () => apiCall(api.api_obtener_prestamos_activos),
    devolver: (id) => apiCall(api.devolverPrestamo, id),
  };

  const operacionesMasivas = {
    cargarSalas: (data) => apiCall(api.cargarSalasMasivo, data),
    cargarMateriales: (data) => apiCall(api.cargarMaterialesMasivo, data),
  };

  const administracion = {
    resetContrasena: (email, nuevaContrasena) => apiCall(api.resetContrasenaAdmin, email, nuevaContrasena),
  };

  // Verificar token periódicamente (opcional)
  useEffect(() => {
    const checkToken = async () => {
      if (tokens?.access_token) {
        if (isTokenExpired(tokens.access_token)) {
          console.log('Token expirado detectado en verificación periódica');
          try {
            await refreshAccessToken();
          } catch (error) {
            console.error('Error en verificación periódica de token:', error);
          }
        }
      }
    };

    // Verificar cada 2 minutos
    const interval = setInterval(checkToken, 2 * 60 * 1000);
    
    return () => clearInterval(interval);
  }, [tokens, isTokenExpired, refreshAccessToken]);

  return {
    tokens,
    setTokens: saveTokens,
    isRefreshing,
    auth,
    usuarios,
    materiales,
    salas,
    inventario,
    encargados,
    historial,
    prestamos,
    operacionesMasivas,
    administracion,
    apiCall,
    fetchWithAuth,
    logout,
    getValidToken
  };
};