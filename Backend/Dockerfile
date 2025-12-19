FROM python:3.13-slim

# Establecer el directorio de trabajo
WORKDIR /app

# Evitar buffering en la salida de Python
ENV PYTHONUNBUFFERED=1

# Instalar certificados CA y limpiar caches (sin herramientas de compilación
# porque usamos psycopg2-binary en requirements para evitar compilación nativa)
RUN apt-get update && apt-get install -y --no-install-recommends \
	ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Copiar e instalar dependencias
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copiar el resto de la aplicación
COPY . .

# Puerto donde la app Flask escucha
EXPOSE 5000

# Comando por defecto para ejecutar la app con gunicorn en el puerto asignado por Render
# Cambiamos a la carpeta Backend y usamos el módulo wsgi para evitar ambigüedad
CMD sh -lc "cd Backend && gunicorn -w 3 -b 0.0.0.0:${PORT:-5000} wsgi:app"