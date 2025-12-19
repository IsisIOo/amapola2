# Punto de entrada WSGI para Gunicorn
# Evita ambigüedad del nombre de módulo "Backend" (carpeta vs archivo)

from Backend import app  # importa el objeto Flask `app` definido en Backend.py

# No es necesario añadir bloque main; Gunicorn importará `app` desde este módulo
