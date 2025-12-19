from flask import Flask, request, jsonify, send_from_directory, Response, send_file
from flask_cors import CORS
import json
from collections import OrderedDict
from datetime import date, datetime
from decimal import Decimal
import os
import DataBase as db   
import io
import xlsxwriter
from datetime import datetime
import threading

app = Flask(__name__)
# CORS amplio para frontend estático (preflight OK y headers comunes)
CORS(
    app,
    resources={r"/*": {"origins": os.getenv("ALLOWED_ORIGINS", "*")}},
    methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

@app.after_request
def _add_cors_headers(resp):
    resp.headers.setdefault("Access-Control-Allow-Origin", os.getenv("ALLOWED_ORIGINS", "*"))
    resp.headers.setdefault("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
    resp.headers.setdefault("Access-Control-Allow-Headers", "Content-Type, Authorization")
    return resp

# Lock para operaciones críticas a nivel de aplicación
operation_locks = {}
lock_manager = threading.RLock()

def get_operation_lock(key):
    """Obtiene un lock específico para una operación crítica"""
    with lock_manager:
        if key not in operation_locks:
            operation_locks[key] = threading.RLock()
        return operation_locks[key]

# Inicialización de base de datos segura (una sola vez)
db_initialized = False

@app.before_request
def _ensure_db_initialized():
    global db_initialized
    # Responder 204 a preflights CORS y no tocar la BD
    if request.method == "OPTIONS":
        return ("", 204)
    if not db_initialized:
        with lock_manager:
            if not db_initialized:
                try:
                    db.init_database()
                except Exception as e:
                    print(f"Advertencia: no se pudo inicializar la base de datos: {e}")
                else:
                    db_initialized = True

# ================== USUARIOS ==================

@app.route("/usuarios", methods=["POST"])
def api_crear_usuario():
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
def api_editar_usuario(email):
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
def api_eliminar_usuario(email):
    try:
        eliminado = db.eliminar_usuario(email)
        if eliminado:
            return jsonify({"mensaje": "Usuario eliminado exitosamente"})
        else:
            return jsonify({"error": "Usuario no encontrado"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 400 
    
@app.route("/usuarios", methods=["GET"])
def api_listar_usuarios():
    usuarios = db.leer_usuarios()
    return jsonify(usuarios)

@app.route("/login", methods=["POST"])
def api_login():
    data = request.json
    email = data.get("email")
    contrasena = data.get("contrasena")

    usuario = db.obtener_usuario_por_credenciales(email, contrasena)

    if usuario:
        return jsonify({
            'success': True,
            'usuario': {
                'id': usuario['id'],
                'nombre': usuario['nombre'],
                'email': usuario['email'],
                'perfil': usuario['perfil']
            }
        })
    else:
        return jsonify({"error": "Credenciales incorrectas"}), 401

# ================== MATERIALES ==================

@app.route("/materiales/crear", methods=["POST"])
def api_crear_material():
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
def api_editar_material(id_material):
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
def api_eliminar_material(id_material):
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
def api_listar_materiales():
    try:
        materiales = db.obtener_materiales()
        return jsonify(materiales)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/materiales/<int:id_material>", methods=["GET"])
def api_get_material_por_id(id_material):
    try:
        mat = db.obtener_material_por_id(id_material)
        if not mat:
            return jsonify({"error": "No encontrado"}), 404
        return jsonify(mat), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ================== SALAS ==================

@app.route("/salas/crear", methods=["POST"])
def api_crear_sala():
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
def editar_sala_general(id_sala):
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
def api_editar_sala(id_sala):
    try:
        data = request.get_json()

        motivo_cambio = data.get("motivo_cambio")
        fecha_cambio = data.get("fecha_cambio")
        lugar_cambio = data.get("lugar_cambio")
        fecha_ultima_modificacion = data.get("fecha_ultima_modificacion")
        responsable_actualizacion = data.get("responsable_actualizacion")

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
def api_editar_material_en_sala(id_sala):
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
        responsable_actualizacion = data.get("responsable_actualizacion")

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
def api_eliminar_material_en_sala(id_sala):
    try:
        data = request.get_json(silent=True) or {}
        usuario_id = data.get('usuario_id')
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
def api_renombrar_sala():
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
def api_eliminar_sala_por_nombre(nombre_sala):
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
def api_registrar_material(sala):
    data = request.json
    try:
        nuevo_material = {
            "SALA": sala,
            "NOMBRE ESPECIES": data["nombre"],
            "CANTIDAD": data["cantidad"],
            "unidad": data.get("unidad", "unidad"),
            "profesor": data.get("profesor")
        }
        resultado = db.insertar_material_atomico(nuevo_material)
        return jsonify({"mensaje": "Material registrado", "material": resultado})
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/inventario/<path:sala>/asignar", methods=["POST"])
def api_asignar_material_profesor(sala):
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
def api_desligar_material(sala):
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
def api_desligar_material_profesor(sala):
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
def api_todas_salas():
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
def get_salas():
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
def api_ver_inventario_profesor(sala):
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
def api_ver_inventario_profesor_por_id(id_sala):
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
def api_todas_salas_con_id():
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
def api_get_encargados():
    try:
        datos = db.obtener_encargados()
        return jsonify(datos)
    except Exception as e:
        print('Error leyendo encargados (DB):', e)
        return jsonify([])

@app.route('/encargados/actualizar', methods=['POST'])
def api_actualizar_encargado():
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
def api_cargar_salas_masivo():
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
def crear_materiales():
    materiales = request.get_json()

    if not materiales:
        return jsonify({"status": "error", "message": "No se recibieron materiales"}), 400

    resultado = db.guardar_materiales_atomicos(materiales)
    return jsonify(resultado), 200 if resultado["status"] == "ok" else 500

# ================== ADMINISTRACIÓN ==================

@app.route("/usuarios/todas", methods=["GET"])
def get_usuarios():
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
def obtener_historial():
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
def registrar_historial():
    try:
        data = request.get_json()
        accion = data.get('accion')
        usuario_id = data.get('usuario_id')
        usuario_nombre = data.get('usuario_nombre')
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
def exportar_historial_excel():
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
def api_crear_prestamo():
    data = request.json
    try:
        # Verificar que se envíe el ID del bibliotecario, no el nombre
        if not data.get("usuario_id_bibliotecario"):
            return jsonify({"error": "Se requiere ID del bibliotecario"}), 400
        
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
                bibliotecario_id=data["usuario_id_bibliotecario"],  # DEBE SER ID, no nombre
                bibliotecario_nombre=data.get("usuario_nombre_bibliotecario", "")
            )
            
            if resultado.get("error"):
                return jsonify({"error": resultado["error"]}), 400
            
            return jsonify({"mensaje": "Préstamo registrado", "prestamo": resultado["prestamo"]}), 201

    except Exception as e:
        print(f"Error creando préstamo: {e}")
        return jsonify({"error": str(e)}), 400

@app.route("/api/prestamos/activos", methods=["GET"])
def api_obtener_prestamos_activos():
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
def api_devolver_prestamo(prestamo_id):
    try:
        # Obtener el préstamo primero para saber la sala y el bibliotecario
        prestamo = db.obtener_prestamo_por_id(prestamo_id)
        if not prestamo:
            return jsonify({"error": "Préstamo no encontrado"}), 404
        if prestamo.get("fecha_devolucion_real"):
            return jsonify({"error": "Este préstamo ya fue devuelto"}), 400

        # Obtener lock para esta sala
        lock_key = f"sala_{prestamo['sala_item_id']}"
        lock = get_operation_lock(lock_key)
        
        with lock:
            # Marcar préstamo como devuelto y obtener responsable
            resultado = db.marcar_prestamo_devuelto_atomico(prestamo_id)
            if not resultado.get("prestamo"):
                return jsonify({"error": "No se pudo marcar el préstamo como devuelto"}), 500
            
            # Devolver el stock usando el ID del bibliotecario como responsable
            responsable_id = resultado.get("responsable_id")
            db.modificar_cantidad_sala(
                prestamo["sala_item_id"], 
                abs(int(prestamo["cantidad_prestada"])),
                responsable_actualizacion=responsable_id
            )
        
        return jsonify({"mensaje": "Material devuelto correctamente"}), 200

    except Exception as e:
        print(f"Error devolviendo préstamo: {e}")
        return jsonify({"error": str(e)}), 500

# ================== UTILIDADES ==================

@app.route("/admin/sincronizar-secuencias", methods=["POST"])
def sincronizar_secuencias():
    """Endpoint para sincronizar manualmente las secuencias"""
    try:
        db.sincronizar_secuencias()
        return jsonify({"mensaje": "Secuencias sincronizadas correctamente"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# Ejecutar aplicación
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)