//import { defineConfig } from 'vite'
//import react from '@vitejs/plugin-react'

// https://vite.dev/config/
//export default defineConfig({
//  plugins: [react()],
//})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // AÑADE ESTA SECCIÓN COMPLETA
  server: {
    port: 3000, // Define el puerto en 3000
    proxy: {
      // Cualquier petición que empiece con /api
      // será redirigida a tu backend en el puerto 5000.
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        // Esto reescribe la petición: /api/login -> /login
        rewrite: (path) => path.replace(/^\/api/, ''),
      }
    }
  }
})