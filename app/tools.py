import datetime
from typing import Any, Callable, Dict, List

def obtener_hora_actual() -> Dict[str, Any]:
    """Devuelve la fecha y hora actual del sistema en formato local."""
    ahora = datetime.datetime.now()
    dias = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
    meses = [
        "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
        "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ]
    dia_semana = dias[ahora.weekday()]
    mes = meses[ahora.month - 1]
    fecha_legible = f"{dia_semana}, {ahora.day} de {mes} de {ahora.year}"
    hora_legible = ahora.strftime("%H:%M:%S")
    return {
        "fecha": fecha_legible,
        "hora": hora_legible,
        "iso": ahora.isoformat(),
        "mensaje": f"Hoy es {fecha_legible} y la hora actual es {hora_legible}."
    }

def buscar_informacion(query: str) -> Dict[str, Any]:
    """Función simulada de consulta de información y base de conocimientos."""
    query_clean = (query or "").strip().lower()
    
    kb = {
        "sastreria": "Sastrería Ragucci: sastrería artesanal a medida de alta gama con más de 30 años de trayectoria.",
        "ragucci": "Sastrería Ragucci: especialistas en trajes de etiqueta, ambos, ambos de novio, sacos, camisas y sobretodos a medida.",
        "horario": "El taller y local atiende de lunes a viernes de 10:00 a 19:00 y sábados con cita previa.",
        "precios": "Los trajes y ambos a medida inician en $1.800.000 dependiendo del casimir y forrería italiana o inglesa seleccionada.",
        "tiempos": "El tiempo de confección artesanal estándar es de 3 a 4 semanas, incluyendo 2 pruebas intermedias de calce.",
        "telas": "Trabajamos con lanas Super 120s a 160s, mohair, lino irlandés, seda y panas de importación."
    }
    
    coincidencias = []
    for k, v in kb.items():
        if k in query_clean:
            coincidencias.append(v)
            
    if coincidencias:
        respuesta = " ".join(coincidencias)
    else:
        respuesta = f"Información simulada encontrada para '{query}': El sistema registró la consulta correctamente y reporta parámetros operativos normales dentro de la base de datos."
        
    return {
        "query": query,
        "resultado": respuesta,
        "estado": "exitoso"
    }

TOOL_DECLARATIONS: List[Dict[str, Any]] = [
    {
        "name": "obtener_hora_actual",
        "description": "Devuelve la fecha y hora actual del sistema. Debe llamarse siempre que el usuario pregunte la hora, fecha o día actual.",
        "parameters": {
            "type": "OBJECT",
            "properties": {},
            "required": []
        }
    },
    {
        "name": "buscar_informacion",
        "description": "Busca información o datos específicos en la base de conocimientos según una consulta o palabra clave.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {
                    "type": "STRING",
                    "description": "El término o texto de búsqueda a consultar."
                }
            },
            "required": ["query"]
        }
    }
]

TOOL_DISPATCHER: Dict[str, Callable[..., Any]] = {
    "obtener_hora_actual": obtener_hora_actual,
    "buscar_informacion": buscar_informacion
}
