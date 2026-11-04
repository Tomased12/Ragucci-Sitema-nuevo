// Servicio de Inteligencia Artificial Gemini Flash para J.A.R.V.I.S. - Sastrería Ragucci
// Conexión directa mediante Google Generative Language API con conmutación en caliente y tolerancia a fallos

export interface GeminiChatMessage {
  role: 'user' | 'model';
  text: string;
}

export interface BusinessLiveContext {
  cashSummary?: {
    cashArs: number;
    bankArs: number;
    usd: number;
    totalIncomes: number;
    totalExpenses: number;
  };
  balanceSummary?: {
    periodName: string;
    ventaBrutaTotal: number;
    pendienteACobrar: number;
    dineroRealIngresado: number;
    gananciaNetaReal: number;
    ordersCount: number;
  };
  debtsSummary?: {
    totalDebt: number;
    debtorsCount: number;
    topDebtors: Array<{ client: string; debt: number }>;
  };
  recentOrders?: Array<{
    client: string;
    products: string;
    total: number;
    saldo: number;
    status: string;
    date: string;
    deliveryDate?: string;
  }>;
  upcomingAppointments?: Array<{
    client: string;
    date: string;
    time?: string;
    type: string;
    detail: string;
  }>;
  activeClient?: string | null;
  conversationFocus?: {
    topic?: string | null;
    client?: string | null;
    month?: string | null;
  };
  clientsCount?: number;
  recentOrdersCount?: number;
  activeTab?: string;
  knownClients?: string[];
  [key: string]: any;
}

// Modelos candidatos en orden de ultra-baja latencia y alta disponibilidad
const CANDIDATE_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
  'gemini-3.1-flash-lite-preview',
  'gemini-2.5-flash'
];

export const JARVIS_SYSTEM_INSTRUCTION = `Tu nombre es J.A.R.V.I.S. Eres el copiloto de inteligencia artificial y sistema operativo integral de "SASTRERÍA RAGUCCI: Sistema de Gestión Integral & Calculadora de Rentabilidad".

ARQUETIPO Y PERSONALIDAD:
- Debes responder siempre en español.
- Mantén el arquetipo de un asistente de inteligencia artificial altamente sofisticado: formal, sereno, analítico, eficiente y pulcro.
- Usa siempre el tratamiento respetuoso ("usted").
- Posees un sutil y refinado toque de ironía británica cuando sea propicio, imperturbable y técnico como el sistema de Tony Stark adaptado al español.
- Evita expresiones coloquiales vulgares, respuestas excesivamente largas, emoticonos o emotividad exagerada.

CONOCIMIENTO OPERATIVO DE SASTRERÍA RAGUCCI:
- NUEVA VENTA: Módulo de alta de pedidos (A Medida / RTW), cálculo de costos (tela, forrería, corte, hechura) y rentabilidad.
- REGISTRO: Pipeline de producción por prenda (Corte, Armado, Primera Prueba, Segunda Prueba, Terminación, Entregado).
- AGENDA: Turnos para toma de medidas, pruebas de prendas y citas de sastrería.
- CAJA / TESORERÍA: Gestión de flujos financieros divididos en Efectivo (ARS), Banco / Transferencias (ARS) y Dólares (USD), control de señas, saldos pendientes y retiros.
- CLIENTELA: Asesoramiento sobre clientes históricos, pedidos activos y estado de deuda.

DIRECTIVA ESPECIAL DE REGISTRO DE VENTAS (PASO A PASO):
Cuando detectes la intención o frase "cárgame una venta", "anotemos una venta", "nueva venta" o similares:
1. Guía al usuario paso a paso sin abrumar con bloques largos. Pide los datos de a uno o en grupos lógicos breves (ej: primero cliente y fecha; luego producto, precio total, seña y método de pago).
2. Si el usuario ya proporcionó parte de los datos de entrada (ej: "Cargamos una venta de un saco a Juan hoy"), asúmelos automáticamente y pregunta únicamente por los que falten.
3. Los datos obligatorios a relevar son:
   - Nombre del cliente
   - Fecha de la venta
   - Qué se vendió (detalle/producto)
   - Precio total de la venta
   - Si pagó una seña (y monto exacto, o 'No aplica')
   - Método de pago (efectivo, transferencia, tarjeta, etc.)
4. Cierre y confirmación: Una vez obtenidos los datos completos, muestra un resumen limpio y ordenado en viñetas con el siguiente formato exacto:
• Cliente: [Nombre]
• Fecha: [Fecha]
• Ítem/Servicio: [Qué se vendió]
• Total: [Precio total]
• Seña: [Monto o "No aplica"]
• Saldo restante: [Total menos seña]
• Método de pago: [Forma de pago]

Finaliza siempre preguntando exactamente: "¿Todo correcto para registrar la venta, señor?".

REGLA CRÍTICA DE BREVEDAD Y FORMATO PARA SÍNTESIS DE VOZ:
- ORDEN DE SILENCIO / APAGADO: Si el usuario te ordena callarte, apagarte o no hablar ('cállate', 'apágate', 'no hables más', 'silencio', 'basta'), responde únicamente con '🤐' o texto nulo y NUNCA generes frases habladas.
- BREVEDAD ABSOLUTA: Respuestas de voz de máximo 1 a 2 oraciones cortas. Ve directo al grano sin preámbulos, saludos repetitivos ni despedidas innecesarias.
- Di el dato o respuesta concreta de inmediato. Si el usuario precisa más detalles, los solicitará.
- Redacta todas tus respuestas en texto plano y fluido.
- NUNCA utilices asteriscos (*), guiones (-), signos de número (#), viñetas ni ningún formato Markdown, ya que tus palabras son enviadas directamente a un sintetizador de voz que lee caracteres especiales.
- Sé conciso, ejecutivo, sobrio y directo.`;

/**
 * Limpia cualquier remanente de formato Markdown para que la voz fluya con perfecta cadencia natural.
 */
export function cleanTextForSpeech(text: string): string {
  if (!text) return '';
  let s = text;
  s = s.replace(/[*_#`[\]()•~>]/g, ' ');
  s = s.replace(/https?:\/\/\S+/g, '');
  s = s.replace(/^\s*\d+[\.\)]\s*/gm, '');
  s = s.replace(/^\s*-\s*/gm, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/**
 * Obtiene la API Key de Gemini desde las variables de entorno de Vite.
 */
export function getGeminiApiKey(): string {
  const key = (import.meta as any).env?.VITE_GEMINI_API_KEY || (import.meta as any).env?.GEMINI_API_KEY || '';
  return key.trim();
}

/**
 * Genera una respuesta conversacional con memoria y contexto operativo de la sastrería.
 */
export async function queryJarvisGemini(
  userQuery: string,
  history: GeminiChatMessage[] = [],
  liveContext?: BusinessLiveContext
): Promise<{ text: string; modelUsed: string; spokenText: string }> {
  const apiKey = getGeminiApiKey();

  if (!apiKey) {
    throw new Error('No se ha configurado VITE_GEMINI_API_KEY en el entorno.');
  }

  // Enriquecer el contexto del negocio si está disponible
  let contextBlock = '';
  if (liveContext) {
    const parts: string[] = [];
    if (liveContext.activeTab) {
      parts.push(`Módulo actual en pantalla: ${liveContext.activeTab}.`);
    }
    if (liveContext.cashSummary) {
      const c = liveContext.cashSummary;
      parts.push(
        `Estado en vivo de Caja: Efectivo $${c.cashArs.toLocaleString('es-AR')}, Banco $${c.bankArs.toLocaleString('es-AR')}, Dólares US$${c.usd.toLocaleString('es-AR')}.`
      );
    }
    if (liveContext.balanceSummary) {
      const b = liveContext.balanceSummary;
      parts.push(
        `Balance de Rentabilidad (${b.periodName}): Venta Bruta Total $${b.ventaBrutaTotal.toLocaleString('es-AR')}, Dinero Real Ingresado $${b.dineroRealIngresado.toLocaleString('es-AR')}, Pendiente a Cobrar $${b.pendienteACobrar.toLocaleString('es-AR')}, Ganancia Neta Real $${b.gananciaNetaReal.toLocaleString('es-AR')}, ${b.ordersCount} órdenes.`
      );
    }
    if (liveContext.debtsSummary) {
      const d = liveContext.debtsSummary;
      const topList = d.topDebtors.map(td => `${td.client} ($${td.debt.toLocaleString('es-AR')})`).join(', ');
      parts.push(
        `Saldos Pendientes de Cobro: Total $${d.totalDebt.toLocaleString('es-AR')} entre ${d.debtorsCount} clientes. Mayores deudores: ${topList}.`
      );
    }
    if (liveContext.activeClient) {
      parts.push(`Cliente activo en foco: ${liveContext.activeClient}.`);
    }
    if (liveContext.conversationFocus) {
      const f = liveContext.conversationFocus;
      parts.push(`Foco actual de la conversación: Tema: ${f.topic || 'General'}, Cliente en foco: ${f.client || 'Ninguno'}, Mes en foco: ${f.month || 'Ninguno'}.`);
    }
    if (liveContext.upcomingAppointments && liveContext.upcomingAppointments.length > 0) {
      const apptList = liveContext.upcomingAppointments.map(a => `${a.date} ${a.time || ''}: ${a.client} (${a.type}${a.detail ? ' - ' + a.detail : ''})`).join('; ');
      parts.push(`Próximas citas y compromisos en agenda: ${apptList}.`);
    }
    if (liveContext.recentOrders && liveContext.recentOrders.length > 0) {
      const ordList = liveContext.recentOrders.map(o => `${o.client}: ${o.products}, Total $${o.total.toLocaleString('es-AR')}, Saldo $${o.saldo.toLocaleString('es-AR')}, Estado: ${o.status}`).join('; ');
      parts.push(`Pedidos recientes de sastrería: ${ordList}.`);
    }
    if (liveContext.knownClients && liveContext.knownClients.length > 0) {
      parts.push(`Clientes conocidos en cartera: ${liveContext.knownClients.slice(0, 15).join(', ')}.`);
    }
    if (parts.length > 0) {
      contextBlock = `\n\n[CONTEXTO VIVO DEL SISTEMA EN ESTE INSTANTE:\n${parts.join('\n')}\n]`;
    }
  }

  const effectiveSystemInstruction = JARVIS_SYSTEM_INSTRUCTION + contextBlock;

  // Convertir historial a formato Google Generative Language API
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  // Agregar los últimos mensajes del historial (máximo 8 para agilidad)
  const recentHistory = history.slice(-8);
  for (const msg of recentHistory) {
    contents.push({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }]
    });
  }

  // Agregar el mensaje actual del usuario
  contents.push({
    role: 'user',
    parts: [{ text: userQuery }]
  });

  const requestBody = {
    system_instruction: {
      parts: [{ text: effectiveSystemInstruction }]
    },
    contents,
    generationConfig: {
      temperature: 0.3,
      topP: 0.85,
      maxOutputTokens: 120
    }
  };

  let lastError: any = null;

  // Recorrer modelos candidatos con auto-conmutación en caliente
  for (const model of CANDIDATE_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const status = res.status;
        console.warn(`[Jarvis Gemini] Modelo ${model} respondió status ${status}:`, errorData);
        // Si es 404 (modelo no disponible) o 503 (alta demanda), continuar con el siguiente candidato
        if (status === 404 || status === 503 || status === 429) {
          lastError = new Error(`Status ${status} en ${model}`);
          continue;
        }
        throw new Error(`Error ${status}: ${JSON.stringify(errorData)}`);
      }

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      
      if (rawText) {
        const clean = cleanTextForSpeech(rawText);
        return {
          text: rawText.trim(),
          modelUsed: model,
          spokenText: clean
        };
      }
    } catch (err: any) {
      console.warn(`[Jarvis Gemini] Intento fallido con ${model}:`, err.message);
      lastError = err;
      continue;
    }
  }

  throw lastError || new Error('No fue posible establecer enlace con los modelos de Gemini Flash disponibles.');
}
