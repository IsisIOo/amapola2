import json
import sys
from pathlib import Path

"""
Script para añadir el id numérico de sala en cada registro del archivo plano masivo
(salas4.json) usando un archivo de mapeo con estructura: [{"id": <int>, "nombre": <str>}].

Modos:
    1) Por defecto: añade campo nuevo "sala_id" y conserva "SALA" (texto original).
    2) --replace: reemplaza el valor de "SALA" por el id y guarda el nombre original
         en "SALA_NOMBRE_ORIGINAL".
    3) --rename: elimina "SALA" y crea "id_sala" con el id (sin conservar el nombre).

Uso:
    python mapear_salas_ids.py <salas4.json> <salas_unicas.json> <salida.json> [--replace | --rename]

Validaciones:
 - Verifica comas sobrantes en JSON de mapeo (falla parseo normal).
 - Avisa si nombres no encontrados o duplicados.
 - Genera resumen final.

Notas de rendimiento: Se carga todo en memoria; para archivos enormes se podría
adaptar a streaming con ijson.
"""

def cargar_json(path: Path):
    try:
        with path.open('r', encoding='utf-8') as f:
            return json.load(f)
    except json.JSONDecodeError as e:
        print(f"ERROR: No se pudo parsear JSON '{path}': {e}")
        sys.exit(1)

def construir_indice(mapeo):
    indice = {}
    duplicados = []
    for entry in mapeo:
        nombre = entry.get("nombre")
        sala_id = entry.get("id")
        if nombre is None or sala_id is None:
            print(f"ADVERTENCIA: entrada incompleta en mapeo: {entry}")
            continue
        clave = normalizar_nombre(nombre)
        if clave in indice:
            duplicados.append(nombre)
        indice[clave] = sala_id
    return indice, duplicados

def normalizar_nombre(nombre: str) -> str:
    return nombre.strip().lower()

def procesar_registros(registros, indice, replace=False, rename=False):
    no_encontrados = []
    procesados = 0
    for r in registros:
        nombre_sala = r.get("SALA")
        if not isinstance(nombre_sala, str):
            no_encontrados.append(nombre_sala)
            continue
        clave = normalizar_nombre(nombre_sala)
        sala_id = indice.get(clave)
        if sala_id is None:
            no_encontrados.append(nombre_sala)
            continue
        if rename:
            # Crear nuevo campo id_sala y eliminar SALA
            r["id_sala"] = sala_id
            if "SALA" in r:
                del r["SALA"]
        elif replace:
            r["SALA_NOMBRE_ORIGINAL"] = nombre_sala
            r["SALA"] = sala_id
        else:
            r["sala_id"] = sala_id
        procesados += 1
    return procesados, no_encontrados

def main():
    if len(sys.argv) < 4:
        print("Uso: python mapear_salas_ids.py <input_salas4.json> <mapeo_salas_unicas.json> <salida.json> [--replace]")
        sys.exit(1)
    input_path = Path(sys.argv[1])
    mapeo_path = Path(sys.argv[2])
    salida_path = Path(sys.argv[3])
    replace = '--replace' in sys.argv[4:]
    rename = '--rename' in sys.argv[4:]
    if replace and rename:
        print("ERROR: Use solo uno de los flags --replace o --rename.")
        sys.exit(1)

    registros = cargar_json(input_path)
    mapeo = cargar_json(mapeo_path)

    if not isinstance(registros, list):
        print("ERROR: El archivo de registros (salas4) debe ser un array JSON de objetos.")
        sys.exit(1)
    if not isinstance(mapeo, list):
        print("ERROR: El archivo de mapeo debe ser un array JSON de objetos con 'id' y 'nombre'.")
        sys.exit(1)

    indice, duplicados = construir_indice(mapeo)
    if duplicados:
        print(f"ADVERTENCIA: nombres duplicados en mapeo (se usará el último): {duplicados}")

    procesados, no_encontrados = procesar_registros(registros, indice, replace=replace, rename=rename)

    with salida_path.open('w', encoding='utf-8') as f:
        json.dump(registros, f, ensure_ascii=False, indent=2)

    print("Resumen:")
    print(f"  Registros totales: {len(registros)}")
    print(f"  Registros con id asignado: {procesados}")
    print(f"  Registros sin mapeo: {len(no_encontrados)}")
    if no_encontrados:
        ejemplos = no_encontrados[:10]
        print(f"  Ejemplos no encontrados (primeros 10): {ejemplos}")
        print("  Sugerencia: revisar tildes, mayúsculas, espacios finales o agregar al mapeo.")
    if rename:
        modo = "Renombrar 'SALA' a 'id_sala' (elimina nombre)"
    elif replace:
        modo = "Reemplazo de 'SALA' por id (conserva nombre en 'SALA_NOMBRE_ORIGINAL')"
    else:
        modo = "Adición de campo 'sala_id' (conserva 'SALA')"
    print(f"  Modo: {modo}")
    print(f"Archivo generado: {salida_path}")

if __name__ == '__main__':
    main()
