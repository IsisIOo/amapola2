# Aquí se realizara la conexión a la base de datos PostgreSQL
import psycopg2
import psycopg2.extras
import os
from dotenv import load_dotenv
from contextlib import contextmanager
import time
import bcrypt

# Cargar variables de entorno desde el archivo .env
load_dotenv()

# Configurar conexión a PostgreSQL
def get_connection():
    """
    Crea la conexión a PostgreSQL usando variables de entorno.
    Si se define DB_SSLMODE (p.ej. "require"), la agrega a la conexión.
    """
    # Preferir URL completa si está disponible (Render/Heroku style)
    db_url = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or os.getenv("POSTGRESQL_URL")
    sslmode = os.getenv("DB_SSLMODE")

    if db_url:
        if sslmode:
            return psycopg2.connect(db_url, sslmode=sslmode)
        return psycopg2.connect(db_url)

    # Caso por parámetros separados
    conn_params = {
        "database": os.getenv("DB_NAME"),
        "user": os.getenv("DB_USER"),
        "password": os.getenv("DB_PASSWORD"),
        "host": os.getenv("DB_HOST"),
        "port": os.getenv("DB_PORT") or "5432",
    }

    if sslmode:
        conn_params["sslmode"] = sslmode

    return psycopg2.connect(**conn_params)

@contextmanager
def get_cursor():
    """Context manager para manejo seguro de conexiones"""
    conn = get_connection()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    try:
        yield cur
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.close()
        conn.close()

def with_retry(max_retries=3, delay=0.1):
    """Decorador para reintentar operaciones en caso de conflictos de concurrencia"""
    def decorator(func):
        def wrapper(*args, **kwargs):
            for attempt in range(max_retries):
                try:
                    return func(*args, **kwargs)
                except psycopg2.errors.SerializationFailure as e:
                    if attempt == max_retries - 1:
                        raise
                    time.sleep(delay * (2 ** attempt))
                except psycopg2.errors.DeadlockDetected as e:
                    if attempt == max_retries - 1:
                        raise
                    time.sleep(delay * (2 ** attempt))
            return func(*args, **kwargs)
        return wrapper
    return decorator

def obtener_proximo_id_sincronizado(tabla, cursor):
    """
    Obtiene el próximo ID de manera robusta sin usar setval() con 0.
    """
    # 1. Obtener el máximo ID actual de la tabla
    cursor.execute(f"SELECT COALESCE(MAX(id), 0) AS max_id FROM {tabla};")
    max_row = cursor.fetchone()
    max_id = int(max_row["max_id"]) if max_row and "max_id" in max_row else 0
    
    # El próximo ID es max_id + 1
    next_id = max_id + 1
    
    # 2. Verificar y ajustar la secuencia si existe
    try:
        # Obtener el nombre de la secuencia
        cursor.execute(f"SELECT pg_get_serial_sequence('{tabla}', 'id') as seq_name;")
        seq_row = cursor.fetchone()
        
        if seq_row and seq_row['seq_name']:
            seq_name = seq_row['seq_name']
            
            # Obtener el último valor de la secuencia
            cursor.execute(f"SELECT last_value FROM {seq_name};")
            last_val_row = cursor.fetchone()
            
            if last_val_row and last_val_row['last_value']:
                last_value = int(last_val_row['last_value'])
                
                # Solo ajustar si la secuencia está detrás del máximo ID
                if last_value < max_id:
                    # Usar setval con el valor correcto (mínimo 1)
                    new_val = max(max_id, 1)  # Asegurar que sea al menos 1
                    cursor.execute(f"SELECT setval(%s, %s, true);", (seq_name, new_val))
                    
    except Exception as e:
        # Si hay error con la secuencia, ignorar y usar nuestro cálculo
        print(f"Advertencia: Error manejando secuencia para {tabla}: {e}")
        # Continuar con nuestro next_id calculado
    
    return next_id

# ================== Usuarios ==================

def leer_usuarios():
    with get_cursor() as cur:
        cur.execute("SELECT id, nombre, email, perfil, contrasena FROM usuarios;")
        rows = cur.fetchall()
        return [dict(r) for r in rows]

def hash_contrasena(contrasena):
    """Genera hash de contraseña usando bcrypt"""
    if not contrasena:
        return None
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(contrasena.encode('utf-8'), salt).decode('utf-8')

def verificar_contrasena(contrasena_plana, contrasena_hash):
    """Verifica si la contraseña coincide con el hash (maneja texto plano y bcrypt)"""
    
    if not contrasena_hash or not contrasena_plana:
        return False
    
    try:
        # Convertir a string seguro
        hash_str = str(contrasena_hash)
        
        # Si parece hash bcrypt (comienza con $2b$)
        if hash_str.startswith('$2b$'):
            
            try:
                resultado = bcrypt.checkpw(
                    contrasena_plana.encode('utf-8'), 
                    hash_str.encode('utf-8')
                )
                
                return resultado
            except Exception as bcrypt_err:
                return False
        else:  
            resultado = hash_str == contrasena_plana
            
            return resultado
            
    except Exception as e:
        return False

# DataBase.py - Verifica esta función
def obtener_usuario_por_credenciales(email, contrasena):
    """Verifica credenciales del usuario usando verificar_contrasena"""
    
    conn = get_connection()
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.DictCursor) as cur:
            # Obtener usuario
            cur.execute("""
                SELECT id, nombre, email, perfil, contrasena 
                FROM usuarios 
                WHERE email = %s
            """, (email,))
            
            user = cur.fetchone()
            
            if user:
                # Usar verificar_contrasena que maneja texto plano y bcrypt
                if verificar_contrasena(contrasena, user['contrasena']):
                    return {
                        "id": user["id"],
                        "nombre": user["nombre"],
                        "email": user["email"],
                        "perfil": user["perfil"]
                    }
                else:
                    return None
            else:
                return None
                
    except Exception as e:
        return None
    finally:
        conn.close()

def obtener_usuario_por_id(user_id):
    """Obtiene usuario por ID"""
    with get_cursor() as cur:
        cur.execute(
            "SELECT id, nombre, email, perfil FROM usuarios WHERE id = %s;", 
            (user_id,)
        )
        row = cur.fetchone()
        return dict(row) if row else None

def insertar_usuario(usuario):
    """
    Inserta un usuario validando unicidad de email y nombre (case-insensitive).
    Lanza ValueError con mensaje claro si ya existe.
    """
    with get_cursor() as cur:
        nombre = (usuario.get("nombre") or "").strip()
        email = (usuario.get("email") or "").strip()
        contrasena_plana = usuario.get("contrasena", "")

        # Validaciones de unicidad (case-insensitive)
        cur.execute("SELECT 1 FROM usuarios WHERE LOWER(email) = LOWER(%s) LIMIT 1;", (email,))
        if cur.fetchone():
            raise ValueError("Ya existe un usuario con ese correo")

        cur.execute("SELECT 1 FROM usuarios WHERE LOWER(nombre) = LOWER(%s) LIMIT 1;", (nombre,))
        if cur.fetchone():
            raise ValueError("Ya existe un usuario con ese nombre")

        # Hash de la contraseña
        contrasena_hash = hash_contrasena(contrasena_plana) if contrasena_plana else None

        # Obtener próximo ID sincronizado
        next_id = obtener_proximo_id_sincronizado('usuarios', cur)
        
        cur.execute(
            "INSERT INTO usuarios (id, nombre, email, perfil, contrasena) VALUES (%s, %s, %s, %s, %s) RETURNING id, nombre, email, perfil;",
            (next_id, nombre, email, usuario["perfil"], contrasena_hash)
        )
        row = cur.fetchone()
        return dict(row)
    
def actualizar_usuario(email, data):
    with get_cursor() as cur:
        # Obtener usuario actual primero
        cur.execute("SELECT * FROM usuarios WHERE LOWER(email) = LOWER(%s);", (email,))
        usuario_actual = cur.fetchone()
        
        if not usuario_actual:
            return None
        
        # Validar unicidad de nombre si viene
        nuevo_nombre = data.get("nombre")
        if nuevo_nombre and str(nuevo_nombre).strip():
            cur.execute(
                """
                SELECT 1 FROM usuarios
                WHERE LOWER(nombre) = LOWER(%s)
                  AND LOWER(email) <> LOWER(%s)
                LIMIT 1;
                """,
                (str(nuevo_nombre).strip(), email)
            )
            if cur.fetchone():
                raise ValueError("Ya existe un usuario con ese nombre")
        
        # Preparar datos para actualizar
        nombre = data.get("nombre", usuario_actual["nombre"])
        perfil = data.get("perfil", usuario_actual["perfil"])
        nueva_contrasena = data.get("contrasena")
        
        # Si hay nueva contraseña, hacer hash
        contrasena_hash = None
        if nueva_contrasena:
            contrasena_hash = hash_contrasena(nueva_contrasena)
        
        if contrasena_hash:
            cur.execute(
                "UPDATE usuarios SET nombre=%s, perfil=%s, contrasena=%s WHERE LOWER(email)=LOWER(%s) RETURNING id, nombre, email, perfil;",
                (nombre, perfil, contrasena_hash, email)
            )
        else:
            cur.execute(
                "UPDATE usuarios SET nombre=%s, perfil=%s WHERE LOWER(email)=LOWER(%s) RETURNING id, nombre, email, perfil;",
                (nombre, perfil, email)
            )
        
        row = cur.fetchone()
        return dict(row) if row else None

# database.py - Busca la función cambiar_contrasena_usuario y asegúrate de que tenga esto:

@with_retry(max_retries=3)
def cambiar_contrasena_usuario(email, contrasena_actual, nueva_contrasena):
    """Cambia la contraseña del usuario verificando la actual"""
    with get_cursor() as cur:
        # Obtener usuario y contraseña actual
        cur.execute(
            "SELECT id, contrasena, nombre FROM usuarios WHERE LOWER(email) = LOWER(%s);", 
            (email,)
        )
        usuario = cur.fetchone()
        
        if not usuario:
            return {"error": "Usuario no encontrado"}
        
        # Verificar contraseña actual
        if not verificar_contrasena(contrasena_actual, usuario["contrasena"]):
            return {"error": "Contraseña actual incorrecta"}
        
        # Validar que la nueva contraseña no sea igual a la anterior
        if verificar_contrasena(nueva_contrasena, usuario["contrasena"]):
            return {"error": "La nueva contraseña no puede ser igual a la actual"}
        
        # Validar longitud mínima
        if len(nueva_contrasena) < 6:
            return {"error": "La contraseña debe tener al menos 6 caracteres"}
        
        # Hash de nueva contraseña
        nueva_contrasena_hash = hash_contrasena(nueva_contrasena)
        
        # Actualizar contraseña
        cur.execute(
                "UPDATE usuarios SET contrasena = %s WHERE id = %s RETURNING id, nombre, email;",
                (nueva_contrasena_hash, usuario["id"])
            )
        
        actualizado = cur.fetchone()
        
        if actualizado:
            # Registrar en historial
            try:
                cur.execute(
                    """
                    INSERT INTO historial (accion, usuario_id, usuario_nombre, detalles)
                    VALUES (%s, %s, %s, %s)
                    """,
                    ("cambio_contrasena", usuario["id"], usuario["nombre"], "Usuario cambió su contraseña")
                )
            except Exception as e:
                print(f"Advertencia: Error registrando cambio de contraseña en historial: {e}")
            
            return {"success": True, "mensaje": "Contraseña actualizada exitosamente"}
        
        return {"error": "No se pudo actualizar la contraseña"}

@with_retry(max_retries=3)
def reset_contrasena_por_admin(email_usuario, nueva_contrasena):
    """Resetea la contraseña de un usuario (solo admin)"""
    with get_cursor() as cur:
        # Verificar que el usuario existe
        cur.execute(
            "SELECT id, nombre FROM usuarios WHERE LOWER(email) = LOWER(%s);", 
            (email_usuario,)
        )
        usuario = cur.fetchone()
        
        if not usuario:
            return {"error": "Usuario no encontrado"}
        
        # Hash de nueva contraseña
        nueva_contrasena_hash = hash_contrasena(nueva_contrasena)
        
        # Actualizar contraseña
        cur.execute(
            "UPDATE usuarios SET contrasena = %s WHERE id = %s RETURNING id, nombre, email;",
            (nueva_contrasena_hash, usuario["id"])
        )
        
        actualizado = cur.fetchone()
        
        if actualizado:
            # Registrar en historial
            try:
                cur.execute(
                    """
                    INSERT INTO historial (accion, usuario_id, usuario_nombre, detalles)
                    VALUES (%s, %s, %s, %s)
                    """,
                    ("reset_contrasena", usuario["id"], usuario["nombre"], "Administrador reseteó la contraseña")
                )
            except Exception as e:
                print(f"Advertencia: Error registrando reset de contraseña en historial: {e}")
            
            return {"success": True, "mensaje": "Contraseña reseteada exitosamente"}
        
        return {"error": "No se pudo resetear la contraseña"}

def actualizar_usuario(email, data):
    with get_cursor() as cur:
        # Validar unicidad de nombre si viene
        nuevo_nombre = data.get("nombre")
        if nuevo_nombre and str(nuevo_nombre).strip():
            cur.execute(
                """
                SELECT 1 FROM usuarios
                WHERE LOWER(nombre) = LOWER(%s)
                  AND LOWER(email) <> LOWER(%s)
                LIMIT 1;
                """,
                (str(nuevo_nombre).strip(), email)
            )
            if cur.fetchone():
                raise ValueError("Ya existe un usuario con ese nombre")

        cur.execute(
            "UPDATE usuarios SET nombre=%s, perfil=%s, contrasena=%s WHERE email=%s RETURNING *",
            (data.get("nombre"), data.get("perfil"), data.get("contrasena"), email)
        )
        row = cur.fetchone()
        return dict(row) if row else None

def eliminar_usuario(email):
    with get_cursor() as cur:
        cur.execute("DELETE FROM usuarios WHERE email=%s RETURNING email;", (email,))
        deleted = cur.fetchone()
        return bool(deleted)

# ================== Salas / materiales ==================

def leer_salas():
    with get_cursor() as cur:
        cur.execute("SELECT * FROM materiales ORDER BY id;")
        rows = cur.fetchall()
        return [dict(row) for row in rows]

def insertar_material_atomico(material):
    """Inserta material usando ID sincronizado (atómico)"""
    with get_cursor() as cur:
        # Obtener próximo ID sincronizado
        next_id = obtener_proximo_id_sincronizado('materiales', cur)
        
        cur.execute(
            """
            INSERT INTO materiales (id, sala, nombre_especies, cantidad, unidad, profesor) 
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING *;
            """,
            (next_id, material["SALA"], material["NOMBRE ESPECIES"], material["CANTIDAD"], 
             material.get("unidad", "unidad"), material.get("profesor"))
        )
        row = cur.fetchone()
        return dict(row)

def eliminar_material_atomico(sala, nombre, profesor=None):
    """Elimina material atómicamente"""
    with get_cursor() as cur:
        if profesor:
            cur.execute(
                "DELETE FROM materiales WHERE sala=%s AND nombre_especies=%s AND profesor=%s RETURNING id;",
                (sala, nombre, profesor)
            )
        else:
            cur.execute(
                "DELETE FROM materiales WHERE sala=%s AND nombre_especies=%s RETURNING id;",
                (sala, nombre)
            )
        deleted = cur.fetchone()
        return bool(deleted)

# ================== Encargados ==================

def obtener_encargados():
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT e.id, e.nombre, e.encargado_id,
                   u.nombre AS encargado_nombre, u.email AS encargado_email
            FROM encargados e
            LEFT JOIN usuarios u ON u.id = e.encargado_id
            ORDER BY e.nombre ASC;
            """
        )
        rows = cur.fetchall() or []
        return [dict(r) for r in rows]

def upsert_encargado(nombre, encargado_id):
    """
    Crea o actualiza la relación de encargado por nombre de sala (case-insensitive).
    """
    with get_cursor() as cur:
        nombre_norm = (nombre or "").strip()
        if not nombre_norm:
            raise ValueError("Nombre inválido")

        cur.execute("SELECT * FROM encargados WHERE LOWER(nombre) = LOWER(%s) LIMIT 1;", (nombre_norm,))
        row = cur.fetchone()
        if row:
            cur.execute(
                "UPDATE encargados SET encargado_id = %s WHERE id = %s RETURNING *;",
                (encargado_id, row["id"]) 
            )
            updated = cur.fetchone()
            return dict(updated) if updated else dict(row)

        # Obtener próximo ID sincronizado
        next_id = obtener_proximo_id_sincronizado('encargados', cur)
        
        cur.execute(
            "INSERT INTO encargados (id, nombre, encargado_id) VALUES (%s, %s, %s) RETURNING *;",
            (next_id, nombre_norm, encargado_id)
        )
        inserted = cur.fetchone()
        return dict(inserted) if inserted else {"id": next_id, "nombre": nombre_norm, "encargado_id": encargado_id}

def renombrar_encargado_nombre(sala_actual, nueva_sala):
    with get_cursor() as cur:
        old_name = (sala_actual or "").strip()
        new_name = (nueva_sala or "").strip()
        if not old_name or not new_name:
            return 0
        cur.execute(
            "UPDATE encargados SET nombre = %s WHERE LOWER(nombre) = LOWER(%s) RETURNING id;",
            (new_name, old_name)
        )
        rows = cur.fetchall() or []
        return len(rows)

def eliminar_encargado_por_nombre(nombre):
    with get_cursor() as cur:
        nom = (nombre or "").strip()
        if not nom:
            return 0
        cur.execute("DELETE FROM encargados WHERE LOWER(nombre) = LOWER(%s) RETURNING id;", (nom,))
        rows = cur.fetchall() or []
        return len(rows)

def obtener_salas():
    with get_cursor() as cur:
        cur.execute("SELECT * FROM salas ORDER BY id;")
        rows = cur.fetchall()
        return [dict(row) for row in rows]

def obtener_salas_por_sala(sala):
    with get_cursor() as cur:
        cur.execute("SELECT * FROM salas WHERE sala = %s ORDER BY id;", (sala,))
        rows = cur.fetchall()
        return [dict(row) for row in rows]

def obtener_sala_por_id(id_sala):
    with get_cursor() as cur:
        cur.execute("SELECT * FROM salas WHERE id = %s;", (id_sala,))
        row = cur.fetchone()
        return dict(row) if row else None

def actualizar_sala_por_id(id_sala, motivo_cambio=None, fecha_cambio=None, lugar_cambio=None, fecha_ultima_modificacion=None, responsable_actualizacion=None):
    with get_cursor() as cur:
        query = """
            UPDATE salas
            SET
                motivo_cambio = COALESCE(%s, motivo_cambio),
                fecha_cambio = COALESCE(%s, fecha_cambio),
                lugar_cambio = COALESCE(%s, lugar_cambio),
                responsable_actualizacion = COALESCE(%s, responsable_actualizacion),
                fecha_ultima_modificacion = COALESCE(%s, NOW())
            WHERE id = %s
            RETURNING *;
        """

        cur.execute(query, (
            motivo_cambio,
            fecha_cambio,
            lugar_cambio,
            responsable_actualizacion,
            fecha_ultima_modificacion,
            id_sala
        ))

        updated = cur.fetchone()
        return dict(updated) if updated else None
            
def obtener_usuarios():
    with get_cursor() as cur:
        cur.execute("SELECT * FROM usuarios ORDER BY id;")
        rows = cur.fetchall()
        return [dict(row) for row in rows]

def guardar_salas(salas):
    """Versión atómica de guardar salas"""
    with get_cursor() as cur:
        cur.execute("DELETE FROM materiales;")
        for s in salas:
            # Obtener próximo ID sincronizado para materiales
            next_id = obtener_proximo_id_sincronizado('materiales', cur)
            
            cur.execute(
                "INSERT INTO materiales (id, sala, nombre_especies, cantidad, unidad, profesor) VALUES (%s, %s, %s, %s, %s, %s)",
                (next_id, s["SALA"], s["NOMBRE ESPECIES"], s["CANTIDAD"], s.get("unidad"), s.get("profesor"))
            )
        return True

# Función para crear materiales de forma masiva en postman (versión atómica)
def guardar_materiales_atomicos(materiales):
    with get_cursor() as cur:
        for m in materiales:
            # Usar el ID proporcionado o calcular uno si no existe
            material_id = m.get("id")
            if not material_id:
                material_id = obtener_proximo_id_sincronizado('materiales', cur)
            
            cur.execute(
                """
                INSERT INTO materiales (id, nombre_especies)
                VALUES (%s, %s)
                ON CONFLICT (id) DO UPDATE SET nombre_especies = EXCLUDED.nombre_especies;
                """,
                (material_id, m["NOMBRE ESPECIES"])
            )
        return {"status": "ok", "message": f"{len(materiales)} materiales guardados."}

#---------------------------------------------------------------------------
def cargar_salas_masivo_atomico(data):
    """Carga masiva atómica de salas"""
    with get_cursor() as cur:
        salas_agregadas = 0
        for item in data:
            cantidad = item.get("CANTIDAD", 0) or 0
            if isinstance(cantidad, str):
                try:
                    cantidad = int(cantidad)
                except ValueError:
                    cantidad = 0

            id_material = item.get("id_material", 0) or 0
            if isinstance(id_material, str):
                try:
                    id_material = int(id_material)
                except ValueError:
                    id_material = 0

            # Obtener próximo ID sincronizado para salas
            next_id = obtener_proximo_id_sincronizado('salas', cur)
            
            cur.execute(
                """
                INSERT INTO salas (
                    id, sala, fecha_incorporacion, responsable_incorporacion,
                    id_material, descripcion_material, cantidad, estado, observaciones,
                    item, empresa, fecha, nro_factura, fecha_baja, motivo_cambio,
                    fecha_cambio, lugar_cambio, responsable_actualizacion, fecha_ultima_modificacion
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    next_id,
                    item.get("SALA") or "Sin nombre",
                    None,  # fecha_incorporacion
                    item.get("RESPONSABLE DE LA INCORORACIÓN") or "",
                    id_material,
                    item.get("DESCRIPCIÓN MATERIAL") or "",
                    cantidad,
                    item.get("ESTADO") or "",
                    item.get("OBSERVACIONES") or "",
                    item.get("Item") or "",
                    item.get("Empresa") or "",
                    None,  # fecha
                    item.get("nº de Factura") or "",
                    None,  # fecha_baja
                    item.get("MOTIVO DE CAMBIO") or "",
                    None,  # fecha_cambio
                    item.get("LUGAR DE CAMBIO") or "",
                    item.get("RESPONSABLE DE ACTUALIZACIÓN") or "",
                    None  # fecha_ultima_modificacion
                )
            )
            salas_agregadas += 1
        
        return salas_agregadas

def leer_salas2():
    with get_cursor() as cur:
        cur.execute("SELECT * FROM salas ORDER BY id;")
        rows = cur.fetchall()
        return [dict(row) for row in rows]

# Retorna todos los materiales y su ID
def obtener_materiales():
    with get_cursor() as cur:
        cur.execute("SELECT id, nombre_especies FROM materiales ORDER BY id;")
        rows = cur.fetchall()
        return [dict(row) for row in rows]

# Retorna el material según su ID
def obtener_material_por_id(id_material):
    with get_cursor() as cur:
        cur.execute("SELECT id, nombre_especies FROM materiales WHERE id = %s;", (id_material,))
        row = cur.fetchone()
        return dict(row) if row else None

# Editar información de un material en una sala (versión atómica)
@with_retry(max_retries=3)
def actualizar_sala_general_atomico(id_sala, **kwargs):
    with get_cursor() as cur:
        campos = [
            "sala", "fecha_incorporacion", "responsable_incorporacion", "id_material",
            "descripcion_material", "cantidad", "estado", "observaciones", "item",
            "empresa", "fecha", "nro_factura", "fecha_baja", "motivo_cambio",
            "fecha_cambio", "lugar_cambio", "responsable_actualizacion", "fecha_ultima_modificacion"
        ]
        sets = []
        values = []
        for campo in campos:
            if campo in kwargs and kwargs[campo] is not None:
                sets.append(f"{campo} = %s")
                values.append(kwargs[campo])
        if not sets:
            return None
        
        query = f"""
            UPDATE salas SET {', '.join(sets)} WHERE id = %s RETURNING *;
        """
        values.append(id_sala)
        
        cur.execute(query, tuple(values))
        updated = cur.fetchone()
        return dict(updated) if updated else None

@with_retry(max_retries=3)
def dar_baja_sala_por_id_atomico(id_sala, responsable_actualizacion=None):
    """
    En lugar de eliminar la fila, establece la cantidad a 0 atómicamente.
    AHORA CON VALIDACIÓN: No permite baja si hay préstamos activos.
    """
    with get_cursor() as cur:
        # Verificar préstamos activos
        cur.execute(
            """
            SELECT 1 FROM prestamos 
            WHERE sala_item_id = %s AND fecha_devolucion_real IS NULL 
            LIMIT 1;
            """, 
            (id_sala,)
        )
        if cur.fetchone():
            # Lanzamos un error que el Backend capturará y enviará al Frontend
            raise ValueError("No se puede dar de baja: Este material tiene préstamos activos pendientes de devolución.")

        # Bloquear la fila para evitar condiciones de carrera
        cur.execute("SELECT cantidad, observaciones FROM salas WHERE id = %s FOR UPDATE;", (id_sala,))
        row = cur.fetchone()
        if not row:
            return None

        prev_cant = row.get("cantidad") if isinstance(row, dict) else row[0]
        prev_obs = row.get("observaciones") if isinstance(row, dict) else (row[1] if len(row) > 1 else None)

        nota = f"Cantidad anterior: {prev_cant}"
        if prev_obs and str(prev_obs).strip():
            nueva_obs = f"{prev_obs} | {nota}"
        else:
            nueva_obs = nota

        cur.execute(
            """
            UPDATE salas
            SET cantidad = 0,
                observaciones = %s,
                estado = 'Dado de baja',
                fecha_baja = NOW(),
                fecha_ultima_modificacion = NOW(),
                responsable_actualizacion = COALESCE(%s, responsable_actualizacion)
            WHERE id = %s
            RETURNING *;
            """,
            (nueva_obs, responsable_actualizacion, id_sala)
        )

        updated = cur.fetchone()
        return dict(updated) if updated else None

@with_retry(max_retries=3)
def crear_material_atomico(nombre_especies):
    """Versión atómica de crear material"""
    with get_cursor() as cur:
        nombre_norm = (nombre_especies or "").strip()
        if not nombre_norm:
            raise ValueError("Nombre inválido")

        # Validar unicidad (case-insensitive)
        cur.execute("SELECT 1 FROM materiales WHERE LOWER(nombre_especies) = LOWER(%s) LIMIT 1;", (nombre_norm,))
        if cur.fetchone():
            raise ValueError("Ya existe un material con ese nombre")

        # Obtener próximo ID sincronizado
        next_id = obtener_proximo_id_sincronizado('materiales', cur)
        
        cur.execute(
            "INSERT INTO materiales (id, nombre_especies) VALUES (%s, %s) RETURNING *;",
            (next_id, nombre_norm)
        )

        new_material = cur.fetchone()
        return dict(new_material) if new_material else None

def crear_material(nombre_especies):
    """Función original manteniendo compatibilidad"""
    return crear_material_atomico(nombre_especies)

@with_retry(max_retries=3)
def editar_material_atomico(id_material, nuevo_nombre):
    """Versión atómica de editar material"""
    with get_cursor() as cur:
        nombre_norm = (nuevo_nombre or "").strip()
        if not nombre_norm:
            raise ValueError("Nombre inválido")

        # Validar unicidad excluyendo el mismo id
        cur.execute("SELECT 1 FROM materiales WHERE LOWER(nombre_especies)=LOWER(%s) AND id <> %s LIMIT 1;", 
                   (nombre_norm, id_material))
        if cur.fetchone():
            raise ValueError("Ya existe un material con ese nombre")

        cur.execute("UPDATE materiales SET nombre_especies = %s WHERE id = %s RETURNING *;", 
                   (nombre_norm, id_material))
        updated = cur.fetchone()
        return dict(updated) if updated else None

@with_retry(max_retries=3)
def eliminar_material_cascada_atomico(id_material):
    """Versión atómica de eliminación en cascada"""
    with get_cursor() as cur:
        # Eliminar primero los registros en salas que referencian este material
        cur.execute("DELETE FROM salas WHERE id_material = %s RETURNING id;", (id_material,))
        salas_deleted = cur.fetchall() or []
        
        # Luego eliminar el material del catálogo
        cur.execute("DELETE FROM materiales WHERE id = %s RETURNING id;", (id_material,))
        material_deleted = cur.fetchone()
        
        return {
            "material_eliminado": bool(material_deleted),
            "registros_salas_eliminados": len(salas_deleted)
        }

@with_retry(max_retries=3)
def editar_material_en_sala_atomico(id_sala, **kwargs):
    """Versión atómica de editar material en sala"""
    with get_cursor() as cur:
        # Bloquear la fila para evitar condiciones de carrera
        cur.execute("SELECT 1 FROM salas WHERE id = %s FOR UPDATE;", (id_sala,))
        if not cur.fetchone():
            return None

        query = """
            UPDATE salas
            SET
                descripcion_material = COALESCE(%s, descripcion_material),
                cantidad = COALESCE(%s, cantidad),
                estado = COALESCE(%s, estado),
                observaciones = COALESCE(%s, observaciones),
                item = COALESCE(%s, item),
                empresa = COALESCE(%s, empresa),
                fecha = COALESCE(%s, fecha),
                nro_factura = COALESCE(%s, nro_factura),
                responsable_actualizacion = COALESCE(%s, responsable_actualizacion),
                fecha_ultima_modificacion = NOW()
            WHERE id = %s
            RETURNING *;
        """

        cur.execute(query, (
            kwargs.get("descripcion_material"),
            kwargs.get("cantidad"),
            kwargs.get("estado"),
            kwargs.get("observaciones"),
            kwargs.get("item"),
            kwargs.get("empresa"),
            kwargs.get("fecha"),
            kwargs.get("nro_factura"),
            kwargs.get("responsable_actualizacion"),
            id_sala
        ))

        updated = cur.fetchone()
        return dict(updated) if updated else None

@with_retry(max_retries=3)
def crear_sala_atomica(sala, fecha_incorporacion=None, responsable_incorporacion=None,
                      id_material=None, descripcion_material=None, cantidad=None,
                      estado=None, observaciones=None, item=None, empresa=None,
                      fecha=None, nro_factura=None, fecha_baja=None,
                      motivo_cambio=None, fecha_cambio=None, lugar_cambio=None,
                      responsable_actualizacion=None, fecha_ultima_modificacion=None):
    """Versión atómica de crear sala"""
    with get_cursor() as cur:
        sala_norm = (sala or "").strip()
        estado_norm = str(estado or "").strip().lower()
        id_mat_empty = (id_material is None) or (isinstance(id_material, str) and id_material.strip() == "") or (isinstance(id_material, (int, float)) and id_material == 0)
        
        if id_mat_empty and estado_norm == 'crear sala':
            cur.execute("SELECT 1 FROM salas WHERE LOWER(sala) = LOWER(%s) LIMIT 1;", (sala_norm,))
            if cur.fetchone():
                raise ValueError("Ya existe una sala con ese nombre")

        # Obtener próximo ID sincronizado
        next_id = obtener_proximo_id_sincronizado('salas', cur)
        
        cur.execute(
            """
            INSERT INTO salas (
                id, sala, fecha_incorporacion, responsable_incorporacion,
                id_material, descripcion_material, cantidad, estado, observaciones,
                item, empresa, fecha, nro_factura, fecha_baja, motivo_cambio,
                fecha_cambio, lugar_cambio, responsable_actualizacion, fecha_ultima_modificacion
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) 
            RETURNING *;
            """,
            (next_id, sala_norm, fecha_incorporacion, responsable_incorporacion,
             id_material, descripcion_material, cantidad, estado, observaciones,
             item, empresa, fecha, nro_factura, fecha_baja, motivo_cambio,
             fecha_cambio, lugar_cambio, responsable_actualizacion, fecha_ultima_modificacion)
        )

        new_sala = cur.fetchone()
        return dict(new_sala) if new_sala else None

@with_retry(max_retries=3)
def renombrar_sala_atomico(sala_actual, nueva_sala):
    """Versión atómica de renombrar sala"""
    with get_cursor() as cur:
        old_name = (sala_actual or "").strip()
        new_name = (nueva_sala or "").strip()
        if not old_name or not new_name:
            raise ValueError("Se requieren nombres de sala válidos")

        if old_name.lower() == new_name.lower():
            return 0

        # Validar que no exista ya la nueva sala
        cur.execute("SELECT 1 FROM salas WHERE LOWER(sala) = LOWER(%s) LIMIT 1;", (new_name,))
        if cur.fetchone():
            raise ValueError("Ya existe una sala con ese nombre")

        # Bloquear todas las filas de esa sala para actualización atómica
        cur.execute(
            "UPDATE salas SET sala = %s, fecha_ultima_modificacion = NOW() WHERE LOWER(sala) = LOWER(%s) RETURNING id;",
            (new_name, old_name)
        )
        updated_rows = cur.fetchall() or []
        return len(updated_rows)

@with_retry(max_retries=3)
def eliminar_sala_por_nombre_atomico(nombre_sala):
    """Versión atómica de eliminar sala por nombre"""
    with get_cursor() as cur:
        nombre = (nombre_sala or "").strip()
        if not nombre:
            raise ValueError("Nombre de sala inválido")

        cur.execute("DELETE FROM salas WHERE LOWER(sala) = LOWER(%s) RETURNING id;", (nombre,))
        deleted = cur.fetchall() or []
        return len(deleted)

# ================== HISTORIAL ==================

def obtener_historial():
    with get_cursor() as cur:
        cur.execute('''
            SELECT h.*, u.nombre as usuario_nombre_completo 
            FROM historial h 
            LEFT JOIN usuarios u ON h.usuario_id = u.id 
            ORDER BY h.fecha_accion DESC
        ''')
        rows = cur.fetchall()
        return [dict(row) for row in rows]

def registrar_en_historial(accion, usuario_id, usuario_nombre, sala, material_id, material_nombre, detalles):
    with get_cursor() as cur:
        cur.execute('''
            INSERT INTO historial (accion, usuario_id, usuario_nombre, sala, material_id, material_nombre, detalles)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        ''', (accion, usuario_id, usuario_nombre, sala, material_id, material_nombre, detalles))
        return True

def crear_tabla_historial():
    """Función para crear la tabla de historial si no existe"""
    with get_cursor() as cur:
        cur.execute('''
            CREATE TABLE IF NOT EXISTS historial (
                id SERIAL PRIMARY KEY,
                accion VARCHAR(100) NOT NULL,
                usuario_id INTEGER NOT NULL,
                usuario_nombre VARCHAR(100) NOT NULL,
                sala VARCHAR(100),
                material_id INTEGER,
                material_nombre VARCHAR(200),
                detalles TEXT,
                fecha_accion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        print("Tabla 'historial' creada o ya existe")
        return True

# ================== PRESTAMOS ==================

def crear_tabla_prestamos():
    """Crea la tabla para préstamos a personas externas"""
    with get_cursor() as cur:
        cur.execute('''
            CREATE TABLE IF NOT EXISTS prestamos (
                id SERIAL PRIMARY KEY,
                sala_item_id INTEGER NOT NULL REFERENCES salas(id),
                cantidad_prestada INTEGER NOT NULL DEFAULT 1,
                prestatario_nombre VARCHAR(255) NOT NULL,
                prestatario_contacto VARCHAR(100),
                fecha_prestamo TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                fecha_devolucion_esperada DATE NOT NULL,
                fecha_devolucion_real TIMESTAMP NULL,
                usuario_id_bibliotecario INTEGER REFERENCES usuarios(id)
            )
        ''')
        print("Tabla 'prestamos' creada o ya existe")
        return True

@with_retry(max_retries=3)
def verificar_stock_disponible(sala_item_id):
    """Verifica stock disponible atómicamente"""
    with get_cursor() as cur:
        # Bloquear la fila para lectura consistente
        cur.execute("SELECT cantidad FROM salas WHERE id = %s FOR UPDATE;", (sala_item_id,))
        fila = cur.fetchone()
        if not fila:
            raise Exception("Item de sala no encontrado")
        
        try:
            return int(fila["cantidad"])
        except (ValueError, TypeError):
            return 0

@with_retry(max_retries=3)
def crear_prestamo_atomico(sala_item_id, cantidad, nombre, contacto, fecha_devolucion, 
                          bibliotecario_id, bibliotecario_nombre):
    """Operación atómica para crear préstamo"""
    with get_cursor() as cur:
        # 1. Bloquear fila de sala para evitar condiciones de carrera
        cur.execute("SELECT cantidad, estado FROM salas WHERE id = %s FOR UPDATE;", (sala_item_id,))
        fila = cur.fetchone()
        if not fila:
            raise Exception("Item de sala no encontrado")

        # 2. Verificar stock disponible
        try:
            stock_actual = int(fila["cantidad"])
        except (ValueError, TypeError):
            stock_actual = 0
        
        if stock_actual < cantidad:
            return {"error": "Stock insuficiente"}

        # 3. Obtener próximo ID sincronizado para préstamos
        next_id = obtener_proximo_id_sincronizado('prestamos', cur)
        
        # 4. Crear préstamo
        try:
            cur.execute(
                """
                INSERT INTO prestamos 
                (id, sala_item_id, cantidad_prestada, prestatario_nombre, prestatario_contacto, 
                 fecha_devolucion_esperada, usuario_id_bibliotecario)
                VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING *;
                """,
                (next_id, sala_item_id, cantidad, nombre, contacto, fecha_devolucion, bibliotecario_id)
            )
            nuevo_prestamo = cur.fetchone()
        except Exception as insert_err:
            # Si falla por duplicado de ID, intentar con nextval
            if "duplicate key" in str(insert_err).lower():
                try:
                    # Intentar con nextval de la secuencia
                    cur.execute(
                        """
                        INSERT INTO prestamos 
                        (sala_item_id, cantidad_prestada, prestatario_nombre, prestatario_contacto, 
                         fecha_devolucion_esperada, usuario_id_bibliotecario)
                        VALUES (%s, %s, %s, %s, %s, %s) RETURNING *;
                        """,
                        (sala_item_id, cantidad, nombre, contacto, fecha_devolucion, bibliotecario_id)
                    )
                    nuevo_prestamo = cur.fetchone()
                except Exception as retry_err:
                    raise Exception(f"No se pudo insertar préstamo: {retry_err}")
            else:
                raise insert_err

        # 5. Actualizar stock - IMPORTANTE: responsable_actualizacion debe ser INTEGER (ID de usuario)
        nueva_cantidad = stock_actual - cantidad
        nuevo_estado = "Prestado" if nueva_cantidad <= 0 else fila["estado"]
        
        # Convertir bibliotecario_nombre a ID si es necesario
        # Primero intentar obtener el ID del usuario por su nombre
        usuario_id_val = None
        if bibliotecario_nombre and not isinstance(bibliotecario_nombre, (int, float)):
            try:
                cur.execute("SELECT id FROM usuarios WHERE nombre = %s OR email = %s LIMIT 1;", 
                           (bibliotecario_nombre, bibliotecario_nombre))
                usuario_row = cur.fetchone()
                if usuario_row:
                    usuario_id_val = usuario_row['id']
            except Exception:
                pass
        
        # Si no encontramos el ID por nombre, usar bibliotecario_id directamente
        if usuario_id_val is None:
            usuario_id_val = bibliotecario_id
        
        cur.execute(
            """
            UPDATE salas 
            SET cantidad = %s,
                estado = %s,
                fecha_ultima_modificacion = NOW(),
                responsable_actualizacion = %s
            WHERE id = %s;
            """,
            (str(nueva_cantidad), nuevo_estado, usuario_id_val, sala_item_id)
        )

        # 6. Registrar en historial
        try:
            cur.execute(
                """
                INSERT INTO historial (accion, usuario_id, usuario_nombre, sala, material_id, material_nombre, detalles)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                ("prestamo_externo", bibliotecario_id, bibliotecario_nombre, 
                 None, None, None,
                 f"Prestado a {nombre} hasta {fecha_devolucion}")
            )
        except Exception as hist_err:
            print(f"Advertencia: Error registrando en historial: {hist_err}")
            # No revertir el préstamo por error en historial

        return {"prestamo": dict(nuevo_prestamo)}
    
def modificar_cantidad_sala(sala_item_id, cantidad_delta, responsable_actualizacion=None):
    """
    Modifica la cantidad de un item en la tabla 'salas' atómicamente.
    """
    with get_cursor() as cur:
        # Bloquear la fila para evitar condiciones de carrera
        cur.execute("SELECT cantidad, estado, responsable_actualizacion FROM salas WHERE id = %s FOR UPDATE;", (sala_item_id,))
        fila = cur.fetchone()
        if not fila:
            raise Exception("Item de sala no encontrado")

        try:
            cantidad_actual = int(fila["cantidad"])
        except (ValueError, TypeError):
            cantidad_actual = 0
        
        nueva_cantidad = cantidad_actual + cantidad_delta
        
        nuevo_estado = fila["estado"]
        if nueva_cantidad <= 0:
            nuevo_estado = "Prestado"
        elif fila["estado"] == "Prestado" and nueva_cantidad > 0:
            nuevo_estado = "Bueno"

        # Obtener el responsable actual si no se proporciona uno nuevo
        responsable_val = responsable_actualizacion
        
        # Si no se proporciona responsable, usar el existente o un valor por defecto
        if responsable_val is None:
            # Usar el valor existente si está disponible
            responsable_val = fila.get("responsable_actualizacion")
            
            # Si aún es None, usar un valor por defecto (ej: 1 para admin)
            if responsable_val is None:
                # Buscar algún usuario administrador
                try:
                    cur.execute("SELECT id FROM usuarios WHERE perfil ILIKE '%admin%' OR perfil ILIKE '%director%' LIMIT 1;")
                    admin_row = cur.fetchone()
                    if admin_row:
                        responsable_val = admin_row['id']
                    else:
                        # Si no hay admin, usar el primer usuario
                        cur.execute("SELECT id FROM usuarios ORDER BY id LIMIT 1;")
                        user_row = cur.fetchone()
                        responsable_val = user_row['id'] if user_row else 1
                except Exception:
                    responsable_val = 1  # Valor por defecto
        else:
            # Si se proporciona un responsable, asegurarse de que sea un INTEGER válido
            if not isinstance(responsable_val, (int, float)):
                try:
                    # Intentar convertir a int si es un string numérico
                    if isinstance(responsable_val, str) and responsable_val.isdigit():
                        responsable_val = int(responsable_val)
                    else:
                        # Buscar ID por nombre
                        cur.execute("SELECT id FROM usuarios WHERE nombre = %s OR email = %s LIMIT 1;", 
                                   (responsable_val, responsable_val))
                        usuario_row = cur.fetchone()
                        if usuario_row:
                            responsable_val = usuario_row['id']
                        else:
                            # Si no encontramos, usar el responsable existente
                            responsable_val = fila.get("responsable_actualizacion", 1)
                except Exception:
                    responsable_val = fila.get("responsable_actualizacion", 1)

        # Asegurarse de que responsable_val no sea None
        if responsable_val is None:
            responsable_val = 1  # Valor por defecto

        cur.execute(
            """
            UPDATE salas 
            SET cantidad = %s,
                estado = %s,
                fecha_ultima_modificacion = NOW(),
                responsable_actualizacion = %s
            WHERE id = %s 
            RETURNING *;
            """,
            (str(nueva_cantidad), nuevo_estado, responsable_val, sala_item_id)
        )
        actualizado = cur.fetchone()
        return dict(actualizado)

def marcar_prestamo_devuelto_atomico(prestamo_id):
    """Versión atómica de marcar préstamo como devuelto"""
    with get_cursor() as cur:
        # Primero obtener información del préstamo para saber quién lo creó
        cur.execute("SELECT usuario_id_bibliotecario FROM prestamos WHERE id = %s;", (prestamo_id,))
        prestamo_row = cur.fetchone()
        
        responsable_id = None
        if prestamo_row and prestamo_row['usuario_id_bibliotecario']:
            responsable_id = prestamo_row['usuario_id_bibliotecario']
        
        # Marcar como devuelto
        cur.execute(
            "UPDATE prestamos SET fecha_devolucion_real = NOW() WHERE id = %s RETURNING *;",
            (prestamo_id,)
        )
        devuelto = cur.fetchone()
        
        # Devolver también el ID del responsable para usarlo en modificar_cantidad_sala
        return {
            "prestamo": dict(devuelto) if devuelto else None,
            "responsable_id": responsable_id
        }
        
def obtener_prestamos_activos():
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT p.*, s.sala, m.nombre_especies, u.nombre as nombre_bibliotecario
            FROM prestamos p
            LEFT JOIN salas s ON p.sala_item_id = s.id
            LEFT JOIN materiales m ON s.id_material = m.id
            LEFT JOIN usuarios u ON p.usuario_id_bibliotecario = u.id
            ORDER BY 
                CASE WHEN p.fecha_devolucion_real IS NULL THEN 0 ELSE 1 END, -- Pendientes primero
                p.fecha_devolucion_esperada DESC;
            """
        )
        prestamos = cur.fetchall()
        return [dict(p) for p in prestamos]

def obtener_prestamo_por_id(prestamo_id):
    with get_cursor() as cur:
        cur.execute("SELECT * FROM prestamos WHERE id = %s;", (prestamo_id,))
        prestamo = cur.fetchone()
        return dict(prestamo) if prestamo else None

# ================== FUNCIONES AUXILIARES ==================

def sincronizar_secuencias():
    """Sincroniza todas las secuencias de la base de datos"""
    with get_cursor() as cur:
        # Obtener todas las tablas con columnas serial
        cur.execute("""
            SELECT 
                table_name, 
                column_name,
                column_default
            FROM information_schema.columns 
            WHERE table_schema = 'public' 
            AND column_default LIKE 'nextval%'
            ORDER BY table_name, column_name;
        """)
        
        tablas_con_secuencia = cur.fetchall()
        
        for tabla in tablas_con_secuencia:
            table_name = tabla['table_name']
            column_name = tabla['column_name']
            
            try:
                # Obtener el nombre de la secuencia
                cur.execute(f"SELECT pg_get_serial_sequence('{table_name}', '{column_name}') as seq")
                seq_row = cur.fetchone()
                if not seq_row or not seq_row['seq']:
                    continue
                
                seq_name = seq_row['seq']
                
                # Obtener el valor máximo actual
                cur.execute(f"SELECT COALESCE(MAX({column_name}), 0) as max_val FROM {table_name}")
                max_row = cur.fetchone()
                max_val = int(max_row['max_val']) if max_row and 'max_val' in max_row else 0
                
                # Sincronizar la secuencia
                cur.execute(f"SELECT setval('{seq_name}', %s, true)", (max_val,))
                print(f"Sincronizada secuencia {seq_name} para {table_name}.{column_name} (max: {max_val})")
                
            except Exception as e:
                print(f"Error sincronizando secuencia para {table_name}.{column_name}: {e}")
                continue
        
        print("Sincronización de secuencias completada")


# Inicialización opcional al iniciar (evita conectar a DB durante import)
if str(os.getenv("DB_INIT_ON_START", "false")).lower() == "true":
    try:
        crear_tabla_historial()
        crear_tabla_prestamos()
        # Ejecutar sincronización de secuencias (opcional)
        # sincronizar_secuencias()
    except Exception as e:
        print(f"Advertencia: No se pudo inicializar tablas al inicio: {e}")