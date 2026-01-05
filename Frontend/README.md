# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Despliegue en Render (Static Site)

### Requisitos
- Backend desplegado y accesible públicamente.
- URL del backend (por ejemplo: `https://amapola-backend.onrender.com`).

### Variables de entorno
- Define `VITE_API_BASE` con la URL del backend. En desarrollo puedes crear un archivo `.env` con:

```
VITE_API_BASE=http://127.0.0.1:5000
```

En producción (Render), configúralo en el servicio Static Site.

### Pasos en Render
1. En Render, crea un servicio "Static Site".
2. Root Directory: `Frontend`.
3. Build Command: `npm install && npm run build`.
4. Publish Directory: `dist`.
5. Environment Variables: añade `VITE_API_BASE` y coloca la URL pública del backend.
6. Despliega. Una vez publicado, el frontend llamará al backend usando `VITE_API_BASE`.

### Verificación
- Abre tu sitio y prueba login. Si hay errores de red, revisa en DevTools que las solicitudes apunten a la URL correcta de `VITE_API_BASE`.
- El backend tiene CORS habilitado (`Flask-Cors`), por lo que debe aceptar peticiones desde el dominio del frontend.

### Desarrollo local
```
cd Frontend
npm install
npm run dev
```

En este modo, Vite usa el proxy definido en `vite.config.js` para redirigir `/api` al puerto `5000` del backend.
