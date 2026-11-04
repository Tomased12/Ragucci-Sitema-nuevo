import os
import json
import asyncio
import inspect
import logging
from typing import Optional
from fastapi import WebSocket, WebSocketDisconnect
from google import genai
from google.genai import types

from app.tools import TOOL_DECLARATIONS, TOOL_DISPATCHER

logger = logging.getLogger("gemini_live")
logging.basicConfig(level=logging.INFO)

class GeminiLiveBridge:
    def __init__(
        self,
        websocket: WebSocket,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        voice_name: Optional[str] = None
    ):
        self.websocket = websocket
        self.api_key = api_key or os.getenv("GEMINI_API_KEY")
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY no encontrada en las variables de entorno.")
            
        self.model = model or os.getenv("GEMINI_MODEL", "gemini-2.0-flash-exp")
        self.voice_name = voice_name or os.getenv("VOICE_NAME", "Puck")
        
        # Cliente oficial Google GenAI SDK con v1alpha para Multimodal Live API
        self.client = genai.Client(
            api_key=self.api_key,
            http_options={"api_version": "v1alpha"}
        )
        self._running = False

    async def run(self):
        """Inicializa la sesión Live con Gemini y gestiona los dos flujos bidireccionales."""
        self._running = True
        logger.info(f"Iniciando GeminiLiveBridge con modelo={self.model}, voz={self.voice_name}")

        config = types.LiveConnectConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(
                        voice_name=self.voice_name
                    )
                )
            ),
            system_instruction=types.Content(
                parts=[
                    types.Part.from_text(
                        "Eres el Asistente de Voz en Tiempo Real de Sastrería Ragucci. "
                        "Tu interlocutor se comunica contigo por voz mediante audio bidireccional en tiempo real. "
                        "Responde de forma concisa, ejecutiva, natural y fluida en español. "
                        "Utiliza las herramientas disponibles cuando el usuario pregunte por la hora o requiera buscar información de la sastrería. "
                        "Sé siempre amable, breve y ve directo al punto."
                    )
                ]
            ),
            tools=[{"function_declarations": TOOL_DECLARATIONS}]
        )

        try:
            async with self.client.aio.live.connect(model=self.model, config=config) as session:
                logger.info("Conexión WebSocket establecida con Gemini Live API exitosamente.")
                await self.websocket.send_json({
                    "type": "session_ready",
                    "model": self.model,
                    "voice": self.voice_name
                })

                # Lanzar tareas concurrentes
                client_to_gemini = asyncio.create_task(
                    self._client_to_gemini(session),
                    name="client_to_gemini"
                )
                gemini_to_client = asyncio.create_task(
                    self._gemini_to_client(session),
                    name="gemini_to_client"
                )

                done, pending = await asyncio.wait(
                    [client_to_gemini, gemini_to_client],
                    return_when=asyncio.FIRST_COMPLETED
                )

                for task in pending:
                    task.cancel()
                    try:
                        await task
                    except (asyncio.CancelledError, Exception):
                        pass

        except WebSocketDisconnect:
            logger.info("Cliente cerró la conexión WebSocket.")
        except Exception as e:
            logger.error(f"Error en sesión Gemini Live: {e}", exc_info=True)
            try:
                await self.websocket.send_json({"type": "error", "message": str(e)})
            except Exception:
                pass
        finally:
            self._running = False
            logger.info("GeminiLiveBridge finalizado.")

    async def _client_to_gemini(self, session):
        """Tarea asíncrona: Cliente WebSocket -> Gemini Live (Streaming PCM)"""
        try:
            while self._running:
                message = await self.websocket.receive()
                
                # Chunks de audio binario PCM 16-bit 16kHz del micrófono
                if "bytes" in message and message["bytes"]:
                    data = message["bytes"]
                    await session.send_realtime_input(
                        media=types.Blob(data=data, mime_type="audio/pcm;rate=16000")
                    )
                # Mensajes JSON (control o texto)
                elif "text" in message and message["text"]:
                    try:
                        payload = json.loads(message["text"])
                        msg_type = payload.get("type")
                        
                        if msg_type == "text":
                            user_text = payload.get("content", "")
                            if user_text:
                                await session.send(input=user_text, end_of_turn=True)
                        elif msg_type == "ping":
                            await self.websocket.send_json({"type": "pong"})
                    except json.JSONDecodeError:
                        pass
                
                if message.get("type") == "websocket.disconnect":
                    break

        except (WebSocketDisconnect, asyncio.CancelledError):
            pass
        except Exception as e:
            logger.warning(f"Excepción en _client_to_gemini: {e}")

    async def _gemini_to_client(self, session):
        """Tarea asíncrona: Gemini Live -> Cliente WebSocket (Audio, Barge-in, Tool Calls)"""
        try:
            async for response in session.receive():
                if not self._running:
                    break

                # 1. Contenido del servidor (Audio / Texto / Barge-in)
                server_content = response.server_content
                if server_content is not None:
                    # Model Turn con partes de audio o transcripción
                    model_turn = server_content.model_turn
                    if model_turn is not None:
                        for part in model_turn.parts:
                            # Audio PCM 24kHz devuelto por Gemini
                            if part.inline_data and part.inline_data.data:
                                await self.websocket.send_bytes(part.inline_data.data)
                            # Texto / Transcripción si está disponible
                            if part.text:
                                await self.websocket.send_json({
                                    "type": "transcript",
                                    "text": part.text
                                })

                    # Evento de interrupción (Barge-in): el usuario comenzó a hablar mientras Gemini hablaba
                    if server_content.interrupted:
                        logger.info("Interrupción detectada (Barge-in). Notificando al cliente para purgar buffers.")
                        await self.websocket.send_json({
                            "type": "interrupted",
                            "message": "Playback interrupted by user speech"
                        })

                    # Fin de turno de Gemini
                    if server_content.turn_complete:
                        await self.websocket.send_json({
                            "type": "turn_complete"
                        })

                # 2. Manejo de Llamadas a Herramientas (Tool Calls / Function Calls)
                if response.tool_call is not None:
                    function_responses = []
                    for fc in response.tool_call.function_calls:
                        tool_name = fc.name
                        tool_args = fc.args or {}
                        tool_id = fc.id
                        logger.info(f"Ejecutando tool call: {tool_name} (id={tool_id}) con args={tool_args}")

                        # Notificar al frontend que se activó una herramienta
                        await self.websocket.send_json({
                            "type": "tool_call",
                            "name": tool_name,
                            "args": tool_args
                        })

                        handler = TOOL_DISPATCHER.get(tool_name)
                        if handler:
                            try:
                                if inspect.iscoroutinefunction(handler):
                                    result = await handler(**tool_args)
                                else:
                                    result = handler(**tool_args)
                            except Exception as e:
                                result = {"error": f"Error ejecutando {tool_name}: {str(e)}"}
                        else:
                            result = {"error": f"Herramienta '{tool_name}' no encontrada en el despachador"}

                        logger.info(f"Resultado de {tool_name}: {result}")
                        await self.websocket.send_json({
                            "type": "tool_response",
                            "name": tool_name,
                            "result": result
                        })

                        function_responses.append(
                            types.FunctionResponse(
                                name=tool_name,
                                id=tool_id,
                                response={"result": result}
                            )
                        )

                    if function_responses:
                        # Devolver resultados a Gemini Live
                        await session.send_tool_response(function_responses=function_responses)

        except (WebSocketDisconnect, asyncio.CancelledError):
            pass
        except Exception as e:
            logger.warning(f"Excepción en _gemini_to_client: {e}")
