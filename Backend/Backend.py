from flask import Flask, request, jsonify, send_from_directory, Response, send_file
from flask_cors import CORS
import json
from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import os
import DataBase as db   
import io
import xlsxwriter
import threading
import jwt
from functools import wraps

app = Flask(__name__)
CORS(app)

# Configuración JWT
app.config['JWT_SECRET_KEY'] = os.getenv('JWT_SECRET_KEY', 'fallback_secret_key_change_in_production')
app.config['JWT_ACCESS_TOKEN_EXPIRE_MINUTES'] = int(os.getenv('JWT_ACCESS_TOKEN_EXPIRE_MINUTES', 30))
app.config['JWT_REFRESH_TOKEN_EXPIRE_DAYS'] = int(os.getenv('JWT_REFRESH_TOKEN_EXPIRE_DAYS', 7))

# Lock para operaciones críticas a nivel de aplicación
operation_locks = {}
lock_manager = threading.RLock()

def get_operation_lock(key):
    """Obtiene un lock específico para una operación crítica"""
    with lock_manager:
        if key not in operation_locks:
            operation_locks[key] = threading.RLock()
        return operation_locks[key]

# ================== DECORADORES DE AUTENTICACIÓN ==================

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        
        # Obtener token del header Authorization
        if 'Authorization' in request.headers:
            try:
                auth_header = request.headers['Authorization']
                if auth_header.startswith('Bearer '):
                    token = auth_header.split(' ')[1]
            except:
                pass
        
        if not token:
            return jsonify({'error': 'Token de acceso requerido'}), 401
        
        try:
            # Decodificar el token
            data = jwt.decode(token, app.config['JWT_SECRET_KEY'], algorithms=['HS256'])
            current_user = {
                'id': data['user_id'],
                'email': data['email'],
                'nombre': data.get('nombre'),
                'perfil': data.get('perfil')
            }
        except jwt.ExpiredSignatureError:
            return jsonify({'error': 'Token expirado'}), 401
        except jwt.InvalidTokenError:
            return jsonify({'error': 'Token inválido'}), 401
        except Exception as e:
            return jsonify({'error': 'Error al validar token'}), 401
        
        # Pasar el usuario a la función decorada
        return f(current_user, *args, **kwargs)
    
    return decorated

def admin_required(f):
    @wraps(f)
    def decorated(current_user, *args, **kwargs):
        if current_user['perfil'].lower() not in ['admin', 'administrador', 'dirección']:
            return jsonify({'error': 'Permiso denegado. Se requiere rol de dirección'}), 403
        return f(current_user, *args, **kwargs)
    return decorated

def profesor_o_admin_required(f):
    @wraps(f)
    def decorated(current_user, *args, **kwargs):
        if current_user['perfil'].lower() not in ['admin', 'administrador', 'dirección', 'profesor', 'biblioteca']:
            return jsonify({'error': 'Permiso denegado. Se requiere rol de dirección o profesor'}), 403
        return f(current_user, *args, **kwargs)
    return decorated

# ================== FUNCIONES JWT ==================

def generar_tokens(user_data):
    """Genera access y refresh tokens"""
    access_token_expires = timedelta(minutes=app.config['JWT_ACCESS_TOKEN_EXPIRE_MINUTES'])
    refresh_token_expires = timedelta(days=app.config['JWT_REFRESH_TOKEN_EXPIRE_DAYS'])
    
    # Access Token
    access_token_payload = {
        'user_id': user_data['id'],
        'email': user_data['email'],
        'nombre': user_data.get('nombre'),
        'perfil': user_data.get('perfil'),
        'exp': datetime.now(timezone.utc) + access_token_expires,
        'type': 'access'
    }
    
    # Refresh Token
    refresh_token_payload = {
        'user_id': user_data['id'],
        'exp': datetime.now(timezone.utc) + refresh_token_expires,
        'type': 'refresh'
    }
    
    access_token = jwt.encode(
        access_token_payload, 
        app.config['JWT_SECRET_KEY'], 
        algorithm='HS256'
    )
    
    refresh_token = jwt.encode(
        refresh_token_payload, 
        app.config['JWT_SECRET_KEY'], 
        algorithm='HS256'
    )
    
    return {
        'access_token': access_token,
        'refresh_token': refresh_token,
        'access_token_expires': access_token_expires.total_seconds(),
        'refresh_token_expires': refresh_token_expires.total_seconds()
    }

# ================== AUTENTICACIÓN Y USUARIOS ==================

@app.route("/login", methods=["POST"])
def api_login():
    data = request.json
    email = data.get("email")
    contrasena = data.get("contrasena")

    usuario = db.obtener_usuario_por_credenciales(email, contrasena)

    if usuario:
        # Generar tokens JWT
        tokens = generar_tokens(usuario)
        
        return jsonify({
            'success': True,
            'usuario': {
                'id': usuario['id'],
                'nombre': usuario['nombre'],
                'email': usuario['email'],
                'perfil': usuario['perfil']
            },
            'tokens': tokens
        })
    else:
        return jsonify({"error": "Credenciales incorrectas"}), 401

@app.route("/refresh_token", methods=["POST"])
def refresh_token():
    """Endpoint para refrescar el access token usando el refresh token"""
    refresh_token = request.json.get('refresh_token')
    
    if not refresh_token:
        return jsonify({'error': 'Refresh token requerido'}), 400
    
    try:
        # Verificar refresh token
        payload = jwt.decode(refresh_token, app.config['JWT_SECRET_KEY'], algorithms=['HS256'])
        
        if payload.get('type') != 'refresh':
            return jsonify({'error': 'Token inválido'}), 401
        
        # Obtener información del usuario
        usuario = db.obtener_usuario_por_id(payload['user_id'])
        
        if not usuario:
            return jsonify({'error': 'Usuario no encontrado'}), 404
        
        # Generar nuevo access token
        tokens = generar_tokens(usuario)
        
        return jsonify({
            'success': True,
            'access_token': tokens['access_token'],
            'access_token_expires': tokens['access_token_expires']
        })
        
    except jwt.ExpiredSignatureError:
        return jsonify({'error': 'Refresh token expirado. Inicie sesión nuevamente'}), 401
    except jwt.InvalidTokenError:
        return jsonify({'error': 'Refresh token inválido'}), 401
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# backend.py - Busca el endpoint /cambiar-contrasena y actualízalo:

# backend.py - Busca el endpoint /cambiar-contrasena y actualízalo:

@app.route("/cambiar-contrasena", methods=["POST"])
@token_required
def cambiar_contrasena(current_user):
    """Cambia la contraseña del usuario autenticado"""
    data = request.json
    
    contrasena_actual = data.get('contrasena_actual')
    nueva_contrasena = data.get('nueva_contrasena')
    confirmar_contrasena = data.get('confirmar_contrasena')
    
    # Validaciones básicas
    if not all([contrasena_actual, nueva_contrasena, confirmar_contrasena]):
        return jsonify({'error': 'Todos los campos son requeridos'}), 400
    
    if nueva_contrasena != confirmar_contrasena:
        return jsonify({'error': 'Las contraseñas nuevas no coinciden'}), 400
    
    if len(nueva_contrasena) < 6:
        return jsonify({'error': 'La contraseña debe tener al menos 6 caracteres'}), 400
    
    # Validar que no sea la misma contraseña
    if contrasena_actual == nueva_contrasena:
        return jsonify({'error': 'La nueva contraseña no puede ser igual a la actual'}), 400
    
    try:
        resultado = db.cambiar_contrasena_usuario(
            current_user['email'],
            contrasena_actual,
            nueva_contrasena
        )
        
        if resultado.get('error'):
            return jsonify({'error': resultado['error']}), 400
        
        return jsonify({
            'success': True,
            'mensaje': 'Contraseña cambiada exitosamente',
            'usuario': {
                'id': current_user['id'],
                'email': current_user['email'],
                'nombre': current_user['nombre']
            }
        })
        
    except Exception as e:
        print(f"Error cambiando contraseña: {e}")
        return jsonify({'error': 'Error interno del servidor'}), 500
    
@app.route("/reset-contrasena", methods=["POST"])
@token_required
@admin_required
def reset_contrasena_admin(current_user):
    """Permite a un administrador resetear la contraseña de otro usuario"""
    data = request.json
    
    email_usuario = data.get('email_usuario')
    nueva_contrasena = data.get('nueva_contrasena')
    
    if not all([email_usuario, nueva_contrasena]):
        return jsonify({'error': 'Email y nueva contraseña requeridos'}), 400
    
    if len(nueva_contrasena) < 6:
        return jsonify({'error': 'La contraseña debe tener al menos 6 caracteres'}), 400
    
    try:
        resultado = db.reset_contrasena_por_admin(email_usuario, nueva_contrasena)
        
        if resultado.get('error'):
            return jsonify({'error': resultado['error']}), 400
        
        return jsonify({
            'success': True,
            'mensaje': f'Contraseña reseteada para {email_usuario}'
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route("/perfil", methods=["GET"])
@token_required
def obtener_perfil(current_user):
    """Obtiene el perfil del usuario autenticado"""
    return jsonify({
        'success': True,
        'usuario': current_user
    })

# ================== USUARIOS ==================

@app.route("/usuarios", methods=["POST"])
@token_required
@admin_required
def api_crear_usuario(current_user):
    data = request.json
    try:
        usuario = {
            "nombre": data["nombre"],
            "email": data["email"],
            "perfil": data["perfil"],
            "contrasena": data.get("contrasena", "")
        }
        resultado = db.insertar_usuario(usuario)
        return jsonify({"mensaje": "Usuario creado exitosamente", "usuario": resultado})
    except ValueError as e:
        return jsonify({"error": str(e)}), 409
    except Exception as e:
        return jsonify({"error": str(e)}), 400     

@app.route("/usuarios/<email>", methods=["PUT"])
@token_required
def api_editar_usuario(current_user, email):
    # Solo permitir edición si es admin o el mismo usuario
    if current_user['perfil'].lower() not in ['admin', 'administrador', 'dirección'] and current_user['email'].lower() != email.lower():
        return jsonify({'error': 'No tiene permiso para editar este usuario'}), 403
    
    data = request.json
    try:
        actualizado = db.actualizar_usuario(email, data)
        if actualizado:
            return jsonify({"mensaje": "Usuario actualizado", "usuario": actualizado})
        else:
            return jsonify({"error": "Usuario no encontrado"}), 404
    except ValueError as e:
        return jsonify({"error": str(e)}), 409
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/usuarios/<email>", methods=["DELETE"])
@token_required
@admin_required
def api_eliminar_usuario(current_user, email):
    # Evitar que un usuario se elimine a sí mismo
    if current_user['email'].lower() == email.lower():
        return jsonify({'error': 'No puede eliminar su propia cuenta'}), 400
    
    try:
        eliminado = db.eliminar_usuario(email)
        if eliminado:
            return jsonify({"mensaje": "Usuario eliminado exitosamente"})
        else:
            return jsonify({"error": "Usuario no encontrado"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 400 
    
@app.route("/usuarios", methods=["GET"])
@token_required
@admin_required
def api_listar_usuarios(current_user):
    usuarios = db.leer_usuarios()
    return jsonify(usuarios)

# ================== MATERIALES ==================

@app.route("/materiales/crear", methods=["POST"])
@token_required
@admin_required
def api_crear_material(current_user):
    data = request.json
    nombre_especies = data.get("nombre_especies")
    if not nombre_especies:
        return jsonify({"error": "Se requiere 'nombre_especies' en el cuerpo"}), 400

    try:
        nuevo_material = db.crear_material_atomico(nombre_especies)
        if nuevo_material:
            return jsonify({"mensaje": "Material creado exitosamente", "material": nuevo_material}), 201
        else:
            return jsonify({"error": "Error al crear material en la base de datos"}), 500
    except ValueError as ve:
        return jsonify({"error": str(ve)}), 409
    except Exception as exc:
        import traceback
        tb = traceback.format_exc()
        print("Excepción en api_crear_material:")
        print(tb)
        return jsonify({"error": "Excepción al crear material", "details": str(exc)}), 500

@app.route("/materiales/<int:id_material>", methods=["PUT"])
@token_required
@admin_required
def api_editar_material(current_user, id_material):
    data = request.json or {}
    nuevo_nombre = data.get('nombre_especies')
    if not nuevo_nombre:
        return jsonify({"error": "Se requiere 'nombre_especies'"}), 400
    try:
        updated = db.editar_material_atomico(id_material, nuevo_nombre)
        if updated:
            return jsonify({"mensaje": "Material actualizado", "material": updated}), 200
        else:
            return jsonify({"error": "Material no encontrado"}), 404
    except ValueError as ve:
        return jsonify({"error": str(ve)}), 409
    except Exception as e:
        import traceback
        tb = traceback.format_exc()
        print("Excepción en api_editar_material:")
        print(tb)
        return jsonify({"error": "Excepción al editar material", "details": str(e)}), 500

@app.route("/materiales/<int:id_material>", methods=["DELETE"])
@token_required
@admin_required
def api_eliminar_material(current_user, id_material):
    try:
        resultado = db.eliminar_material_cascada_atomico(id_material)
        if not resultado.get("material_eliminado"):
            return jsonify({"error": "Material no encontrado"}), 404
        return jsonify({
            "mensaje": "Material eliminado exitosamente",
            "id": id_material,
            "registros_salas_eliminados": resultado.get("registros_salas_eliminados", 0)
        }), 200
    except Exception as e:
        print("Error eliminando material (cascada):", e)
        return jsonify({"error": str(e)}), 500

@app.route("/materiales", methods=["GET"])
@token_required
def api_listar_materiales(current_user):
    try:
        materiales = db.obtener_materiales()
        return jsonify(materiales)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/materiales/<int:id_material>", methods=["GET"])
@token_required
def api_get_material_por_id(current_user, id_material):
    try:
        mat = db.obtener_material_por_id(id_material)
        if not mat:
            return jsonify({"error": "No encontrado"}), 404
        return jsonify(mat), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ================== SALAS ==================

@app.route("/salas/crear", methods=["POST"])
@token_required
@profesor_o_admin_required
def api_crear_sala(current_user):
    data = request.json
    
    # Parsear fechas
    def parse_date(fecha_str):
        if not fecha_str or fecha_str in ["null", "NULL"] or str(fecha_str).strip() == "":
            return None
        try:
            return datetime.strptime(str(fecha_str), "%Y-%m-%d").date()
        except:
            return None
    
    sala = data.get("sala")
    fecha_incorporacion = parse_date(data.get("fecha_incorporacion"))
    responsable_incorporacion = data.get("responsable_incorporacion")
    id_material = data.get("id_material", 0) or 0
    descripcion_material = data.get("descripcion_material", "")
    cantidad = data.get("cantidad", 0) or 0
    estado = data.get("estado", "")
    observaciones = data.get("observaciones", "")
    item = data.get("item", "")
    empresa = data.get("empresa", "")
    fecha = parse_date(data.get("fecha"))
    nro_factura = data.get("nro_factura", "")
    fecha_baja = parse_date(data.get("fecha_baja"))
    motivo_cambio = data.get("motivo_cambio", "")
    fecha_cambio = parse_date(data.get("fecha_cambio"))
    lugar_cambio = data.get("lugar_cambio", "")
    responsable_actualizacion = data.get("responsable_actualizacion", "")
    fecha_ultima_modificacion = parse_date(data.get("fecha_ultima_modificacion"))

    if not sala or not fecha_incorporacion or not responsable_incorporacion:
        return jsonify({"error": "Se requieren 'sala', 'fecha_incorporacion' y 'responsable_incorporacion'"}), 400

    try:
        nueva_sala = db.crear_sala_atomica(
            sala, fecha_incorporacion, responsable_incorporacion,
            id_material, descripcion_material, cantidad,
            estado, observaciones, item, empresa,
            fecha, nro_factura, fecha_baja,
            motivo_cambio, fecha_cambio, lugar_cambio,
            responsable_actualizacion, fecha_ultima_modificacion
        )
        if nueva_sala:
            return jsonify({"mensaje": "Sala creada exitosamente", "sala": nueva_sala}), 201
        else:
            return jsonify({"error": "Error al crear sala en la base de datos"}), 500
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 409
    except Exception as exc:
        import traceback
        tb = traceback.format_exc()
        print("Excepción en api_crear_sala:")
        print(tb)
        return jsonify({"error": "Excepción al crear sala", "details": str(exc)}), 500

@app.route("/salas/editar_general/<int:id_sala>", methods=["PUT"])
@token_required
@admin_required
def editar_sala_general(current_user, id_sala):
    data = request.json
    try:
        campos = [
            "sala", "fecha_incorporacion", "responsable_incorporacion", "id_material",
            "descripcion_material", "cantidad", "estado", "observaciones", "item",
            "empresa", "fecha", "nro_factura", "fecha_baja", "motivo_cambio",
            "fecha_cambio", "lugar_cambio", "responsable_actualizacion", "fecha_ultima_modificacion"
        ]
        kwargs = {k: v for k, v in data.items() if k in campos and v is not None}
        sala_actualizada = db.actualizar_sala_general_atomico(id_sala, **kwargs)
        if not sala_actualizada:
            return jsonify({"error": "No se encontró la sala o no se pudo actualizar."}), 404
        
        for key, value in sala_actualizada.items():
            if isinstance(value, (date, datetime)):
                sala_actualizada[key] = value.strftime("%Y-%m-%d")
            elif isinstance(value, Decimal):
                sala_actualizada[key] = float(value)

        if isinstance(sala_actualizada, dict) and 'sala_id' in sala_actualizada:
            del sala_actualizada['sala_id']

        return jsonify({
            "mensaje": "Sala actualizada correctamente",
            "sala": sala_actualizada
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/salas/editar/<int:id_sala>", methods=["PUT"])
@token_required
@profesor_o_admin_required
def api_editar_sala(current_user, id_sala):
    try:
        data = request.get_json()

        motivo_cambio = data.get("motivo_cambio")
        fecha_cambio = data.get("fecha_cambio")
        lugar_cambio = data.get("lugar_cambio")
        fecha_ultima_modificacion = data.get("fecha_ultima_modificacion")
        responsable_actualizacion = data.get("responsable_actualizacion", current_user['nombre'])

        if not any([motivo_cambio, fecha_cambio, lugar_cambio, fecha_ultima_modificacion]):
            return jsonify({"error": "Debe incluir al menos un campo para actualizar."}), 400

        sala_actualizada = db.actualizar_sala_por_id(
            id_sala,
            motivo_cambio,
            fecha_cambio,
            lugar_cambio,
            fecha_ultima_modificacion,
            responsable_actualizacion
        )

        if not sala_actualizada:
            return jsonify({"error": "No se encontró una sala con ese ID o no se pudo actualizar."}), 404

        for key, value in sala_actualizada.items():
            if isinstance(value, (date, datetime)):
                sala_actualizada[key] = value.strftime("%Y-%m-%d")
            elif isinstance(value, Decimal):
                sala_actualizada[key] = float(value)

        if isinstance(sala_actualizada, dict) and 'sala_id' in sala_actualizada:
            del sala_actualizada['sala_id']

        return jsonify({
            "mensaje": "Sala actualizada correctamente",
            "sala": sala_actualizada
        }), 200

    except Exception as e:
        print("Error en /salas/editar:", e)
        return jsonify({"error": str(e)}), 500

@app.route("/salas/editar_material/<int:id_sala>", methods=["PUT"])
@token_required
@profesor_o_admin_required
def api_editar_material_en_sala(current_user, id_sala):
    data = request.json
    try:
        descripcion_material = data.get("descripcion_material")
        cantidad = data.get("cantidad")
        estado = data.get("estado")
        observaciones = data.get("observaciones")
        item = data.get("item")
        empresa = data.get("empresa")
        fecha = data.get("fecha")
        nro_factura = data.get("nro_factura")
        responsable_actualizacion = data.get("responsable_actualizacion", current_user['nombre'])

        actualizado = db.editar_material_en_sala_atomico(
            id_sala,
            descripcion_material=descripcion_material,
            cantidad=cantidad,
            estado=estado,
            observaciones=observaciones,
            item=item,
            empresa=empresa,
            fecha=fecha,
            nro_factura=nro_factura,
            responsable_actualizacion=responsable_actualizacion
        )
        if actualizado:
            return jsonify({"mensaje": "Material editado exitosamente", "material": actualizado})
        else:
            return jsonify({"error": "Material no encontrado"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/salas/eliminar_material/<int:id_sala>", methods=["DELETE"])
@token_required
@profesor_o_admin_required
def api_eliminar_material_en_sala(current_user, id_sala):
    try:
        data = request.get_json(silent=True) or {}
        usuario_id = data.get('usuario_id', current_user['id'])
        actualizado = db.dar_baja_sala_por_id_atomico(id_sala, responsable_actualizacion=usuario_id)
        if actualizado:
            for key, value in actualizado.items():
                if isinstance(value, (date, datetime)):
                    actualizado[key] = value.strftime("%Y-%m-%d")
                elif isinstance(value, Decimal):
                    actualizado[key] = float(value)
            return jsonify({"mensaje": "Sala vaciada (cantidad puesta a 0)", "sala": actualizado}), 200
        else:
            return jsonify({"error": "Sala no encontrada"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/salas/renombrar", methods=["PUT"])
@token_required
@admin_required
def api_renombrar_sala(current_user):
    try:
        data = request.get_json() or {}
        sala_actual = (data.get("sala_actual") or "").strip()
        nueva_sala = (data.get("nueva_sala") or "").strip()
        if not sala_actual or not nueva_sala:
            return jsonify({"error": "Se requieren 'sala_actual' y 'nueva_sala'"}), 400

        cantidad = db.renombrar_sala_atomico(sala_actual, nueva_sala)

        try:
            db.renombrar_encargado_nombre(sala_actual, nueva_sala)
        except Exception as e:
            print('Advertencia: no se pudo actualizar Encargados en renombrado:', e)

        return jsonify({"mensaje": "Sala renombrada", "filas_actualizadas": cantidad}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 409
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/salas/eliminar_por_nombre/<path:nombre_sala>", methods=["DELETE"])
@token_required
@admin_required
def api_eliminar_sala_por_nombre(current_user, nombre_sala):
    try:
        nombre = (nombre_sala or "").strip()
        if not nombre:
            return jsonify({"error": "Nombre de sala inválido"}), 400

        cantidad = db.eliminar_sala_por_nombre_atomico(nombre)

        try:
            db.eliminar_encargado_por_nombre(nombre)
        except Exception as e:
            print('Advertencia: no se pudo limpiar Encargados en borrado de sala:', e)

        return jsonify({"mensaje": "Sala eliminada", "filas_borradas": cantidad}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ================== INVENTARIO ==================

@app.route("/inventario/<path:sala>", methods=["POST"])
@token_required
@profesor_o_admin_required
def api_registrar_material(current_user, sala):
    data = request.json
    try:
        nuevo_material = {
            "SALA": sala,
            "NOMBRE ESPECIES": data["nombre"],
            "CANTIDAD": data["cantidad"],
            "unidad": data.get("unidad", "unidad"),
            "profesor": data.get("profesor", current_user['nombre'])
        }
        resultado = db.insertar_material_atomico(nuevo_material)
        return jsonify({"mensaje": "Material registrado", "material": resultado})
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/inventario/<path:sala>/asignar", methods=["POST"])
@token_required
@profesor_o_admin_required
def api_asignar_material_profesor(current_user, sala):
    data = request.json
    try:
        nuevo_material = {
            "SALA": sala,
            "NOMBRE ESPECIES": data["nombre"],
            "CANTIDAD": data["cantidad"],
            "unidad": data.get("unidad", "unidad"),
            "profesor": data["profesor"]
        }
        resultado = db.insertar_material_atomico(nuevo_material)
        return jsonify({"mensaje": f"Material '{data['nombre']}' asignado a nombre del profesor {data['profesor']} en la sala {sala}.", "material": resultado})
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/inventario/<path:sala>", methods=["DELETE"])
@token_required
@profesor_o_admin_required
def api_desligar_material(current_user, sala):
    data = request.json
    try:
        eliminado = db.eliminar_material_atomico(sala, data["nombre"], data.get("profesor"))
        if eliminado:
            return jsonify({"mensaje": "Material desligado"})
        else:
            return jsonify({"error": "Material no encontrado"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/inventario/<path:sala>/desligar", methods=["DELETE"])
@token_required
@profesor_o_admin_required
def api_desligar_material_profesor(current_user, sala):
    data = request.json
    try:
        eliminado = db.eliminar_material_atomico(sala, data["nombre"], data["profesor"])
        if eliminado:
            return jsonify({"mensaje": f"Material '{data['nombre']}' desligado del profesor {data['profesor']} en la sala {sala}."})
        else:
            return jsonify({"error": "Material no encontrado"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ================== CONSULTAS ==================

@app.route("/inventario/todas", methods=["GET"])
@token_required
def api_todas_salas(current_user):
    try:
        datos = db.leer_salas()
        datos_ordenados = []

        for d in datos:
            d_ord = OrderedDict()
            for key in ["id", "nombre_especies"]:
                if key in d:
                    d_ord[key] = d[key]
            for key in d.keys():
                if key not in d_ord:
                    d_ord[key] = d[key]
            datos_ordenados.append(d_ord)

        for item in datos_ordenados:
            if isinstance(item, dict) and 'sala_id' in item:
                del item['sala_id']

        return Response(
            json.dumps(datos_ordenados, ensure_ascii=False),
            mimetype="application/json"
        )

    except Exception as e:
        print("Error en /inventario/todas:", e)
        return jsonify({"error": str(e)}), 500

@app.route("/salas/todas", methods=["GET"])
@token_required
def get_salas(current_user):
    try:
        datos = db.obtener_salas()
        datos_ordenados = []

        for d in datos:
            d_ord = OrderedDict()
            for key in ["id", "sala", "fecha_incorporacion", "responsable_incorporacion"]:
                if key in d:
                    d_ord[key] = d[key]

            for key, value in d.items():
                if key not in d_ord:
                    if isinstance(value, (date, datetime)):
                        d_ord[key] = value.strftime("%Y-%m-%d")
                    elif isinstance(value, Decimal):
                        d_ord[key] = float(value)
                    else:
                        d_ord[key] = value
            datos_ordenados.append(d_ord)

        for item in datos_ordenados:
            if isinstance(item, dict) and 'sala_id' in item:
                del item['sala_id']

        return Response(
            json.dumps(datos_ordenados, ensure_ascii=False),
            mimetype="application/json"
        )

    except Exception as e:
        print("Error en /salas:", e)
        return jsonify({"error": str(e)}), 500

@app.route("/inventario/<path:sala>", methods=["GET"])
@token_required
def api_ver_inventario_profesor(current_user, sala):
    try:
        datos = db.obtener_salas_por_sala(sala)
        datos_ordenados = []

        for d in datos:
            d_ord = OrderedDict()
            for key in ["id", "sala", "fecha_incorporacion", "responsable_incorporacion"]:
                if key in d:
                    d_ord[key] = d[key]

            for key, value in d.items():
                if key not in d_ord:
                    if isinstance(value, (date, datetime)):
                        d_ord[key] = value.strftime("%Y-%m-%d")
                    elif isinstance(value, Decimal):
                        d_ord[key] = float(value)
                    else:
                        d_ord[key] = value

            datos_ordenados.append(d_ord)

        for item in datos_ordenados:
            if isinstance(item, dict) and 'sala_id' in item:
                del item['sala_id']

        return Response(
            json.dumps(datos_ordenados, ensure_ascii=False),
            mimetype="application/json"
        )

    except Exception as e:
        print("Error en /inventario:", e)
        return jsonify({"error": str(e)}), 500

@app.route("/inventario/id/<int:id_sala>", methods=["GET"])
@token_required
def api_ver_inventario_profesor_por_id(current_user, id_sala):
    try:
        datos = db.obtener_sala_por_id(id_sala)

        if not datos:
            return jsonify({"error": "No se encontró una sala con ese ID"}), 404

        datos_ordenados = []
        d_ord = OrderedDict()

        for key in ["id", "sala", "fecha_incorporacion", "responsable_incorporacion"]:
            if key in datos:
                d_ord[key] = datos[key]

        for key, value in datos.items():
            if key not in d_ord:
                if isinstance(value, (date, datetime)):
                    d_ord[key] = value.strftime("%Y-%m-%d")
                elif isinstance(value, Decimal):
                    d_ord[key] = float(value)
                else:
                    d_ord[key] = value

        datos_ordenados.append(d_ord)

        for item in datos_ordenados:
            if isinstance(item, dict) and 'sala_id' in item:
                del item['sala_id']

        return Response(
            json.dumps(datos_ordenados, ensure_ascii=False),
            mimetype="application/json"
        )

    except Exception as e:
        print("Error en /inventario/id:", e)
        return jsonify({"error": str(e)}), 500

@app.route("/inventario/total_id", methods=["GET"])
@token_required
def api_todas_salas_con_id(current_user):
    try:
        filas = db.obtener_salas()

        materiales_map = {}
        try:
            mats = db.obtener_materiales()
            materiales_map = {m["id"]: m["nombre_especies"] for m in mats}
        except Exception as e:
            print("Advertencia: no se pudo cargar catálogo de materiales:", e)

        datos_ordenados = []
        for d in filas:
            d_ord = OrderedDict()

            sala = d.get("sala") or d.get("SALA")
            desc = d.get("descripcion_material") or d.get("DESCRIPCIÓN MATERIAL")
            id_mat = d.get("id_material")

            d_ord["id"] = d.get("id")
            d_ord["sala"] = sala
            d_ord["id_material"] = id_mat
            d_ord["nombre_especies"] = materiales_map.get(id_mat) or (desc or None)
            d_ord["descripcion_especies"] = desc
            if "cantidad" in d: d_ord["cantidad"] = d["cantidad"]
            if "CANTIDAD" in d: d_ord["cantidad"] = d["CANTIDAD"]

            for key, value in d.items():
                if key not in d_ord:
                    if isinstance(value, (date, datetime)):
                        d_ord[key] = value.strftime("%Y-%m-%d")
                    elif isinstance(value, Decimal):
                        d_ord[key] = float(value)
                    else:
                        d_ord[key] = value

            datos_ordenados.append(d_ord)

        return Response(
            json.dumps(datos_ordenados, ensure_ascii=False),
            mimetype="application/json"
        )
    except Exception as e:
        print("Error en /inventario/todas:", e)
        return jsonify({"error": str(e)}), 500

# ================== ENCARGADOS ==================

@app.route('/encargados', methods=['GET'])
@token_required
def api_get_encargados(current_user):
    try:
        datos = db.obtener_encargados()
        return jsonify(datos)
    except Exception as e:
        print('Error leyendo encargados (DB):', e)
        return jsonify([])

@app.route('/encargados/actualizar', methods=['POST'])
@token_required
@admin_required
def api_actualizar_encargado(current_user):
    try:
        data = request.get_json() or {}
        nombre = data.get('nombre')
        encargado_id = data.get('encargado_id')
        if encargado_id is not None and str(encargado_id).strip() == '':
            encargado_id = None
        if not nombre:
            return jsonify({'error': 'Se requiere campo nombre'}), 400

        db.upsert_encargado(nombre, int(encargado_id) if isinstance(encargado_id, str) and encargado_id.isdigit() else encargado_id)
        lista = db.obtener_encargados()
        return jsonify({'status': 'ok', 'lista': lista}), 200
    except Exception as e:
        print('Error actualizando encargados (DB):', e)
        return jsonify({'error': str(e)}), 500

# ================== OPERACIONES MASIVAS ==================

def parse_date(fecha_str):
    if not fecha_str or fecha_str in ["null", "NULL"] or str(fecha_str).strip() == "":
        return None
    
    if hasattr(fecha_str, 'strftime'):
        return fecha_str
    
    fecha_str = str(fecha_str).strip()
    
    if any(mes in fecha_str.lower() for mes in ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 
                                               'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']):
        return None
    
    try:
        for fmt in ["%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y", "%Y/%m/%d"]:
            try:
                return datetime.strptime(fecha_str, fmt).date()
            except ValueError:
                continue
    except Exception:
        pass
    
    return None

@app.route("/salas/cargar_masivo", methods=["POST"])
@token_required
@admin_required
def api_cargar_salas_masivo(current_user):
    data = request.json
    try:
        if not isinstance(data, list):
            return jsonify({"error": "El cuerpo debe ser una lista de objetos JSON"}), 400

        salas_agregadas = db.cargar_salas_masivo_atomico(data)

        return jsonify({
            "mensaje": f"Se cargaron {salas_agregadas} salas correctamente.",
            "salas_agregadas": salas_agregadas
        }), 201

    except Exception as e:
        print(f"Error detallado: {str(e)}")
        return jsonify({"error": f"Error al guardar salas: {str(e)}"}), 400

@app.route('/materiales', methods=['POST'])
@token_required
@admin_required
def crear_materiales(current_user):
    materiales = request.get_json()

    if not materiales:
        return jsonify({"status": "error", "message": "No se recibieron materiales"}), 400

    resultado = db.guardar_materiales_atomicos(materiales)
    return jsonify(resultado), 200 if resultado["status"] == "ok" else 500

# ================== ADMINISTRACIÓN ==================

@app.route("/usuarios/todas", methods=["GET"])
@token_required
@admin_required
def get_usuarios(current_user):
    try:
        datos = db.obtener_usuarios()
        datos_ordenados = []
        for d in datos:
            d_ord = OrderedDict()
            for key in ["id", "nombre", "email", "perfil"]:
                if key in d:
                    d_ord[key] = d[key]

            for key, value in d.items():
                if key not in d_ord:
                    if isinstance(value, (date, datetime)):
                        d_ord[key] = value.strftime("%Y-%m-%d")
                    else:
                        d_ord[key] = value
            datos_ordenados.append(d_ord)

        return Response(
            json.dumps(datos_ordenados, ensure_ascii=False),
            mimetype="application/json"
        )
    except Exception as e:
        print("Error en /usuarios:", e)
        return jsonify({"error": str(e)}), 500

@app.route("/images/<filename>")
def get_image(filename):
    return send_from_directory("imagenes", filename)

# ================== HISTORIAL ==================

@app.route('/historial', methods=['GET'])
@token_required
@admin_required
def obtener_historial(current_user):
    try:
        historial = db.obtener_historial()
        normalized = []
        for item in historial:
            it = dict(item)
            fecha = it.get('fecha_accion')
            try:
                if isinstance(fecha, datetime):
                    it['fecha_accion'] = int(fecha.timestamp() * 1000)
                elif isinstance(fecha, str):
                    try:
                        parsed = datetime.fromisoformat(fecha)
                        it['fecha_accion'] = int(parsed.timestamp() * 1000)         
                    except Exception:
                        it['fecha_accion'] = fecha
                else:
                    it['fecha_accion'] = fecha
            except Exception:
                it['fecha_accion'] = fecha
            normalized.append(it)

        return jsonify(normalized)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/historial/registrar', methods=['POST'])
@token_required
def registrar_historial(current_user):
    try:
        data = request.get_json()
        accion = data.get('accion')
        usuario_id = data.get('usuario_id', current_user['id'])
        usuario_nombre = data.get('usuario_nombre', current_user['nombre'])
        sala = data.get('sala')
        material_id = data.get('material_id')
        material_nombre = data.get('material_nombre')
        detalles = data.get('detalles')

        resultado = db.registrar_en_historial(accion, usuario_id, usuario_nombre, sala, material_id, material_nombre, detalles)
        
        if resultado:
            return jsonify({'success': True})
        else:
            return jsonify({'error': 'No se pudo registrar en el historial'}), 500
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/historial/exportar/excel', methods=['GET'])
@token_required
@admin_required
def exportar_historial_excel(current_user):
    try:
        historial = db.obtener_historial()
        
        output = io.BytesIO()
        workbook = xlsxwriter.Workbook(output)
        worksheet = workbook.add_worksheet('Historial')
        
        header_format = workbook.add_format({
            'bold': True,
            'bg_color': '#366092',
            'font_color': 'white',
            'border': 1
        })
        
        headers = ['Acción', 'Usuario', 'Sala', 'Material', 'Detalles', 'Fecha']
        for col, header in enumerate(headers):
            worksheet.write(0, col, header, header_format)
            worksheet.set_column(col, col, 20)
        
        for row, item in enumerate(historial, 1):
            worksheet.write(row, 0, item['accion'])
            worksheet.write(row, 1, item['usuario_nombre'])
            worksheet.write(row, 2, item.get('sala', '') or '')
            worksheet.write(row, 3, item.get('material_nombre', '') or '')
            worksheet.write(row, 4, item.get('detalles', '') or '')
            fecha = item.get('fecha_accion')
            if isinstance(fecha, (date, datetime)):
                fecha_str = fecha.strftime('%d-%m-%Y %H:%M')
            else:
                fecha_str = str(fecha) if fecha else ''
            worksheet.write(row, 5, fecha_str)
        
        workbook.close()
        output.seek(0)
        
        return send_file(
            output,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            as_attachment=True,
            download_name=f'historial_amapolas_{datetime.now().strftime("%Y%m%d_%H%M")}.xlsx'
        )
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    
# ================== PRÉSTAMOS ==================

@app.route("/api/prestamos", methods=["POST"])
@token_required
def api_crear_prestamo(current_user):
    data = request.json
    try:
        # Verificar que se envíe el ID del bibliotecario, no el nombre
        if not data.get("usuario_id_bibliotecario"):
            data["usuario_id_bibliotecario"] = current_user['id']
        
        if not data.get("usuario_nombre_bibliotecario"):
            data["usuario_nombre_bibliotecario"] = current_user['nombre']
        
        # Obtener lock para esta sala específica para evitar condiciones de carrera
        lock_key = f"sala_{data['sala_item_id']}"
        lock = get_operation_lock(lock_key)
        
        with lock:
            # Verificar stock disponible primero
            stock_disponible = db.verificar_stock_disponible(data["sala_item_id"])
            if stock_disponible < int(data["cantidad_prestada"]):
                return jsonify({"error": "Stock insuficiente"}), 400
            
            # Realizar préstamo como operación atómica
            resultado = db.crear_prestamo_atomico(
                sala_item_id=data["sala_item_id"],
                cantidad=data["cantidad_prestada"],
                nombre=data["prestatario_nombre"],
                contacto=data.get("prestatario_contacto"),
                fecha_devolucion=data["fecha_devolucion_esperada"],
                bibliotecario_id=data["usuario_id_bibliotecario"],
                bibliotecario_nombre=data.get("usuario_nombre_bibliotecario", current_user['nombre'])
            )
            
            if resultado.get("error"):
                return jsonify({"error": resultado["error"]}), 400
            
            return jsonify({"mensaje": "Préstamo registrado", "prestamo": resultado["prestamo"]}), 201

    except Exception as e:
        print(f"Error creando préstamo: {e}")
        return jsonify({"error": str(e)}), 400

@app.route("/api/prestamos/activos", methods=["GET"])
@token_required
def api_obtener_prestamos_activos(current_user):
    try:
        prestamos = db.obtener_prestamos_activos()
        for p in prestamos:
            for key, value in p.items():
                if isinstance(value, (date, datetime)):
                    p[key] = value.isoformat()
        return jsonify(prestamos)
    except Exception as e:
        print(f"Error obteniendo préstamos: {e}")
        return jsonify({"error": str(e)}), 500
    

@app.route("/api/prestamos/<int:prestamo_id>/devolver", methods=["POST"])
@token_required
def api_devolver_prestamo(current_user, prestamo_id):
    try:
        # Obtener el préstamo primero
        prestamo = db.obtener_prestamo_por_id(prestamo_id)
        if not prestamo:
            return jsonify({"error": "Préstamo no encontrado"}), 404
        if prestamo.get("fecha_devolucion_real"):
            return jsonify({"error": "Este préstamo ya fue devuelto"}), 400

        # Obtener lock para esta sala
        lock_key = f"sala_{prestamo['sala_item_id']}"
        lock = get_operation_lock(lock_key)
        
        with lock:
            # Marcar préstamo como devuelto
            resultado = db.marcar_prestamo_devuelto_atomico(prestamo_id)
            if not resultado.get("prestamo"):
                return jsonify({"error": "No se pudo marcar el préstamo como devuelto"}), 500
            
            # Devolver el stock
            responsable_id = resultado.get("responsable_id", current_user['id'])
            db.modificar_cantidad_sala(
                prestamo["sala_item_id"], 
                abs(int(prestamo["cantidad_prestada"])),
                responsable_actualizacion=responsable_id
            )

            # Obtenemos nombres para el detalle
            sala_info = db.obtener_sala_por_id(prestamo['sala_item_id'])
            nombre_sala = sala_info.get('sala', 'Sala desconocida') if sala_info else 'Sala desconocida'
            
            # Buscamos el nombre del material (un poco rebuscado pero seguro)
            mat_info = db.obtener_material_por_id(sala_info.get('id_material')) if sala_info else None
            nombre_material = mat_info.get('nombre_especies', 'Material') if mat_info else 'Material'

            db.registrar_en_historial(
                accion="devolucion_prestamo",
                usuario_id=current_user['id'],
                usuario_nombre=current_user['nombre'],
                sala=nombre_sala,
                material_id=sala_info.get('id_material'),
                material_nombre=nombre_material,
                detalles=f"Devolución de préstamo externo de {prestamo.get('prestatario_nombre')}"
            )
        
        return jsonify({"mensaje": "Material devuelto correctamente"}), 200

    except Exception as e:
        print(f"Error devolviendo préstamo: {e}")
        return jsonify({"error": str(e)}), 500

# ================== UTILIDADES ==================

@app.route("/admin/sincronizar-secuencias", methods=["POST"])
@token_required
@admin_required
def sincronizar_secuencias(current_user):
    """Endpoint para sincronizar manualmente las secuencias"""
    try:
        db.sincronizar_secuencias()
        return jsonify({"mensaje": "Secuencias sincronizadas correctamente"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ================== RUTAS PÚBLICAS (sin autenticación) ==================

@app.route("/", methods=["GET"])
def index():
    return jsonify({"mensaje": "API de Gestión de Inventario", "status": "online"})

@app.route("/health", methods=["GET"])
def health_check():
    try:
        # Intentar conectar a la base de datos
        db.obtener_encargados()
        return jsonify({"status": "healthy", "database": "connected"})
    except Exception as e:
        return jsonify({"status": "unhealthy", "database": "disconnected", "error": str(e)}), 500

# Ejecutar aplicación (compatible con Render runtime Python)
if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    debug = str(os.getenv("FLASK_DEBUG", "false")).lower() == "true"
    app.run(host="0.0.0.0", port=port, debug=debug)