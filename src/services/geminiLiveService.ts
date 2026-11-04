// Servicio Cliente de Gemini Multimodal Live API (WebSockets en el Navegador)
// Conexión bidireccional de baja latencia con audio PCM nativo (16kHz entrada / 24kHz salida)

export type LiveStatus = 'disconnected' | 'connecting' | 'connected' | 'speaking' | 'listening' | 'error';

export interface LiveToolCall {
  id: string;
  name: string;
  args: Record<string, any>;
}

export interface LiveClientCallbacks {
  onStatusChange?: (status: LiveStatus, label?: string) => void;
  onTranscript?: (text: string, isUser?: boolean) => void;
  onInterrupted?: () => void;
  onToolCall?: (tool: LiveToolCall) => Promise<Record<string, any>> | Record<string, any>;
  onError?: (err: string) => void;
  onAudioLevel?: (level: number) => void;
}

export const LIVE_TOOL_DECLARATIONS = [
  {
    name: 'navegar_modulo',
    description: 'Cambia la pantalla o pestaña activa del sistema de sastrería.',
    parameters: {
      type: 'OBJECT',
      properties: {
        modulo: {
          type: 'STRING',
          description: 'El módulo a abrir: agenda, balance, registro, carga, telas, talleres, crm, stock, tareas, saldos, capitales.'
        }
      },
      required: ['modulo']
    }
  },
  {
    name: 'consultar_agenda',
    description: 'Consulta las citas agendadas, pruebas de calce y entregas pendientes para hoy o próximas fechas.',
    parameters: {
      type: 'OBJECT',
      properties: {
        fecha: {
          type: 'STRING',
          description: 'Fecha o período a consultar (ej: "hoy", "mañana", "semana", "YYYY-MM-DD").'
        }
      },
      required: []
    }
  },
  {
    name: 'consultar_balance',
    description: 'Consulta las métricas de ventas, cobros pendientes y rentabilidad de un mes.',
    parameters: {
      type: 'OBJECT',
      properties: {
        mes: {
          type: 'STRING',
          description: 'Mes a consultar (ej: "julio", "agosto", "septiembre").'
        }
      },
      required: []
    }
  },
  {
    name: 'agendar_cita',
    description: 'Registra un nuevo turno o cita con un cliente en el calendario de la sastrería.',
    parameters: {
      type: 'OBJECT',
      properties: {
        cliente: { type: 'STRING', description: 'Nombre completo del cliente' },
        fecha: { type: 'STRING', description: 'Fecha en formato YYYY-MM-DD' },
        hora: { type: 'STRING', description: 'Hora en formato HH:MM (ej: 16:30)' },
        motivo: { type: 'STRING', description: 'Motivo de la cita (ej: Primera visita, Prueba de calce, Medidas)' }
      },
      required: ['cliente', 'fecha']
    }
  },
  {
    name: 'silenciar_o_apagar',
    description: 'Apaga el micrófono, silencia la voz o cierra el asistente cuando el usuario pide callarse o apagarse.',
    parameters: {
      type: 'OBJECT',
      properties: {
        accion: {
          type: 'STRING',
          description: 'Acción requerida: "apagar", "silenciar" o "cerrar"'
        }
      },
      required: ['accion']
    }
  }
];

export class GeminiLiveClient {
  private apiKey: string;
  private model: string;
  private voiceName: string;
  private callbacks: LiveClientCallbacks;
  
  private ws: WebSocket | null = null;
  private inputAudioContext: AudioContext | null = null;
  private audioStream: MediaStream | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private vuAnimationId: number | null = null;

  private playbackAudioContext: AudioContext | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private nextPlayTime = 0;
  private isConnected = false;

  constructor(apiKey: string, callbacks: LiveClientCallbacks = {}, model = 'models/gemini-2.5-flash-native-audio-latest', voiceName = 'Puck') {
    this.apiKey = apiKey;
    this.callbacks = callbacks;
    this.model = model;
    this.voiceName = voiceName;
  }

  public async start(): Promise<void> {
    if (this.isConnected) return;

    try {
      this.callbacks.onStatusChange?.('connecting', 'Conectando con Gemini Live...');
      
      // 1. Inicializar contexto de reproducción de audio a 24kHz
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.playbackAudioContext = new AudioCtx({ sampleRate: 24000 });
      this.nextPlayTime = this.playbackAudioContext.currentTime;

      // 2. Conectar WebSocket directo a Google AI Generative Service
      const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${this.apiKey}`;
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.sendSetup();
      };

      this.ws.onmessage = async (event) => {
        await this.handleMessage(event.data);
      };

      this.ws.onerror = (err) => {
        console.error('[Gemini Live WS Error]:', err);
        this.callbacks.onError?.('Error en la conexión WebSocket de Gemini Live');
        this.stop();
      };

      this.ws.onclose = () => {
        this.stop();
      };

      // 3. Iniciar captura de micrófono a 16kHz
      await this.startAudioCapture();

    } catch (err: any) {
      console.error('[Gemini Live Start Error]:', err);
      this.callbacks.onError?.(err?.message || 'No se pudo iniciar la sesión de voz');
      this.stop();
    }
  }

  public stop(): void {
    this.isConnected = false;
    this.stopPlayback();

    if (this.vuAnimationId) {
      cancelAnimationFrame(this.vuAnimationId);
      this.vuAnimationId = null;
    }

    if (this.scriptProcessor) {
      try { this.scriptProcessor.disconnect(); } catch (e) {}
      this.scriptProcessor = null;
    }

    if (this.analyserNode) {
      try { this.analyserNode.disconnect(); } catch (e) {}
      this.analyserNode = null;
    }

    if (this.audioStream) {
      this.audioStream.getTracks().forEach(t => t.stop());
      this.audioStream = null;
    }

    if (this.inputAudioContext) {
      try { this.inputAudioContext.close(); } catch (e) {}
      this.inputAudioContext = null;
    }

    if (this.playbackAudioContext) {
      try { this.playbackAudioContext.close(); } catch (e) {}
      this.playbackAudioContext = null;
    }

    if (this.ws) {
      try { this.ws.close(); } catch (e) {}
      this.ws = null;
    }

    this.callbacks.onStatusChange?.('disconnected', 'Desconectado');
  }

  public sendTextMessage(text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const clientContent = {
      clientContent: {
        turns: [
          {
            role: 'user',
            parts: [{ text }]
          }
        ],
        turnComplete: true
      }
    };
    this.ws.send(JSON.stringify(clientContent));
  }

  private sendSetup(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const setupMsg = {
      setup: {
        model: this.model,
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: this.voiceName
              }
            }
          }
        },
        systemInstruction: {
          parts: [
            {
              text: "Eres Jarvis, el asistente de voz en tiempo real de Sastrería Ragucci. " +
                    "Te comunicas mediante audio en vivo bidireccional. " +
                    "Sé conciso, profesional, sobrio y habla en español rioplatense o castellano natural. " +
                    "Tus respuestas de voz deben ser directas y breves (1 a 2 oraciones). " +
                    "Utiliza las herramientas disponibles para navegar por el sistema, consultar citas, balance y registrar clientes. " +
                    "Si el usuario te dice que te calles o te apagues, invoca la herramienta 'silenciar_o_apagar' y no emitas audio innecesario."
            }
          ]
        },
        tools: [
          {
            functionDeclarations: LIVE_TOOL_DECLARATIONS
          }
        ]
      }
    };

    this.ws.send(JSON.stringify(setupMsg));
  }

  private async handleMessage(data: any): Promise<void> {
    try {
      let rawText = '';
      if (typeof data === 'string') {
        rawText = data;
      } else if (data instanceof Blob) {
        rawText = await data.text();
      } else if (data instanceof ArrayBuffer) {
        rawText = new TextDecoder().decode(data);
      }

      if (!rawText) return;
      const msg = JSON.parse(rawText);

      // 1. Setup Complete
      if (msg.setupComplete) {
        this.isConnected = true;
        this.callbacks.onStatusChange?.('connected', 'En Vivo');
        return;
      }

      // 2. Server Content (Audio / Texto / Interrupted)
      if (msg.serverContent) {
        const sc = msg.serverContent;

        // Barge-in (Interrupción del usuario al hablar)
        if (sc.interrupted) {
          this.stopPlayback();
          this.callbacks.onInterrupted?.();
          this.callbacks.onStatusChange?.('listening', 'Escuchando...');
        }

        // Chunks de Audio o Texto del modelo
        if (sc.modelTurn && sc.modelTurn.parts) {
          for (const part of sc.modelTurn.parts) {
            // Audio PCM 24kHz devuelto en Base64
            if (part.inlineData && part.inlineData.data) {
              const mime = part.inlineData.mimeType || '';
              if (mime.includes('audio/pcm')) {
                const arrayBuf = this.base64ToArrayBuffer(part.inlineData.data);
                await this.playAudioChunk(arrayBuf);
                this.callbacks.onStatusChange?.('speaking', 'Jarvis hablando...');
              }
            }

            // Texto o transcripción
            if (part.text) {
              this.callbacks.onTranscript?.(part.text, false);
            }
          }
        }

        if (sc.turnComplete) {
          this.callbacks.onStatusChange?.('listening', 'Escuchando...');
        }
      }

      // 3. Tool Calls (Llamadas a funciones)
      if (msg.toolCall && msg.toolCall.functionCalls) {
        for (const fc of msg.toolCall.functionCalls) {
          const toolCall: LiveToolCall = {
            id: fc.id,
            name: fc.name,
            args: fc.args || {}
          };

          let result: Record<string, any> = { status: 'ok' };
          if (this.callbacks.onToolCall) {
            try {
              result = await this.callbacks.onToolCall(toolCall);
            } catch (err: any) {
              result = { error: err?.message || 'Error al ejecutar herramienta' };
            }
          }

          // Responder a Gemini con el resultado de la herramienta
          this.sendToolResponse(fc.name, fc.id, result);
        }
      }

    } catch (e) {
      console.warn('[Gemini Live Parse Warning]:', e);
    }
  }

  private sendToolResponse(name: string, id: string, result: Record<string, any>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const respMsg = {
      toolResponse: {
        functionResponses: [
          {
            name,
            id,
            response: { result }
          }
        ]
      }
    };

    this.ws.send(JSON.stringify(respMsg));
  }

  private async startAudioCapture(): Promise<void> {
    this.audioStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    this.inputAudioContext = new AudioCtx();
    const sourceSampleRate = this.inputAudioContext.sampleRate;
    const targetSampleRate = 16000;

    const mediaSource = this.inputAudioContext.createMediaStreamSource(this.audioStream);

    this.analyserNode = this.inputAudioContext.createAnalyser();
    this.analyserNode.fftSize = 64;
    mediaSource.connect(this.analyserNode);
    this.startVuMeter();

    const bufferSize = 2048;
    this.scriptProcessor = this.inputAudioContext.createScriptProcessor(bufferSize, 1, 1);

    this.scriptProcessor.onaudioprocess = (e) => {
      if (!this.isConnected || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;

      const inputChannel = e.inputBuffer.getChannelData(0);

      // Resampleo a 16000 Hz
      let resampled: Float32Array;
      if (sourceSampleRate === targetSampleRate) {
        resampled = inputChannel;
      } else {
        const ratio = sourceSampleRate / targetSampleRate;
        const newLen = Math.round(inputChannel.length / ratio);
        resampled = new Float32Array(newLen);
        for (let i = 0; i < newLen; i++) {
          const origIdx = i * ratio;
          const idxBefore = Math.floor(origIdx);
          const idxAfter = Math.min(inputChannel.length - 1, Math.ceil(origIdx));
          const frac = origIdx - idxBefore;
          resampled[i] = inputChannel[idxBefore] * (1 - frac) + inputChannel[idxAfter] * frac;
        }
      }

      // Convertir Float32 a Int16Array PCM
      const pcm16 = new Int16Array(resampled.length);
      for (let i = 0; i < resampled.length; i++) {
        const s = Math.max(-1, Math.min(1, resampled[i]));
        pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }

      const base64Audio = this.arrayBufferToBase64(pcm16.buffer);

      const realtimeInput = {
        realtimeInput: {
          mediaChunks: [
            {
              mimeType: 'audio/pcm;rate=16000',
              data: base64Audio
            }
          ]
        }
      };

      this.ws.send(JSON.stringify(realtimeInput));
    };

    mediaSource.connect(this.scriptProcessor);
    this.scriptProcessor.connect(this.inputAudioContext.destination);
  }

  private startVuMeter(): void {
    if (!this.analyserNode) return;
    const dataArray = new Uint8Array(this.analyserNode.frequencyBinCount);

    const checkLevel = () => {
      if (!this.analyserNode) return;
      this.analyserNode.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const avg = sum / dataArray.length;
      const pct = Math.min(100, Math.round((avg / 128) * 100));
      this.callbacks.onAudioLevel?.(pct);
      this.vuAnimationId = requestAnimationFrame(checkLevel);
    };

    checkLevel();
  }

  private async playAudioChunk(arrayBuffer: ArrayBuffer): Promise<void> {
    if (!this.playbackAudioContext) return;

    if (this.playbackAudioContext.state === 'suspended') {
      await this.playbackAudioContext.resume();
    }

    const pcm16 = new Int16Array(arrayBuffer);
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / 32768.0;
    }

    const audioBuffer = this.playbackAudioContext.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = this.playbackAudioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.playbackAudioContext.destination);

    this.activeSources.push(source);
    source.onended = () => {
      const idx = this.activeSources.indexOf(source);
      if (idx !== -1) this.activeSources.splice(idx, 1);
      if (this.activeSources.length === 0 && this.isConnected) {
        this.callbacks.onStatusChange?.('listening', 'Escuchando...');
      }
    };

    const currentTime = this.playbackAudioContext.currentTime;
    const startTime = Math.max(currentTime, this.nextPlayTime);
    source.start(startTime);
    this.nextPlayTime = startTime + audioBuffer.duration;
  }

  private stopPlayback(): void {
    for (const src of this.activeSources) {
      try { src.stop(); } catch (e) {}
    }
    this.activeSources = [];
    if (this.playbackAudioContext) {
      this.nextPlayTime = this.playbackAudioContext.currentTime;
    }
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }
}
