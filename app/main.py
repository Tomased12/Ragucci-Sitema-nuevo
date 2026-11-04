import os
import logging
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

# Cargar variables de entorno desde .env
load_dotenv()

from app.gemini_live import GeminiLiveBridge

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("main")

app = FastAPI(
    title="Gemini Live Real-Time Voice Agent",
    description="Agente de voz en tiempo real usando FastAPI, WebSockets y Gemini Multimodal Live API",
    version="1.0.0"
)

# Habilitar CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
async def health_check():
    api_key_set = bool(os.getenv("GEMINI_API_KEY"))
    return {
        "status": "online",
        "model": os.getenv("GEMINI_MODEL", "gemini-2.0-flash-exp"),
        "voice": os.getenv("VOICE_NAME", "Puck"),
        "api_key_configured": api_key_set
    }

@app.websocket("/ws/audio")
async def websocket_audio_endpoint(websocket: WebSocket):
    """Endpoint WebSocket bidireccional para streaming de audio PCM y control."""
    await websocket.accept()
    logger.info("Nuevo cliente conectado a /ws/audio")
    
    bridge = GeminiLiveBridge(websocket=websocket)
    try:
        await bridge.run()
    except WebSocketDisconnect:
        logger.info("Cliente desconectado de /ws/audio (WebSocketDisconnect)")
    except Exception as e:
        logger.error(f"Error en WebSocket /ws/audio: {e}", exc_info=True)
    finally:
        logger.info("Cerrando sesión en /ws/audio")

# Servir archivos estáticos en la raíz '/'
static_dir = Path(__file__).resolve().parent.parent / "static"
if not static_dir.exists():
    static_dir.mkdir(parents=True, exist_ok=True)

app.mount("/", StaticFiles(directory=str(static_dir), html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=True)
