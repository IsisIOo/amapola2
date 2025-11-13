# Aquí se realizara la conexión a la base de datos PostgreSQL
import psycopg2
import psycopg2.extras
import os
from dotenv import load_dotenv

# Cargar variables de entorno desde el archivo .env
load_dotenv()

# Configurar conexión a PostgreSQL
def get_connection():
    return psycopg2.connect(
        database=os.getenv("DB_NAME"),
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        host=os.getenv("DB_HOST"),
        port=os.getenv("DB_PORT")
    )

# ================== Usuarios ==================

def leer_usuarios():
    conn = get_connection()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    cur.execute("SELECT id,nombre, email, perfil, contrasena FROM usuarios;")
    rows = cur.fetchall()
    cur.close()
    conn.close()
    return [dict(r) for r in rows]


def insertar_usuario(usuario):
    """
    Inserta un usuario validando unicidad de email y nombre (case-insensitive).
    Lanza ValueError con mensaje claro si ya existe.
    """
    conn = get_connection()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    try:
        nombre = (usuario.get("nombre") or "").strip()
        email = (usuario.get("email") or "").strip()

        # Validaciones de unicidad (case-insensitive)
        cur.execute("SELECT 1 FROM usuarios WHERE LOWER(email) = LOWER(%s) LIMIT 1;", (email,))
        if cur.fetchone():
            raise ValueError("Ya existe un usuario con ese correo")

        cur.execute("SELECT 1 FROM usuarios WHERE LOWER(nombre) = LOWER(%s) LIMIT 1;", (nombre,))
        if cur.fetchone():
            raise ValueError("Ya existe un usuario con ese nombre")

        cur.execute(
            "INSERT INTO usuarios (nombre, email, perfil, contrasena) VALUES (%s, %s, %s, %s)",
            (nombre, email, usuario["perfil"], usuario.get("contrasena", ""))
        )
        conn.commit()
    finally:
        cur.close()
        conn.close()


def actualizar_usuario(email, data):
    conn = get_connection()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    try:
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
            "UPDATE usuarios SET nombre=%s, perfil=%s, contrasena=%s WHERE email=%s RETURNING nombre, email, perfil, contrasena",
            (data.get("nombre"), data.get("perfil"), data.get("contrasena"), email)
        )
        row = cur.fetchone()
        conn.commit()
        return dict(row) if row else None
    finally:
        cur.close()
        conn.close()


def eliminar_usuario(email):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("DELETE FROM usuarios WHERE email=%s RETURNING email;", (email,))
    deleted = cur.fetchone()
    conn.commit()
    cur.close()
    conn.close()
    return bool(deleted)


# ================== Salas / materiales ==================

def leer_salas():
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute("SELECT * FROM materiales ORDER BY id;")  # mantiene el orden de la BD
        rows = cur.fetchall()
        
        # Convertir cada fila a diccionario
        data = [dict(row) for row in rows]
        return data

    except Exception as e:
        print("Error al leer salas:", e)
        return []

    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

# ================== Encargados ==================

def obtener_encargados():
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute("SELECT id, nombre, encargado_id FROM encargados ORDER BY nombre ASC;")
        rows = cur.fetchall() or []
        return [dict(r) for r in rows]
    except Exception as e:
        print("Error al obtener encargados:", e)
        return []
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def upsert_encargado(nombre, encargado_id):
    """
    Crea o actualiza la relación de encargado por nombre de sala (case-insensitive).
    Si existe una fila con el mismo nombre (ignora mayúsculas), actualiza encargado_id.
    Si no existe, inserta con id = COALESCE(MAX(id),0)+1.
    Retorna el registro final como dict.
    """
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

        nombre_norm = (nombre or "").strip()
        if not nombre_norm:
            raise ValueError("Nombre inválido")

        # Buscar si existe por nombre (case-insensitive)
        cur.execute("SELECT * FROM encargados WHERE LOWER(nombre) = LOWER(%s) LIMIT 1;", (nombre_norm,))
        row = cur.fetchone()
        if row:
            cur.execute(
                "UPDATE encargados SET encargado_id = %s WHERE id = %s RETURNING *;",
                (encargado_id, row["id"]) 
            )
            updated = cur.fetchone()
            conn.commit()
            return dict(updated) if updated else dict(row)

        # Insertar nuevo
        cur.execute("SELECT COALESCE(MAX(id),0)+1 AS next_id FROM encargados;")
        next_row = cur.fetchone()
        next_id = int(next_row["next_id"]) if next_row and "next_id" in next_row else 1
        cur.execute(
            "INSERT INTO encargados (id, nombre, encargado_id) VALUES (%s, %s, %s) RETURNING *;",
            (next_id, nombre_norm, encargado_id)
        )
        inserted = cur.fetchone()
        conn.commit()
        return dict(inserted) if inserted else {"id": next_id, "nombre": nombre_norm, "encargado_id": encargado_id}
    except Exception as e:
        if conn:
            conn.rollback()
        raise e
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def renombrar_encargado_nombre(sala_actual, nueva_sala):
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        old_name = (sala_actual or "").strip()
        new_name = (nueva_sala or "").strip()
        if not old_name or not new_name:
            return 0
        cur.execute(
            "UPDATE encargados SET nombre = %s WHERE LOWER(nombre) = LOWER(%s) RETURNING id;",
            (new_name, old_name)
        )
        rows = cur.fetchall() or []
        conn.commit()
        return len(rows)
    except Exception as e:
        if conn:
            conn.rollback()
        raise e
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def eliminar_encargado_por_nombre(nombre):
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        nom = (nombre or "").strip()
        if not nom:
            return 0
        cur.execute("DELETE FROM encargados WHERE LOWER(nombre) = LOWER(%s) RETURNING id;", (nom,))
        rows = cur.fetchall() or []
        conn.commit()
        return len(rows)
    except Exception as e:
        if conn:
            conn.rollback()
        raise e
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def obtener_salas():
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute("SELECT * FROM salas ORDER BY id;")
        rows = cur.fetchall()
        salas = [dict(row) for row in rows]
        return salas
    except Exception as e:
        print("Error al obtener salas:", e)
        return []
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def obtener_salas_por_sala(sala):
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute("SELECT * FROM salas WHERE sala = %s ORDER BY id;", (sala,))
        rows = cur.fetchall()
        salas = [dict(row) for row in rows]
        return salas
    except Exception as e:
        print("Error al obtener salas:", e)
        return []
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def obtener_sala_por_id(id_sala):
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute("SELECT * FROM salas WHERE id = %s;", (id_sala,))
        row = cur.fetchone()
        if row:
            return dict(row)
        return None
    except Exception as e:
        print("Error al obtener sala por ID:", e)
        return None
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def actualizar_sala_por_id(id_sala, motivo_cambio=None, fecha_cambio=None, lugar_cambio=None, fecha_ultima_modificacion=None, responsable_actualizacion=None):
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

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
        conn.commit()

        if not updated:
            return None

        return dict(updated)

    except Exception as e:
        print("Error al actualizar sala por ID:", e)
        return None
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()
            
def obtener_usuarios():
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute("SELECT * FROM usuarios ORDER BY id;")
        rows = cur.fetchall()
        usuarios = [dict(row) for row in rows]
        return usuarios
    except Exception as e:
        print("Error al obtener usuarios:", e)
        return []
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def guardar_salas(salas):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("DELETE FROM materiales;")  
    for s in salas:
        cur.execute(
            "INSERT INTO materiales (id, sala, nombre_especies, cantidad, unidad, profesor) VALUES (%s, %s, %s, %s, %s, %s)",
            (s["id"], s["SALA"], s["NOMBRE ESPECIES"], s["CANTIDAD"], s.get("unidad"), s.get("profesor"))
        )
    conn.commit()
    cur.close()
    conn.close()


#Funcion para crear materiales de forma masiva en postman
def guardar_materiales(materiales):
    try:
        conn = get_connection()
        cur = conn.cursor()

        for m in materiales:
            cur.execute(
                """
                INSERT INTO materiales (id, nombre_especies)
                VALUES (%s, %s)
                ON CONFLICT (id) DO UPDATE SET nombre_especies = EXCLUDED.nombre_especies;
                """,
                (m["id"], m["NOMBRE ESPECIES"])
            )

        conn.commit()
        return {"status": "ok", "message": f"{len(materiales)} materiales guardados."}

    except Exception as e:
        print("Error al guardar materiales:", e)
        return {"status": "error", "message": str(e)}

    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()




#---------------------------------------------------------------------------
#Funcion creada para que funcionara con el post masivo de postman, el cual tenia problemas por el nuevo modelo de tablas
def guardar_salas2(salas):
    conn = get_connection()
    cur = conn.cursor()
    
    for s in salas:
        try:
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
                    s["id"],
                    s["sala"],
                    s.get("fecha_incorporacion"),  # Ya es None
                    s.get("responsable_incorporacion") or "",
                    s["id_material"],
                    s.get("descripcion_material") or "",
                    s.get("cantidad") or 0,
                    s.get("estado") or "",
                    s.get("observaciones") or "",
                    s.get("item") or "",
                    s.get("empresa") or "",
                    s.get("fecha"),  # Ya es None
                    s.get("nro_factura") or "",
                    s.get("fecha_baja"),  # Ya es None
                    s.get("motivo_cambio") or "",
                    s.get("fecha_cambio"),  # Ya es None
                    s.get("lugar_cambio") or "",
                    s.get("responsable_actualizacion") or "",
                    s.get("fecha_ultima_modificacion")  # Ya es None
                )
            )
        except Exception as e:
            print(f"Error insertando sala {s['id']}: {str(e)}")
            conn.rollback()
            raise e
    
    conn.commit()
    cur.close()
    conn.close()

#hay un leer salas pero al parecer lee materiales
def leer_salas2():
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute("SELECT * FROM salas ORDER BY id;")
        rows = cur.fetchall()
        data = [dict(row) for row in rows]
        return data
    except Exception as e:
        print("Error al leer salas:", e)
        return []
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()


#Retorna todos los materiales y su ID
def obtener_materiales():
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute("SELECT id, nombre_especies FROM materiales ORDER BY id;")
        rows = cur.fetchall()
        return [dict(row) for row in rows]
    except Exception as e:
        print("Error al obtener materiales:", e)
        return []
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()


#Retorna el material segun su ID
def obtener_material_por_id(id_material):
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute("SELECT id, nombre_especies FROM materiales WHERE id = %s;", (id_material,))
        row = cur.fetchone()
        return dict(row) if row else None
    except Exception as e:
        print("Error al obtener material por id:", e)
        return None
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

#editar infromacion de un material en una sala
def actualizar_sala_general(id_sala, *kwargs):
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        # Lista de campos permitidos para editar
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
            UPDATE salas SET {', '.join(sets)} WHERE id = %s RETURNING;
        """
        values.append(id_sala)
        cur.execute(query, tuple(values))
        updated = cur.fetchone()
        conn.commit()
        return dict(updated) if updated else None
    except Exception as e:
        print("Error al actualizar sala general:", e)
        return None
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def dar_baja_sala_por_id(id_sala):
    """
    En lugar de eliminar la fila, establece la cantidad a 0 y agrega en observaciones
    un texto indicando la cantidad anterior. Retorna la fila actualizada como dict si existe,
    o None si no se encontró.
    """
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

        # Obtener cantidad y observaciones actuales
        cur.execute("SELECT cantidad, observaciones FROM salas WHERE id = %s;", (id_sala,))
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
                fecha_ultima_modificacion = NOW()
            WHERE id = %s
            RETURNING *;
            """,
            (nueva_obs, id_sala)
        )

        updated = cur.fetchone()
        conn.commit()

        if not updated:
            return None

        return dict(updated)

    except Exception as e:
        print("Error al vaciar sala por ID:", e)
        return None
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def crear_material(nombre_especies):
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

        # Calcular un id seguro (MAX(id) + 1) para evitar conflictos si la secuencia está desincronizada
        cur.execute("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM materiales;")
        row = cur.fetchone()
        next_id = int(row['next_id']) if row and 'next_id' in row else 1

        cur.execute(
            "INSERT INTO materiales (id, nombre_especies) VALUES (%s, %s) RETURNING *;",
            (next_id, nombre_especies)
        )

        new_material = cur.fetchone()
        conn.commit()

        if not new_material:
            return None

        # Intentar sincronizar la secuencia si existe (por ejemplo materiales_id_seq)
        try:
            cur.execute("SELECT pg_get_serial_sequence('materiales','id') as seq")
            seq_row = cur.fetchone()
            seq_name = seq_row['seq'] if seq_row and 'seq' in seq_row else None
            if seq_name:
                # setval(seq, max(id)) - poner is_called = true para que nextval retorne > max
                cur.execute("SELECT setval(%s, %s, true);", (seq_name, next_id))
                conn.commit()
        except Exception:
            # No crítico: si no existe la secuencia o falla, ignorar
            pass

        return dict(new_material)

    except Exception as e:
        import traceback
        print("Error al crear material:", e)
        traceback.print_exc()
        return None
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def editar_material_en_sala(id_sala, descripcion_material=None, cantidad=None, estado=None, observaciones=None, item=None, empresa=None, fecha=None, nro_factura=None, responsable_actualizacion=None):
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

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
            descripcion_material,
            cantidad,
            estado,
            observaciones,
            item,
            empresa,
            fecha,
            nro_factura,
            responsable_actualizacion,
            id_sala
        ))

        updated = cur.fetchone()
        conn.commit()

        if not updated:
            return None

        return dict(updated)

    except Exception as e:
        print("Error al editar material en sala:", e)
        return None
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def crear_sala(sala, fecha_incorporacion=None, responsable_incorporacion=None,
                id_material=None, descripcion_material=None, cantidad=None,
                estado=None, observaciones=None, item=None, empresa=None,
                fecha=None, nro_factura=None, fecha_baja=None,
                motivo_cambio=None, fecha_cambio=None, lugar_cambio=None,
                responsable_actualizacion=None, fecha_ultima_modificacion=None):
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

        # Validación de unicidad del nombre de sala (case-insensitive)
        sala_norm = (sala or "").strip()
        cur.execute("SELECT 1 FROM salas WHERE LOWER(sala) = LOWER(%s) LIMIT 1;", (sala_norm,))
        if cur.fetchone():
            raise ValueError("Ya existe una sala con ese nombre")

        # Calcular un id seguro (MAX(id) + 1) para evitar conflictos si la secuencia está desincronizada
        cur.execute("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM salas;")
        row = cur.fetchone()
        next_id = int(row['next_id']) if row and 'next_id' in row else 1

        cur.execute(
            """
            INSERT INTO salas (
                id, sala, fecha_incorporacion, responsable_incorporacion,
                id_material, descripcion_material, cantidad, estado, observaciones,
                item, empresa, fecha, nro_factura, fecha_baja, motivo_cambio,
                fecha_cambio, lugar_cambio, responsable_actualizacion, fecha_ultima_modificacion
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING *;
            """,
              (next_id, sala_norm, fecha_incorporacion, responsable_incorporacion,
             id_material, descripcion_material, cantidad, estado, observaciones,
             item, empresa, fecha, nro_factura, fecha_baja, motivo_cambio,
             fecha_cambio, lugar_cambio, responsable_actualizacion, fecha_ultima_modificacion)
        )

        new_sala = cur.fetchone()
        conn.commit()

        if not new_sala:
            return None

        return dict(new_sala)

    except Exception as e:
        print("Error al crear sala:", e)
        return None
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def renombrar_sala(sala_actual, nueva_sala):
    """
    Renombra una sala (todas sus filas en la tabla 'salas') a un nuevo nombre.
    Valida que no exista otra sala con el nombre objetivo (case-insensitive).
    Retorna la cantidad de filas actualizadas.
    """
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

        old_name = (sala_actual or "").strip()
        new_name = (nueva_sala or "").strip()
        if not old_name or not new_name:
            raise ValueError("Se requieren nombres de sala válidos")

        # Si el nombre no cambia (ignorando mayúsculas), no hacer nada
        if old_name.lower() == new_name.lower():
            return 0

        # Validar que no exista ya la nueva sala
        cur.execute("SELECT 1 FROM salas WHERE LOWER(sala) = LOWER(%s) LIMIT 1;", (new_name,))
        if cur.fetchone():
            raise ValueError("Ya existe una sala con ese nombre")

        # Actualizar todas las filas de esa sala
        cur.execute(
            "UPDATE salas SET sala = %s, fecha_ultima_modificacion = NOW() WHERE LOWER(sala) = LOWER(%s) RETURNING id;",
            (new_name, old_name)
        )
        updated_rows = cur.fetchall() or []
        conn.commit()
        return len(updated_rows)
    except Exception as e:
        if conn:
            conn.rollback()
        raise e
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def eliminar_sala_por_nombre(nombre_sala):
    """
    Elimina TODAS las filas de la tabla 'salas' que correspondan a un nombre de sala dado
    (case-insensitive). No toca la tabla 'materiales'. Retorna cantidad de filas borradas.
    """
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

        nombre = (nombre_sala or "").strip()
        if not nombre:
            raise ValueError("Nombre de sala inválido")

        cur.execute("DELETE FROM salas WHERE LOWER(sala) = LOWER(%s) RETURNING id;", (nombre,))
        deleted = cur.fetchall() or []
        conn.commit()
        return len(deleted)
    except Exception as e:
        if conn:
            conn.rollback()
        raise e
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

# ================== HISTORIAL ==================

def obtener_historial():
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        cur.execute('''
            SELECT h.*, u.nombre as usuario_nombre_completo 
            FROM historial h 
            LEFT JOIN usuarios u ON h.usuario_id = u.id 
            ORDER BY h.fecha_accion DESC
        ''')
        rows = cur.fetchall()
        return [dict(row) for row in rows]
    except Exception as e:
        print("Error al obtener historial:", e)
        return []
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def registrar_en_historial(accion, usuario_id, usuario_nombre, sala, material_id, material_nombre, detalles):
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor()
        
        cur.execute('''
            INSERT INTO historial (accion, usuario_id, usuario_nombre, sala, material_id, material_nombre, detalles)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        ''', (accion, usuario_id, usuario_nombre, sala, material_id, material_nombre, detalles))
        
        conn.commit()
        return True
    except Exception as e:
        print("Error al registrar en historial:", e)
        return False
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

def crear_tabla_historial():
    """
    Función para crear la tabla de historial si no existe
    """
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor()
        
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
        
        conn.commit()
        print("Tabla 'historial' creada o ya existe")
        return True
    except Exception as e:
        print(f"Error creando tabla historial: {e}")
        return False
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()

# Llamar esta función al inicio para asegurar que la tabla existe
crear_tabla_historial()

# ================== PRESTAMOS ==================

def crear_tabla_prestamos():
    """
    Crea la tabla para préstamos a personas externas (apoderados, etc.)
    """
    conn = None
    cur = None
    try:
        conn = get_connection()
        cur = conn.cursor()
        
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
        
        conn.commit()
        print("Tabla 'prestamos' creada o ya existe")
        return True
    except Exception as e:
        print(f"Error creando tabla prestamos: {e}")
        return False
    finally:
        if cur: cur.close()
        if conn: conn.close()

# 1. FUNCIÓN PARA CREAR EL PRÉSTAMO
def crear_prestamo(sala_item_id, cantidad, nombre, contacto, fecha_devolucion, bibliotecario_id):
    conn = get_connection()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    cur.execute(
        """
        INSERT INTO prestamos 
        (sala_item_id, cantidad_prestada, prestatario_nombre, prestatario_contacto, fecha_devolucion_esperada, usuario_id_bibliotecario)
        VALUES (%s, %s, %s, %s, %s, %s) RETURNING *;
        """,
        (sala_item_id, cantidad, nombre, contacto, fecha_devolucion, bibliotecario_id)
    )
    nuevo_prestamo = cur.fetchone()
    conn.commit()
    cur.close()
    conn.close()
    return dict(nuevo_prestamo)

# 2. FUNCIÓN PARA CAMBIAR EL STOCK EN LA TABLA 'salas'
def modificar_cantidad_sala(sala_item_id, cantidad_delta):
    """
    Modifica la cantidad de un item en la tabla 'salas' (que es de tipo TEXT).
    Usa un número positivo (ej. 1) para sumar (devolver)
    Usa un número negativo (ej. -1) para restar (prestar)
    """
    conn = get_connection()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    try:
        # 1. Obtener la cantidad actual y bloquear la fila para evitar errores
        cur.execute("SELECT cantidad, estado FROM salas WHERE id = %s FOR UPDATE;", (sala_item_id,))
        fila = cur.fetchone()
        if not fila:
            raise Exception("Item de sala no encontrado")

        # 2. Convertir la cantidad (que es TEXTO) a número en Python
        try:
            cantidad_actual = int(fila["cantidad"])
        except (ValueError, TypeError):
            cantidad_actual = 0 # Asumir 0 si es nulo o texto inválido
        
        # 3. Calcular la nueva cantidad
        nueva_cantidad = cantidad_actual + cantidad_delta
        
        # 4. Determinar el nuevo estado
        nuevo_estado = fila["estado"]
        if nueva_cantidad <= 0:
            nuevo_estado = "Prestado" # Cambia a "Prestado" si el stock llega a 0
        elif fila["estado"] == "Prestado" and nueva_cantidad > 0:
            # Si estamos devolviendo y el estado era 'Prestado', volver a 'Bueno'
            nuevo_estado = "Bueno" 

        # 5. Actualizar la fila con la nueva cantidad (convertida a TEXTO)
        cur.execute(
            """
            UPDATE salas 
            SET cantidad = %s,
                estado = %s,
                fecha_ultima_modificacion = NOW()
            WHERE id = %s 
            RETURNING *;
            """,
            (str(nueva_cantidad), nuevo_estado, sala_item_id) # ¡Convertir de nuevo a string!
        )
        actualizado = cur.fetchone()
        conn.commit()
        return dict(actualizado)
    
    except Exception as e:
        conn.rollback() # Revertir si algo falla
        raise e # Propagar el error
    finally:
        cur.close()
        conn.close()

# 3. FUNCIÓN PARA MARCAR COMO DEVUELTO
def marcar_prestamo_devuelto(prestamo_id):
    conn = get_connection()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    cur.execute(
        "UPDATE prestamos SET fecha_devolucion_real = NOW() WHERE id = %s RETURNING *;",
        (prestamo_id,)
    )
    devuelto = cur.fetchone()
    conn.commit()
    cur.close()
    conn.close()
    return dict(devuelto)

# 4. FUNCIÓN PARA VER PRÉSTAMOS ACTIVOS
def obtener_prestamos_activos():
    conn = get_connection()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    cur.execute(
        """
        SELECT p.*, s.sala, m.nombre_especies, u.nombre as nombre_bibliotecario
        FROM prestamos p
        LEFT JOIN salas s ON p.sala_item_id = s.id
        LEFT JOIN materiales m ON s.id_material = m.id
        LEFT JOIN usuarios u ON p.usuario_id_bibliotecario = u.id
        WHERE p.fecha_devolucion_real IS NULL
        ORDER BY p.fecha_devolucion_esperada ASC;
        """
    )
    prestamos = cur.fetchall()
    cur.close()
    conn.close()
    return [dict(p) for p in prestamos]

# 5. FUNCIÓN PARA OBTENER UN PRÉSTAMO (para saber qué devolver)
def obtener_prestamo_por_id(prestamo_id):
    conn = get_connection()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    cur.execute("SELECT * FROM prestamos WHERE id = %s;", (prestamo_id,))
    prestamo = cur.fetchone()
    cur.close()
    conn.close()
    return dict(prestamo) if prestamo else None

crear_tabla_prestamos()