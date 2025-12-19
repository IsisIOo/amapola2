# Colegio Amapola – Sistema Web

Proyecto de gestión de inventario que incluye **Frontend**, **Backend** y **Base de Datos PostgreSQL**, todo orquestado con **Docker Compose**.

---

## Tecnologías

- **Frontend:** React + Nginx
- **Backend:** Flask (Python)
- **Base de Datos:** PostgreSQL 15
- **Infraestructura:** Docker & Docker Compose

---

## Requisitos

- Tener instalado:
  - [Docker Desktop](https://www.docker.com/products/docker-desktop)
  - [Git](https://git-scm.com/)

---


## Pasos a seguir para docker
1. Tener tu archivo .env creado en la raíz del proyecto. Revisar las anotaciones dejadas y copiar la estructura de .env.example
2. En carpeta de frontend realizar npm install y luego npm run build para que se cree la carpeta dist
3. Al estar en la raíz del proyecto realizar los siguientes comandos docker-compose build --no-cache y luego docker-compose up -d
4. Entrar en la aplicación de Docker desktop y probar el link de frontend e inciar sesión con algún usuario. Por ejemplo direccion@example.com - password123
5. FIN

---

## Despliegue en Render (gratis, sin render.yaml)

A continuación, cómo publicar el proyecto en Render usando los planes gratuitos sin usar Blueprints (render.yaml) ni Docker.

### 1) Crear Base de Datos (Postgres Starter)
- Tipo: Postgres (plan Starter)
- Región: usa la misma región que usarás para backend y frontend (para menor latencia)
- Tras crearla, Render mostrará `host`, `port`, `database`, `user`, `password` (los usaremos en el backend)

### 2) Backend — Web Service (Python)
- New → Web Service
- Name: `amapola-backend`
- Language: `Python` (no Docker)
- Branch: `main`
- Región: igual a la DB
- Build Command:
  - Opción B (sin Root Directory):
    - Build Command: `pip install -r Backend/requirements.txt`
    - Start Command: `cd Backend && gunicorn -w 3 -b 0.0.0.0:$PORT wsgi:app`
- Environment → Add Environment Variable:
  - `DB_HOST` → From Database → host
  - `DB_PORT` → From Database → port
  - `DB_NAME` → From Database → database
  - `DB_USER` → From Database → user
  - `DB_PASSWORD` → From Database → password
  - (Opcional) `PYTHONUNBUFFERED=1`
  - Alternativa: enlaza `DATABASE_URL` o las `PG*` (`PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`); el backend las detecta automáticamente.
  - Seguridad: Render Postgres requiere TLS; el backend fuerza `sslmode=require` al conectar.
- No definas `PORT` (Render lo inyecta). El backend expone CORS por defecto.

Nota: Si accidentalmente eliges “Docker” para el backend, entonces usa:
- Root Directory: `Backend`
- Dockerfile Path: `Backend/Dockerfile`
El Dockerfile ya está preparado para usar `gunicorn` en el puerto `$PORT`.

### 3) Frontend — Static Site
- New → Static Site
- Name: `amapola-frontend`
- Branch: `main`
- Región: igual a la del backend
- Build Command: `cd Frontend && npm ci && npm run build`
- Publish Directory: `Frontend/dist`
- Environment → Add Environment Variable:
  - `VITE_API_HOST` → From Service → `amapola-backend` → host

Nuestro frontend ya usa el helper `apiFetch()` en [Frontend/src/api.js](Frontend/src/api.js) para construir la URL del backend con `VITE_API_HOST` en producción.

### 4) Orden de despliegue / verificación
1. Crea la DB
2. Despliega el backend (verifica logs en Render; espera a “Healthy”)
3. Despliega el frontend (Static Site)
4. Abre la URL del frontend; prueba login y navegación

### 5) Health check (opcional)
Si Render exige una ruta de verificación, puedes usar un endpoint público existente (por ejemplo `/materiales`, que requiere DB) o solicitar un endpoint `/health` simple en el backend si lo prefieres.

---

## Notas sobre variables de entorno
- Local: el archivo `.env` de la raíz se usa para `docker-compose` (no afecta a Render).
- Render: se configuran variables en el panel del servicio. Para el backend, usa las 5 variables `DB_*` mapeadas “From Database”. Para el frontend, sólo `VITE_API_HOST` enlazado “From Service” al backend.

### Troubleshooting conexión a Postgres en Render
- Error `psycopg2.OperationalError ... /var/run/postgresql/.s.PGSQL.5432`: indica que faltan variables de conexión y psycopg2 intentó socket local.
- Solución: agrega las variables desde la DB en Render (ya sea `DB_*`, `PG*` o `DATABASE_URL`).
- Asegúrate de no definir `PORT` manualmente; Render lo inyecta. Re‐deploy y revisa logs.
