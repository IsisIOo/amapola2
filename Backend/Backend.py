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

app = Flask(__name__)
CORS(app) 

# Para los dirección (superadmin), generar una función que permita crear usuario con su perfil (Nicolás Muñoz)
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
        db.insertar_usuario(usuario)
        return jsonify({"mensaje": "Usuario creado exitosamente", "usuario": usuario})
    except ValueError as e:
        return jsonify({"error": str(e)}), 409
    except Exception as e:
        return jsonify({"error": str(e)}), 400     

# Para los dirección (superadmin), generar una función que permita editar usuario con su perfil (Nicolás Muñoz)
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

# Para los dirección (superadmin), generar una función que permita eliminar usuario con su perfil (Nicolás Muñoz)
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
    
# Obtener todos los usuarios (Nicolás Muñoz)
@app.route("/usuarios", methods=["GET"])
def api_listar_usuarios():
    usuarios = db.leer_usuarios()
    return jsonify(usuarios)

# Registrar material (Nicolás Muñoz)
@app.route("/inventario/<path:sala>", methods=["POST"])
def api_registrar_material(sala):
    data = request.json
    try:
        nuevo_id = max([d["id"] for d in db.leer_salas()], default=0) + 1
        nuevo_material = {
            "id": nuevo_id,
            "SALA": sala,
            "NOMBRE ESPECIES": data["nombre"],
            "CANTIDAD": data["cantidad"],
            "unidad": data.get("unidad", "unidad"),
            "profesor": data.get("profesor")
        }
        datos = db.leer_salas()
        datos.append(nuevo_material)
        db.guardar_salas(datos)
        return jsonify({"mensaje": "Material registrado", "material": nuevo_material})
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# Desligar material (Nicolás Muñoz)
@app.route("/inventario/<path:sala>", methods=["DELETE"])
def api_desligar_material(sala):
    data = request.json
    try:
        datos = db.leer_salas()
        datos_nuevos = [d for d in datos if not (
            d.get("SALA") == sala and
            d.get("NOMBRE ESPECIES") == data["nombre"] and
            d.get("profesor") == data.get("profesor")
        )]
        db.guardar_salas(datos_nuevos)
        return jsonify({"mensaje": "Material desligado"})
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# Para bibliotecaria, generar una función que permita registrar un material a nombre de un profesor (Nicolás Muñoz)
@app.route("/inventario/<path:sala>/asignar", methods=["POST"])
def api_asignar_material_profesor(sala):
    data = request.json
    try:
        nuevo_id = max([d["id"] for d in db.leer_salas()], default=0) + 1
        nuevo_material = {
            "id": nuevo_id,
            "SALA": sala,
            "NOMBRE ESPECIES": data["nombre"],
            "CANTIDAD": data["cantidad"],
            "unidad": data.get("unidad", "unidad"),
            "profesor": data["profesor"]
        }
        datos = db.leer_salas()
        datos.append(nuevo_material)
        db.guardar_salas(datos)
        return jsonify({"mensaje": f"Material '{data['nombre']}' asignado a nombre del profesor {data['profesor']} en la sala {sala}.", "material": nuevo_material})
    except Exception as e:
        return jsonify({"error": str(e)}), 400
    
# Para bibliotecaria, generar una función que permita desligar un material a nombre de un profesor (Nicolás Muñoz)
@app.route("/inventario/<path:sala>/desligar", methods=["DELETE"])
def api_desligar_material_profesor(sala):
    data = request.json
    try:
        datos = db.leer_salas()
        datos_nuevos = [d for d in datos if not (
            d.get("SALA") == sala and
            d.get("NOMBRE ESPECIES") == data["nombre"] and
            d.get("profesor") == data["profesor"]
        )]
        db.guardar_salas(datos_nuevos)
        return jsonify({"mensaje": f"Material '{data['nombre']}' desligado del profesor {data['profesor']} en la sala {sala}."})
    except Exception as e:
        return jsonify({"error": str(e)}), 400
    
# Login de usuarios (Nicolás Muñoz)
@app.route("/login", methods=["POST"])
def api_login():
    data = request.json
    email = data.get("email")
    contrasena = data.get("contrasena")

    usuarios = db.leer_usuarios()
    usuario = next((u for u in usuarios if u["email"] == email and u["contrasena"] == contrasena), None)

    if usuario:
        return jsonify({'success': True,
            'usuario': {
                'id': usuario['id'],  # ← Esto es crucial
                'nombre': usuario['nombre'],
                'email': usuario['email'],
                'perfil': usuario['perfil']
                }})
    else:
        return jsonify({"error": "Credenciales incorrectas"}), 401


# Obtener inventario de todas las salas (Nicolás Muñoz)
@app.route("/inventario/todas", methods=["GET"])
def api_todas_salas():
    try:
        datos = db.leer_salas()  # lista de diccionarios
        datos_ordenados = []

        for d in datos:
            d_ord = OrderedDict()
            # Primero las claves principales en el orden que quieras
            for key in ["id", "nombre_especies"]:
                if key in d:
                    d_ord[key] = d[key]
            # Luego agrega cualquier otra clave que exista en el dict
            for key in d.keys():
                if key not in d_ord:
                    d_ord[key] = d[key]
            datos_ordenados.append(d_ord)

        # Ocultar campos internos sensibles (por ejemplo 'sala_id') antes de enviar
        for item in datos_ordenados:
            if isinstance(item, dict) and 'sala_id' in item:
                del item['sala_id']

        # Serializa manualmente a JSON para mantener el orden de claves
        return Response(
            json.dumps(datos_ordenados, ensure_ascii=False),
            mimetype="application/json"
        )

    except Exception as e:
        print("Error en /inventario/todas:", e)
        return jsonify({"error": str(e)}), 500
    
# Obtener todas las salas (Nicolás Muñoz)    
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
                        d_ord[key] = float(value)   #  conversión aquí
                    else:
                        d_ord[key] = value
            datos_ordenados.append(d_ord)

        # Ocultar campos internos sensibles (por ejemplo 'sala_id') antes de enviar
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

# Para los profesores, generar una función que permita ver el inventario de una sala como una tabla (Nicolás Muñoz)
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
                    # Si es fecha, convertir a string
                    if isinstance(value, (date, datetime)):
                        d_ord[key] = value.strftime("%Y-%m-%d")
                    elif isinstance(value, Decimal):  #  conversión para Decimals
                        d_ord[key] = float(value)
                    else:
                        d_ord[key] = value

            datos_ordenados.append(d_ord)

        # Ocultar campos internos sensibles (por ejemplo 'sala_id') antes de enviar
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

# Para los profesores, generar una función que permita ver el inventario de una sala por su ID
@app.route("/inventario/id/<int:id_sala>", methods=["GET"])
def api_ver_inventario_profesor_por_id(id_sala):
    try:
        datos = db.obtener_sala_por_id(id_sala)

        # Si no se encontró ninguna sala con ese ID
        if not datos:
            return jsonify({"error": "No se encontró una sala con ese ID"}), 404

        # Convertir a lista con un solo elemento para mantener estructura consistente
        datos_ordenados = []
        d_ord = OrderedDict()

        for key in ["id", "sala", "fecha_incorporacion", "responsable_incorporacion"]:
            if key in datos:
                d_ord[key] = datos[key]

        for key, value in datos.items():
            if key not in d_ord:
                if isinstance(value, (date, datetime)):
                    d_ord[key] = value.strftime("%Y-%m-%d")
                elif isinstance(value, Decimal):  #  convertir Decimals
                    d_ord[key] = float(value)
                else:
                    d_ord[key] = value

        datos_ordenados.append(d_ord)

        # Ocultar sala_id si existe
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

@app.route("/salas/editar/<int:id_sala>", methods=["PUT"])
def api_editar_sala(id_sala):
    try:
        data = request.get_json()

        motivo_cambio = data.get("motivo_cambio")
        fecha_cambio = data.get("fecha_cambio")
        lugar_cambio = data.get("lugar_cambio")
        fecha_ultima_modificacion = data.get("fecha_ultima_modificacion")
        responsable_actualizacion = data.get("responsable_actualizacion")

        # Validación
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

        # Conversión de tipos para JSON
        for key, value in sala_actualizada.items():
            if isinstance(value, (date, datetime)):
                sala_actualizada[key] = value.strftime("%Y-%m-%d")
            elif isinstance(value, Decimal):
                sala_actualizada[key] = float(value)

        # Ocultar campo interno sala_id si existe
        if isinstance(sala_actualizada, dict) and 'sala_id' in sala_actualizada:
            del sala_actualizada['sala_id']

        return jsonify({
            "mensaje": "Sala actualizada correctamente",
            "sala": sala_actualizada
        }), 200

    except Exception as e:
        print("Error en /salas/editar:", e)
        return jsonify({"error": str(e)}), 500
     
# Obtener todos los usuarios (Nicolás Muñoz)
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
                    # 👇 Si es fecha, convertir a string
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
    
# Servir imágenes (Nicolás Muñoz)
@app.route("/images/<filename>")
def get_image(filename):
    return send_from_directory("imagenes", filename)


# Encargados: ahora desde la base de datos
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
    """
    Actualiza o crea una entrada en la tabla Encargados.
    Recibe JSON { nombre: <nombre_sala>, encargado_id: <id_usuario|null> }
    Devuelve la lista actualizada.
    """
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

#-------------------------------------------------------------------------------------------------------

from datetime import datetime

def parse_date(fecha_str):
    if not fecha_str or fecha_str == "null" or fecha_str == "NULL" or str(fecha_str).strip() == "":
        return None
    
    # Si ya es un objeto date, retornarlo directamente
    if hasattr(fecha_str, 'strftime'):
        return fecha_str
    
    fecha_str = str(fecha_str).strip()
    
    # Manejar formatos de texto como "abril 2025"
    if any(mes in fecha_str.lower() for mes in ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 
                                               'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']):
        # Para fechas como "abril 2025", retornar None o convertirlas si es necesario
        return None
    
    try:
        # Intentar diferentes formatos de fecha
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

        # Empezar desde ID 1 (o ajusta según necesites)
        max_id = 0
        nuevas_salas = []
        
        for item in data:
            max_id += 1
            
            # Manejar campos numéricos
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

            # Crear la nueva sala con TODAS las fechas como None
            nueva_sala = {
                "id": max_id,
                "sala": item.get("SALA") or "Sin nombre",
                "fecha_incorporacion": None,
                "responsable_incorporacion": item.get("RESPONSABLE DE LA INCORORACIÓN") or "",
                "id_material": id_material,
                "descripcion_material": item.get("DESCRIPCIÓN MATERIAL") or "",
                "cantidad": cantidad,
                "estado": item.get("ESTADO") or "",
                "observaciones": item.get("OBSERVACIONES") or "",
                "item": item.get("Item") or "",
                "empresa": item.get("Empresa") or "",
                "fecha": None,
                "nro_factura": item.get("nº de Factura") or "",
                "fecha_baja": None,
                "motivo_cambio": item.get("MOTIVO DE CAMBIO") or "",
                "fecha_cambio": None,
                "lugar_cambio": item.get("LUGAR DE CAMBIO") or "",
                "responsable_actualizacion": item.get("RESPONSABLE DE ACTUALIZACIÓN") or "",
                "fecha_ultima_modificacion": None
            }
            nuevas_salas.append(nueva_sala)

        # Guardar directamente en la tabla salas
        db.guardar_salas2(nuevas_salas)

        return jsonify({
            "mensaje": f"Se cargaron {len(nuevas_salas)} salas correctamente.",
            "salas_agregadas": len(nuevas_salas)
        }), 201

    except Exception as e:
        print(f"Error detallado: {str(e)}")
        return jsonify({"error": f"Error al guardar salas: {str(e)}"}), 400
    

#postea materiales masivamente a traves de postman
@app.route('/materiales', methods=['POST'])
def crear_materiales():
    materiales = request.get_json()

    if not materiales:
        return jsonify({"status": "error", "message": "No se recibieron materiales"}), 400

    resultado = db.guardar_materiales(materiales)
    return jsonify(resultado), 200 if resultado["status"] == "ok" else 500


#muestra todas las salas y en ella agrega el nombre de especie segun el id de especie que posea la sala (junta sala y material)
@app.route("/inventario/total_id", methods=["GET"])
def api_todas_salas_con_id():
    try:
        filas = db.obtener_salas()  # cada fila tiene sala, descripcion_material, cantidad, etc.

        #Cargamos el catálogo de materiales para resolver id_material -> nombre
        materiales_map = {}
        try:
            mats = db.obtener_materiales()
            materiales_map = {m["id"]: m["nombre_especies"] for m in mats}
        except Exception as e:
            print("Advertencia: no se pudo cargar catálogo de materiales:", e)

        # Normalizamos las claves para el frontend
        datos_ordenados = []
        for d in filas:
            d_ord = OrderedDict()

            sala = d.get("sala") or d.get("SALA")
            desc = d.get("descripcion_material") or d.get("DESCRIPCIÓN MATERIAL")
            id_mat = d.get("id_material")

            # Campos “estándar” para el FE
            d_ord["id"] = d.get("id")
            d_ord["sala"] = sala
            d_ord["id_material"] = id_mat
            # nombre del material (preferimos catálogo; si no está, usamos la descripción)
            d_ord["nombre_especies"] = materiales_map.get(id_mat) or (desc or None)
            # descripción explícita
            d_ord["descripcion_especies"] = desc
            # cantidad si viene
            if "cantidad" in d: d_ord["cantidad"] = d["cantidad"]
            if "CANTIDAD" in d: d_ord["cantidad"] = d["CANTIDAD"]

            # Copiamos el resto por compatibilidad, convirtiendo tipos especiales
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

#Enlace para obtener material por id
@app.route("/materiales/<int:id_material>", methods=["GET"])
def api_get_material_por_id(id_material):
    try:
        mat = db.obtener_material_por_id(id_material)
        if not mat:
            return jsonify({"error": "No encontrado"}), 404
        return jsonify(mat), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

#obtener todos los materiales desde postman
@app.route("/materiales", methods=["GET"])
def api_listar_materiales():
    try:
        materiales = db.obtener_materiales()
        return jsonify(materiales)
    except Exception as e:
            return jsonify({"error": str(e)}), 500
    except Exception as e:
        return jsonify({"error": str(e)}), 400


# Endpoint para edición general de salas
@app.route("/salas/editar_general/<int:id_sala>", methods=["PUT"])
def editar_sala_general(id_sala):
    data = request.json
    try:
        # Solo pasa los campos que estén en el modelo y no sean None
        campos = [
            "sala", "fecha_incorporacion", "responsable_incorporacion", "id_material",
            "descripcion_material", "cantidad", "estado", "observaciones", "item",
            "empresa", "fecha", "nro_factura", "fecha_baja", "motivo_cambio",
            "fecha_cambio", "lugar_cambio", "responsable_actualizacion", "fecha_ultima_modificacion"
        ]
        kwargs = {k: v for k, v in data.items() if k in campos and v is not None}
        sala_actualizada = db.actualizar_sala_general(id_sala, **kwargs)
        if not sala_actualizada:
            return jsonify({"error": "No se encontró la sala o no se pudo actualizar."}), 404
        # Formatear fechas y decimales para JSON
        for key, value in sala_actualizada.items():
            if isinstance(value, (date, datetime)):
                sala_actualizada[key] = value.strftime("%Y-%m-%d")
            elif isinstance(value, Decimal):
                sala_actualizada[key] = float(value)

        # Ocultar campo interno sala_id si existe
        if isinstance(sala_actualizada, dict) and 'sala_id' in sala_actualizada:
            del sala_actualizada['sala_id']

        return jsonify({
            "mensaje": "Sala actualizada correctamente",
            "sala": sala_actualizada
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/salas/eliminar_material/<int:id_sala>", methods=["DELETE"])
def api_eliminar_material_en_sala(id_sala):
    try:
        actualizado = db.dar_baja_sala_por_id(id_sala)
        if actualizado:
            # convertir fechas/decimales si hace falta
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
    
@app.route("/materiales/crear", methods=["POST"])
def api_crear_material():
    data = request.json
    nombre_especies = data.get("nombre_especies")
    if not nombre_especies:
        return jsonify({"error": "Se requiere 'nombre_especies' en el cuerpo"}), 400

    try:
        nuevo_material = db.crear_material(nombre_especies)
        if nuevo_material:
            return jsonify(nuevo_material), 201
        else:
            # db.crear_material ya imprime el error en el backend; devolver mensaje genérico
            return jsonify({"error": "Error al crear material en la base de datos"}), 500
    except Exception as exc:
        # Capturar excepciones inesperadas y registrar traza para depuración
        import traceback
        tb = traceback.format_exc()
        print("Excepción en api_crear_material:")
        print(tb)
        # En entorno de desarrollo devolver el error completo para ayudar a depurar
        return jsonify({"error": "Excepción al crear material", "details": str(exc), "trace": tb}), 500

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

        actualizado = db.editar_material_en_sala(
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
            return jsonify({"mensaje": "Material editado exitosamente"})
        else:
            return jsonify({"error": "Material no encontrado"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/salas/crear", methods=["POST"])
def api_crear_sala():
    data = request.json
    sala= data.get("sala")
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
        nueva_sala = db.crear_sala(sala,
                                   fecha_incorporacion,
                                   responsable_incorporacion,
                                   id_material,
                                   descripcion_material,
                                   cantidad,
                                   estado,
                                   observaciones,
                                   item,
                                   empresa,
                                   fecha,
                                   nro_factura,
                                   fecha_baja,
                                   motivo_cambio,
                                   fecha_cambio,
                                   lugar_cambio,
                                   responsable_actualizacion,
                                   fecha_ultima_modificacion)
        if nueva_sala:
            return jsonify(nueva_sala), 201
        else:
            return jsonify({"error": "Error al crear sala en la base de datos"}), 500
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 409
    except Exception as exc:
        import traceback
        tb = traceback.format_exc()
        print("Excepción en api_crear_sala:")
        print(tb)

@app.route("/salas/renombrar", methods=["PUT"])
def api_renombrar_sala():
    try:
        data = request.get_json() or {}
        sala_actual = (data.get("sala_actual") or "").strip()
        nueva_sala = (data.get("nueva_sala") or "").strip()
        if not sala_actual or not nueva_sala:
            return jsonify({"error": "Se requieren 'sala_actual' y 'nueva_sala'"}), 400

        # DB: renombrar en todas las filas de salas
        cantidad = db.renombrar_sala(sala_actual, nueva_sala)

        # Actualizar en tabla encargados (si existe registro)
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

        # DB: eliminar todas las filas de esa sala
        cantidad = db.eliminar_sala_por_nombre(nombre)

        # Limpiar en tabla Encargados si había un registro para esa sala
        try:
            db.eliminar_encargado_por_nombre(nombre)
        except Exception as e:
            print('Advertencia: no se pudo limpiar Encargados en borrado de sala:', e)

        return jsonify({"mensaje": "Sala eliminada", "filas_borradas": cantidad}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500



# ================== HISTORIAL ==================

@app.route('/historial', methods=['GET'])
def obtener_historial():
    try:
        # Crear tabla de historial si no existe
        cur = db.get_connection().cursor()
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
        db.get_connection().commit()
        cur.close()

        historial = db.obtener_historial()
        # Normalizar fecha_accion a epoch milliseconds para evitar problemas
        # de interpretación de zona horaria en el frontend.
        normalized = []
        for item in historial:
            it = dict(item)
            fecha = it.get('fecha_accion')
            try:
                if isinstance(fecha, datetime):
                    # timestamp() devuelve segundos (float) -> convertir a ms
                    it['fecha_accion'] = int(fecha.timestamp() * 1000)
                elif isinstance(fecha, str):
                    # Intentar parsear ISO-like strings
                    try:
                        parsed = datetime.fromisoformat(fecha)
                        it['fecha_accion'] = int(parsed.timestamp() * 1000)         
                    except Exception:
                        # Si falla, dejar la cadena (el frontend intentará parsear)
                        it['fecha_accion'] = fecha
                else:
                    # None o tipos desconocidos, mantener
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
        
        # Crear archivo Excel
        output = io.BytesIO()
        workbook = xlsxwriter.Workbook(output)
        worksheet = workbook.add_worksheet('Historial')
        
        # Formato de encabezados
        header_format = workbook.add_format({
            'bold': True,
            'bg_color': '#366092',
            'font_color': 'white',
            'border': 1
        })
        
        # Escribir encabezados
        headers = ['Acción', 'Usuario', 'Sala', 'Material', 'Detalles', 'Fecha']
        for col, header in enumerate(headers):
            worksheet.write(0, col, header, header_format)
            worksheet.set_column(col, col, 20)
        
        # Escribir datos
        for row, item in enumerate(historial, 1):
            worksheet.write(row, 0, item['accion'])
            worksheet.write(row, 1, item['usuario_nombre'])
            worksheet.write(row, 2, item.get('sala', '') or '')
            worksheet.write(row, 3, item.get('material_nombre', '') or '')
            worksheet.write(row, 4, item.get('detalles', '') or '')
            # Formatear fecha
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
        db.modificar_cantidad_sala(
            data["sala_item_id"], 
            -abs(int(data["cantidad_prestada"])) # Resta
        )
        
        nuevo_prestamo = db.crear_prestamo(
            data["sala_item_id"],
            data["cantidad_prestada"],
            data["prestatario_nombre"],
            data.get("prestatario_contacto"),
            data["fecha_devolucion_esperada"],
            data["usuario_id_bibliotecario"]
        )

        db.registrar_en_historial(
            "prestamo_externo",
            data["usuario_id_bibliotecario"],
            data.get("usuario_nombre_bibliotecario", "Usuario"),
            data.get("sala_nombre", "-"),
            data.get("material_id", "-"),
            data.get("material_nombre", "-"),
            f"Prestado a {data['prestatario_nombre']} hasta {data['fecha_devolucion_esperada']}"
        )
        
        return jsonify({"mensaje": "Préstamo registrado", "prestamo": nuevo_prestamo}), 201

    except Exception as e:
        print(f"Error creando préstamo: {e}")
        try: # Intenta devolver el stock si falla el registro
            db.modificar_cantidad_sala(data["sala_item_id"], abs(int(data["cantidad_prestada"])))
        except:
            pass 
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
        prestamo = db.obtener_prestamo_por_id(prestamo_id)
        if not prestamo:
            return jsonify({"error": "Préstamo no encontrado"}), 404
        if prestamo.get("fecha_devolucion_real"):
            return jsonify({"error": "Este préstamo ya fue devuelto"}), 400

        db.marcar_prestamo_devuelto(prestamo_id)

        db.modificar_cantidad_sala(
            prestamo["sala_item_id"], 
            abs(int(prestamo["cantidad_prestada"])) # Suma
        )
        
        return jsonify({"mensaje": "Material devuelto correctamente"}), 200

    except Exception as e:
        print(f"Error devolviendo préstamo: {e}")
        return jsonify({"error": str(e)}), 500






# Ejecutar codigo (tener las funciones arriba de esto -_-)
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)






