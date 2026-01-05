// src/services/api.js
// Permite configurar la URL del backend en producción.
// Usa VITE_API_BASE si está definido, de lo contrario fallback a localhost.
const API_BASE_RAW = import.meta.env?.VITE_API_BASE ?? (typeof window !== 'undefined' ? window.__API_BASE : undefined) ?? 'http://127.0.0.1:5000';
// Normaliza removiendo slash final para evitar // en las rutas
const API_BASE = String(API_BASE_RAW).replace(/\/+$/, '');

// ================== FUNCIONES DE AUTENTICACIÓN ==================

export const login = async (email, password) => {
  const response = await fetch(`${API_BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, contrasena: password })
  });
  return response.json();
};

export const refreshToken = async (refreshToken) => {
  const response = await fetch(`${API_BASE}/refresh_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken })
  });
  return response.json();
};

export const obtenerPerfil = async (token) => {
  const response = await fetch(`${API_BASE}/perfil`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const cambiarContrasena = async (token, data) => {
  const response = await fetch(`${API_BASE}/cambiar-contrasena`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(data)
  });
  return response.json();
};

// ================== FUNCIONES DE USUARIOS ==================

export const crearUsuario = async (token, usuarioData) => {
  const response = await fetch(`${API_BASE}/usuarios`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(usuarioData)
  });
  return response.json();
};

export const listarUsuarios = async (token) => {
  const response = await fetch(`${API_BASE}/usuarios`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const editarUsuario = async (token, email, datos) => {
  const response = await fetch(`${API_BASE}/usuarios/${encodeURIComponent(email)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(datos)
  });
  return response.json();
};

export const eliminarUsuario = async (token, email) => {
  const response = await fetch(`${API_BASE}/usuarios/${encodeURIComponent(email)}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

// ================== FUNCIONES DE MATERIALES ==================

export const crearMaterial = async (token, nombre) => {
  const response = await fetch(`${API_BASE}/materiales/crear`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ nombre_especies: nombre })
  });
  return response.json();
};

export const listarMateriales = async (token) => {
  const response = await fetch(`${API_BASE}/materiales`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const obtenerMaterialPorId = async (token, id) => {
  const response = await fetch(`${API_BASE}/materiales/${id}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const editarMaterial = async (token, id, nuevoNombre) => {
  const response = await fetch(`${API_BASE}/materiales/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ nombre_especies: nuevoNombre })
  });
  return response.json();
};

export const eliminarMaterial = async (token, id) => {
  const response = await fetch(`${API_BASE}/materiales/${id}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

// ================== FUNCIONES DE SALAS ==================

export const crearSala = async (token, salaData) => {
  const response = await fetch(`${API_BASE}/salas/crear`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(salaData)
  });
  return response.json();
};

export const listarSalas = async (token) => {
  const response = await fetch(`${API_BASE}/salas/todas`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const obtenerSalaPorId = async (token, id) => {
  const response = await fetch(`${API_BASE}/inventario/id/${id}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const obtenerInventarioPorSala = async (token, sala) => {
  const response = await fetch(`${API_BASE}/inventario/${encodeURI(sala)}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const editarSalaGeneral = async (token, id, datos) => {
  const response = await fetch(`${API_BASE}/salas/editar_general/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(datos)
  });
  return response.json();
};

export const editarSala = async (token, id, datos) => {
  const response = await fetch(`${API_BASE}/salas/editar/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(datos)
  });
  return response.json();
};

export const editarMaterialEnSala = async (token, id, datos) => {
  const response = await fetch(`${API_BASE}/salas/editar_material/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(datos)
  });
  return response.json();
};

export const eliminarMaterialEnSala = async (token, id, usuarioId) => {
  const response = await fetch(`${API_BASE}/salas/eliminar_material/${id}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ usuario_id: usuarioId })
  });
  return response.json();
};

export const renombrarSala = async (token, salaActual, nuevaSala) => {
  const response = await fetch(`${API_BASE}/salas/renombrar`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ sala_actual: salaActual, nueva_sala: nuevaSala })
  });
  return response.json();
};

export const eliminarSalaPorNombre = async (token, nombreSala) => {
  const response = await fetch(`${API_BASE}/salas/eliminar_por_nombre/${encodeURIComponent(nombreSala)}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

// ================== FUNCIONES DE INVENTARIO ==================

export const obtenerInventarioCompleto = async (token) => {
  const response = await fetch(`${API_BASE}/inventario/total_id`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const obtenerTodasSalas = async (token) => {
  const response = await fetch(`${API_BASE}/inventario/todas`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const registrarMaterial = async (token, sala, materialData) => {
  const response = await fetch(`${API_BASE}/inventario/${encodeURI(sala)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(materialData)
  });
  return response.json();
};

export const asignarMaterialProfesor = async (token, sala, materialData) => {
  const response = await fetch(`${API_BASE}/inventario/${encodeURI(sala)}/asignar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(materialData)
  });
  return response.json();
};

// ================== FUNCIONES DE ENCARGADOS ==================

export const obtenerEncargados = async (token) => {
  const response = await fetch(`${API_BASE}/encargados`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const actualizarEncargado = async (token, nombre, encargadoId) => {
  const response = await fetch(`${API_BASE}/encargados/actualizar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ nombre, encargado_id: encargadoId })
  });
  return response.json();
};

// ================== FUNCIONES DE HISTORIAL ==================

export const obtenerHistorial = async (token) => {
  const response = await fetch(`${API_BASE}/historial`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const registrarEnHistorial = async (token, data) => {
  const response = await fetch(`${API_BASE}/historial/registrar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(data)
  });
  return response.json();
};

export const exportarHistorialExcel = async (token) => {
  const response = await fetch(`${API_BASE}/historial/exportar/excel`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.blob();
};

// ================== FUNCIONES DE PRÉSTAMOS ==================

export const crearPrestamo = async (token, prestamoData) => {
  const response = await fetch(`${API_BASE}/api/prestamos`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(prestamoData)
  });
  return response.json();
};

export const api_obtener_prestamos_activos = async (token) => {
  const response = await fetch(`${API_BASE}/api/prestamos/activos`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const devolverPrestamo = async (token, prestamoId) => {
  const response = await fetch(`${API_BASE}/api/prestamos/${prestamoId}/devolver`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

// ================== FUNCIONES DE OPERACIONES MASIVAS ==================

export const cargarSalasMasivo = async (token, datos) => {
  const response = await fetch(`${API_BASE}/salas/cargar_masivo`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(datos)
  });
  return response.json();
};

export const cargarMaterialesMasivo = async (token, materiales) => {
  const response = await fetch(`${API_BASE}/materiales`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(materiales)
  });
  return response.json();
};

// ================== FUNCIONES DE ADMINISTRACIÓN ==================

export const obtenerTodosUsuarios = async (token) => {
  const response = await fetch(`${API_BASE}/usuarios/todas`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  return response.json();
};

export const resetContrasenaAdmin = async (token, emailUsuario, nuevaContrasena) => {
  const response = await fetch(`${API_BASE}/reset-contrasena`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ email_usuario: emailUsuario, nueva_contrasena: nuevaContrasena })
  });
  return response.json();
};

