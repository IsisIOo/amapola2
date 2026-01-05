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