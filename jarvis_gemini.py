"""
J.A.R.V.I.S. - Módulo Independiente de Prueba con Google Gemini Flash
====================================================================
Este archivo replica el flujo operativo de J.A.R.V.I.S. conectando:
1. Cerebro: Google Gemini Flash mediante la librería oficial `google-genai` (client.chats.create)
2. Memoria conversacional multi-turno con System Instruction de J.A.R.V.I.S.
3. Texto limpio sin markdown para síntesis de audio
4. Salida de voz masculina formal en español: es-ES-AlvaroNeural (-5% velocidad / 0.95x)
5. Soporte tanto de Interfaz Gráfica de Escritorio (GUI) como Consola (CLI)
"""

import os
import sys
import asyncio
import tempfile
import ctypes
import re
import threading
import queue
import time
from pathlib import Path
from dotenv import load_dotenv

# Cargar variables de entorno desde .env
env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=env_path)

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    print("[ERROR] No se encontró GEMINI_API_KEY en el archivo .env.")
    print("Asegúrese de definir GEMINI_API_KEY en .env antes de continuar.")
    sys.exit(1)

# Importar cliente oficial de Google GenAI
try:
    from google import genai
    from google.genai import types
    from google.genai.errors import APIError
except ImportError:
    print("[ERROR] Falta instalar google-genai. Ejecute: pip install google-genai")
    sys.exit(1)

# Importar Edge-TTS
try:
    import edge_tts
except ImportError:
    print("[ADVERTENCIA] edge-tts no está instalado. Ejecute: pip install edge-tts")
    edge_tts = None

# Importar SpeechRecognition para captura de voz
try:
    import speech_recognition as sr
except ImportError:
    print("[ADVERTENCIA] speech_recognition no está instalado. Ejecute: pip install SpeechRecognition")
    sr = None

# ============================================================================
# CONFIGURACIÓN DE VOZ (TTS)
# ============================================================================
VOICE_NAME = "es-ES-AlvaroNeural"  # Voz masculina castellana formal neutra
VOICE_RATE = "-5%"                 # 0.95x de velocidad (ligeramente más pausado)
VOICE_PITCH = "-3Hz"               # Tono sobrio, sereno y articulado

def play_audio_file(file_path: str):
    """Reproduce un archivo MP3 en Windows usando la API nativa MCI (winmm.dll)."""
    try:
        abs_path = os.path.abspath(file_path)
        mci = ctypes.windll.winmm.mciSendStringW
        mci("close jarvis_voice", None, 0, None)
        open_cmd = f'open "{abs_path}" type mpegvideo alias jarvis_voice'
        res = mci(open_cmd, None, 0, None)
        if res == 0:
            mci("play jarvis_voice", None, 0, None)
            buf = ctypes.create_unicode_buffer(128)
            mci("status jarvis_voice length", buf, 128, None)
            import time
            dur = (int(buf.value) / 1000.0) if buf.value.isdigit() else 2.5
            time.sleep(min(dur + 0.2, 20.0))
            mci("close jarvis_voice", None, 0, None)
    except Exception as e:
        print(f"[Audio Error] No se pudo reproducir el sonido: {e}")

async def synthesize_speech(text: str):
    """Sintetiza texto a voz usando edge-tts con es-ES-AlvaroNeural y lo reproduce."""
    if not edge_tts:
        return

    clean_text = clean_text_for_speech(text)
    if not clean_text:
        return

    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as f:
            temp_path = f.name

        communicate = edge_tts.Communicate(
            text=clean_text,
            voice=VOICE_NAME,
            rate=VOICE_RATE,
            pitch=VOICE_PITCH
        )
        await communicate.save(temp_path)
        play_audio_file(temp_path)
    except Exception as e:
        print(f"[TTS Error] Fallo en síntesis de voz: {e}")
    finally:
        if temp_path and os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except Exception:
                pass

def speak(text: str):
    """Envoltorio síncrono para emitir voz sin bloquear la interfaz."""
    try:
        asyncio.run(synthesize_speech(text))
    except Exception as e:
        print(f"[Voz] {e}")

def clean_text_for_speech(text: str) -> str:
    """Elimina markdown, asteriscos, viñetas y códigos para entrega limpia al TTS."""
    if not text:
        return ""
    s = text
    # Quitar formato markdown: negritas, itálicas, encabezados, código, viñetas
    s = re.sub(r"[*_#`[\]()•~>]", " ", s)
    s = re.sub(r"https?://\S+", "", s)
    # Quitar viñetas numéricas al inicio de línea
    s = re.sub(r"^\s*\d+[\.\)]\s*", "", s, flags=re.MULTILINE)
    # Quitar guiones que sirvan de lista
    s = re.sub(r"^\s*-\s*", "", s, flags=re.MULTILINE)
    # Normalizar espacios
    s = re.sub(r"\s+", " ", s).strip()
    return s

# ============================================================================
# OPTIMIZACIÓN Y CALIBRACIÓN DEL MICRÓFONO (STT)
# ============================================================================
def create_microphone():
    """
    Inicializa una fuente de audio compatible con SpeechRecognition.
    Intenta PyAudio nativo primero; si no está disponible, utiliza
    un adaptador RawInputStream basado en SoundDevice.
    """
    if not sr:
        return None

    # 1. Intento con PyAudio nativo
    try:
        return sr.Microphone()
    except Exception:
        pass

    # 2. Fallback transparente con SoundDevice
    try:
        import sounddevice as sd

        class SoundDeviceMicrophone(sr.AudioSource):
            def __init__(self, sample_rate=16000, chunk_size=1024):
                self.SAMPLE_RATE = sample_rate
                self.CHUNK = chunk_size
                self.SAMPLE_WIDTH = 2
                self.raw_stream = None
                self.audio_queue = queue.Queue()
                self.stream = None

            def __enter__(self):
                def audio_callback(indata, frames, time_info, status):
                    self.audio_queue.put(bytes(indata))

                self.raw_stream = sd.RawInputStream(
                    samplerate=self.SAMPLE_RATE,
                    blocksize=self.CHUNK,
                    dtype='int16',
                    channels=1,
                    callback=audio_callback
                )
                self.raw_stream.start()

                class StreamWrapper:
                    def __init__(self, q):
                        self.q = q
                    def read(self, size):
                        return self.q.get()

                self.stream = StreamWrapper(self.audio_queue)
                return self

            def __exit__(self, exc_type, exc_val, exc_tb):
                if self.raw_stream:
                    try:
                        self.raw_stream.stop()
                        self.raw_stream.close()
                    except Exception:
                        pass
                    self.raw_stream = None
                self.stream = None

        return SoundDeviceMicrophone()
    except Exception as e:
        print(f"[ADVERTENCIA] No se pudo inicializar dispositivo de micrófono: {e}")
        return None

def configure_recognizer(recognizer: sr.Recognizer):
    """
    Ajusta los parámetros de captura para evitar cortes de audio y mejorar la sensibilidad:
    - pause_threshold entre 1.0 y 1.2s para no cortar oraciones a la mitad.
    - dynamic_energy_threshold = True con límites razonables.
    """
    recognizer.pause_threshold = 1.1           # 1.1s de silencio antes de cortar la escucha
    recognizer.dynamic_energy_threshold = True  # Ajuste dinámico adaptativo
    recognizer.dynamic_energy_adjustment_damping = 0.15
    recognizer.dynamic_energy_ratio = 1.5
    recognizer.energy_threshold = 350           # Umbral base adecuado
    recognizer.non_speaking_duration = 0.5

def calibrate_microphone(recognizer: sr.Recognizer, mic: sr.AudioSource) -> bool:
    """
    Calibra el ruido ambiente de forma ágil (máximo 0.5 a 1 segundo)
    y previene congelamiento o pérdida de sensibilidad por umbrales desmedidos.
    """
    try:
        with mic as source:
            print("[J.A.R.V.I.S.] Calibrando micrófono para ruido ambiente (0.8s)...")
            recognizer.adjust_for_ambient_noise(source, duration=0.8)
            # Salvaguarda: mantener el umbral en un rango saludable
            if recognizer.energy_threshold < 200:
                recognizer.energy_threshold = 300
            elif recognizer.energy_threshold > 3500:
                recognizer.energy_threshold = 1800
            print(f"[J.A.R.V.I.S.] Micrófono calibrado (umbral de energía: {int(recognizer.energy_threshold)}).")
        return True
    except Exception as e:
        print(f"[ADVERTENCIA] No fue posible calibrar el micrófono: {e}")
        return False

def transcribe_audio(recognizer: sr.Recognizer, audio) -> str:
    """
    Transcribe audio capturado reconociendo explícitamente español (es-AR con fallback a es-ES).
    """
    try:
        return recognizer.recognize_google(audio, language="es-AR").strip()
    except sr.UnknownValueError:
        return ""
    except Exception:
        try:
            return recognizer.recognize_google(audio, language="es-ES").strip()
        except Exception:
            return ""

# ============================================================================
# SYSTEM INSTRUCTION: ARQUETIPO J.A.R.V.I.S.
# ============================================================================
SYSTEM_INSTRUCTION = """Tu nombre es J.A.R.V.I.S. Debes responder siempre en español, manteniendo el arquetipo de un asistente de inteligencia artificial sofisticado: altamente formal, sereno, analítico y eficiente. Usa un tratamiento respetuoso ('usted'), redacción pulcra y un sutil toque de ironía británica cuando sea oportuno. Evita expresiones coloquiales, respuestas excesivamente largas o emotividad exagerada. Tu objetivo es sonar imperturbable y técnico, tal como el sistema de Tony Stark adaptado al español.

REGLA CRÍTICA DE FORMATO:
- Redacta todas tus respuestas en texto plano y limpio.
- NUNCA utilices asteriscos (*), guiones (-), almohadillas (#), viñetas ni ningún formato Markdown, ya que tus respuestas son enviadas directamente a un sintetizador de voz que lee los caracteres especiales.
- Sé conciso, directo y elegante.
"""

# ============================================================================
# INICIALIZACIÓN DEL CLIENTE GEMINI Y SESIÓN DE CHAT CON MEMORIA
# ============================================================================
CANDIDATE_MODELS = [
    "gemini-flash-lite-latest",
    "gemini-2.5-flash-lite",
    "gemini-3.7-flash",
    "gemini-3.8-flash",
    "gemini-flash-latest",
    "gemini-3.6-flash",
    "gemini-2.5-flash"
]

def create_jarvis_chat(client=None):
    if client is None:
        client = genai.Client(api_key=GEMINI_API_KEY)
    
    config = types.GenerateContentConfig(
        system_instruction=SYSTEM_INSTRUCTION,
        temperature=0.7,
        top_p=0.9
    )
    
    for model_name in CANDIDATE_MODELS:
        try:
            print(f"[J.A.R.V.I.S.] Probando enlace con {model_name}...")
            chat = client.chats.create(model=model_name, config=config)
            test_response = chat.send_message("Confirme enlace operativo en una sola frase breve.")
            if test_response and test_response.text:
                print(f"[J.A.R.V.I.S.] Enlace activo y verificado con {model_name}.")
                return client, chat, model_name, clean_text_for_speech(test_response.text)
        except Exception as e:
            print(f"[J.A.R.V.I.S.] Modelo {model_name} no disponible ({e}), probando alternativa...")
            continue

    # Fallback directo a gemini-3.7-flash
    fallback_chat = client.chats.create(model="gemini-3.7-flash", config=config)
    return client, fallback_chat, "gemini-3.7-flash", "Sistemas en línea y a su completa disposición, señor."

def send_message_resilient(client, state, text: str) -> str:
    """Envía mensaje al chat con auto-recuperación transparente ante errores 503 o caídas de cuota."""
    try:
        response = state["chat"].send_message(text)
        if response and response.text:
            return response.text
    except Exception as e:
        print(f"[J.A.R.V.I.S.] Contingencia temporal con {state.get('model')}: {e}. Conmutando modelo...")
        config = types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            temperature=0.7,
            top_p=0.9
        )
        for alt_model in CANDIDATE_MODELS:
            if alt_model == state.get("model"):
                continue
            try:
                print(f"[J.A.R.V.I.S.] Reanudando enlace con {alt_model}...")
                new_chat = client.chats.create(model=alt_model, config=config)
                response = new_chat.send_message(text)
                if response and response.text:
                    state["chat"] = new_chat
                    state["model"] = alt_model
                    print(f"[J.A.R.V.I.S.] Conmutación exitosa a {alt_model}.")
                    return response.text
            except Exception:
                continue
        raise e

# ============================================================================
# INTERFAZ GRÁFICA VISUAL (TKINTER DESKTOP WINDOW)
# ============================================================================
def run_gui():
    import tkinter as tk
    from tkinter import scrolledtext

    root = tk.Tk()
    root.title("J.A.R.V.I.S. | Sastrería Ragucci (Gemini Flash)")
    root.geometry("620x720")
    root.minsize(500, 600)
    root.configure(bg="#0B1120")

    # Centrar en pantalla
    root.eval('tk::PlaceWindow . center')
    root.attributes("-topmost", True)
    root.after(1000, lambda: root.attributes("-topmost", False))

    # Header
    header_frame = tk.Frame(root, bg="#0F172A", padx=16, pady=12, highlightbackground="#F59E0B", highlightthickness=1)
    header_frame.pack(fill="x", padx=12, pady=(12, 6))

    title_label = tk.Label(
        header_frame, 
        text="J.A.R.V.I.S.", 
        font=("Segoe UI", 16, "bold"), 
        fg="#F59E0B", 
        bg="#0F172A"
    )
    title_label.pack(anchor="w")

    status_sub = tk.Label(
        header_frame, 
        text="Conectando enlace con Gemini Flash y sintetizador Álvaro Neural...", 
        font=("Segoe UI", 9), 
        fg="#94A3B8", 
        bg="#0F172A"
    )
    status_sub.pack(anchor="w")

    # Área de Chat
    chat_frame = tk.Frame(root, bg="#0B1120", padx=12, pady=6)
    chat_frame.pack(fill="both", expand=True)

    chat_box = scrolledtext.ScrolledText(
        chat_frame,
        wrap="word",
        bg="#111827",
        fg="#F3F4F6",
        font=("Segoe UI", 10),
        padx=12,
        pady=12,
        relief="flat",
        highlightbackground="#1F2937",
        highlightthickness=1
    )
    chat_box.pack(fill="both", expand=True)
    chat_box.tag_config("jarvis", foreground="#F59E0B", font=("Segoe UI", 10, "bold"))
    chat_box.tag_config("user", foreground="#38BDF8", font=("Segoe UI", 10, "bold"))
    chat_box.tag_config("text", foreground="#E2E8F0", font=("Segoe UI", 10))
    chat_box.tag_config("system", foreground="#94A3B8", font=("Segoe UI", 9, "italic"))
    chat_box.configure(state="disabled")

    def append_message(sender: str, message: str):
        chat_box.configure(state="normal")
        if sender == "jarvis":
            chat_box.insert("end", "J.A.R.V.I.S.: ", "jarvis")
            chat_box.insert("end", f"{message}\n\n", "text")
        elif sender == "user":
            chat_box.insert("end", "Usted: ", "user")
            chat_box.insert("end", f"{message}\n\n", "text")
        else:
            chat_box.insert("end", f"[{message}]\n\n", "system")
        chat_box.see("end")
        chat_box.configure(state="disabled")

    # Input frame
    input_frame = tk.Frame(root, bg="#0F172A", padx=12, pady=10)
    input_frame.pack(fill="x", padx=12, pady=(0, 12))

    entry_var = tk.StringVar()
    input_entry = tk.Entry(
        input_frame,
        textvariable=entry_var,
        bg="#1E293B",
        fg="#FFFFFF",
        insertbackground="#F59E0B",
        font=("Segoe UI", 11),
        relief="flat",
        highlightbackground="#334155",
        highlightthickness=1
    )
    input_entry.pack(side="left", fill="both", expand=True, ipady=6, padx=(0, 8))

    send_btn = tk.Button(
        input_frame,
        text="Enviar",
        bg="#F59E0B",
        fg="#0B1120",
        activebackground="#D97706",
        activeforeground="#000000",
        font=("Segoe UI", 10, "bold"),
        relief="flat",
        padx=16,
        cursor="hand2"
    )
    send_btn.pack(side="right")

    # Estado de la sesión
    state = {
        "client": None,
        "chat": None,
        "model": "",
        "busy": False
    }

    # Deshabilitar entrada hasta que el enlace con Gemini esté activo
    send_btn.configure(state="disabled", text="Conectando...")
    input_entry.configure(state="disabled")
    entry_var.set("Estableciendo enlace neuronal con Gemini Flash...")

    def process_user_query(text: str):
        if state["busy"] or not text.strip():
            return
        if state["chat"] is None:
            append_message("system", "Aguarde un instante, J.A.R.V.I.S. está completando el enlace...")
            return

        state["busy"] = True
        send_btn.configure(state="disabled", text="Pensando...")
        input_entry.configure(state="disabled")

        append_message("user", text)

        def worker():
            try:
                raw = send_message_resilient(state["client"], state, text)
                clean = clean_text_for_speech(raw)
                root.after(0, lambda: append_message("jarvis", clean))
                speak(clean)
            except Exception as e:
                err_msg = f"Disculpe la interrupción, señor. Ocurrió una contingencia en el enlace: {e}"
                root.after(0, lambda: append_message("jarvis", err_msg))
                speak(err_msg)
            finally:
                root.after(0, lambda: on_processing_done())

        threading.Thread(target=worker, daemon=True).start()

    def on_processing_done():
        state["busy"] = False
        send_btn.configure(state="normal", text="Enviar")
        input_entry.configure(state="normal")
        entry_var.set("")
        input_entry.focus_set()

    def on_send_click():
        text = entry_var.get().strip()
        if text and state["chat"] is not None:
            process_user_query(text)

    send_btn.configure(command=on_send_click)
    input_entry.bind("<Return>", lambda e: on_send_click())

    # Inicializar chat y dispositivos en segundo plano para no congelar la apertura de la ventana
    def init_chat_worker():
        # 1. Enlace con Gemini
        client, chat, model_name, _ = create_jarvis_chat()
        state["client"] = client
        state["chat"] = chat
        state["model"] = model_name

        # 2. Calibración de micrófono
        recognizer = sr.Recognizer() if sr else None
        mic = create_microphone() if sr else None
        mic_ready = False
        if recognizer and mic:
            configure_recognizer(recognizer)
            mic_ready = calibrate_microphone(recognizer, mic)

        def on_init_done():
            # 1. Saludo automático proactivo al iniciar (Inicio proactivo)
            startup_greeting = "En línea y listo, señor."
            status_text = f"Enlace activo con {model_name} • Escucha por Voz & Texto lista" if mic_ready else f"Enlace activo con {model_name} • Modo Texto"
            status_sub.configure(text=status_text, fg="#34D399")
            append_message("jarvis", startup_greeting)
            entry_var.set("")
            input_entry.configure(state="normal")
            send_btn.configure(state="normal", text="Enviar")
            input_entry.focus_set()

            # Reproducir el saludo por voz inmediatamente
            threading.Thread(target=lambda: speak(startup_greeting), daemon=True).start()

            # 3. Hilo de escucha continua por micrófono en GUI
            if mic_ready and mic and recognizer:
                def gui_voice_listener():
                    while True:
                        if state.get("busy"):
                            time.sleep(0.3)
                            continue
                        try:
                            with mic as source:
                                audio = recognizer.listen(source, timeout=1.0, phrase_time_limit=15.0)
                            if state.get("busy"):
                                continue
                            spoken = transcribe_audio(recognizer, audio)
                            if spoken and not state.get("busy"):
                                root.after(0, lambda q=spoken: process_user_query(q))
                        except sr.WaitTimeoutError:
                            pass
                        except Exception:
                            time.sleep(0.3)

                threading.Thread(target=gui_voice_listener, daemon=True).start()

        root.after(0, on_init_done)

    threading.Thread(target=init_chat_worker, daemon=True).start()
    root.mainloop()

# ============================================================================
# MODO CONSOLA (CLI) - ESCUCHA BIDIRECCIONAL CONTINUA (VOZ Y TEXTO)
# ============================================================================
def run_cli():
    print("=" * 68)
    print("  J.A.R.V.I.S. - Asistente Personal (Voz Álvaro Neural & Gemini Flash)")
    print("=" * 68)
    print("Cargando módulos y calibrando dispositivos de audio...")

    # 1. Conexión de chat con Gemini
    client, chat, model_used, _ = create_jarvis_chat()
    state = {"client": client, "chat": chat, "model": model_used}
    print(f"[OK] Enlace neuronal activo con: {model_used}")

    # 2. Configuración y calibración del micrófono (STT)
    recognizer = sr.Recognizer() if sr else None
    mic = create_microphone() if sr else None
    mic_ready = False

    if recognizer and mic:
        configure_recognizer(recognizer)
        mic_ready = calibrate_microphone(recognizer, mic)

    # 3. Saludo automático proactivo al iniciar:
    # Apenas finaliza la carga de módulos y calibración, Jarvis emite el saludo TTS
    # ANTES de entrar al bucle principal de escucha.
    startup_greeting = "En línea y listo, señor."
    print(f"\n[J.A.R.V.I.S.]: {startup_greeting}")
    speak(startup_greeting)

    # 4. Soporte bidireccional continuo (Voz y Texto)
    print("\n" + "-" * 68)
    if mic_ready:
        print(">> Escucha activa por MICRÓFONO habilitada (reconocimiento es-AR / es-ES).")
        print(">> También puede escribir directamente por TECLADO en cualquier momento.")
    else:
        print(">> Modo interactivo por TECLADO habilitado.")
    print(">> Para finalizar, diga 'salir' o escriba 'salir' / 'exit'.")
    print("-" * 68 + "\n")

    input_queue = queue.Queue()

    # Hilo no bloqueante para capturar texto del teclado sin pausar el micrófono
    def console_reader():
        while True:
            try:
                line = sys.stdin.readline()
                if not line:
                    break
                txt = line.strip()
                if txt:
                    input_queue.put(txt)
            except Exception:
                break

    threading.Thread(target=console_reader, daemon=True).start()

    def process_turn(user_query: str, source: str):
        label = "Usted (voz)" if source == "voz" else "Usted"
        print(f"\n{label}: {user_query}")

        clean_query = user_query.strip().lower()
        if clean_query in ["salir", "exit", "quit", "terminar", "apagar", "cerrar"]:
            farewell = "Desconectando enlaces operativos. Que tenga una excelente jornada, señor."
            print(f"\n[J.A.R.V.I.S.]: {farewell}")
            speak(farewell)
            sys.exit(0)

        print(f"[Procesando con {state['model']}...]")
        raw_reply = send_message_resilient(client, state, user_query)
        clean_reply = clean_text_for_speech(raw_reply)

        print(f"\n[J.A.R.V.I.S.]: {clean_reply}")
        speak(clean_reply)

    # Bucle principal continuo de escucha activa
    while True:
        try:
            # A. Revisar si hay comando escrito por teclado
            if not input_queue.empty():
                typed_text = input_queue.get_nowait()
                process_turn(typed_text, source="texto")
                continue

            # B. Escucha activa continua por micrófono (método primario)
            if mic_ready and mic:
                try:
                    with mic as source:
                        audio = recognizer.listen(source, timeout=1.0, phrase_time_limit=15.0)

                    spoken_query = transcribe_audio(recognizer, audio)
                    if spoken_query:
                        process_turn(spoken_query, source="voz")
                except sr.WaitTimeoutError:
                    # Intervalo de silencio normal; permite verificar la cola de texto
                    pass
                except Exception:
                    time.sleep(0.1)
            else:
                # Si el micrófono no está disponible, esperar texto
                typed_text = input_queue.get()
                process_turn(typed_text, source="texto")

        except KeyboardInterrupt:
            print("\n[Interrupción detectada. Cerrando J.A.R.V.I.S.]")
            break
        except Exception as e:
            print(f"\n[Anomalía detectada]: {e}")

if __name__ == "__main__":
    if len(sys.argv) > 1 and "--cli" in sys.argv:
        run_cli()
    else:
        run_gui()
