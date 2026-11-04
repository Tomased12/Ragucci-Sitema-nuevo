// Servicio Frontend de Procesamiento de Lenguaje Natural (PLN) e Inteligencia Artificial para Jarvis
import { formatLocalDate } from '../utils/formatters';

export interface JarvisNlpResult {
  intent: 
    | 'SCHEDULE_APPOINTMENT'
    | 'QUERY_APPOINTMENTS'
    | 'CREATE_ORDER'
    | 'QUERY_CLIENT_ORDER'
    | 'QUERY_CLIENT_DEBT'
    | 'QUERY_CLIENT_HISTORY'
    | 'CORRECT_ACTIVE_SUBJECT'
    | 'QUERY_ALL_DEBTS'
    | 'QUERY_TOP_DEBTOR'
    | 'QUERY_MONTH_SALES'
    | 'QUERY_METRICS'
    | 'QUERY_PARTNER_WITHDRAWALS'
    | 'QUERY_COMMISSIONS'
    | 'QUERY_FABRICS'
    | 'QUERY_WORKSHOPS'
    | 'QUERY_TIME_DATE'
    | 'QUERY_DOLAR'
    | 'QUERY_IDENTITY'
    | 'QUERY_CAPABILITIES'
    | 'GENERAL_SYSTEM_STATUS'
    | 'TEACH_CORRECTION'
    | 'NAVIGATE_TAB'
    | 'CANCEL_ACTION'
    | 'GENERAL_CONVERSATION';
  confidence: number;
  apiCall?: {
    endpoint: string;
    method?: string;
    params?: Record<string, any>;
  } | null;
  apiResult?: any;
  actionCard?: {
    type: string;
    title: string;
    subtitle?: string;
    targetTab?: any;
  } | null;
  entities: {
    clientName?: string | null;
    date?: string | null;
    time?: string | null;
    interest?: string | null;
    garmentType?: string | null;
    fabric?: string | null;
    salePrice?: number | null;
    senaAmount?: number | null;
    targetTab?: string | null;
  };
  missingEntities: string[];
  directReply?: string;
  learnedRule?: string;
  source?: string;
}

export interface NlpContext {
  knownClients?: string[];
  activeClient?: string | null;
  currentMonthName?: string;
  todayStr?: string;
  learnedExamples?: Array<{ id?: string; rule: string; createdAt?: string } | string>;
  correctionsLog?: any[];
  [key: string]: any;
}

// Función principal para procesar con IA / Gemini vía Backend con fallback local
export async function processJarvisNlp(
  query: string,
  context: NlpContext = {},
  conversationHistory: any[] = []
): Promise<JarvisNlpResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      intent: 'GENERAL_CONVERSATION',
      confidence: 0,
      entities: {},
      missingEntities: []
    };
  }

  // Motor semántico local de ultra alta velocidad (<1ms) y tolerancia a fallos
  return localSemanticParser(trimmed, context);
}

export function parseLearnedRule(rawRuleText: any): { trigger: string; response: string; actionTab?: any } {
  if (!rawRuleText) return { trigger: '', response: '' };

  if (typeof rawRuleText === 'object' && rawRuleText !== null) {
    const trigger = (rawRuleText.trigger || '').trim().toLowerCase();
    const response = (rawRuleText.response || rawRuleText.rule || '').trim();
    return {
      trigger,
      response,
      actionTab: rawRuleText.actionTab
    };
  }

  let text = String(rawRuleText).trim();

  // 1. Quitar prefijos de orden de enseñanza
  let norm = text.replace(/^(?:a\s+partir\s+de\s+ahora\s*[,:]?|aprend[eé]\s+(?:esto|bien|esta\s+regla|que)?\s*[,:]?|anot[aá]\s+(?:esto|esta\s+regla|que)?\s*[,:]?|record[aá]\s+que\s*[,:]?|guard[aá]\s+esta\s+regla\s*[,:]?|ten[eé]\s+en\s+cuenta\s+que\s*[,:]?)\s*/i, '').trim();

  // 2. Patrón 1: "si / cuando / cada vez que [te] digo / pregunto X, [me] respondes / decí Y"
  const p1 = /^(?:si|cuando|cada\s+vez\s+que)\s+(?:te\s+)?(?:digo|pregunto|escribo|hable|hables|diga|pregunte|mencione|escriba)\s+["'«]?([^"'»,:]+?)["'»]?\s*[,:]?\s*(?:me\s+)?(?:respondes|respondés|responde|respondé|respondeme|respondéme|decis|decís|deci|decí|decime|decíme|contestas|contestás|contesta|contestá|contestame|contestáme|decile|debes\s+decir|tenes\s+que\s+decir|tenés\s+que\s+decir|mostra|mostrá|hace|hacé|pone|poné|saluda|saludá|abrí|abri)\s+["'«]?(.+?)["'»]?$/i;
  
  let match = norm.match(p1);

  if (!match) {
    const p1Relaxed = /(?:si|cuando|cada\s+vez\s+que)\s+(?:te\s+)?(?:digo|pregunto|escribo|diga|pregunte|mencione)\s+["'«]?([^"'»]+?)["'»]?\s*[,:]?\s*(?:me\s+)?(?:respondes|respondés|responde|respondé|respondeme|decis|decís|deci|decí|decime|contestas|contestás|contesta|contestá|contestame|decile|debes\s+decir|tenes\s+que\s+decir|tenés\s+que\s+decir|mostra|mostrá|hace|hacé|pone|poné|saluda|saludá|abrí|abri)\s+["'«]?(.+?)["'»]?$/i;
    match = norm.match(p1Relaxed);
  }

  // Patrón 3: "ante / para / con X decí / responde Y"
  if (!match) {
    const p3 = /^(?:ante|para|con)\s+["'«]?([^"'»,:]+?)["'»]?\s*[,:]?\s*(?:me\s+)?(?:respondes|respondés|responde|respondé|respondeme|decis|decís|deci|decí|decime|contestas|contestás|contesta|contestá)\s+["'«]?(.+?)["'»]?$/i;
    match = norm.match(p3);
  }

  // Patrón 4: "X significa Y" / "X quiere decir Y" / "X es igual a Y"
  if (!match) {
    const p4 = /^["'«]?([^"'»]+?)["'»]?\s+(?:significa|quiere\s+decir|es\s+igual\s+a)\s+["'«]?([^"'»]+)["'»]?$/i;
    match = norm.match(p4);
  }

  if (match && match[1] && match[2]) {
    let rawTrigger = match[1].replace(/^["'«\s]+|["'»\s]+$/g, '').trim();
    let rawResponse = match[2].replace(/^["'«\s]+|["'»\s]+$/g, '').trim();

    rawTrigger = rawTrigger.replace(/^[¿\?¡\!]+|[¿\?¡\!]+$/g, '').trim();

    let actionTab: any;
    const lowerResp = rawResponse.toLowerCase();
    if (lowerResp.includes('balance')) actionTab = 'balance';
    else if (lowerResp.includes('agenda') || lowerResp.includes('calendario') || lowerResp.includes('cita')) actionTab = 'agenda';
    else if (lowerResp.includes('registro') || lowerResp.includes('pedido')) actionTab = 'registro';
    else if (lowerResp.includes('tela')) actionTab = 'telas';
    else if (lowerResp.includes('taller')) actionTab = 'talleres';
    else if (lowerResp.includes('saldo')) actionTab = 'saldos';

    return {
      trigger: rawTrigger.toLowerCase(),
      response: rawResponse,
      actionTab
    };
  }

  return { trigger: norm.toLowerCase(), response: norm };
}

export function findMatchingLearnedRule(query: string, rules?: Array<any>): { trigger: string; response: string; actionTab?: any; ruleText: string } | null {
  const normQ = (query || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!normQ || !Array.isArray(rules) || rules.length === 0) return null;

  for (const item of rules) {
    let trigger = '';
    let response = '';
    let actionTab: any = undefined;
    let ruleText = '';

    if (typeof item === 'object' && item !== null) {
      trigger = item.trigger || '';
      response = item.response || '';
      actionTab = item.actionTab;
      ruleText = item.rule || item.text || `Cuando te diga "${trigger}" responde "${response}"`;
      if (!trigger || !response) {
        const parsed = parseLearnedRule(ruleText || item.rule || item.text || '');
        trigger = parsed.trigger;
        response = parsed.response;
        actionTab = parsed.actionTab || actionTab;
      }
    } else if (typeof item === 'string') {
      ruleText = item;
      const parsed = parseLearnedRule(item);
      trigger = parsed.trigger;
      response = parsed.response;
      actionTab = parsed.actionTab;
    }

    if (!trigger || !response) continue;

    const normTrigger = trigger.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!normTrigger) continue;

    if (
      normQ === normTrigger ||
      new RegExp(`\\b${normTrigger}\\b`, 'i').test(normQ) ||
      normQ.includes(normTrigger) ||
      (normTrigger.length >= 3 && normTrigger.includes(normQ))
    ) {
      return {
        trigger,
        response,
        actionTab,
        ruleText
      };
    }
  }
  return null;
}

export const INVALID_CLIENT_NAME_WORDS = new Set([
  'para', 'por', 'con', 'de', 'del', 'a', 'al', 'en', 'hacia', 'desde', 'hasta', 'sin', 'sobre', 'tras',
  'cita', 'citas', 'turno', 'turnos', 'visita', 'visitas', 'prueba', 'pruebas', 'arreglo', 'arreglos',
  'mañana', 'manana', 'hoy', 'ayer', 'tarde', 'temprano', 'noche', 'mediodia', 'mediodía', 'ahora', 'despues', 'después', 'pronto', 'ya',
  'lunes', 'martes', 'miercoles', 'miércoles', 'jueves', 'viernes', 'sabado', 'sábado', 'domingo',
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  'agendar', 'agenda', 'agendame', 'agendate', 'agendalo', 'agendala',
  'anotar', 'anota', 'anotame', 'anotale', 'anotalo', 'anotemos',
  'cargar', 'carga', 'cargame', 'cargale', 'cargalo', 'cargala',
  'poner', 'pone', 'poné', 'ponele', 'ponelo', 'ponela',
  'crear', 'nuevo', 'nueva', 'cliente', 'clientes', 'consulta', 'consultas', 'pedido', 'pedidos', 'orden', 'ordenes', 'órdenes', 'venta', 'ventas',
  'favor', 'por favor', 'dale', 'ok', 'bueno', 'si', 'sí', 'no',
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'esos', 'esas',
  'que', 'qué', 'como', 'cómo', 'cuando', 'cuándo', 'donde', 'dónde', 'quien', 'quién', 'cual', 'cuál', 'cuanto', 'cuánto',
  'hora', 'horas', 'hs', 'minuto', 'minutos', 'tiempo', 'dia', 'día', 'fecha', 'semana', 'mes', 'año', 'ano',
  'ambo', 'traje', 'saco', 'pantalon', 'pantalón', 'camisa', 'chaleco', 'smoking', 'sobretodo', 'tela', 'forreria', 'forrería',
  'precio', 'total', 'seña', 'sena', 'saldo', 'efectivo', 'banco', 'tarjeta', 'transferencia', 'jarvis', 'jarvi'
]);

export function isValidClientName(name?: string | null): boolean {
  if (!name) return false;
  const trimmed = name.trim();
  if (trimmed.length < 2) return false;
  const norm = trimmed.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  if (INVALID_CLIENT_NAME_WORDS.has(norm)) return false;

  const words = norm.split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  if (words.every(w => INVALID_CLIENT_NAME_WORDS.has(w))) return false;

  if (/^[\d\s\W_]+$/.test(trimmed)) return false;
  if (/^\d{1,2}(?::\d{2})?\s*(?:hs|horas?|am|pm)?$/i.test(norm)) return false;

  return true;
}

function localSemanticParser(query: string, context: NlpContext): JarvisNlpResult {
  // 0. VERIFICAR SI HAY REGLA APRENDIDA VÁLIDA
  if (Array.isArray(context.learnedExamples) && context.learnedExamples.length > 0) {
    const matched = findMatchingLearnedRule(query, context.learnedExamples);
    if (matched) {
      return {
        intent: 'GENERAL_CONVERSATION',
        confidence: 1.0,
        apiCall: null,
        apiResult: null,
        actionCard: {
          type: 'learned_rule',
          title: 'Regla Aprendida Aplicada',
          subtitle: `Disparador: "${matched.trigger}" → "${matched.response}"`,
          targetTab: matched.actionTab || undefined
        },
        entities: {
          targetTab: matched.actionTab || null
        },
        missingEntities: [],
        directReply: matched.response,
        source: 'local_learned_rule_engine'
      };
    }
  }

  // 0.1 VERIFICAR SI ES COMANDO DE ENSEÑANZA
  const isTeach = query.match(/^(?:aprend[eé]\s+(?:esto|bien|esta\s+regla|que)?\s*:?|a\s+partir\s+de\s+ahora\s*:?|anot[aá]\s+(?:esto|esta\s+regla|que)?\s*:?|record[aá]\s+que\s*:?|guard[aá]\s+esta\s+regla\s*:?|cada\s+vez\s+que\s+te\s+diga\s*:?)\s*(.*)/i);
  const isFormula = /^(?:si|cuando|cada\s+vez\s+que)\s+(?:te\s+)?(?:digo|pregunto|escribo|diga|pregunte|mencione)\b.*?\b(?:respondes|respondés|responde|respondé|respondeme|respondéme|decis|decís|deci|decí|decime|decíme|contestas|contestás|contesta|contestá|mostra|mostrá|hace|hacé|abrí|abri)\b/i.test(query);
  if (isTeach || isFormula) {
    const extracted = (isTeach && isTeach[1]) ? isTeach[1].trim() : query.trim();
    const parsed = parseLearnedRule(extracted);
    return {
      intent: 'TEACH_CORRECTION',
      confidence: 1.0,
      apiCall: null,
      apiResult: null,
      actionCard: {
        type: 'learned_rule',
        title: 'Nueva Regla Guardada',
        subtitle: `Disparador: "${parsed.trigger}" → Respuesta: "${parsed.response}"`
      },
      entities: {},
      missingEntities: [],
      directReply: 'Entendido, ya lo anoté para las próximas.',
      learnedRule: `Cuando te diga "${parsed.trigger}" responde "${parsed.response}"`,
      source: 'local_semantic_learner'
    };
  }

  const norm = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  const now = new Date();
  const todayStr = context.todayStr || formatLocalDate(now);

  let clientName: string | null = null;
  let date: string | null = null;
  let time: string | null = null;
  let interest: string | null = null;
  let garmentType: string | null = null;
  let fabric: string | null = null;
  let salePrice: number | null = null;
  let senaAmount: number | null = null;
  let targetTab: string | null = null;

  // Extracción de Fecha Flexible
  if (norm.includes('hoy')) {
    date = todayStr;
  } else if (norm.includes('pasado manana')) {
    const d = new Date(now);
    d.setDate(d.getDate() + 2);
    date = formatLocalDate(d);
  } else if (norm.includes('manana')) {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    date = formatLocalDate(d);
  } else {
    const days = [
      { name: 'domingo', idx: 0 },
      { name: 'lunes', idx: 1 },
      { name: 'martes', idx: 2 },
      { name: 'miercoles', idx: 3 },
      { name: 'jueves', idx: 4 },
      { name: 'viernes', idx: 5 },
      { name: 'sabado', idx: 6 }
    ];
    for (const dItem of days) {
      if (norm.includes(dItem.name)) {
        const curIdx = now.getDay();
        let diff = dItem.idx - curIdx;
        if (diff <= 0) diff += 7;
        const d = new Date(now);
        d.setDate(d.getDate() + diff);
        date = formatLocalDate(d);
        break;
      }
    }

    if (!date) {
      const monthMap: Record<string, number> = {
        enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
        julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12
      };
      const monthMatch = norm.match(/(\d{1,2})\s+(?:de\s+)?([a-z]+)(?:\s+(?:de|del)?\s*(\d{4}))?/i);
      if (monthMatch && monthMap[monthMatch[2]]) {
        const dNum = String(parseInt(monthMatch[1], 10)).padStart(2, '0');
        const mNum = String(monthMap[monthMatch[2]]).padStart(2, '0');
        const yNum = monthMatch[3] ? parseInt(monthMatch[3], 10) : now.getFullYear();
        date = `${yNum}-${mNum}-${dNum}`;
      }
    }
  }

  // Extracción de Hora Flexible
  const colonTime = norm.match(/(\d{1,2}):(\d{2})/);
  if (colonTime) {
    const h = parseInt(colonTime[1], 10);
    const m = parseInt(colonTime[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  } else {
    const hourMatch = norm.match(/(\d{1,2})\s*(?:hs|horas|pm|am)?/i);
    const isPM = norm.includes('tarde') || norm.includes('noche') || norm.includes('pm');
    if (hourMatch) {
      let h = parseInt(hourMatch[1], 10);
      if (isPM && h < 12) h += 12;
      if (h >= 0 && h <= 23) {
        time = `${String(h).padStart(2, '0')}:00`;
      }
    }
  }

  // Extracción de Telas (Scabal, Capetown, REDA, Barrington, Cerutti, RAGUCCI, etc.)
  if (norm.includes('scabal')) fabric = 'Scabal';
  else if (norm.includes('reda')) fabric = 'Capetown (REDA)';
  else if (norm.includes('barrington')) fabric = 'Capetown (Barrington)';
  else if (norm.includes('capetown')) fabric = 'Capetown';
  else if (norm.includes('cerutti') || norm.includes('cerruti')) fabric = 'Lanificio Cerruti';
  else if (norm.includes('loropiana') || norm.includes('loro piana')) fabric = 'Loro Piana';
  else if (norm.includes('ragucci')) fabric = 'RAGUCCI';

  // Extracción de Prenda
  if (norm.includes('ambo')) garmentType = 'Ambo 2 Piezas a Medida';
  else if (norm.includes('smoking')) garmentType = 'Smoking';
  else if (norm.includes('traje')) garmentType = 'Traje a Medida';
  else if (norm.includes('saco') || norm.includes('blazer')) garmentType = 'Saco / Blazer';
  else if (norm.includes('pantalon')) garmentType = 'Pantalón a Medida';
  else if (norm.includes('camisa')) garmentType = 'Camisa a Medida';
  else if (norm.includes('sobretodo')) garmentType = 'Sobretodo';

  interest = garmentType || (fabric ? `Consulta por tela ${fabric}` : null);

  // Corrección explícita de turno previo
  let isCorrection = false;
  const correctionMatch = norm.match(/(?:no,?\s*(?:me referia|me refería|te referias|te referías|te pregunte|te pregunté|te pedi|te pedí|hablaba|era|es|quise decir|me refiero|estoy hablando|hablo))\s+(?:a|de|por|del cliente|de la persona)?\s*([a-z\s]+)/i) ||
    norm.match(/(?:no\s*,\s*es\s+para|no\s*,\s*es|no\s+es\s+ese\s*,\s*es)\s+([a-z\s]+)/i);

  if (correctionMatch && correctionMatch[1]) {
    isCorrection = true;
    const rawCorrected = correctionMatch[1].trim();
    for (const c of (context.knownClients || [])) {
      const cNorm = c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (rawCorrected.includes(cNorm) || cNorm.includes(rawCorrected)) {
        clientName = c.toUpperCase();
        break;
      }
    }
    if (!clientName && isValidClientName(rawCorrected)) {
      clientName = rawCorrected.toUpperCase();
    }
  }

  // Extracción de Cliente
  const knownClients = context.knownClients || [];
  if (!clientName) {
    for (const c of knownClients) {
      const cNorm = c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (cNorm.length >= 3 && norm.includes(cNorm)) {
        clientName = c.toUpperCase();
        break;
      }
    }
  }

  if (!clientName) {
    const nameMatch = query.match(/\b(?:a\s+nombre\s+de|con|cliente|para\s+(?!(?:el|la|los|las|hoy|ayer|mañana|manana|lunes|martes|miercoles|miércoles|jueves|viernes|sabado|sábado|domingo|\d)))\s+([A-Za-zÁÉÍÓÚáéíóúñÑ\s]+?)(?:\s+(?:el|mañana|hoy|a las|por|para el|\d{1,2}|de\s+[a-z]+)|$)/i);
    if (nameMatch && nameMatch[1]) {
      const cand = nameMatch[1].replace(/\b(una|un|la|el|cita|turno|nueva|nuevo|agendar|agenda|me|agendas)\b/gi, '').trim();
      if (isValidClientName(cand)) {
        clientName = cand.toUpperCase();
      }
    }
  }

  // Resolución de pronombres anafóricos si hay un cliente activo en contexto
  const isSuperlativeOrList = /\b(qui[eé]n|cu[aá]l|cu[aá]les|todos|todas|lista|ranking|m[aá]s|menos|mayor|menor|deudores)\b/i.test(norm);
  if (!clientName && context.activeClient && !isSuperlativeOrList) {
    const hasPronounOrRef = /\b(el|él|ella|ese|este|le|lo|la|su|sus|compro|compró|vendio|vendió|vendimos|debe|deben|saldo|deuda|pedido|orden|confeccion|confección|prueba|entrega|saco|traje|ambo|prenda|cuanto|cuánto|cita|turno|hora|cuando|cuándo|telefono|teléfono)\b/i.test(norm);
    if (hasPronounOrRef || norm.startsWith('y ') || norm.startsWith('e ')) {
      clientName = context.activeClient.toUpperCase();
    }
  }

  // Precios
  const numMatches = query.match(/(\d[\d\.\,]*\d|\d+)/g);
  if (numMatches) {
    for (const rawNum of numMatches) {
      const parsed = parseInt(rawNum.replace(/[\.\,]/g, ''), 10);
      if (parsed >= 100000 && !salePrice) {
        salePrice = parsed;
      } else if (parsed >= 50000 && salePrice && !senaAmount) {
        senaAmount = parsed;
      }
    }
  }

  // Navegación de pestañas y módulos ERP
  if (norm.includes('ir a') || norm.includes('abrir') || norm.includes('mostrar') || norm.includes('ver seccion') || norm.includes('modulo')) {
    if (norm.includes('balance') || norm.includes('finanza')) targetTab = 'balance';
    else if (norm.includes('agenda') || norm.includes('calendario') || norm.includes('turno') || norm.includes('cita')) targetTab = 'agenda';
    else if (norm.includes('registro') || norm.includes('pedidos') || norm.includes('libro de ordenes') || norm.includes('ledger')) targetTab = 'registro';
    else if (norm.includes('saldo') || norm.includes('deuda') || norm.includes('cuenta corriente')) targetTab = 'saldos';
    else if (norm.includes('tela') || norm.includes('catalogo')) targetTab = 'telas';
    else if (norm.includes('taller') || norm.includes('confeccion') || norm.includes('liquidacion')) targetTab = 'talleres';
    else if (norm.includes('tarea') || norm.includes('insumo') || norm.includes('aprovisionamiento')) targetTab = 'tareas';
    else if (norm.includes('caja') || norm.includes('capital') || norm.includes('flujo de fondos') || norm.includes('arqueo')) targetTab = 'caja';
    else if (norm.includes('nueva venta') || norm.includes('calculadora') || norm.includes('presupuesto')) targetTab = 'calculadora';
    else if (norm.includes('stock') || norm.includes('inventario')) targetTab = 'stock';
    else if (norm.includes('crm') || norm.includes('cliente vip') || norm.includes('fidelizacion')) targetTab = 'crm';
    else if (norm.includes('ajustes') || norm.includes('config')) targetTab = 'config';
  }

  // Clasificación de Intención Estricta Anti-Alucinaciones
  let intent: JarvisNlpResult['intent'] = 'GENERAL_CONVERSATION';
  let confidence = 0.90;

  let apiCall: JarvisNlpResult['apiCall'] = null;
  let directReply = '';

  // Detección de comandos de enseñanza interactiva
  const teachMatch = norm.match(/^(?:aprend[eé]\s+(?:esto|bien|esta\s+regla)?\s*:?|a\s+partir\s+de\s+ahora\s*:?|anot[aá]\s+(?:esto|esta\s+regla)?\s*:?|record[aá]\s+que\s*:?|guard[aá]\s+esta\s+regla\s*:?|cada\s+vez\s+que\s+te\s+diga\s*:?)\s*(.*)/i);
  if (teachMatch && teachMatch[1] && teachMatch[1].trim().length >= 3) {
    const extracted = teachMatch[1].trim();
    return {
      intent: 'TEACH_CORRECTION',
      confidence: 1.0,
      apiCall: null,
      actionCard: {
        type: 'learned_rule',
        title: 'Regla Guardada en Memoria',
        subtitle: extracted
      },
      entities: {
        clientName,
        date,
        time,
        interest,
        garmentType,
        fabric,
        salePrice,
        senaAmount,
        targetTab
      },
      missingEntities: [],
      directReply: 'Comprendido. He registrado la directiva en mi memoria operativa, señor.',
      learnedRule: extracted,
      source: 'local_semantic_nlp'
    };
  }

  // Ejecución directa de regla aprendida previamente (Máxima prioridad)
  const matchedRule = findMatchingLearnedRule(query, context.learnedExamples);
  if (matchedRule) {
    return {
      intent: 'GENERAL_CONVERSATION',
      confidence: 1.0,
      apiCall: null,
      actionCard: {
        type: 'learned_rule',
        title: 'Regla Aprendida Aplicada',
        subtitle: `Disparador: "${matchedRule.trigger}" → "${matchedRule.response}"`,
        targetTab: matchedRule.actionTab || undefined
      },
      entities: {
        clientName,
        date,
        time,
        interest,
        garmentType,
        fabric,
        salePrice,
        senaAmount,
        targetTab: matchedRule.actionTab || targetTab
      },
      missingEntities: [],
      directReply: matchedRule.response,
      source: 'learned_rule_engine'
    };
  }

  if (norm === 'cancelar' || norm === 'salir' || norm.includes('cancelar')) {
    intent = 'CANCEL_ACTION';
  } else if (isCorrection && clientName) {
    intent = 'CORRECT_ACTIVE_SUBJECT';
    apiCall = { endpoint: '/api/orders', method: 'GET', params: { client: clientName } };
  } else if (
    /\b(que dia es hoy|qué día es hoy|que fecha es|qué fecha es|en que dia estamos|en qué día estamos|que dia de la semana|cual es la fecha|fecha de hoy|que dia del mes|que mes estamos|en que mes estamos|en que ano estamos|en que año estamos|que hora es|qué hora es|la hora|que hora tenes|qué hora tenés|me decis la hora|me decís la hora|que hora tenemos|hora actual)\b/i.test(norm)
  ) {
    intent = 'QUERY_TIME_DATE';
  } else if (
    /\b(dolar|dólar|dolar blue|dólar blue|cotizacion|cotización|precio del dolar|precio del dólar|a cuanto esta el dolar|a cuánto está el dólar|dolares|dólares)\b/i.test(norm)
  ) {
    intent = 'QUERY_DOLAR';
    apiCall = { endpoint: '/api/metrics', method: 'GET', params: {} };
  } else if (
    /\b(quien sos|quién sos|como te llamas|cómo te llamás|tu nombre|quien te creo|quién te creó|quien te programo|quién te programó)\b/i.test(norm)
  ) {
    intent = 'QUERY_IDENTITY';
  } else if (
    /\b(que podes hacer|qué podés hacer|que haces|qué hacés|en que me podes ayudar|en qué me podés ayudar|como funcionas|cómo funcionás|para que servis|para qué servís|que funciones tenes|qué funciones tenés|ayuda)\b/i.test(norm)
  ) {
    intent = 'QUERY_CAPABILITIES';
  } else if (
    /\b(como venimos|cómo venimos|como vamos|cómo vamos|resumen general|estado general|estado del sistema|como esta el taller|cómo está el taller|resumen del taller)\b/i.test(norm)
  ) {
    intent = 'GENERAL_SYSTEM_STATUS';
    apiCall = { endpoint: '/api/metrics', method: 'GET', params: {} };
  } else if (
    /\b(el\s+que\s+m[aá]s\s+debe|qui[eé]n\s+debe\s+m[aá]s|qui[eé]n\s+es\s+el\s+que\s+m[aá]s|mayor\s+deudor|mayor\s+deuda|m[aá]s\s+deuda|m[aá]s\s+endeudado|m[aá]s\s+saldo|cliente\s+con\s+m[aá]s\s+deuda|cliente\s+que\s+m[aá]s\s+debe|top\s+deudor|mayor\s+saldo|m[aá]ximo\s+deudor|deuda\s+m[aá]s\s+alta|saldo\s+m[aá]s\s+alto)\b/i.test(norm) ||
    (/\b(qui[eé]n|cu[aá]l)\b/i.test(norm) && /\b(m[aá]s\s+debe|debe\s+m[aá]s|mayor\s+deuda|mayor\s+saldo)\b/i.test(norm)) ||
    /\b(el\s+que\s+menos\s+debe|qui[eé]n\s+debe\s+menos|qui[eé]n\s+es\s+el\s+que\s+menos|menor\s+deudor|menor\s+deuda|menos\s+deuda|menos\s+saldo|cliente\s+con\s+menos\s+deuda|cliente\s+que\s+menos\s+debe|deuda\s+m[aá]s\s+baja|saldo\s+m[aá]s\s+bajo)\b/i.test(norm) ||
    (/\b(qui[eé]n|cu[aá]l)\b/i.test(norm) && /\b(menos\s+debe|debe\s+menos|menor\s+deuda|menor\s+saldo)\b/i.test(norm))
  ) {
    intent = 'QUERY_TOP_DEBTOR';
    apiCall = { endpoint: '/api/orders', method: 'GET', params: { sort: 'debt' } };
  } else if (
    norm.includes('saldo') || 
    norm.includes('debe') || 
    norm.includes('deuda') || 
    norm.includes('pendiente') || 
    norm.includes('deudores')
  ) {
    if (clientName) {
      intent = 'QUERY_CLIENT_DEBT';
      apiCall = { endpoint: '/api/orders', method: 'GET', params: { client: clientName } };
    } else if (norm.includes('de una persona') || norm.includes('de alguien') || norm.includes('del cliente')) {
      intent = 'QUERY_CLIENT_DEBT';
      apiCall = { endpoint: '/api/orders', method: 'GET', params: {} };
    } else {
      intent = 'QUERY_ALL_DEBTS';
      apiCall = { endpoint: '/api/orders', method: 'GET', params: {} };
    }
  } else if (norm.includes('pedido') || norm.includes('como viene') || norm.includes('como va') || norm.includes('confeccion') || norm.includes('medidas')) {
    intent = 'QUERY_CLIENT_ORDER';
    apiCall = { endpoint: '/api/orders', method: 'GET', params: { client: clientName || '' } };
  } else if (
    (norm.includes('retiro') || norm.includes('retiros') || norm.includes('sueldo') || norm.includes('sueldos')) &&
    (norm.includes('socio') || norm.includes('socios') || norm.includes('charly') || norm.includes('lu'))
  ) {
    intent = 'QUERY_PARTNER_WITHDRAWALS';
  } else if (norm.includes('comision') || norm.includes('comisión') || norm.includes('tomy')) {
    intent = 'QUERY_COMMISSIONS';
  } else if (
    /\b(pr[oó]ximas?\s+(?:citas?|turnos?|compromisos?|eventos?)|que\s+citas?|qu[eé]\s+citas?|cu[aá]les\s+(?:son\s+las\s+)?citas?|qu[eé]\s+tengo\s+(?:agendado|hoy|mañana|el)|ver\s+(?:citas?|agenda|calendario)|mostrar\s+(?:citas?|agenda|calendario)|consultar\s+(?:citas?|agenda|calendario)|agenda\s+de|agenda\b|calendario\b|citas?\s+(?:de\s+hoy|de\s+mañana|para\s+hoy|para\s+mañana|pendientes|futuras))\b/i.test(norm) ||
    /\b(citas?\s+tengo|turnos?\s+tengo|eventos?\s+tengo|compromisos?\s+tengo)\b/i.test(norm)
  ) {
    intent = 'QUERY_APPOINTMENTS';
    targetTab = 'agenda';
    apiCall = { endpoint: '/api/calendar', method: 'GET', params: { date: date || undefined } };
  } else if (
    /\bagend/i.test(norm) ||
    /\b(nueva|cargar|crear|pedir|sacar|reservar|anotar)\s+(cita|turno|reunion)\b/i.test(norm) ||
    /\b(cita|turno|reunion|reserva)\b/i.test(norm)
  ) {
    intent = 'SCHEDULE_APPOINTMENT';
  } else if (
    norm.includes('balance') || 
    norm.includes('balances') || 
    norm.includes('facturacion') || 
    norm.includes('facturación') || 
    norm.includes('metricas') || 
    norm.includes('métricas') ||
    norm.includes('rentabilidad')
  ) {
    intent = 'QUERY_MONTH_SALES';
    targetTab = 'balance';
    apiCall = { endpoint: '/api/metrics', method: 'GET', params: {} };
  } else if (
    norm.includes('vendimos') || 
    norm.includes('ventas') ||
    norm.includes('cuanto se vendio') ||
    norm.includes('cuánto se vendió') ||
    norm.includes('cuanto vendimos') ||
    norm.includes('cuánto vendimos')
  ) {
    intent = clientName ? 'QUERY_CLIENT_HISTORY' : 'QUERY_MONTH_SALES';
    targetTab = 'balance';
    apiCall = { endpoint: '/api/orders', method: 'GET', params: { client: clientName || '' } };
  } else if (
    /\b(carga(?:me|nos)?\s+una?\s+venta|anote(?:mos)?\s+una?\s+venta|anota(?:me)?\s+una?\s+venta|nueva\s+venta|ingresa(?:me|r)?\s+una?\s+venta|registra(?:me|r)?\s+una?\s+venta|crear\s+venta|cargar\s+venta|anotar\s+venta|cargar\s+pedido|anotemos\s+un\s+pedido|crear\s+pedido|nuevo\s+pedido|anotar\s+pedido|cargame\s+un\s+pedido)\b/i.test(norm) ||
    norm.includes('cargame una venta') ||
    norm.includes('anotemos una venta') ||
    norm.includes('nueva venta') ||
    norm.includes('cargar una venta') ||
    norm.includes('anotar una venta')
  ) {
    intent = 'CREATE_ORDER';
  } else if (norm.includes('rentabilidad') || norm.includes('margen') || norm.includes('ganancia teorica') || norm.includes('calculo de ganancia')) {
    intent = 'GENERAL_CONVERSATION';
    directReply = "La rentabilidad teórica de cada orden se calcula en vivo deduciendo la totalidad de costos: Ganancia = [Precio de Venta TOTAL] - ([Costos de Confección] + [Logística/Envíos] + [Comisiones comerciales] + [Avíos y Embalaje: perchas, fundas y bolsas]). El Saldo a Cobrar es la Venta Total menos la Seña acumulada.";
    targetTab = 'calculadora';
  } else if (norm.includes('tarea') || norm.includes('insumo') || norm.includes('cuello de botella') || norm.includes('forreria') || (norm.includes('tela') && norm.includes('pedir'))) {
    intent = 'GENERAL_CONVERSATION';
    directReply = "En el módulo TAREAS monitoreamos los insumos textiles con 3 semáforos de alerta: 'Falta Pedir' (rojo), 'Ver Estado (+15 días)' (amarillo por demora crítica) y 'En Camino (<15 días)' (violeta). Las prendas sin tela quedan demoradas y no pueden avanzar a taller.";
    targetTab = 'tareas';
  } else if (norm.includes('regla de taller') || (norm.includes('taller') && (norm.includes('pendiente') || norm.includes('entrar') || norm.includes('ingreso')))) {
    intent = 'GENERAL_CONVERSATION';
    directReply = "Regla operativa de taller: Las prendas en estado 'Pendiente' NO ingresan a la liquidación de talleres. El trabajo solo es visible y liquidable una vez recibida la tela física y con estado 'En Taller', 'Prueba' o 'Entregado'. Proveedores: Santiago (Sastre), Diego y Guillermo (Camisería), María, Jesús, Arturo y Raúl (Modistas/Arreglos).";
    targetTab = 'talleres';
  } else if (norm.includes('caja') || norm.includes('control de capital') || norm.includes('capital total') || norm.includes('arqueo')) {
    intent = 'GENERAL_CONVERSATION';
    directReply = "El módulo Caja / Control de Capitales gestiona 3 cuentas: Efectivo ARS, Banco / MercadoPago ARS y Caja USD (convertida a ARS según paridad). El KPI de cierre es el 'Capital Total en Caja' neto consolidado.";
    targetTab = 'caja';
  } else if ((norm.includes('diferencia') || norm.includes('distincion')) && (norm.includes('prenda') || norm.includes('orden') || norm.includes('estado'))) {
    intent = 'GENERAL_CONVERSATION';
    directReply = "En Sastrería Ragucci el estado de producción es granular por prenda (Pendiente -> Tela Pedida -> En Local -> En Taller -> Prueba -> Entregado), mientras que el estado financiero es a nivel orden (Saldado en verde vs Saldo Pendiente en rojo). Una prenda puede estar entregada con saldo adeudado, o saldada y aún confeccionándose.";
    targetTab = 'registro';
  } else if (targetTab) {
    intent = 'NAVIGATE_TAB';
  } else if (norm.includes('tela') || norm.includes('scabal') || norm.includes('capetown') || fabric) {
    intent = 'QUERY_FABRICS';
    apiCall = { endpoint: '/api/fabrics', method: 'GET', params: { supplier: fabric || 'Capetown' } };
  } else if (norm.includes('taller') || norm.includes('santiago') || norm.includes('camisero')) {
    intent = 'QUERY_WORKSHOPS';
  }

  const missingEntities: string[] = [];
  if (intent === 'SCHEDULE_APPOINTMENT') {
    if (!clientName) missingEntities.push('clientName');
    if (!date) missingEntities.push('date');
    if (!time) missingEntities.push('time');
    if (!interest) missingEntities.push('interest');
  }

  if (!directReply && intent === 'GENERAL_CONVERSATION') {
    if (/\b(hola|buenas|buen dia|buenas tardes|que tal|como andas|como estas|que haces)\b/i.test(norm)) {
      const greetings = [
        "Sistemas en línea y a su entera disposición, señor. ¿Qué tarea requiere nuestra atención hoy en el atelier?",
        "Saludos, caballero. Todos los módulos operativos se encuentran sincronizados. Indíqueme qué parámetros desea consultar.",
        "A su servicio. Dígame en qué puedo asistirle en la gestión de pedidos o tesorería."
      ];
      directReply = greetings[Math.floor(Math.random() * greetings.length)];
    } else if (/\b(gracias|joya|de diez|buenisimo|excelente|genial|crack)\b/i.test(norm)) {
      directReply = "Es un auténtico placer asistirle, señor. Los registros permanecen rigurosamente actualizados.";
    }
  }

  return {
    intent,
    confidence,
    apiCall,
    entities: {
      clientName,
      date,
      time,
      interest,
      garmentType,
      fabric,
      salePrice,
      senaAmount,
      targetTab
    },
    missingEntities,
    directReply,
    source: 'local_semantic_nlp'
  };
}
