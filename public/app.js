/**
 * Jarvis Continuous Voice & VAD Engine (Frontend Client)
 * Sastreria Ragucci - Gemini Realtime Assistant
 * 
 * Implementa:
 * 1. Voice Activity Detection (VAD) pasivo con pausas de silencio configurables (1.5s - 2.0s).
 * 2. Auto-TTS con SpeechSynthesis nativo y prevencion de retroalimentacion acustica (anti-echo).
 * 3. Ciclo de llamada telefonica continua / manos libres.
 */

class JarvisVoiceAssistant {
  constructor(options = {}) {
    this.apiEndpoint = options.apiEndpoint || '/api/jarvis';
    this.silenceThresholdMs = options.silenceThresholdMs || 1700;
    this.lang = options.lang || 'es-AR';
    this.continuousMode = options.continuousMode !== undefined ? options.continuousMode : true;
    this.ttsEnabled = options.ttsEnabled !== undefined ? options.ttsEnabled : true;
    
    this.isListening = false;
    this.isSpeaking = false;
    this.isProcessing = false;
    
    this.recognition = null;
    this.synthesis = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.silenceTimeout = null;
    this.accumulatedTranscript = '';
    
    this.onTranscript = options.onTranscript || (() => {});
    this.onStatusChange = options.onStatusChange || (() => {});
    this.onResponse = options.onResponse || (() => {});
    this.onError = options.onError || (() => {});

    this.initSpeechRecognition();
  }

  initSpeechRecognition() {
    if (typeof window === 'undefined') return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('[Jarvis Voice] El navegador no soporta reconocimiento de voz nativo Web Speech API.');
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = this.lang;

    this.recognition.onstart = () => {
      this.isListening = true;
      this.notifyStatus('listening');
    };

    this.recognition.onresult = (event) => {
      if (this.isSpeaking || this.isProcessing) return;

      let finalChunk = '';
      let interimChunk = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalChunk += event.results[i][0].transcript;
        } else {
          interimChunk += event.results[i][0].transcript;
        }
      }

      if (finalChunk) {
        this.accumulatedTranscript += (this.accumulatedTranscript ? ' ' : '') + finalChunk.trim();
      }

      const currentLive = (this.accumulatedTranscript + (interimChunk ? ' ' + interimChunk : '')).trim();
      this.onTranscript(currentLive);

      if (currentLive.length >= 2) {
        if (this.silenceTimeout) clearTimeout(this.silenceTimeout);

        this.silenceTimeout = setTimeout(() => {
          const textToSend = (this.accumulatedTranscript || currentLive).trim();
          this.accumulatedTranscript = '';

          if (textToSend.length >= 2 && !this.isProcessing && !this.isSpeaking) {
            this.processQuery(textToSend);
          }
        }, this.silenceThresholdMs);
      }
    };

    this.recognition.onerror = (event) => {
      if (event.error !== 'no-speech') {
        console.warn('[Jarvis Voice Error]:', event.error);
        this.onError(event.error);
      }
      this.isListening = false;
      this.notifyStatus('idle');
    };

    this.recognition.onend = () => {
      this.isListening = false;
      this.notifyStatus('idle');

      if (this.continuousMode && !this.isSpeaking && !this.isProcessing) {
        setTimeout(() => {
          if (this.continuousMode && !this.isSpeaking && !this.isProcessing) {
            this.startListening();
          }
        }, 250);
      }
    };
  }

  notifyStatus(status) {
    this.onStatusChange({
      status,
      isListening: this.isListening,
      isSpeaking: this.isSpeaking,
      isProcessing: this.isProcessing,
      continuousMode: this.continuousMode
    });
  }

  startListening() {
    if (!this.recognition) return;
    if (this.isSpeaking || this.isProcessing) return;
    try {
      this.recognition.start();
    } catch (e) {}
  }

  stopListening() {
    if (this.silenceTimeout) clearTimeout(this.silenceTimeout);
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {}
    }
    this.isListening = false;
    this.notifyStatus('idle');
  }

  setContinuousMode(enabled) {
    this.continuousMode = !!enabled;
    if (this.continuousMode) {
      this.startListening();
    } else {
      this.stopListening();
    }
  }

  async processQuery(text) {
    if (!text || !text.trim()) return;

    this.isProcessing = true;
    this.notifyStatus('processing');
    this.stopListening();

    try {
      const response = await fetch(this.apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          query: text,
          context: {
            source: 'continuous_voice_vad',
            timestamp: new Date().toISOString()
          }
        })
      });

      const data = await response.json();
      const replyText = data.directReply || data.text || 'Entendido.';
      
      this.onResponse(data);
      this.speak(replyText);
    } catch (err) {
      console.error('[Jarvis Voice] Error consultando backend:', err);
      const errorMsg = 'Lo siento, ocurrio un error al comunicar con el servidor.';
      this.onError(err);
      this.speak(errorMsg);
    }
  }

  speak(text) {
    if (!this.ttsEnabled || !this.synthesis) {
      this.isProcessing = false;
      this.notifyStatus('idle');
      if (this.continuousMode) {
        setTimeout(() => this.startListening(), 300);
      }
      return;
    }

    try {
      this.synthesis.cancel();
      this.stopListening();

      let cleanText = text.replace(/[*_#[\]()]/g, '');
      cleanText = cleanText.replace(/\$\s*(\d[\d\.\,]*)\s*pesos/gi, ' pesos');
      cleanText = cleanText.replace(/\$\s*(\d[\d\.\,]*)/g, ' pesos');
      cleanText = cleanText.replace(/\$/g, '');
      cleanText = cleanText.replace(/\bpesos\s+pesos\b/gi, 'pesos');

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = this.lang;
      utterance.rate = 1.05;

      utterance.onstart = () => {
        this.isSpeaking = true;
        this.notifyStatus('speaking');
      };

      const handleSpeechEnd = () => {
        this.isSpeaking = false;
        this.isProcessing = false;
        this.notifyStatus('idle');

        if (this.continuousMode) {
          setTimeout(() => {
            if (this.continuousMode && !this.isSpeaking) {
              this.startListening();
            }
          }, 350);
        }
      };

      utterance.onend = handleSpeechEnd;
      utterance.onerror = handleSpeechEnd;

      this.synthesis.speak(utterance);
    } catch (e) {
      console.warn('[Jarvis TTS Error]:', e);
      this.isSpeaking = false;
      this.isProcessing = false;
      this.notifyStatus('idle');
      if (this.continuousMode) {
        setTimeout(() => this.startListening(), 350);
      }
    }
  }
}

if (typeof window !== 'undefined') {
  window.JarvisVoiceAssistant = JarvisVoiceAssistant;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = JarvisVoiceAssistant;
}
