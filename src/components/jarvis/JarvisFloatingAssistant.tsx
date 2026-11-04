import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Sparkles, 
  X, 
  Send, 
  Bot, 
  User, 
  CheckCircle2, 
  ArrowRight,
  Maximize2,
  Minimize2,
  Calendar,
  CalendarCheck,
  Scissors,
  DollarSign,
  Layers,
  TrendingUp,
  FileText,
  Target,
  Radio,
  Activity,
  PhoneCall,
  BookOpen,
  Brain,
  Trash2,
  Plus,
  Search,
  AlertCircle,
  Database,
  Edit2,
  Check,
  Square,
  Zap
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Order, TabType, ProspectAppointment, CashMovement } from '../../types';
import { processJarvisNlp } from '../../services/jarvisNlpService';
import { queryJarvisGemini, GeminiChatMessage, getGeminiApiKey } from '../../services/geminiService';
import { GeminiLiveClient, LiveStatus, LiveToolCall } from '../../services/geminiLiveService';
import { 
  subscribeJarvisRules, 
  saveJarvisRule, 
  deleteJarvisRule, 
  clearAllJarvisRules 
} from '../../services/firebase';
import { getTodayString, formatLocalDate } from '../../utils/formatters';

interface Message {
  id: string;
  sender: 'user' | 'jarvis';
  text: string;
  timestamp: string;
  actionCard?: {
    type: 'order_created' | 'appointment_created' | 'orders' | 'registro' | 'calendar' | 'fabrics' | 'balance' | 'navigation' | 'saldos' | 'learned_rule' | 'caja' | 'tareas' | 'talleres' | 'rentabilidad';
    title: string;
    subtitle?: string;
    targetTab?: TabType;
    details?: Array<{ label: string; value: string; color?: string; highlight?: boolean }>;
    chips?: Array<{ label: string; actionQuery: string }>;
  };
}

const MONTH_NAMES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
];

interface AppointmentWizardState {
  active: boolean;
  step: 'ask_name' | 'ask_date' | 'ask_time' | 'ask_interest';
  clientName?: string;
  date?: string;
  time?: string;
  interest?: string;
}

interface SaleWizardState {
  active: boolean;
  step: 'collecting' | 'awaiting_confirmation';
  clientName?: string;
  date?: string;
  displayDate?: string;
  product?: string;
  totalPrice?: number;
  sena?: number;
  hasSena?: boolean;
  paymentMethod?: string;
}

const formatNaturalDate = (isoDate?: string): string => {
  if (!isoDate) return '';
  const match = isoDate.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const day = parseInt(match[3], 10);
    const month = parseInt(match[2], 10);
    const mName = MONTH_NAMES[month - 1] || 'mes ' + month;
    return `${day} de ${mName}`;
  }
  return isoDate;
};

const formatNaturalDateWithDay = (isoDate?: string): string => {
  if (!isoDate) return '';
  const match = isoDate.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const day = parseInt(match[3], 10);
    const dateObj = new Date(year, month - 1, day);
    const dayNames = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const dayOfWeek = dayNames[dateObj.getDay()];
    const mName = MONTH_NAMES[month - 1] || 'mes ' + month;
    return `${dayOfWeek} ${day} de ${mName}`;
  }
  return isoDate;
};

const formatSpokenName = (name?: string): string => {
  if (!name) return '';
  return name
    .toLowerCase()
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
};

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

export const isValidClientName = (name?: string | null): boolean => {
  if (!name) return false;
  const trimmed = name.trim();
  if (trimmed.length < 2) return false;

  const norm = trimmed.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  // Si toda la frase normalizada está en los términos inválidos
  if (INVALID_CLIENT_NAME_WORDS.has(norm)) return false;

  // Si contiene solo palabras que son términos inválidos del sistema
  const words = norm.split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  if (words.every(w => INVALID_CLIENT_NAME_WORDS.has(w))) return false;

  // No debe ser solo números o caracteres especiales
  if (/^[\d\s\W_]+$/.test(trimmed)) return false;

  // No debe ser una hora o fecha
  if (/^\d{1,2}(?::\d{2})?\s*(?:hs|horas?|am|pm)?$/i.test(norm)) return false;

  return true;
};

export const cleanSpokenClientName = (rawText: string, knownClients: string[] = []): string => {
  if (!rawText) return '';
  let s = rawText.trim();

  // 1. Verificar si coincide con algún cliente registrado en la base de datos
  for (const kc of knownClients) {
    const kcClean = kc.trim();
    if (kcClean.length >= 3) {
      const regex = new RegExp(`\\b${kcClean.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
      if (regex.test(s)) {
        return formatSpokenName(kcClean);
      }
    }
  }

  // 2. Quitar comandos iniciales y verbos de acción
  // ej: "agendala a nombre de pedro", "poné a pedro", "anotale a pedro", "cargale la venta a pedro"
  s = s.replace(/^(?:agendala|agendalo|agendame|agendar|agenda|anotale|anotalo|anotame|anota|anotar|anotemos|ponele|ponelo|ponela|pone|poné|cargale|cargalo|cargala|cargame|cargar|registra|registrame|registrar)\s+(?:una?\s+cita|un\s+turno|una?\s+venta|un\s+pedido)?\s*/i, '');

  // 3. Quitar preposiciones y frases de asignación ("a nombre de", "el cliente es", "se llama", "para", "con", "a")
  s = s.replace(/^(?:a\s+nombre\s+de|para\s+el\s+cliente|del\s+cliente|el\s+cliente\s+es|cliente\s+es|cliente|es\s+para|se\s+llama|nombre\s*:?|para|con|de|al?)(?:\s+|$)/i, '');
  s = s.replace(/^(?:a\s+nombre\s+de|del\s+cliente|para|con|de|al?)(?:\s+|$)/i, '');

  // 4. Quitar contexto temporal o motivo posterior si vino en la misma frase (ej: "pedro para mañana a las 16hs" -> "pedro")
  s = s.replace(/\s+(?:para\s+el|para\s+mañana|para\s+hoy|el\s+lunes|el\s+martes|el\s+miercoles|el\s+miércoles|el\s+jueves|el\s+viernes|el\s+sabado|el\s+sábado|el\s+domingo|hoy|mañana|ayer|a\s+las?|por\s+un|por\s+una|\d{1,2}\s+de|\d{1,2}\s*hs).*/i, '');

  // 5. Quitar muletillas y palabras de cortesía
  s = s.replace(/\b(por\s+favor|dale|che|sr|señor|don|hola|bueno|si|sí)\b/gi, '').trim();

  // 6. Quitar signos de puntuación
  s = s.replace(/^[¿\?¡\!,\.:;'"«»\-]+|[¿\?¡\!,\.:;'"«»\-]+$/g, '').trim();

  // 7. Filtro de sentido común estricto: Si lo que quedó no es un nombre de persona real, retornar vacío
  if (!isValidClientName(s)) {
    return '';
  }

  return formatSpokenName(s);
};

const formatSpokenAmount = (amount?: number): string => {
  if (!amount || isNaN(amount)) return '0 pesos';
  if (amount === 5000000) return '5 millones de pesos';
  if (amount === 3500000) return '3 millones y medio de pesos';
  if (amount === 1000000) return 'un millón de pesos';
  if (amount > 1000000 && amount % 1000000 === 0) return `${amount / 1000000} millones de pesos`;
  if (amount > 1000000) {
    const millions = Math.floor(amount / 1000000);
    const thousands = Math.round((amount % 1000000) / 1000);
    const mWord = millions === 1 ? 'un millón' : `${millions} millones`;
    return thousands > 0 ? `${mWord} ${thousands} mil pesos` : `${mWord} de pesos`;
  }
  if (amount >= 1000) return `${Math.round(amount / 1000)} mil pesos`;
  return `$${amount.toLocaleString('es-AR')} pesos`;
};

export function formatOrderProducts(ord: any): {
  detailedList: string;
  spokenSummary: string;
  itemCount: number;
  primaryName: string;
} {
  if (!ord) {
    return {
      detailedList: 'Prenda a medida',
      spokenSummary: 'una prenda a medida',
      itemCount: 1,
      primaryName: 'Prenda a medida'
    };
  }

  const items: Array<{
    name: string;
    detail?: string;
    qty: number;
    price?: number;
    isRTW?: boolean;
    isGift?: boolean;
  }> = [];

  // 1. Bespoke / Custom Tailoring Products
  if (Array.isArray(ord.products) && ord.products.length > 0) {
    ord.products.forEach((p: any) => {
      const name = p.description || p.tipoPrenda || p.name || 'Prenda a Medida';
      const details: string[] = [];
      if (p.catalogoTela) details.push(`tela ${p.catalogoTela}`);
      if (p.color) details.push(`color ${p.color}`);
      if (p.isGift) details.push('🎁 Regalo');
      if (p.notes && !details.some(d => d.includes(p.notes))) details.push(p.notes);

      items.push({
        name,
        detail: details.length > 0 ? details.join(', ') : undefined,
        qty: 1,
        isRTW: false,
        isGift: Boolean(p.isGift)
      });
    });
  }

  // 2. Ready-To-Wear Items (RTW)
  if (Array.isArray(ord.rtwItems) && ord.rtwItems.length > 0) {
    ord.rtwItems.forEach((r: any) => {
      const name = r.desc || r.name || r.item || 'Artículo RTW';
      const details: string[] = [];
      if (r.notes) details.push(r.notes);
      if (r.isGift) details.push('🎁 Regalo');

      items.push({
        name,
        detail: details.length > 0 ? details.join(', ') : undefined,
        qty: r.qty || 1,
        price: r.price || 0,
        isRTW: true,
        isGift: Boolean(r.isGift)
      });
    });
  }

  // 3. Fallback to legacy fields
  if (items.length === 0) {
    if (Array.isArray(ord.items) && ord.items.length > 0) {
      ord.items.forEach((it: any) => {
        const name = typeof it === 'string' ? it : (it.description || it.desc || it.name || 'Artículo');
        items.push({ name, qty: it.qty || 1 });
      });
    } else if (ord.type || ord.details?.garmentType) {
      const typeName = ord.type || ord.details?.garmentType;
      const fabric = ord.details?.fabricCode ? `tela ${ord.details.fabricCode}` : undefined;
      items.push({ name: typeName, detail: fabric, qty: 1 });
    } else if (ord.notes && ord.notes.length < 60 && !ord.notes.toLowerCase().includes('cargado')) {
      items.push({ name: ord.notes, qty: 1 });
    }
  }

  if (items.length === 0) {
    return {
      detailedList: 'Prenda a medida',
      spokenSummary: 'una prenda a medida',
      itemCount: 1,
      primaryName: 'Prenda a medida'
    };
  }

  const totalCount = items.reduce((acc, it) => acc + (it.qty || 1), 0);

  // Detailed list for written text
  const detailedList = items.map(it => {
    let str = it.name;
    const parts: string[] = [];
    if (it.qty && it.qty > 1) parts.push(`x${it.qty}`);
    if (it.detail) parts.push(it.detail);
    if (parts.length > 0) {
      str += ` (${parts.join(' - ')})`;
    }
    return str;
  }).join(' + ');

  // Spoken summary for TTS voice
  const spokenParts = items.map(it => {
    let cleanName = it.name
      .replace(/\s*\/\s*/g, ' ')
      .replace(/\s*-\s*/g, ' ')
      .trim();
    
    const lowerName = cleanName.toLowerCase();
    let prefix = 'un ';
    if (/^(campera|camisa|corbata|chomba|remera|bermuda|bufanda|chalina|billetera)/i.test(lowerName)) {
      prefix = 'una ';
    } else if (/^(pantalon|pantalón|saco|blazer|traje|ambo|smoking|chaleco|sobretodo|sweater|buzo|tapado|cinturon|cinturón)/i.test(lowerName)) {
      prefix = 'un ';
    }

    let detailSpoken = '';
    if (it.detail) {
      const cleanDetail = it.detail.replace(/[🎁\(\)]/g, '').trim();
      if (cleanDetail) {
        detailSpoken = ` (${cleanDetail})`;
      }
    }

    if (it.qty && it.qty > 1) {
      return `${it.qty} ${formatSpokenName(cleanName)}`;
    }
    return `${prefix}${formatSpokenName(cleanName)}${detailSpoken}`;
  });

  let spokenSummary = '';
  if (spokenParts.length === 1) {
    spokenSummary = spokenParts[0];
  } else if (spokenParts.length === 2) {
    spokenSummary = `${spokenParts[0]} y ${spokenParts[1]}`;
  } else {
    spokenSummary = `${spokenParts.slice(0, -1).join(', ')} y ${spokenParts[spokenParts.length - 1]}`;
  }

  return {
    detailedList,
    spokenSummary,
    itemCount: totalCount,
    primaryName: items[0].name
  };
}

const formatNaturalSpokenSpanish = (input: string): string => {
  if (!input) return '';
  let s = input;

  // 1. Quitar markdown y caracteres técnicos
  s = s.replace(/[*_#`[\]()•]/g, ' ');
  s = s.replace(/https?:\/\/\S+/gi, '');
  s = s.replace(/\b(id|firestore|total|estado|tel|telefono|fecha|nota)\s*:/gi, '');

  // 2. Convertir fechas ISO (ej: 2026-09-12 -> 12 de septiembre)
  s = s.replace(/(\d{4})-(\d{2})-(\d{2})/g, (match, y, m, d) => {
    const monthNum = parseInt(m, 10);
    const dayNum = parseInt(d, 10);
    const mName = MONTH_NAMES[monthNum - 1] || 'mes ' + monthNum;
    return `${dayNum} de ${mName}`;
  });

  // 3. Convertir horas (ej: 16:00 hs -> las 4 de la tarde, 16:00 -> las 4 de la tarde, 11:30 -> las 11 y media)
  s = s.replace(/\b(\d{1,2}):(\d{2})(?:\s*hs|\s*horas)?\b/gi, (match, hStr, mStr) => {
    let h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    let period = '';
    if (h >= 13 && h <= 19) {
      h -= 12;
      period = 'de la tarde';
    } else if (h >= 20 || h === 0) {
      if (h >= 20) h -= 12;
      period = 'de la noche';
    } else if (h >= 1 && h <= 11) {
      period = 'de la mañana';
    } else if (h === 12) {
      period = 'del mediodía';
    }

    const minText = m === 0 ? '' : m === 30 ? ' y media' : m === 15 ? ' y cuarto' : ` y ${m}`;
    const article = h === 1 ? 'la' : 'las';
    return `${article} ${h}${minText} ${period}`.trim();
  });

  // 4. Convertir cifras de dinero grandes a lenguaje hablado rioplatense
  s = s.replace(/\$?\s*5[\.\,]000[\.\,]000(?:\s*pesos)?\b/gi, '5 millones de pesos');
  s = s.replace(/\$?\s*3[\.\,]500[\.\,]000(?:\s*pesos)?\b/gi, '3 millones y medio de pesos');
  s = s.replace(/\$?\s*2[\.\,]900[\.\,]000(?:\s*pesos)?\b/gi, '2 millones 900 mil pesos');
  s = s.replace(/\$?\s*1[\.\,]900[\.\,]000(?:\s*pesos)?\b/gi, 'un millón 900 mil pesos');
  s = s.replace(/\$?\s*1[\.\,]000[\.\,]000(?:\s*pesos)?\b/gi, 'un millón de pesos');
  s = s.replace(/\$?\s*360[\.\,]000(?:\s*pesos)?\b/gi, '360 mil pesos');
  s = s.replace(/\$?\s*500[\.\,]000(?:\s*pesos)?\b/gi, '500 mil pesos');

  // Genérico para cualquier otra cifra tipo $X.XXX.XXX
  s = s.replace(/\$\s*(\d{1,3}(?:\.\d{3})+)/g, (match, num) => {
    return `${num} pesos`;
  });
  s = s.replace(/\$\s*(\d+)/g, '$1 pesos');
  s = s.replace(/\$/g, '');
  s = s.replace(/\bpesos\s+pesos\b/gi, 'pesos');

  // 5. Suavizar mayúsculas completas de nombres (ej: "DIEGO LUGONES" -> "Diego Lugones")
  s = s.replace(/\b([A-ZÁÉÍÓÚÑ]{2,})\b/g, (match) => {
    return match.charAt(0).toUpperCase() + match.slice(1).toLowerCase();
  });

  // 6. Espacios y puntuación
  s = s.replace(/\s+/g, ' ').trim();
  return s;
};

const getFormattedCurrentDate = () => {
  const now = new Date();
  const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
  ];
  const dayOfWeek = days[now.getDay()];
  const dayNum = now.getDate();
  const monthName = months[now.getMonth()];
  const year = now.getFullYear();

  return {
    dayOfWeek,
    dayNum,
    monthName,
    year,
    fullDateStr: `${dayOfWeek} ${dayNum} de ${monthName} de ${year}`,
    naturalText: `Hoy es ${dayOfWeek} ${dayNum} de ${monthName} de ${year}.`,
    spokenText: `Hoy es ${dayOfWeek} ${dayNum} de ${monthName} de ${year}.`
  };
};

const getFormattedCurrentTime = () => {
  const now = new Date();
  const hours = now.getHours();
  const minutes = now.getMinutes();
  
  let period = 'de la mañana';
  if (hours >= 12 && hours < 13) {
    period = 'del mediodía';
  } else if (hours >= 13 && hours < 20) {
    period = 'de la tarde';
  } else if (hours >= 20 || hours < 6) {
    period = 'de la noche';
  }

  const displayHours = hours % 12 === 0 ? 12 : hours % 12;
  let minStr = '';
  if (minutes === 0) minStr = 'en punto';
  else if (minutes === 15) minStr = 'y cuarto';
  else if (minutes === 30) minStr = 'y media';
  else if (minutes === 45) minStr = 'y cuarenta y cinco';
  else minStr = `y ${minutes}`;

  const hourPrefix = (displayHours === 1) ? 'Es la' : 'Son las';
  const timeDigital = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return {
    timeDigital,
    naturalText: `${hourPrefix} ${displayHours} ${minStr} ${period} (${timeDigital} hs).`,
    spokenText: `${hourPrefix} ${displayHours} ${minStr} ${period}.`
  };
};

const calculateCajaBalances = (
  ordersList: Order[],
  cashMovementsList: CashMovement[],
  dolarBlueRate: number
) => {
  let efectivo = 0;
  let banco = 0;
  let dolar = 0;

  // A. Entradas automáticas por cobros de órdenes a clientes
  ordersList.forEach((o) => {
    if (o.paymentHistory && o.paymentHistory.length > 0) {
      o.paymentHistory.forEach((p) => {
        const m = (p.method || '').toLowerCase();
        if (m.includes('dólar') || m.includes('dolar') || m.includes('usd')) {
          dolar += Number(p.amount) || 0;
        } else if (m.includes('transferencia') || m.includes('banco') || m.includes('mercadopago') || m.includes('tarjeta')) {
          banco += Number(p.amount) || 0;
        } else {
          efectivo += Number(p.amount) || 0;
        }
      });
    } else {
      const collected = (Number(o.sale) || 0) - (Number(o.saldo) || 0);
      if (collected > 0) {
        efectivo += collected;
      }
    }
  });

  // B. Movimientos manuales de Caja
  cashMovementsList.forEach((m) => {
    const amt = Number(m.amount) || 0;
    if (m.type === 'ingreso') {
      if (m.account === 'efectivo') efectivo += amt;
      if (m.account === 'banco') banco += amt;
      if (m.account === 'dolar') dolar += amt;
    } else if (m.type === 'egreso') {
      if (m.account === 'efectivo') efectivo -= amt;
      if (m.account === 'banco') banco -= amt;
      if (m.account === 'dolar') dolar -= amt;
    } else if (m.type === 'transferencia' && m.toAccount) {
      if (m.account === 'efectivo') efectivo -= amt;
      if (m.account === 'banco') banco -= amt;
      if (m.account === 'dolar') dolar -= amt;

      if (m.toAccount === 'efectivo') efectivo += amt;
      if (m.toAccount === 'banco') banco += amt;
      if (m.toAccount === 'dolar') dolar += amt;
    }
  });

  const rate = dolarBlueRate || 1350;
  const totalArsEquivalent = efectivo + banco + (dolar * rate);

  return {
    efectivo,
    banco,
    dolar,
    rate,
    totalArsEquivalent
  };
};

const calculateDetailedBalanceMetrics = (
  ordersList: Order[],
  cashMovementsList: CashMovement[],
  financialCommitmentsList: any[],
  configData: any,
  dolarBlueRate: number,
  targetYear: string,
  targetMonth: string // '1' .. '12', or 'all'
) => {
  const filteredOrders = ordersList.filter((o) => {
    if (!o.date) return false;
    const d = new Date(o.date + 'T12:00:00');
    const matchYear = d.getFullYear().toString() === targetYear;
    const matchMonth = targetMonth === 'all' || (d.getMonth() + 1).toString() === targetMonth;
    return matchYear && matchMonth;
  });

  const totals = {
    venta: 0,
    costo: 0,
    ganancia: 0,
    saldoPendiente: 0
  };

  const costsBreakdown: Record<string, number> = {
    telas: 0,
    forreria: 0,
    sastre: 0,
    camisero: 0,
    arreglos: 0,
    pterminado: 0,
    envios: 0,
    avios: 0,
    comision: 0,
    otros: 0
  };

  filteredOrders.forEach((o) => {
    totals.venta += Number(o.sale) || 0;
    totals.costo += Number(o.totalCost) || 0;
    totals.ganancia += Number(o.profit) || 0;
    totals.saldoPendiente += Number(o.saldo) || 0;
    if (o.costs) {
      for (const key in costsBreakdown) {
        costsBreakdown[key] += Number((o.costs as any)[key]) || 0;
      }
    }
  });

  // Gastos Fijos
  const alquilerUsd = Number(configData?.gasto_alquiler_usd) || 0;
  const expensas = Number(configData?.gasto_expensas) || 0;
  const internet = Number(configData?.gasto_internet) || 0;
  const servicios = Number(configData?.gasto_servicios) || 0;
  const redes = Number(configData?.gasto_redes) || 0;
  const publicidad = Number(configData?.gasto_publicidad) || 0;

  const alquilerPesos = alquilerUsd * (dolarBlueRate || 1350);
  const gastosFijosPesos = expensas + internet + servicios + redes + publicidad;
  const totalGastosFijosPeriodo = alquilerPesos + gastosFijosPesos;

  // Compromisos financieros del periodo
  let periodCommitmentsObligations = 0;
  if (Array.isArray(financialCommitmentsList)) {
    financialCommitmentsList.forEach((c) => {
      c.installments?.forEach((inst: any) => {
        if (inst.dueDate) {
          const d = new Date(inst.dueDate + 'T12:00:00');
          const matchYear = d.getFullYear().toString() === targetYear;
          const matchMonth = targetMonth === 'all' || (d.getMonth() + 1).toString() === targetMonth;
          if (matchYear && matchMonth && inst.status === 'PENDIENTE') {
            periodCommitmentsObligations += Number(inst.amount) || 0;
          }
        }
      });
    });
  }

  // Costo talleres y confección
  const costoManoDeObraTalleres = costsBreakdown.sastre + costsBreakdown.camisero + costsBreakdown.arreglos;
  const costoTelasYForreria = costsBreakdown.telas + costsBreakdown.forreria;
  const costoTalleresYConfeccion = costoManoDeObraTalleres + costoTelasYForreria;

  // Total a pagar mensual completo
  const totalAPagarMesCompleto = costoTalleresYConfeccion + totalGastosFijosPeriodo + periodCommitmentsObligations + costsBreakdown.envios + costsBreakdown.avios + costsBreakdown.comision + costsBreakdown.otros;

  // Dinero real ingresado en el período
  let totalDineroRealRecaudadoEnPeriodo = 0;
  ordersList.forEach((o) => {
    if (o.paymentHistory && o.paymentHistory.length > 0) {
      o.paymentHistory.forEach((p) => {
        if (p.date) {
          const d = new Date(p.date + 'T12:00:00');
          const matchYear = d.getFullYear().toString() === targetYear;
          const matchMonth = targetMonth === 'all' || (d.getMonth() + 1).toString() === targetMonth;
          if (matchYear && matchMonth) {
            totalDineroRealRecaudadoEnPeriodo += Number(p.amount) || 0;
          }
        }
      });
    } else if (o.date) {
      const d = new Date(o.date + 'T12:00:00');
      const matchYear = d.getFullYear().toString() === targetYear;
      const matchMonth = targetMonth === 'all' || (d.getMonth() + 1).toString() === targetMonth;
      if (matchYear && matchMonth) {
        const paidAmount = (Number(o.sale) || 0) - (Number(o.saldo) || 0);
        if (paidAmount > 0) {
          totalDineroRealRecaudadoEnPeriodo += paidAmount;
        }
      }
    }
  });

  const gananciaNetaReal = totals.venta - totalAPagarMesCompleto;

  return {
    ventaBrutaTotal: totals.venta,
    pendienteACobrar: totals.saldoPendiente,
    dineroRealIngresado: totalDineroRealRecaudadoEnPeriodo,
    gananciaNetaReal,
    totalAPagarMesCompleto,
    cantidadOrdenes: filteredOrders.length
  };
};

interface IndexedGarment {
  orderId: string | number;
  orderDate: string;
  orderDueDate?: string;
  orderStatus: string;
  sale: number;
  saldo: number;
  description: string;
  tela: string;
  proveedorTela: string;
  forreria: string;
  proveedorForreria: string;
  status: string;
  tallerista?: string;
}

const normalizeText = (str: string) =>
  (str || '')
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Lista exhaustiva de palabras clave femeninas en sintetizadores móviles (iOS Safari, Android Google TTS, Samsung)
const FEMALE_VOICE_KEYWORDS = [
  'helena', 'sabina', 'laura', 'elvira', 'lucia', 'lucía', 'mia', 'marta',
  'victoria', 'rosa', 'sofia', 'sofía', 'paulina', 'monica', 'mónica',
  'female', 'mujer', 'zira', 'hilda', 'paloma', 'ximena', 'ana', 'carmen',
  'conchita', 'esperanza', 'soledad', 'francisca', 'angelica', 'angela',
  'lupe', 'luciana', 'ines', 'inés', 'leonor', 'marina', 'samantha', 'karen',
  'x-ana', 'x-sfa', 'x-sfd', 'fem', 'siri voice 1', 'siri voice 2'
];

export const isFemaleVoice = (v: SpeechSynthesisVoice): boolean => {
  const n = (v.name || '').toLowerCase();
  const uri = (v.voiceURI || '').toLowerCase();
  if (FEMALE_VOICE_KEYWORDS.some(kw => n.includes(kw) || uri.includes(kw))) {
    return true;
  }
  // En Android Google TTS, "Google español" estándar sin sufijo de variante masculina es femenina por defecto
  if (n === 'google español' || n === 'español (españa)' || n === 'español' || n === 'spanish') {
    return true;
  }
  return false;
};

const MALE_VOICE_KEYWORDS = [
  'male', 'hombre', 'masculino', 'jorge', 'diego', 'pablo', 'google español',
  'alvaro', 'álvaro', 'juan', 'carlos', 'raul', 'raúl', 'gonzalo', 'enrique',
  'alonso', 'manuel', 'mateo', 'javier', 'andres', 'andrés', 'miguel', 'antonio', 'pedro',
  'x-eed', 'x-sfb', 'x-eef', 'var1', 'var2', 'onyx', 'echo'
];

export const isExplicitlyMaleVoice = (v: SpeechSynthesisVoice): boolean => {
  const n = (v.name || '').toLowerCase();
  const uri = (v.voiceURI || '').toLowerCase();
  return MALE_VOICE_KEYWORDS.some(kw => n.includes(kw) || uri.includes(kw));
};

// Selección estricta de voz masculina formal en español con soporte móvil asíncrono
export const selectJarvisVoice = (synth?: SpeechSynthesis | null): SpeechSynthesisVoice | null => {
  if (typeof window === 'undefined') return null;
  const s = synth || (typeof window !== 'undefined' ? window.speechSynthesis : null);
  if (!s) return null;
  const voices = s.getVoices();
  if (!voices || voices.length === 0) return null;

  // Filtrar voces en español ('es', 'es-ES', 'es-AR', 'es-MX', etc.)
  const spanishVoices = voices.filter(v => {
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    const name = (v.name || '').toLowerCase();
    return lang.startsWith('es') || name.includes('spanish') || name.includes('español');
  });

  if (spanishVoices.length === 0) return voices[0] || null;

  // 1. Prioridad Máxima: Álvaro Neural (es-ES-AlvaroNeural / Microsoft Álvaro Online Natural)
  const alvaroVoice = spanishVoices.find(v => {
    const name = (v.name || '').toLowerCase();
    return name.includes('alvaro') || name.includes('álvaro');
  });
  if (alvaroVoice) return alvaroVoice;

  // 2. Voces explícitamente masculinas en español ('Male', 'Hombre', 'Jorge', 'Diego', 'Pablo', 'Google español', etc.)
  const explicitMales = spanishVoices.filter(v => isExplicitlyMaleVoice(v) && !isFemaleVoice(v));
  if (explicitMales.length > 0) {
    const esEsMale = explicitMales.find(v => (v.lang || '').toLowerCase().replace('_', '-') === 'es-es');
    return esEsMale || explicitMales[0];
  }

  // 3. Voces en español que NO sean detectadas como femeninas
  const nonFemales = spanishVoices.filter(v => !isFemaleVoice(v));
  if (nonFemales.length > 0) {
    const esEs = nonFemales.find(v => (v.lang || '').toLowerCase().replace('_', '-') === 'es-es');
    return esEs || nonFemales[0];
  }

  // 4. Si el teléfono no tiene voces masculinas instaladas, se devuelve la voz en español disponible para compensar con pitch grave en speak()
  return spanishVoices[0];
};

const formatDateDDMMAAAA = (dateStr?: string): string => {
  if (!dateStr) return 'Sin Fecha';
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return dateStr;
};

const extractIndexedGarments = (order: Order): IndexedGarment[] => {
  const garments: IndexedGarment[] = [];
  const oDate = order.date || '';
  const oDue = order.deliveryDate || '';
  const oStatus = (order.status || 'PENDIENTE').toUpperCase();
  const oSale = Number(order.sale) || 0;
  const oSaldo = Number(order.saldo) || 0;

  if (Array.isArray(order.products) && order.products.length > 0) {
    order.products.forEach((p) => {
      const desc = (p.description || 'Prenda a Medida').trim();
      const telaName = p.catalogoTela || p.color || 'Sin Especificar';
      const provTela = p.proveedorTela || (p.catalogoTela ? 'Tejeduría' : 'Sin Especificar');
      const forreriaName = p.colorForreria || p.codigoForreria || 'Sin Especificar';
      const provForreria = p.proveedorForreria || (forreriaName !== 'Sin Especificar' ? 'Capetown' : 'Sin Especificar');
      const prodStatus = (p.status || oStatus).toUpperCase();
      const tallerista = p.camiseroSelected || p.modista || 'Taller';

      garments.push({
        orderId: order.firestoreId || order.id || '',
        orderDate: oDate,
        orderDueDate: oDue,
        orderStatus: oStatus,
        sale: oSale,
        saldo: oSaldo,
        description: desc,
        tela: telaName,
        proveedorTela: provTela,
        forreria: forreriaName,
        proveedorForreria: provForreria,
        status: prodStatus,
        tallerista
      });
    });
  }

  if (Array.isArray(order.rtwItems) && order.rtwItems.length > 0) {
    order.rtwItems.forEach((r) => {
      garments.push({
        orderId: order.firestoreId || order.id || '',
        orderDate: oDate,
        orderDueDate: oDue,
        orderStatus: oStatus,
        sale: oSale,
        saldo: oSaldo,
        description: r.desc || (r as any).name || 'Artículo RTW',
        tela: 'RTW Terminado',
        proveedorTela: 'Stock',
        forreria: 'Sin Especificar',
        proveedorForreria: 'Sin Especificar',
        status: 'LISTO / ENTREGADO'
      });
    });
  }

  if (garments.length === 0) {
    garments.push({
      orderId: order.firestoreId || order.id || '',
      orderDate: oDate,
      orderDueDate: oDue,
      orderStatus: oStatus,
      sale: oSale,
      saldo: oSaldo,
      description: (order as any).garmentType || 'Prenda a Medida',
      tela: (order as any).fabric || 'Sin Especificar',
      proveedorTela: (order as any).supplier || 'Sin Especificar',
      forreria: 'Sin Especificar',
      proveedorForreria: 'Sin Especificar',
      status: oStatus
    });
  }

  return garments;
};

export function parseLearnedRule(rawRuleText: any): { trigger: string; response: string; actionTab?: TabType } {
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

    let actionTab: TabType | undefined;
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

export function findMatchingLearnedRule(query: string, rules?: Array<any>): { trigger: string; response: string; actionTab?: TabType; ruleText: string } | null {
  const normQ = (query || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!normQ || !Array.isArray(rules) || rules.length === 0) return null;

  for (const item of rules) {
    let trigger = '';
    let response = '';
    let actionTab: TabType | undefined = undefined;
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

const parseDateString = (input: string): string | null => {
  const lower = input.toLowerCase().trim();
  const now = new Date();
  
  if (lower.includes('hoy')) {
    return formatLocalDate(now);
  }
  if (lower.includes('pasado mañana') || lower.includes('pasado manana')) {
    const d = new Date(now);
    d.setDate(d.getDate() + 2);
    return formatLocalDate(d);
  }
  if (lower.includes('mañana') || lower.includes('manana')) {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    return formatLocalDate(d);
  }

  // Días de la semana
  const dayNames = [
    { name: 'domingo', dayIndex: 0 },
    { name: 'lunes', dayIndex: 1 },
    { name: 'martes', dayIndex: 2 },
    { name: 'miercoles', dayIndex: 3 },
    { name: 'miércoles', dayIndex: 3 },
    { name: 'jueves', dayIndex: 4 },
    { name: 'viernes', dayIndex: 5 },
    { name: 'sabado', dayIndex: 6 },
    { name: 'sábado', dayIndex: 6 }
  ];

  for (const item of dayNames) {
    if (lower.includes(item.name)) {
      const currentDay = now.getDay();
      let diff = item.dayIndex - currentDay;
      if (diff <= 0) diff += 7; // Próximo día de la semana
      const d = new Date(now);
      d.setDate(d.getDate() + diff);
      return formatLocalDate(d);
    }
  }

  // Meses en español
  const monthMap: Record<string, number> = {
    enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
    julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
    ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12
  };

  // Coincidencias tipo "12 de septiembre" o "el 15 de octubre de 2026"
  const monthMatch = lower.match(/(\d{1,2})\s+(?:de\s+)?([a-záéíóúñ]+)(?:\s+(?:de|del)?\s*(\d{4}))?/i);
  if (monthMatch) {
    const day = parseInt(monthMatch[1], 10);
    const monthStr = monthMatch[2].toLowerCase();
    const year = monthMatch[3] ? parseInt(monthMatch[3], 10) : now.getFullYear();
    if (monthMap[monthStr] && day >= 1 && day <= 31) {
      const m = String(monthMap[monthStr]).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      return `${year}-${m}-${d}`;
    }
  }

  // Coincidencias tipo "DD/MM" o "DD/MM/YYYY" o "DD-MM-YYYY"
  const slashMatch = lower.match(/(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/);
  if (slashMatch) {
    const day = parseInt(slashMatch[1], 10);
    const month = parseInt(slashMatch[2], 10);
    let year = slashMatch[3] ? parseInt(slashMatch[3], 10) : now.getFullYear();
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Formato directo ISO YYYY-MM-DD
  const isoMatch = lower.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return isoMatch[0];

  // Si sólo dijo un número (ej. "el 12" o "15") dentro del mes actual
  const singleNumMatch = lower.match(/(?:el\s+)?(\d{1,2})(?:\s*|$)/);
  if (singleNumMatch) {
    const day = parseInt(singleNumMatch[1], 10);
    if (day >= 1 && day <= 31) {
      const currentYear = now.getFullYear();
      const currentMonth = String(now.getMonth() + 1).padStart(2, '0');
      return `${currentYear}-${currentMonth}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
};

const parseTimeString = (input: string, isAskingTimeDirectly: boolean = false): string | null => {
  const lower = input.toLowerCase().trim();
  
  // 1. "16:30" o "16:00"
  const colonMatch = lower.match(/(\d{1,2}):(\d{2})/);
  if (colonMatch) {
    const hour = parseInt(colonMatch[1], 10);
    const min = parseInt(colonMatch[2], 10);
    if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
      return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
  }

  // 2. "a las 16", "a las 4", "a la 1", "a las 17:30"
  const timeExplicitMatch = lower.match(/(?:a\s+las?|a\s+la)\s+(\d{1,2})(?:\s*:\s*(\d{2}))?(?:\s*(?:hs|horas|pm|am|de\s+la\s+tarde|de\s+la\s+manana|de\s+la\s+mañana|de\s+la\s+noche))?/i);
  if (timeExplicitMatch) {
    let hour = parseInt(timeExplicitMatch[1], 10);
    const min = timeExplicitMatch[2] ? parseInt(timeExplicitMatch[2], 10) : 0;
    const isPM = lower.includes('tarde') || lower.includes('noche') || lower.includes('pm');
    if (isPM && hour < 12) hour += 12;
    if (hour >= 0 && hour <= 23) {
      return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
  }

  // 3. "16hs", "16 hs", "4pm", "10am", "17 horas"
  const hsMatch = lower.match(/(\d{1,2})\s*(?:hs|horas|pm|am)\b/i);
  if (hsMatch) {
    let hour = parseInt(hsMatch[1], 10);
    const isPM = lower.includes('tarde') || lower.includes('noche') || lower.includes('pm');
    if (isPM && hour < 12) hour += 12;
    if (hour >= 0 && hour <= 23) {
      return `${String(hour).padStart(2, '0')}:00`;
    }
  }

  // 4. Si estábamos esperando específicamente la respuesta a "¿A qué hora?", un número aislado (ej: "16", "4", "18") es válido
  if (isAskingTimeDirectly) {
    const directNumMatch = lower.match(/^(\d{1,2})(?:\s*:\s*(\d{2}))?$/);
    if (directNumMatch) {
      let hour = parseInt(directNumMatch[1], 10);
      const min = directNumMatch[2] ? parseInt(directNumMatch[2], 10) : 0;
      if (hour >= 1 && hour <= 7) hour += 12; // 4 -> 16:00
      if (hour >= 0 && hour <= 23) {
        return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      }
    }
  }

  return null;
};

const isAppointmentIntent = (text: string): boolean => {
  const t = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  // Evitar falsos positivos con consultas de calendario
  if (
    t.includes('proxima') || 
    t.includes('proximas') || 
    t.includes('que cita') || 
    t.includes('citas tengo') || 
    t.includes('citas hoy') || 
    t.includes('citas manana') ||
    t.includes('ver citas') || 
    t.includes('mostrar citas') || 
    t.includes('consultar citas') ||
    t.includes('que tengo hoy') || 
    t.includes('que tengo manana') ||
    t.includes('que tengo') ||
    t.includes('hay citas') || 
    t.includes('tengo citas') || 
    t.includes('ver agenda') || 
    t.includes('mostrar agenda') || 
    t.includes('abrir agenda') ||
    t.includes('consultar agenda') ||
    t.includes('agenda de') ||
    t === 'agenda' ||
    t === 'calendario' ||
    t.includes('calendario') ||
    t.includes('cuantas citas') ||
    t.includes('cuales citas') ||
    t.includes('quien tiene cita') ||
    t.includes('quienes tienen cita')
  ) {
    return false;
  }
  return (
    /\bagend/i.test(t) || // agendar, agenda, agendame, agendas, agendalo, me agendas, etc.
    /\b(nueva|cargar|crear|pedir|sacar|reservar|dar|poner|anotar|registrar|guardar)\s+(cita|turno|reunion|reunión)\b/i.test(t) ||
    /\b(cita|turno|reunion|reunión)\s+(para|con|de)\b/i.test(t) ||
    /\b(cita\s+nueva|turno\s+nuevo)\b/i.test(t) ||
    /\bagenda\s+cita\b/i.test(t) ||
    /\b(me\s+)?agendas?\b/i.test(t) ||
    /^(agendame|agendar|agendate|agenda\s*me|agendalo)$/i.test(t)
  );
};

const extractEntitiesFromText = (
  text: string,
  knownClients: string[],
  isAskingTimeDirectly: boolean = false
): {
  clientName?: string;
  date?: string;
  time?: string;
  interest?: string;
} => {
  const lower = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  let clientName: string | undefined;
  let date: string | undefined;
  let time: string | undefined;
  let interest: string | undefined;

  // 1. Fecha
  const parsedDate = parseDateString(text);
  if (parsedDate) date = parsedDate;

  // 2. Hora (con protección contra falsos positivos de fechas)
  const parsedTime = parseTimeString(text, isAskingTimeDirectly);
  if (parsedTime) time = parsedTime;

  // 3. Cliente: buscar coincidencias con base de clientes conocidos
  for (const known of knownClients) {
    const normKnown = known.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (normKnown.length >= 3 && lower.includes(normKnown)) {
      clientName = known.toUpperCase();
      break;
    }
  }

  // Si no se encontró en conocidos, buscar por expresiones naturales con extracción limpia
  if (!clientName) {
    const nameMatch = text.match(/\b(?:a\s+nombre\s+de|con|cliente|se\s+llama|pon[eé](?:lo|la)?\s+a|para\s+(?!(?:el|la|los|las|hoy|ayer|mañana|manana|lunes|martes|miercoles|miércoles|jueves|viernes|sabado|sábado|domingo|\d)))\s+([A-Za-zÁÉÍÓÚáéíóúñÑ\s]+?)(?:\s+(?:el|mañana|hoy|a las|por|para el|\d{1,2}|de\s+[a-z]+)|$)/i);
    if (nameMatch && nameMatch[1]) {
      const candidate = cleanSpokenClientName(nameMatch[1], knownClients);
      if (isValidClientName(candidate)) {
        clientName = candidate.toUpperCase();
      }
    }
  }

  // 4. Motivo / Prenda de interés (NUNCA auto-completar palabras genéricas ni nombres como PRUEBA)
  const interestMatch = text.match(/(?:por\s+motivo|motivo|interes|interés|viene\s+por|para\s+hacerse|consulta\s+por)\s+([A-Za-zÁÉÍÓÚáéíóúñÑ0-9\s]+?)(?:\s+(?:el|a las|\d{1,2})|$)/i);
  if (interestMatch && interestMatch[1]) {
    const candidateInterest = interestMatch[1].trim();
    if (candidateInterest.length >= 3 && !/^(hoy|mañana|el|la|las|los|un|una)$/i.test(candidateInterest)) {
      interest = candidateInterest;
    }
  } else if (!isAskingTimeDirectly) {
    // Buscar prendas explícitas SOLO en la frase inicial
    if (lower.includes('ambo')) interest = 'Ambo 2 Piezas a Medida';
    else if (lower.includes('smoking')) interest = 'Smoking';
    else if (lower.includes('traje')) interest = 'Traje a Medida';
    else if (lower.includes('saco') || lower.includes('blazer')) interest = 'Saco / Blazer';
    else if (lower.includes('pantalon') || lower.includes('pantalón')) interest = 'Pantalón a Medida';
    else if (lower.includes('camisa')) interest = 'Camisa a Medida';
    else if (lower.includes('sobretodo')) interest = 'Sobretodo';
  }

  return { clientName, date, time, interest };
};

export const parseSpokenAmount = (text: string): number => {
  if (!text) return 0;
  let s = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

  // Quitar muletillas y frases que acompañan el precio ("cobrale", "cincuenta mil pesos", "por", "total")
  s = s.replace(/\b(cobrale|cobrar|cobro|precio|total|de|por|venta|pesos|ars|en|efectivo|transferencia|tarjeta|sen[a|ñ]a|adelanto|un|una|le|les|a)\b/gi, ' ').trim();

  const wordsToNum: Record<string, number> = {
    'cero': 0, 'uno': 1, 'un': 1, 'dos': 2, 'tres': 3, 'cuatro': 4, 'cinco': 5,
    'seis': 6, 'siete': 7, 'ocho': 8, 'nueve': 9, 'diez': 10, 'once': 11, 'doce': 12,
    'trece': 13, 'catorce': 14, 'quince': 15, 'dieciseis': 16, 'diecisiete': 17, 'dieciocho': 18, 'diecinueve': 19,
    'veinte': 20, 'veintiuno': 21, 'veintidos': 22, 'veintitres': 23, 'veinticuatro': 24, 'veinticinco': 25,
    'veintiseis': 26, 'veintisiete': 27, 'veintiocho': 28, 'veintinueve': 29,
    'treinta': 30, 'cuarenta': 40, 'cincuenta': 50, 'sesenta': 60, 'setenta': 70, 'ochenta': 80, 'noventa': 90,
    'cien': 100, 'ciento': 100, 'doscientos': 200, 'trescientos': 300, 'cuatrocientos': 400, 'quinientos': 500,
    'seiscientos': 600, 'setecientos': 700, 'ochocientos': 800, 'novecientos': 900
  };

  // 1. Detección de millones (ej: "3 millones", "tres millones", "1 millon y medio")
  if (s.includes('millon') || s.includes('millones')) {
    const parts = s.split(/millon(?:es)?/);
    const beforePart = parts[0].trim();
    let mult = 1;
    const digitMatch = beforePart.match(/(\d+(?:[\.,]\d+)?)/);
    if (digitMatch) {
      mult = parseFloat(digitMatch[1].replace(',', '.'));
    } else {
      const tokens = beforePart.split(/\s+/);
      let sum = 0;
      tokens.forEach(tok => {
        if (wordsToNum[tok] !== undefined) sum += wordsToNum[tok];
      });
      if (sum > 0) mult = sum;
    }
    if (parts[1] && (parts[1].includes('medio') || parts[1].includes('quinientos'))) {
      mult += 0.5;
    }
    return Math.round(mult * 1000000);
  }

  // 2. Detección de miles (ej: "cincuenta mil", "50 mil", "50k", "quinientos mil")
  if (s.includes('mil') || s.endsWith('k')) {
    const beforePart = s.replace(/k$/, '').split('mil')[0].trim();
    let mult = 0;
    const digitMatch = beforePart.match(/(\d+(?:[\.,]\d+)?)/);
    if (digitMatch) {
      mult = parseFloat(digitMatch[1].replace(',', '.'));
    } else {
      const tokens = beforePart.split(/\s+/);
      let sum = 0;
      tokens.forEach(tok => {
        if (wordsToNum[tok] !== undefined) sum += wordsToNum[tok];
      });
      mult = sum;
    }
    if (mult > 0) {
      return Math.round(mult * 1000);
    }
  }

  // 3. Dígitos explícitos directos (ej: "$50.000", "50000", "35000")
  const digitMatch = s.match(/\d[\d\.\,]*/);
  if (digitMatch) {
    const rawClean = digitMatch[0].replace(/\./g, '').replace(',', '.');
    const val = parseFloat(rawClean);
    if (!isNaN(val) && val > 0) return Math.round(val);
  }

  // 4. Palabras numéricas directas (ej: "quinientos")
  const tokens = s.split(/\s+/);
  let total = 0;
  tokens.forEach(tok => {
    if (wordsToNum[tok] !== undefined) total += wordsToNum[tok];
  });
  return total;
};

const extractSaleEntitiesFromText = (
  text: string,
  knownClients: string[] = []
): Partial<SaleWizardState> => {
  const norm = normalizeText(text);
  const result: Partial<SaleWizardState> = {};

  // 1. Cliente
  for (const c of knownClients) {
    const cNorm = normalizeText(c);
    if (cNorm.length >= 3 && norm.includes(cNorm)) {
      result.clientName = c.toUpperCase();
      break;
    }
  }

  if (!result.clientName) {
    const clientMatch = text.match(/\b(?:a\s+nombre\s+de|con|cliente|se\s+llama|nombre|pon[eé](?:lo|la)?\s+a|para\s+(?!(?:el|la|los|las|hoy|ayer|mañana|manana|lunes|martes|miercoles|miércoles|jueves|viernes|sabado|sábado|domingo|\d)))\s+([A-Za-zÁÉÍÓÚáéíóúñÑ\s]+?)(?:\s+(?:hoy|ayer|mañana|el|\d{1,2}|por|\$|un|una|seña|seña de|pago|pagó|en efectivo|transferencia)|$)/i);
    if (clientMatch && clientMatch[1]) {
      const cand = cleanSpokenClientName(clientMatch[1], knownClients);
      if (isValidClientName(cand)) {
        result.clientName = cand.toUpperCase();
      }
    }
  }

  // 2. Fecha
  if (/\bhoy\b/i.test(text) || /\bfecha\s+de\s+hoy\b/i.test(text)) {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    result.date = `${yyyy}-${mm}-${dd}`;
    result.displayDate = `${today.getDate()} de ${MONTH_NAMES[today.getMonth()]} de ${yyyy}`;
  } else if (/\bayer\b/i.test(text)) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yyyy = yesterday.getFullYear();
    const mm = String(yesterday.getMonth() + 1).padStart(2, '0');
    const dd = String(yesterday.getDate()).padStart(2, '0');
    result.date = `${yyyy}-${mm}-${dd}`;
    result.displayDate = `${yesterday.getDate()} de ${MONTH_NAMES[yesterday.getMonth()]} de ${yyyy}`;
  } else {
    const parsedDate = parseDateString(text);
    if (parsedDate) {
      result.date = parsedDate;
      result.displayDate = formatNaturalDate(parsedDate);
    }
  }

  // 3. Producto / Ítem
  const productMatch = text.match(/\b(un|una|el|la)?\s*(saco|traje(?:\s+a\s+medida)?|ambo|pantal[oó]n|pantalon|chaleco|camisa|sobretodo|frac|smoking|esmoquin|cintur[oó]n|cinturon|corbata|tiradores|arreglo[a-z\s]*|confecci[oó]n[a-z\s]*|reparaci[oó]n[a-z\s]*|tapado|piloto)\b/i);
  if (productMatch) {
    const rawProd = productMatch[0].replace(/\b(un|una|el|la)\s+/i, '').trim();
    result.product = rawProd.charAt(0).toUpperCase() + rawProd.slice(1);
  }

  // 4. Seña y Precio Total
  const senaMatch = text.match(/(?:seña\s*(?:de)?|dej[oó]\s*(?:de\s*seña)?|entreg[oó]|adelant[oó])\s*\$?\s*([\d\.\,]+(?:\s*mil|\s*k|\s*millones)?)/i);
  if (senaMatch && senaMatch[1]) {
    const parsedSena = parseSpokenAmount(senaMatch[1]);
    if (parsedSena > 0) {
      result.sena = parsedSena;
      result.hasSena = true;
    }
  } else if (/\b(sin\s+se[ñn]a|no\s+dej[oó]\s+se[ñn]a|no\s+pag[oó]\s+se[ñn]a|no\s+hay\s+se[ñn]a|se[ñn]a\s+cero|cero\s+de\s+se[ñn]a|no\s+aplica)\b/i.test(text)) {
    result.sena = 0;
    result.hasSena = false;
  } else if (/\b(pag[oó]\s+todo|pag[oó]\s+el\s+total|abono\s+todo|abon[oó]\s+todo|100%|total\s+pagado)\b/i.test(text)) {
    result.hasSena = true;
  }

  const totalMatch = text.match(/(?:por|total(?:\s+de)?|precio(?:\s+de)?|venta(?:\s+de)?)\s*\$?\s*([\d\.\,]+(?:\s*mil|\s*k|\s*millones)?)/i);
  if (totalMatch && totalMatch[1]) {
    const parsedTotal = parseSpokenAmount(totalMatch[1]);
    if (parsedTotal > 0 && parsedTotal !== result.sena) {
      result.totalPrice = parsedTotal;
    }
  }

  if (!result.totalPrice) {
    const nums = text.match(/\$?\s*(\d[\d\.\,]*\d|\d+)\s*(mil|k|millones)?/gi);
    if (nums) {
      for (const n of nums) {
        const val = parseSpokenAmount(n);
        if (val >= 10000 && val !== result.sena) {
          result.totalPrice = val;
          break;
        }
      }
    }
  }

  if (result.hasSena && result.sena === undefined && result.totalPrice) {
    if (/\b(pag[oó]\s+todo|pag[oó]\s+el\s+total|abono\s+todo|abon[oó]\s+todo|100%)\b/i.test(text)) {
      result.sena = result.totalPrice;
    }
  }

  // 5. Método de Pago
  if (/\b(transferencia|transfer|mp|mercado\s*pago|cuenta\s*bancaria|banco)\b/i.test(text)) {
    result.paymentMethod = 'Transferencia';
  } else if (/\b(efectivo|cash|pesos\s+en\s+mano)\b/i.test(text)) {
    result.paymentMethod = 'Efectivo';
  } else if (/\b(tarjeta|d[eé]bito|cr[eé]dito)\b/i.test(text)) {
    result.paymentMethod = 'Tarjeta';
  } else if (/\b(d[oó]lar(?:es)?|usd|billete\s+verde)\b/i.test(text)) {
    result.paymentMethod = 'Dólares (USD)';
  }

  return result;
};

export const JarvisFloatingAssistant: React.FC = () => {
  const { 
    orders, 
    stockItems, 
    activeTab, 
    setActiveTab, 
    saveOrderData, 
    saveCashMovementData,
    saveProspectAppointmentData,
    prospectAppointments,
    financialCommitments,
    cashMovements,
    dolarBlueVenta,
    currentUser,
    config,
    balanceFilterMonth,
    setBalanceFilterMonth,
    balanceFilterYear,
    setBalanceFilterYear
  } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isContinuousMode, setIsContinuousMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('jarvis_continuous_mode');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });
  const [silenceProgress, setSilenceProgress] = useState<number>(0);
  const [transcript, setTranscript] = useState('');
  const [inputText, setInputText] = useState('');

  // Estado de Gemini Live (Voz bidireccional en tiempo real)
  const [isLiveMode, setIsLiveMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('jarvis_live_mode');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('disconnected');
  const [liveStatusLabel, setLiveStatusLabel] = useState<string>('Desconectado');
  const [liveAudioLevel, setLiveAudioLevel] = useState<number>(0);
  const liveClientRef = useRef<GeminiLiveClient | null>(null);

  const [learnedExamples, setLearnedExamples] = useState<Array<{ id: string; rule: string; createdAt: string }>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('jarvis_learned_examples');
        if (saved) return JSON.parse(saved);
      } catch (e) {
        console.warn('Error reading jarvis_learned_examples', e);
      }
    }
    return [];
  });

  // Estado del Modal de Gestión de Memoria
  const [isMemoryModalOpen, setIsMemoryModalOpen] = useState(false);
  const [newRuleInput, setNewRuleInput] = useState('');
  const [memorySearchQuery, setMemorySearchQuery] = useState('');

  // Estado de edición interactiva de reglas en memoria
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editTrigger, setEditTrigger] = useState<string>('');
  const [editResponse, setEditResponse] = useState<string>('');

  // Estado de desambiguación contextual proactiva (ej: "¿Para cuál de las prendas necesitás saber la tela o forrería?")
  const [pendingClarification, setPendingClarification] = useState<{
    type: 'fabric_choice';
    clientName: string;
    garments: IndexedGarment[];
  } | null>(null);
  const pendingClarificationRef = useRef<{
    type: 'fabric_choice';
    clientName: string;
    garments: IndexedGarment[];
  } | null>(null);
  useEffect(() => {
    pendingClarificationRef.current = pendingClarification;
  }, [pendingClarification]);

  // Sincronizar memoria en tiempo real con Cloud Firestore (persistencia permanente entre sesiones y dispositivos)
  useEffect(() => {
    const unsubscribe = subscribeJarvisRules((firestoreRules) => {
      if (Array.isArray(firestoreRules) && firestoreRules.length > 0) {
        setLearnedExamples(firestoreRules as any);
        if (typeof window !== 'undefined') {
          localStorage.setItem('jarvis_learned_examples', JSON.stringify(firestoreRules));
          localStorage.setItem('jarvis_rules_migrated_to_firestore', 'true');
        }
      } else {
        // Si Firestore aún no tiene reglas pero hay en localStorage (primera vez), migrarlas a Firestore
        try {
          const hasMigrated = typeof window !== 'undefined' ? localStorage.getItem('jarvis_rules_migrated_to_firestore') : null;
          if (!hasMigrated) {
            if (typeof window !== 'undefined') {
              localStorage.setItem('jarvis_rules_migrated_to_firestore', 'true');
            }
            const local = typeof window !== 'undefined' ? localStorage.getItem('jarvis_learned_examples') : null;
            if (local) {
              const parsed = JSON.parse(local);
              if (Array.isArray(parsed) && parsed.length > 0) {
                parsed.forEach((r: any) => {
                  const p = parseLearnedRule(r);
                  saveJarvisRule({
                    id: r.id,
                    trigger: p.trigger,
                    response: p.response,
                    actionTab: p.actionTab,
                    rule: r.rule || `Cuando te diga "${p.trigger}" responde "${p.response}"`,
                    createdAt: r.createdAt || new Date().toISOString()
                  });
                });
                return;
              }
            }
          } else {
            // Ya migrado y Firestore está vacío: sincronizar estado local
            setLearnedExamples([]);
            if (typeof window !== 'undefined') {
              localStorage.setItem('jarvis_learned_examples', JSON.stringify([]));
            }
          }
        } catch (e) {}
      }
    });

    // Respaldar también desde backend / corrections.json
    fetch('/api/jarvis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'GET_LEARNED_RULES' })
    })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data.rules) && data.rules.length > 0) {
          data.rules.forEach((r: any) => {
            const p = parseLearnedRule(r);
            saveJarvisRule({
              id: r.id,
              trigger: p.trigger,
              response: p.response,
              actionTab: p.actionTab,
              rule: r.rule || `Cuando te diga "${p.trigger}" responde "${p.response}"`,
              createdAt: r.createdAt || new Date().toISOString()
            });
          });
        }
      })
      .catch(() => {});

    return () => {
      unsubscribe();
    };
  }, []);

  const handleDeleteRule = async (ruleId: string, ruleText?: string) => {
    const updated = learnedExamples.filter(r => r.id !== ruleId && (ruleText ? r.rule !== ruleText : true));
    setLearnedExamples(updated);
    if (typeof window !== 'undefined') {
      localStorage.setItem('jarvis_learned_examples', JSON.stringify(updated));
    }
    try {
      await deleteJarvisRule(ruleId);
    } catch (e) {
      console.warn('Error deleting rule from Firestore:', e);
    }
    try {
      await fetch('/api/jarvis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'DELETE_LEARNED_RULE', ruleId, ruleText })
      });
    } catch (e) {}
  };

  const handleClearAllRules = async () => {
    if (!window.confirm('¿Estás seguro de que deseas vaciar toda la memoria y reglas aprendidas de Jarvis?')) return;
    const current = [...learnedExamples];
    setLearnedExamples([]);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('jarvis_learned_examples');
    }
    try {
      await clearAllJarvisRules(current as any);
    } catch (e) {
      console.warn('Error clearing rules in Firestore:', e);
    }
    try {
      await fetch('/api/jarvis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CLEAR_LEARNED_RULES' })
      });
    } catch (e) {}
  };

  const handleAddManualRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleInput.trim()) return;
    const cleanRule = newRuleInput.trim();
    const parsed = parseLearnedRule(cleanRule);
    const newEntry = {
      id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      trigger: parsed.trigger,
      response: parsed.response,
      actionTab: parsed.actionTab,
      rule: `Cuando te diga "${parsed.trigger}" responde "${parsed.response}"`,
      createdAt: new Date().toISOString()
    };
    const updated = [newEntry, ...learnedExamples];
    setLearnedExamples(updated);
    setNewRuleInput('');
    if (typeof window !== 'undefined') {
      localStorage.setItem('jarvis_learned_examples', JSON.stringify(updated));
    }
    try {
      await saveJarvisRule(newEntry, newEntry.id);
    } catch (e) {
      console.warn('Error saving manual rule to Firestore:', e);
    }
    try {
      await fetch('/api/jarvis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SYNC_LEARNED_RULES', rules: updated })
      });
    } catch (e) {}
  };

  const handleStartEdit = (rule: any) => {
    const trigger = rule.trigger || parseLearnedRule(rule.rule).trigger;
    const response = rule.response || parseLearnedRule(rule.rule).response;
    setEditingRuleId(rule.id);
    setEditTrigger(trigger);
    setEditResponse(response);
  };

  const handleCancelEdit = () => {
    setEditingRuleId(null);
    setEditTrigger('');
    setEditResponse('');
  };

  const handleSaveEdit = async (ruleId: string) => {
    const cleanTrigger = editTrigger.trim().toLowerCase();
    const cleanResponse = editResponse.trim();
    if (!cleanTrigger || !cleanResponse) return;

    let updatedItem: any = null;
    const updated = learnedExamples.map((item: any) => {
      if (item.id === ruleId) {
        updatedItem = {
          ...item,
          trigger: cleanTrigger,
          response: cleanResponse,
          rule: `Cuando te diga "${cleanTrigger}" responde "${cleanResponse}"`,
          updatedAt: new Date().toISOString()
        };
        return updatedItem;
      }
      return item;
    });

    setLearnedExamples(updated);
    setEditingRuleId(null);
    if (typeof window !== 'undefined') {
      localStorage.setItem('jarvis_learned_examples', JSON.stringify(updated));
    }

    if (updatedItem) {
      try {
        await saveJarvisRule(updatedItem, ruleId);
      } catch (e) {
        console.warn('Error updating rule in Firestore:', e);
      }
    }

    try {
      await fetch('/api/jarvis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_LEARNED_RULE',
          rule: {
            id: ruleId,
            trigger: cleanTrigger,
            response: cleanResponse
          }
        })
      });
    } catch (e) {}
  };

  // Refs de control para evitar estados desactualizados en callbacks de eventos
  const learnedExamplesRef = useRef(learnedExamples);
  const isContinuousModeRef = useRef<boolean>(isContinuousMode);
  const isSpeakingRef = useRef<boolean>(false);
  const acousticCooldownRef = useRef<boolean>(false);
  const isProcessingRef = useRef<boolean>(false);
  const isOpenRef = useRef<boolean>(isOpen);
  const silenceTimeoutRef = useRef<any>(null);
  const silenceIntervalRef = useRef<any>(null);
  const ttsWatchdogRef = useRef<any>(null);
  const processingWatchdogRef = useRef<any>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const accumulatedTranscriptRef = useRef<string>('');
  const recognitionRef = useRef<any>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const jarvisVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Sincronizar refs
  useEffect(() => {
    learnedExamplesRef.current = learnedExamples;
    if (typeof window !== 'undefined') {
      localStorage.setItem('jarvis_learned_examples', JSON.stringify(learnedExamples));
    }
  }, [learnedExamples]);

  useEffect(() => {
    isContinuousModeRef.current = isContinuousMode;
    if (typeof window !== 'undefined') {
      localStorage.setItem('jarvis_continuous_mode', String(isContinuousMode));
    }
  }, [isContinuousMode]);

  useEffect(() => {
    isOpenRef.current = isOpen;
    if (isOpen && isContinuousMode) {
      setTimeout(() => startListening(), 200);
    } else if (!isOpen) {
      stopListening();
    }
  }, [isOpen, isContinuousMode]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  // Estado del Asistente Interactivo de Agendamiento
  const [appointmentWizard, setAppointmentWizard] = useState<AppointmentWizardState>({
    active: false,
    step: 'ask_name'
  });
  const appointmentWizardRef = useRef<AppointmentWizardState>(appointmentWizard);
  useEffect(() => {
    appointmentWizardRef.current = appointmentWizard;
  }, [appointmentWizard]);

  // Estado del Asistente Interactivo de Registro de Ventas (Paso a Paso)
  const [saleWizard, setSaleWizard] = useState<SaleWizardState>({
    active: false,
    step: 'collecting'
  });
  const saleWizardRef = useRef<SaleWizardState>(saleWizard);
  useEffect(() => {
    saleWizardRef.current = saleWizard;
  }, [saleWizard]);

  // Memoria y Rastreador de Contexto Conversacional Multi-Turno
  interface ConversationContext {
    activeTopic?: 'client' | 'balance' | 'calendar' | 'cash' | 'order' | null;
    focusedClient?: string | null;
    focusedMonth?: string | null;
    focusedMonthName?: string | null;
    focusedYear?: string | null;
    lastMentionedClients?: string[];
  }

  const conversationContextRef = useRef<ConversationContext>({});
  const [activeClient, setActiveClient] = useState<string | null>(null);
  const activeClientRef = useRef<string | null>(null);
  useEffect(() => {
    activeClientRef.current = activeClient;
    if (activeClient) {
      conversationContextRef.current.focusedClient = activeClient;
      conversationContextRef.current.activeTopic = 'client';
    }
  }, [activeClient]);


  const now = new Date();
  const currentMonthIndex = now.getMonth(); // 8 = Septiembre
  const currentMonthName = MONTH_NAMES[currentMonthIndex];
  const currentYear = now.getFullYear();
  const currentMonthPrefix = `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}`;

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'msg-welcome',
      sender: 'jarvis',
      text: `Sistemas en línea. Soy J.A.R.V.I.S. A su entera disposición, señor. ¿En qué puedo asistirle hoy en el atelier?`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);

  const startListening = () => {
    if (!recognitionRef.current) return;
    if (isSpeakingRef.current || isProcessingRef.current || acousticCooldownRef.current) return;
    if (synthRef.current && (synthRef.current.speaking || synthRef.current.pending)) return;
    try {
      recognitionRef.current.start();
      setIsListening(true);
    } catch (e) {
      // Ignorar si ya está iniciado (InvalidStateError)
    }
  };

  const stopListening = () => {
    if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
    if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
    setSilenceProgress(0);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (e) {}
    }
    setIsListening(false);
  };

  // Interrupción inmediata de Jarvis (Barge-in / Cancelar locución al instante)
  const interruptSpeaking = () => {
    if (synthRef.current) {
      try {
        synthRef.current.cancel();
      } catch (e) {}
    }
    if (ttsWatchdogRef.current) clearTimeout(ttsWatchdogRef.current);
    if (processingWatchdogRef.current) clearTimeout(processingWatchdogRef.current);
    if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
    if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
    setSilenceProgress(0);

    isSpeakingRef.current = false;
    setIsSpeaking(false);
    isProcessingRef.current = false;
    setIsProcessing(false);
    acousticCooldownRef.current = false;
    activeUtteranceRef.current = null;
    if (typeof window !== 'undefined') {
      (window as any).__activeJarvisUtterance = null;
    }
    setTranscript('');
    accumulatedTranscriptRef.current = '';

    // Si el modo continuo está activo, reanudar escucha de inmediato
    if (isContinuousModeRef.current && isOpenRef.current) {
      setTimeout(() => {
        if (!isSpeakingRef.current && !isProcessingRef.current && !acousticCooldownRef.current) {
          startListening();
        }
      }, 100);
    }
  };

  // Inicializar Speech Recognition & Synthesis con soporte VAD y flujo continuo
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'es-AR';

        recognition.onstart = () => {
          setIsListening(true);
        };

        recognition.onresult = (event: any) => {
          // Si Jarvis está hablando, en proceso, en enfriamiento acústico o el sintetizador emite sonido, descartar TODO audio
          if (
            isSpeakingRef.current || 
            isProcessingRef.current || 
            acousticCooldownRef.current ||
            (synthRef.current && (synthRef.current.speaking || synthRef.current.pending))
          ) {
            accumulatedTranscriptRef.current = '';
            setTranscript('');
            return;
          }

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
            accumulatedTranscriptRef.current += (accumulatedTranscriptRef.current ? ' ' : '') + finalChunk.trim();
          }

          const currentLive = (accumulatedTranscriptRef.current + (interimChunk ? ' ' + interimChunk : '')).trim();
          setTranscript(currentLive);

          // =============================================================
          // INTERCEPCIÓN INSTANTÁNEA DE ÓRDENES DE CORTE / SILENCIO / APAGADO (0ms VAD)
          // =============================================================
          const isInstantEmergencyStop = /\b(c[aá]llate|c[aá]llese|callate\s+la\s+boca|ap[aá]gate|ap[aá]guese|basta|no\s+hables\s+m[aá]s|no\s+me\s+hables\s+m[aá]s|hac[eé]\s+silencio|haz\s+silencio|silencio)\b/i.test(currentLive);
          if (isInstantEmergencyStop) {
            if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
            if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
            setSilenceProgress(0);
            const textToSend = currentLive.trim();
            accumulatedTranscriptRef.current = '';
            setTranscript('');
            stopListening();
            handleProcessCommand(textToSend);
            return;
          }

          // =============================================================
          // DETECCIÓN DE VOZ PASIVA (VAD) CON PAUSA DE SILENCIO (750ms)
          // =============================================================
          if (currentLive.length >= 2) {
            if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
            if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);

            const SILENCE_DURATION = 750; // 750 milisegundos (Respuesta ultra ágil)
            const startTime = Date.now();

            silenceIntervalRef.current = setInterval(() => {
              const elapsed = Date.now() - startTime;
              const pct = Math.min(100, Math.round((elapsed / SILENCE_DURATION) * 100));
              setSilenceProgress(pct);
            }, 50);

            silenceTimeoutRef.current = setTimeout(() => {
              if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
              setSilenceProgress(0);

              const textToSend = (accumulatedTranscriptRef.current || currentLive).trim();
              accumulatedTranscriptRef.current = '';
              setTranscript('');

              if (
                textToSend.length >= 2 && 
                !isProcessingRef.current && 
                !isSpeakingRef.current && 
                !acousticCooldownRef.current &&
                !(synthRef.current && (synthRef.current.speaking || synthRef.current.pending))
              ) {
                stopListening();
                handleProcessCommand(textToSend);
              }
            }, SILENCE_DURATION);
          }
        };

        recognition.onerror = (event: any) => {
          if (event.error !== 'no-speech') {
            console.warn('[Jarvis Mic Error]:', event.error);
          }
          setIsListening(false);
        };

        recognition.onend = () => {
          setIsListening(false);
          // Si está en modo continuo y NO estamos hablando, procesando ni en cooldown acústico, reanudar escucha
          if (
            isContinuousModeRef.current && 
            isOpenRef.current && 
            !isSpeakingRef.current && 
            !isProcessingRef.current && 
            !acousticCooldownRef.current &&
            !(synthRef.current && (synthRef.current.speaking || synthRef.current.pending))
          ) {
            setTimeout(() => {
              if (
                isContinuousModeRef.current && 
                isOpenRef.current && 
                !isSpeakingRef.current && 
                !isProcessingRef.current && 
                !acousticCooldownRef.current &&
                !(synthRef.current && (synthRef.current.speaking || synthRef.current.pending))
              ) {
                startListening();
              }
            }, 250);
          }
        };

        recognitionRef.current = recognition;
      }

      if ('speechSynthesis' in window) {
        synthRef.current = window.speechSynthesis;
        jarvisVoiceRef.current = selectJarvisVoice(window.speechSynthesis);
        window.speechSynthesis.onvoiceschanged = () => {
          if (synthRef.current) {
            jarvisVoiceRef.current = selectJarvisVoice(synthRef.current);
          }
        };
      }
    }

    return () => {
      if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
      if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
      if (ttsWatchdogRef.current) clearTimeout(ttsWatchdogRef.current);
      if (processingWatchdogRef.current) clearTimeout(processingWatchdogRef.current);
      if (recognitionRef.current) recognitionRef.current.abort();
      if (synthRef.current) synthRef.current.cancel();
      if (liveClientRef.current) {
        liveClientRef.current.stop();
        liveClientRef.current = null;
      }
    };
  }, [orders, prospectAppointments, stockItems]);

  // Auto scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isListening, isSpeaking, liveStatus]);

  // =============================================================
  // GESTIÓN DE SESIÓN DE VOZ EN TIEMPO REAL CON GEMINI LIVE (WEBSOCKETS)
  // =============================================================
  const stopLiveSession = () => {
    if (liveClientRef.current) {
      liveClientRef.current.stop();
      liveClientRef.current = null;
    }
    setLiveStatus('disconnected');
    setLiveStatusLabel('Desconectado');
    setLiveAudioLevel(0);
  };

  const startLiveSession = async () => {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      setMessages(prev => [
        ...prev,
        {
          id: `msg-live-err-${Date.now()}`,
          sender: 'jarvis',
          text: 'No se encontró la API Key de Gemini configurada. Verifique las variables de entorno.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      return;
    }

    // Detener cualquier síntesis o reconocimiento clásico previo
    stopListening();
    if (synthRef.current) synthRef.current.cancel();

    stopLiveSession();

    const client = new GeminiLiveClient(apiKey, {
      onStatusChange: (status, label) => {
        setLiveStatus(status);
        if (label) setLiveStatusLabel(label);
      },
      onAudioLevel: (level) => {
        setLiveAudioLevel(level);
      },
      onInterrupted: () => {
        setLiveStatusLabel('Interrupción (Barge-in activado)');
      },
      onTranscript: (text) => {
        setMessages(prev => {
          const last = prev[prev.length - 1];
          if (last && last.sender === 'jarvis' && !last.actionCard && (Date.now() - Number(last.id.replace('msg-live-', '')) < 3000)) {
            return [...prev.slice(0, -1), { ...last, text: last.text + ' ' + text }];
          }
          return [
            ...prev,
            {
              id: `msg-live-${Date.now()}`,
              sender: 'jarvis',
              text: text,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }
          ];
        });
      },
      onError: (err) => {
        setLiveStatus('error');
        setLiveStatusLabel('Error de conexión');
        setMessages(prev => [
          ...prev,
          {
            id: `msg-live-err-${Date.now()}`,
            sender: 'jarvis',
            text: `Error en Gemini Live: ${err}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      },
      onToolCall: async (toolCall) => {
        return await handleLiveToolCall(toolCall);
      }
    });

    liveClientRef.current = client;
    await client.start();
  };

  const handleLiveToolCall = async (call: LiveToolCall): Promise<Record<string, any>> => {
    const { name, args } = call;

    if (name === 'navegar_modulo') {
      const rawMod = (args.modulo || '').toLowerCase();
      let target: TabType | null = null;
      let label = rawMod;

      if (rawMod.includes('agenda') || rawMod.includes('calendario') || rawMod.includes('turno')) { target = 'agenda'; label = 'Agenda y Calendario'; }
      else if (rawMod.includes('balance') || rawMod.includes('rentabilidad') || rawMod.includes('finanza')) { target = 'balance'; label = 'Balance y Finanzas'; }
      else if (rawMod.includes('registro') || rawMod.includes('pedido')) { target = 'registro'; label = 'Registro de Pedidos'; }
      else if (rawMod.includes('carga') || rawMod.includes('venta') || rawMod.includes('calculadora')) { target = 'carga'; label = 'Nueva Venta y Calculadora'; }
      else if (rawMod.includes('tela')) { target = 'telas'; label = 'Telas y Catálogo'; }
      else if (rawMod.includes('taller') || rawMod.includes('confeccion')) { target = 'talleres'; label = 'Talleres y Liquidaciones'; }
      else if (rawMod.includes('crm') || rawMod.includes('cliente')) { target = 'crm'; label = 'Cartera de Clientes'; }
      else if (rawMod.includes('stock')) { target = 'stock'; label = 'Inventario RTW'; }
      else if (rawMod.includes('tarea') || rawMod.includes('alerta')) { target = 'tareas'; label = 'Tareas y Taller'; }
      else if (rawMod.includes('saldo') || rawMod.includes('deuda')) { target = 'saldos'; label = 'Saldos Pendientes'; }
      else if (rawMod.includes('caja') || rawMod.includes('capital') || rawMod.includes('tesoreria')) { target = 'capitales'; label = 'Caja y Tesorería'; }

      if (target) {
        setActiveTab(target);
        setMessages(prev => [
          ...prev,
          {
            id: `msg-live-nav-${Date.now()}`,
            sender: 'jarvis',
            text: `Abriendo pantalla de ${label}, señor.`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'navigation',
              title: label,
              subtitle: 'Módulo desplegado en vivo',
              targetTab: target
            }
          }
        ]);
        return { status: 'ok', mensaje: `Módulo ${label} desplegado correctamente en pantalla.` };
      }
      return { status: 'error', mensaje: `No se encontró el módulo solicitado: ${args.modulo}` };
    }

    if (name === 'consultar_agenda') {
      const today = getTodayString();
      const targetDate = args.fecha && args.fecha !== 'hoy' && args.fecha !== 'proximas' ? args.fecha : today;
      
      const appts = prospectAppointments.filter(a => !targetDate || a.date === targetDate);
      const deliveries = orders.filter(o => !targetDate || o.deliveryDate === targetDate);

      return {
        fechaConsultada: targetDate,
        totalCitas: appts.length,
        citas: appts.map(a => `${a.time || 'A confirmar'}: ${a.clientName} (${a.interest || 'Cita de sastrería'})`),
        totalEntregas: deliveries.length,
        entregas: deliveries.map(o => `${o.client} (${o.status})`)
      };
    }

    if (name === 'consultar_balance') {
      const targetMonth = args.mes || currentMonthName;
      const filtered = orders.filter(o => {
        if (!o.date) return false;
        return o.date.startsWith('2026');
      });
      let totalVentas = 0;
      let totalSaldo = 0;
      filtered.forEach(o => {
        totalVentas += o.sale || 0;
        totalSaldo += o.saldo || 0;
      });

      return {
        mes: targetMonth,
        pedidosTotales: filtered.length,
        ventaBruta: `$${totalVentas.toLocaleString('es-AR')}`,
        pendienteCobro: `$${totalSaldo.toLocaleString('es-AR')}`
      };
    }

    if (name === 'agendar_cita') {
      const { cliente, fecha, hora, motivo } = args;
      const newAppt: ProspectAppointment = {
        id: `appt-${Date.now()}`,
        clientName: (cliente || 'CLIENTE').toUpperCase(),
        date: fecha || getTodayString(),
        time: hora || '16:00',
        interest: motivo || 'Cita de sastrería a medida',
        status: 'pendiente',
        createdAt: new Date().toISOString()
      };
      await saveProspectAppointmentData(newAppt);
      setMessages(prev => [
        ...prev,
        {
          id: `msg-live-appt-${Date.now()}`,
          sender: 'jarvis',
          text: `Cita registrada para ${newAppt.clientName} el día ${newAppt.date} a las ${newAppt.time} hs.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'appointment_created',
            title: `Cita: ${newAppt.clientName}`,
            subtitle: `${newAppt.date} ${newAppt.time} hs • ${newAppt.interest}`,
            targetTab: 'agenda'
          }
        }
      ]);
      return { status: 'agendado_con_exito', cita: newAppt };
    }

    if (name === 'silenciar_o_apagar') {
      stopLiveSession();
      if (args.accion === 'cerrar') {
        setTimeout(() => setIsOpen(false), 500);
      }
      setMessages(prev => [
        ...prev,
        {
          id: `msg-live-mute-${Date.now()}`,
          sender: 'jarvis',
          text: '💤 Jarvis silenciado y micrófono en pausa.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      return { status: 'silenciado' };
    }

    return { status: 'ok' };
  };

  // Desbloqueo acústico para navegadores móviles (iOS Safari / Android Chrome)
  const unlockSpeechAudio = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) {
          synth.resume();
        }
        // Emisión muda para cebar el subsistema de audio móvil bajo el gesto táctil del usuario
        const silent = new SpeechSynthesisUtterance(' ');
        silent.volume = 0.01;
        silent.rate = 10;
        synth.speak(silent);
      } catch (err) {
        console.debug('[Audio Unlock]', err);
      }
    }
  };

  // =============================================================
  // REPRODUCCIÓN AUTOMÁTICA (AUTO-TTS) CON WATCHDOG Y ANTI-FREEZE
  // =============================================================
  const speak = (textToSpeak: string, customSpokenText?: string) => {
    // Si el TTS está deshabilitado
    if (!ttsEnabled || !synthRef.current) {
      setIsProcessing(false);
      isProcessingRef.current = false;
      if (processingWatchdogRef.current) clearTimeout(processingWatchdogRef.current);
      if (isContinuousModeRef.current && isOpenRef.current) {
        setTimeout(() => startListening(), 250);
      }
      return;
    }

    try {
      // 1. BLOQUEO INMEDIATO Y CANCELACIÓN DE RECONOCIMIENTO (ANTI-AUTO-ESCUCHA / ANTI-ECO)
      // Bloqueamos sincrónicamente el micrófono ANTES de invocar el sintetizador
      isSpeakingRef.current = true;
      setIsSpeaking(true);
      acousticCooldownRef.current = true;

      // Abortar reconocimiento activo para purgar cualquier buffer de voz previo
      if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
      if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
      if (ttsWatchdogRef.current) clearTimeout(ttsWatchdogRef.current);
      setSilenceProgress(0);
      setTranscript('');
      accumulatedTranscriptRef.current = '';

      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }
      setIsListening(false);

      // Reanudar sintetizador en móviles si estaba pausado por el sistema operativo
      if (synthRef.current.paused) {
        synthRef.current.resume();
      }
      // Detener cualquier locución previa sólo si estaba emitiendo
      if (synthRef.current.speaking || synthRef.current.pending) {
        synthRef.current.cancel();
      }

      // Normalizar texto con entonación natural hablada en castellano
      const textToConvert = customSpokenText || textToSpeak;
      const cleanText = formatNaturalSpokenSpanish(textToConvert);

      const utterance = new SpeechSynthesisUtterance(cleanText);

      // Obtener la voz masculina más adecuada disponible en el sintetizador
      const chosenVoice = (synthRef.current ? selectJarvisVoice(synthRef.current) : null) || jarvisVoiceRef.current;
      const isExplicitMale = chosenVoice ? (isExplicitlyMaleVoice(chosenVoice) && !isFemaleVoice(chosenVoice)) : false;

      if (chosenVoice) {
        utterance.voice = chosenVoice;
        utterance.lang = chosenVoice.lang || 'es-ES';
      } else {
        utterance.lang = 'es-ES';
      }
      
      utterance.pitch = isExplicitMale ? 0.95 : 0.85;
      utterance.rate = 1.04; // Velocidad ágil, concisa y ejecutiva (1.04x)
      utterance.volume = 1.0; // Máximo volumen en altavoces móviles

      // Mantener referencia viva en ref y window para evitar que el Garbage Collector de Chrome mate los eventos onend
      activeUtteranceRef.current = utterance;
      if (typeof window !== 'undefined') {
        (window as any).__activeJarvisUtterance = utterance;
      }

      utterance.onstart = () => {
        isSpeakingRef.current = true;
        setIsSpeaking(true);
        acousticCooldownRef.current = true;
      };

      let hasEnded = false;
      const handleSpeechEnd = () => {
        if (hasEnded) return;
        hasEnded = true;
        if (ttsWatchdogRef.current) clearTimeout(ttsWatchdogRef.current);
        if (processingWatchdogRef.current) clearTimeout(processingWatchdogRef.current);

        activeUtteranceRef.current = null;
        if (typeof window !== 'undefined') {
          (window as any).__activeJarvisUtterance = null;
        }

        // COOLDOWN ACÚSTICO ANTI-ECO: Esperar 450ms tras el cese de audio físico para
        // garantizar que el altavoz del celular esté 100% mudo antes de reactivar el micrófono
        setTimeout(() => {
          acousticCooldownRef.current = false;
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          isProcessingRef.current = false;
          setIsProcessing(false);

          if (isContinuousModeRef.current && isOpenRef.current) {
            startListening();
          }
        }, 450);
      };

      utterance.onend = handleSpeechEnd;
      utterance.onerror = handleSpeechEnd;

      // Watchdog Timer de seguridad: garantiza que handleSpeechEnd se ejecute si Chrome no dispara onend
      const expectedDurationMs = Math.max(2000, Math.min(12000, cleanText.length * 75));
      ttsWatchdogRef.current = setTimeout(() => {
        handleSpeechEnd();
      }, expectedDurationMs);

      synthRef.current.speak(utterance);
    } catch (e) {
      console.warn('[Jarvis TTS Error]:', e);
      acousticCooldownRef.current = false;
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      isProcessingRef.current = false;
      setIsProcessing(false);
      if (isContinuousModeRef.current && isOpenRef.current) {
        setTimeout(() => startListening(), 300);
      }
    }
  };

  const toggleListening = () => {
    unlockSpeechAudio();
    if (!recognitionRef.current) {
      alert('El navegador no soporta micrófono nativo. Podés escribirle a Jarvis en el cuadro de texto.');
      return;
    }

    // Si Jarvis está hablando o en cooldown de audio, presionar el botón lo interrumpe de inmediato
    if (isSpeaking || isSpeakingRef.current || acousticCooldownRef.current || (synthRef.current && (synthRef.current.speaking || synthRef.current.pending))) {
      interruptSpeaking();
      return;
    }

    if (isListening) {
      stopListening();
    } else {
      setTranscript('');
      accumulatedTranscriptRef.current = '';
      startListening();
    }
  };

  // Motor Inteligente de Conocimiento y Acciones
  const handleProcessCommand = async (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query) return;

    if (synthRef.current && (synthRef.current.speaking || synthRef.current.pending)) {
      try {
        synthRef.current.cancel();
      } catch (e) {}
    }
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    acousticCooldownRef.current = false;

    setIsProcessing(true);
    isProcessingRef.current = true;
    if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
    if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
    if (processingWatchdogRef.current) clearTimeout(processingWatchdogRef.current);
    setSilenceProgress(0);

    // Watchdog de seguridad contra bloqueos en el procesamiento
    processingWatchdogRef.current = setTimeout(() => {
      if (isProcessingRef.current) {
        console.warn('[Jarvis Watchdog] Restableciendo estado de procesamiento tras timeout');
        isProcessingRef.current = false;
        setIsProcessing(false);
        if (isContinuousModeRef.current && isOpenRef.current && !isSpeakingRef.current) {
          startListening();
        }
      }
    }, 7000);

    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInputText('');

    const lower = query.toLowerCase();
    const trimmedLower = lower.trim();

    // =============================================================
    // 0. COMANDOS DE APAGADO, SILENCIO O "CÁLLATE" (RESPUESTA INMEDIATA SIN VOZ)
    // "Cuando le doy una orden como callate o apagate o no hables mas quiero que no conteste mas"
    // =============================================================

    // 0.1 APÁGATE / DESCONÉCTATE / A DORMIR / APAGAR MICRÓFONO
    const isShutdownCommand = /\b(ap[aá]gate|ap[aá]guese|apagar|ap[aá]gate\s+ya|ap[aá]gate\s+jarvis|desactivar|desactiv[aá]te|desconect[aá]te|desconectar|apaga\s+el\s+micr[oó]fono|apag[aá]\s+el\s+micr[oó]fono|apagar\s+micr[oó]fono|apaga\s+el\s+mic|apag[aá]\s+el\s+mic|apaga\s+todo|apag[aá]\s+todo|dormite|a\s+dormir|and[aá]\s+a\s+dormir|descans[aá]|descansa|cerrate|cerr[aá]te|cerrar\s+jarvis|cerrate\s+jarvis)\b/i.test(trimmedLower);

    if (isShutdownCommand) {
      interruptSpeaking();
      stopListening();
      isContinuousModeRef.current = false;
      setIsContinuousMode(false);
      isProcessingRef.current = false;
      setIsProcessing(false);
      if (processingWatchdogRef.current) clearTimeout(processingWatchdogRef.current);
      if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
      if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
      setSilenceProgress(0);

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: '💤 Jarvis apagado y micrófono desactivado.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);

      // Cierre suave de la ventana del asistente tras breve pausa visual (sin voz)
      setTimeout(() => {
        setIsOpen(false);
      }, 700);
      return;
    }

    // 0.2 NO HABLES MÁS / MODO SILENCIO / MUTE (DESHABILITA VOZ COMPLETAMENTE)
    const isMuteVoiceCommand = /\b(no\s+hables\s+m[aá]s|no\s+me\s+hables\s+m[aá]s|no\s+hables|dej[aá]\s+de\s+hablar|par[aá]\s+de\s+hablar|hac[eé]\s+silencio|haz\s+silencio|silencio|silenciate|silenci[aá]te|modo\s+silencio|mutear?|mut[eé]ate)\b/i.test(trimmedLower);

    if (isMuteVoiceCommand) {
      interruptSpeaking();
      setTtsEnabled(false);
      isProcessingRef.current = false;
      setIsProcessing(false);
      if (processingWatchdogRef.current) clearTimeout(processingWatchdogRef.current);
      if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
      if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
      setSilenceProgress(0);

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: '🔇 Voz silenciada. Responderé únicamente por texto.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      return;
    }

    // 0.3 CÁLLATE / BASTA / STOP (CORTE INMEDIATO DE LOCUCIÓN Y CERO RESPUESTA DE VOZ)
    const isShutupCommand = /\b(c[aá]llate|c[aá]llese|callate\s+la\s+boca|c[aá]llate\s+ya|shh+|basta|basta\s+ya|basta\s+jarvis|detente|det[eé]nte|cerr[aá]\s+el\s+pico)\b/i.test(trimmedLower) || /^(?:par[aá]|stop)$/i.test(trimmedLower);

    if (isShutupCommand) {
      interruptSpeaking();
      stopListening();
      isContinuousModeRef.current = false;
      setIsContinuousMode(false);
      isProcessingRef.current = false;
      setIsProcessing(false);
      if (processingWatchdogRef.current) clearTimeout(processingWatchdogRef.current);
      if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
      if (silenceIntervalRef.current) clearInterval(silenceIntervalRef.current);
      setSilenceProgress(0);

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: '🤐 [Silenciado]',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      return;
    }

    // 0.4 ACTIVAR VOZ / DESMUTEAR (REACTIVAR SÍNTESIS DE VOZ)
    const isUnmuteVoiceCommand = /\b(activ[aá]r?\s+la\s+voz|activ[aá]r?\s+voz|desmut[eé]ar?|desmut[eé]ate|prend[eé]r?\s+la\s+voz|habl[aá]|pod[eé]s\s+hablar)\b/i.test(trimmedLower);

    if (isUnmuteVoiceCommand) {
      setTtsEnabled(true);
      const reply = 'Voz activada, señor. ¿En qué puedo ayudarlo?';
      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: `🔊 ${reply}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      isProcessingRef.current = false;
      setIsProcessing(false);
      speak(reply);
      return;
    }

    const todayStr = getTodayString();

    // Obtener lista dinámica de todos los nombres únicos de clientes en la base de datos
    const allKnownClients = Array.from(
      new Set([
        ...orders.map(o => (o.client || '').trim()).filter(Boolean),
        ...prospectAppointments.map(a => (a.clientName || '').trim()).filter(Boolean)
      ])
    );

    // =============================================================
    // PROCESAMIENTO DE INTELIGENCIA ARTIFICIAL & PLN (GEMINI + SEMANTIC ENGINE)
    // =============================================================
    const nlpResult = await processJarvisNlp(
      query,
      {
        knownClients: allKnownClients,
        activeClient: activeClientRef.current,
        learnedExamples: learnedExamplesRef.current,
        todayStr,
        currentMonthName
      },
      messages.slice(-6)
    );

    // =============================================================
    // 0. NAVEGACIÓN DIRECTA DE ULTRA ALTA VELOCIDAD (<20ms)
    // =============================================================
    if (
      trimmedLower.startsWith('ir a ') || 
      trimmedLower.startsWith('abrir ') || 
      trimmedLower.startsWith('abrí ') ||
      trimmedLower.startsWith('mostrar ') || 
      trimmedLower.startsWith('mostrame ') ||
      trimmedLower.startsWith('ver ') ||
      /^(agenda|calendario|balance|caja|tesoreria|tesorería|pedidos|registro|telas|talleres|tareas|stock|crm|clientes|calculadora|nueva venta)$/i.test(trimmedLower)
    ) {
      let target: TabType | null = null;
      let label = '';

      if (trimmedLower.includes('agenda') || trimmedLower.includes('calendario') || trimmedLower.includes('turno')) { target = 'agenda'; label = 'Agenda y Calendario'; }
      else if (trimmedLower.includes('balance') || trimmedLower.includes('rentabilidad') || trimmedLower.includes('finanza')) { target = 'balance'; label = 'Balance y Finanzas'; }
      else if (trimmedLower.includes('registro') || trimmedLower.includes('pedidos')) { target = 'registro'; label = 'Registro de Pedidos'; }
      else if (trimmedLower.includes('nueva venta') || trimmedLower.includes('calculadora') || trimmedLower.includes('carga') || trimmedLower.includes('presupuesto')) { target = 'carga'; label = 'Nueva Venta y Calculadora'; }
      else if (trimmedLower.includes('tela')) { target = 'telas'; label = 'Telas y Catálogo'; }
      else if (trimmedLower.includes('taller') || trimmedLower.includes('confeccion')) { target = 'talleres'; label = 'Talleres y Liquidaciones'; }
      else if (trimmedLower.includes('crm') || trimmedLower.includes('cliente')) { target = 'crm'; label = 'Cartera de Clientes'; }
      else if (trimmedLower.includes('stock')) { target = 'stock'; label = 'Inventario RTW'; }
      else if (trimmedLower.includes('tarea') || trimmedLower.includes('alerta')) { target = 'tareas'; label = 'Tareas y Taller'; }
      else if (trimmedLower.includes('saldo') || trimmedLower.includes('deuda')) { target = 'saldos'; label = 'Saldos Pendientes'; }
      else if (trimmedLower.includes('caja') || trimmedLower.includes('capital') || trimmedLower.includes('tesoreria') || trimmedLower.includes('tesorería')) { target = 'capitales'; label = 'Caja y Tesorería'; }

      if (target) {
        setActiveTab(target);
        const reply = `Abriendo ${label}, señor.`;
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'navigation',
              title: label,
              subtitle: `Módulo activo en pantalla`,
              targetTab: target
            }
          }
        ]);
        speak(reply);
        return;
      }
    }

    // =============================================================
    // 0.0 RESOLUCIÓN DE DESAMBIGUACIÓN PENDIENTE (SEGUIMIENTO CONTEXTUAL DE PRENDA)
    // =============================================================
    if (pendingClarificationRef.current && pendingClarificationRef.current.type === 'fabric_choice') {
      const { clientName, garments } = pendingClarificationRef.current;
      const normQ = normalizeText(query);

      // Intentar encontrar qué prenda mencionó el usuario (ej: "para el sobretodo", "ambo", etc.)
      const matchedGarment = garments.find(g => {
        const normDesc = normalizeText(g.description);
        const tokens = normDesc.split(' ').filter(t => t.length > 2);
        return tokens.some(tok => normQ.includes(tok)) || normQ.includes(normDesc);
      }) || (garments.length > 0 ? garments[0] : null);

      if (matchedGarment) {
        let insumoDesc = '';
        const hasTela = matchedGarment.tela && matchedGarment.tela !== 'Sin Especificar';
        const hasForreria = matchedGarment.forreria && matchedGarment.forreria !== 'Sin Especificar';

        if (hasTela && hasForreria) {
          insumoDesc = `tiene tela ${matchedGarment.proveedorTela !== 'Sin Especificar' ? `${matchedGarment.proveedorTela} ` : ''}'${matchedGarment.tela}' y forrería ${matchedGarment.proveedorForreria !== 'Sin Especificar' ? `${matchedGarment.proveedorForreria}: ` : ''}'${matchedGarment.forreria}'.`;
        } else if (hasForreria) {
          insumoDesc = `tiene asignada forrería ${matchedGarment.proveedorForreria !== 'Sin Especificar' ? `${matchedGarment.proveedorForreria}: ` : ''}'${matchedGarment.forreria}'.`;
        } else if (hasTela) {
          insumoDesc = `tiene tela asignada ${matchedGarment.proveedorTela !== 'Sin Especificar' ? `${matchedGarment.proveedorTela}: ` : ''}'${matchedGarment.tela}'.`;
        } else {
          insumoDesc = `los insumos (tela y forrería) figuran como 'Sin Especificar' o pendientes de elección.`;
        }

        const dateStr = formatDateDDMMAAAA(matchedGarment.orderDate);
        const statusText = matchedGarment.status ? ` Estado actual: ${matchedGarment.status.toLowerCase()}.` : '';
        const reply = `Para el ${matchedGarment.description}${dateStr !== 'Sin Fecha' ? ` (orden del ${dateStr})` : ''}, ${insumoDesc}${statusText}`;
        const spokenReply = `Para el ${matchedGarment.description}, ${insumoDesc}`;

        setPendingClarification(null);
        pendingClarificationRef.current = null;

        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'registro',
              title: `${matchedGarment.description}: ${matchedGarment.tela !== 'Sin Especificar' ? matchedGarment.tela : matchedGarment.forreria}`,
              subtitle: `Cliente: ${formatSpokenName(clientName)} • Estado: ${matchedGarment.status}`,
              targetTab: 'registro'
            }
          }
        ]);
        speak(reply, spokenReply);
        return;
      }
    }

    // =============================================================
    // 0. APRENDIZAJE INTERACTIVO POR CORRECCIÓN (COMANDOS DE ENSEÑANZA)
    // =============================================================
    const teachMatch = query.match(/^(?:aprend[eé]\s+(?:esto|bien|esta\s+regla)?\s*:?|a\s+partir\s+de\s+ahora\s*:?|anot[aá]\s+(?:esto|esta\s+regla)?\s*:?|record[aá]\s+que\s*:?|guard[aá]\s+esta\s+regla\s*:?|cada\s+vez\s+que\s+te\s+diga\s*:?)\s*(.*)/i);
    const isTeachIntent = nlpResult.intent === 'TEACH_CORRECTION' || !!(teachMatch && teachMatch[1] && teachMatch[1].trim().length >= 3);

    if (isTeachIntent) {
      const extractedRule = nlpResult.learnedRule || (teachMatch && teachMatch[1] ? teachMatch[1].trim() : query);
      const parsed = parseLearnedRule(extractedRule);
      const ruleId = `rule-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
      const ruleDisplay = parsed.trigger && parsed.response
        ? `Cuando te diga "${parsed.trigger}" responde "${parsed.response}"`
        : extractedRule;

      const newRuleEntry = {
        id: ruleId,
        trigger: parsed.trigger,
        response: parsed.response,
        actionTab: parsed.actionTab,
        rule: ruleDisplay,
        createdAt: new Date().toISOString()
      };

      setLearnedExamples(prev => {
        const filtered = prev.filter(p => {
          if (parsed.trigger && (p as any).trigger) {
            return (p as any).trigger.toLowerCase() !== parsed.trigger.toLowerCase();
          }
          return p.rule.toLowerCase() !== extractedRule.toLowerCase() && p.rule.toLowerCase() !== ruleDisplay.toLowerCase();
        });
        const updated = [newRuleEntry, ...filtered];
        if (typeof window !== 'undefined') {
          localStorage.setItem('jarvis_learned_examples', JSON.stringify(updated));
        }
        return updated;
      });

      // Persistencia permanente en Cloud Firestore (disponible entre sesiones y dispositivos)
      try {
        await saveJarvisRule(newRuleEntry, ruleId);
      } catch (e) {
        console.warn('Error saving learned rule to Firestore:', e);
      }

      // Sincronizar con backend corrections.json si está disponible
      try {
        await fetch('/api/jarvis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'SYNC_LEARNED_RULES', rules: [newRuleEntry] })
        });
      } catch (e) {}

      const reply = parsed.trigger && parsed.response
        ? `Entendido, ya lo anoté: cuando digas "${parsed.trigger}", te responderé "${parsed.response}".`
        : `Entendido, ya lo anoté para las próximas: "${extractedRule}"`;
      const spokenReply = "Entendido, ya lo anoté para las próximas.";

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'learned_rule',
            title: 'Regla Guardada en Memoria Permanente',
            subtitle: ruleDisplay
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 0.1 EJECUCIÓN DIRECTA DE REGLA APRENDIDA EN MEMORIA (PRIORIDAD MÁXIMA)
    // =============================================================
    const matchedLearnedRule = findMatchingLearnedRule(query, learnedExamplesRef.current);
    if (matchedLearnedRule) {
      if (matchedLearnedRule.actionTab) {
        setActiveTab(matchedLearnedRule.actionTab);
      }

      const ruleReply = matchedLearnedRule.response;
      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: ruleReply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'learned_rule',
            title: 'Regla Aprendida Aplicada',
            subtitle: `Disparador: "${matchedLearnedRule.trigger}" → "${matchedLearnedRule.response}"`,
            targetTab: matchedLearnedRule.actionTab
          }
        }
      ]);
      speak(ruleReply);
      return;
    }

    // =============================================================
    // 0. MOTOR PREDICTIVO E INTERACTIVO DE REGISTRO DE VENTA PASO A PASO
    // =============================================================
    const currentSaleWizard = saleWizardRef.current;
    const isSaleTrigger =
      nlpResult.intent === 'CREATE_ORDER' ||
      /\b(carga(?:me|nos)?\s+una?\s+venta|anote(?:mos)?\s+una?\s+venta|anota(?:me)?\s+una?\s+venta|nueva\s+venta|ingresa(?:me|r)?\s+una?\s+venta|registra(?:me|r)?\s+una?\s+venta|crear\s+venta|cargar\s+venta|anotar\s+venta|cargar\s+pedido|anotemos\s+un\s+pedido|crear\s+pedido|nuevo\s+pedido|anotar\s+pedido|cargame\s+un\s+pedido)\b/i.test(lower) ||
      lower.includes('cargame una venta') ||
      lower.includes('anotemos una venta') ||
      lower.includes('nueva venta') ||
      lower.includes('cargar una venta') ||
      lower.includes('anotar una venta');

    if (currentSaleWizard.active || isSaleTrigger) {
      // Cancelación durante el proceso
      if (
        currentSaleWizard.active &&
        (lower === 'cancelar' || lower === 'salir' || lower.includes('cancelar venta') || lower.includes('no cargues') || lower.includes('no registres') || nlpResult.intent === 'CANCEL_ACTION')
      ) {
        setSaleWizard({ active: false, step: 'collecting' });
        const cancelReply = "Operación de carga de venta cancelada, señor. ¿En qué más puedo asistirle?";
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: cancelReply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        speak(cancelReply);
        return;
      }

      // Si nos encontrábamos en espera de confirmación final
      if (currentSaleWizard.active && currentSaleWizard.step === 'awaiting_confirmation') {
        const isAffirmative = /\b(s[ií]|correcto|perfecto|registrala|dale|guardala|confirmar|confirmo|de acuerdo|adelante|ok|anotala|asentala)\b/i.test(lower);
        const isNegative = /\b(no|cancelar|cancela|salir|abortar|no registres|no la cargues)\b/i.test(lower);

        if (isAffirmative) {
          const client = currentSaleWizard.clientName || 'CLIENTE';
          const dateVal = currentSaleWizard.date || formatLocalDate(new Date());
          const itemDesc = currentSaleWizard.product || 'Prenda a medida';
          const priceVal = currentSaleWizard.totalPrice || 0;
          const senaVal = currentSaleWizard.sena || 0;
          const saldoVal = Math.max(0, priceVal - senaVal);
          const methodVal = currentSaleWizard.paymentMethod || 'Efectivo';

          const newOrder: Order = {
            id: Date.now(),
            client: client.toUpperCase(),
            phone: '',
            date: dateVal,
            deliveryDate: '',
            origin: 'Jarvis Asistente Personal',
            status: saldoVal === 0 ? 'Saldado' : 'Pendiente',
            sale: priceVal,
            sena: senaVal,
            saldo: saldoVal,
            method: methodVal,
            paymentHistory: senaVal > 0 ? [
              {
                date: dateVal,
                amount: senaVal,
                method: methodVal
              }
            ] : [],
            products: [
              {
                description: itemDesc,
                notes: 'Cargado mediante asistente interactivo Jarvis',
                costs: {
                  telas: 0,
                  forreria: 0,
                  sastre: 0,
                  camisero: 0,
                  arreglos: 0
                }
              }
            ],
            costs: {
              telas: 0,
              forreria: 0,
              sastre: 0,
              camisero: 0,
              arreglos: 0,
              pterminado: 0,
              envios: 0,
              avios: 0,
              comision: Math.round(priceVal * 0.10),
              otros: 0
            },
            totalCost: 0,
            profit: priceVal
          };

          try {
            await saveOrderData(newOrder);

            if (senaVal > 0) {
              const accountType = /banco|transferencia|mp|mercado\s*pago/i.test(methodVal) 
                ? 'banco' 
                : (/dolar|usd/i.test(methodVal) ? 'dolar' : 'efectivo');
              await saveCashMovementData({
                id: `mov-${Date.now()}`,
                date: dateVal,
                type: 'ingreso',
                account: accountType,
                amount: senaVal,
                category: 'Cobro de Seña',
                description: `Seña venta registrada vía Jarvis: ${itemDesc}`,
                clientOrRef: client.toUpperCase()
              });
            }

            setActiveTab('registro');
            setSaleWizard({ active: false, step: 'collecting' });

            const senaText = senaVal > 0 ? `$${senaVal.toLocaleString('es-AR')}` : 'No aplica';
            const confirmReply = `Venta registrada exitosamente para **${formatSpokenName(client)}**, señor.\n\n• Ítem: ${itemDesc}\n• Total: $${priceVal.toLocaleString('es-AR')}\n• Seña: ${senaText}\n• Saldo restante: $${saldoVal.toLocaleString('es-AR')}\n• Método de pago: ${methodVal}\n\nHe abierto el libro de Registro para su verificación.`;
            const confirmSpoken = `Venta registrada exitosamente para ${formatSpokenName(client)}, señor. Todo ha quedado asentado en el sistema.`;

            setMessages(prev => [
              ...prev,
              {
                id: `msg-jarvis-${Date.now()}`,
                sender: 'jarvis',
                text: confirmReply,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                actionCard: {
                  type: 'orders',
                  title: `Venta Registrada: ${formatSpokenName(client)}`,
                  subtitle: `${itemDesc} • Total: $${priceVal.toLocaleString('es-AR')} • Saldo: $${saldoVal.toLocaleString('es-AR')}`,
                  targetTab: 'registro'
                }
              }
            ]);
            speak(confirmReply, confirmSpoken);
            return;
          } catch (err) {
            console.error('Error al guardar la orden:', err);
            const errReply = "Hubo un inconveniente al registrar la venta en la base de datos, señor. Por favor, reintente en unos momentos.";
            setMessages(prev => [...prev, { id: `msg-jarvis-${Date.now()}`, sender: 'jarvis', text: errReply, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
            speak(errReply);
            return;
          }
        } else if (isNegative) {
          setSaleWizard({ active: false, step: 'collecting' });
          const cancelReply = "Operación de carga de venta cancelada, señor. No se ha modificado ningún registro.";
          setMessages(prev => [...prev, { id: `msg-jarvis-${Date.now()}`, sender: 'jarvis', text: cancelReply, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
          speak(cancelReply);
          return;
        }
      }

      // Extracción de datos provistos en el mensaje
      const extracted = extractSaleEntitiesFromText(query, allKnownClients);

      const validExtractedClient = isValidClientName(extracted.clientName) ? extracted.clientName : undefined;
      const validCurrentClient = isValidClientName(currentSaleWizard.clientName) ? currentSaleWizard.clientName : undefined;
      let clientName = validExtractedClient || validCurrentClient;
      let date = extracted.date || currentSaleWizard.date;
      let displayDate = extracted.displayDate || currentSaleWizard.displayDate;
      let product = extracted.product || currentSaleWizard.product;
      let totalPrice = extracted.totalPrice || currentSaleWizard.totalPrice;
      let sena = extracted.sena !== undefined ? extracted.sena : currentSaleWizard.sena;
      let hasSena = extracted.hasSena !== undefined ? extracted.hasSena : currentSaleWizard.hasSena;
      let paymentMethod = extracted.paymentMethod || currentSaleWizard.paymentMethod;

      // Asistencias contextuales si el wizard ya estaba en curso
      if (currentSaleWizard.active) {
        if (!currentSaleWizard.clientName && !clientName && query.trim().length >= 2 && !/\d/.test(query)) {
          const cleanName = cleanSpokenClientName(query, allKnownClients);
          if (isValidClientName(cleanName)) {
            clientName = cleanName.toUpperCase();
          }
        }

        if (!currentSaleWizard.product && !product && query.trim().length >= 2 && !/\$/.test(query)) {
          const cleanProd = query.replace(/^(es\s+un|es\s+una|un|una|se\s+vendio|vendimos)\s+/i, '').trim();
          if (cleanProd.length >= 2 && !/^(hoy|ayer|efectivo|transferencia)$/i.test(cleanProd)) {
            product = cleanProd.charAt(0).toUpperCase() + cleanProd.slice(1);
          }
        }

        if (!currentSaleWizard.totalPrice && (!totalPrice || totalPrice <= 0)) {
          const parsed = parseSpokenAmount(query);
          if (parsed > 0) {
            totalPrice = parsed;
          }
        }

        if (currentSaleWizard.sena === undefined && currentSaleWizard.hasSena === undefined && sena === undefined && hasSena === undefined) {
          if (/\b(sin|no|cero|nada|ninguna|0|no aplica)\b/i.test(query)) {
            sena = 0;
            hasSena = false;
          } else {
            const parsed = parseSpokenAmount(query);
            if (parsed > 0 && parsed !== totalPrice) {
              sena = parsed;
              hasSena = true;
            }
          }
        }

        if (!currentSaleWizard.paymentMethod && !paymentMethod) {
          if (/\b(transf|mp|mercado|banco)\b/i.test(query)) paymentMethod = 'Transferencia';
          else if (/\b(efect|cash)\b/i.test(query)) paymentMethod = 'Efectivo';
          else if (/\b(tarj|deb|cred)\b/i.test(query)) paymentMethod = 'Tarjeta';
          else if (/\b(dolar|usd)\b/i.test(query)) paymentMethod = 'Dólares (USD)';
        }
      }

      if (hasSena && sena === undefined && totalPrice) {
        if (/\b(pag[oó]\s+todo|pag[oó]\s+el\s+total|abono\s+todo|abon[oó]\s+todo|100%)\b/i.test(query)) {
          sena = totalPrice;
        }
      }

      // Validar si los 6 datos obligatorios ya fueron obtenidos
      const isComplete = 
        !!clientName &&
        !!date &&
        !!product &&
        totalPrice !== undefined && totalPrice > 0 &&
        (sena !== undefined || hasSena === false) &&
        !!paymentMethod;

      if (isComplete) {
        const finalSena = (hasSena === false || sena === undefined) ? 0 : sena;
        const saldo = Math.max(0, totalPrice! - finalSena);
        const senaStr = finalSena > 0 ? `$${finalSena.toLocaleString('es-AR')}` : 'No aplica';
        const saldoStr = `$${saldo.toLocaleString('es-AR')}`;
        const totalStr = `$${totalPrice!.toLocaleString('es-AR')}`;
        const finalDate = displayDate || formatNaturalDate(date);

        setSaleWizard({
          active: true,
          step: 'awaiting_confirmation',
          clientName,
          date,
          displayDate: finalDate,
          product,
          totalPrice,
          sena: finalSena,
          hasSena: finalSena > 0,
          paymentMethod
        });

        const summaryReply = `• Cliente: ${formatSpokenName(clientName)}
• Fecha: ${finalDate}
• Ítem/Servicio: ${product}
• Total: ${totalStr}
• Seña: ${senaStr}
• Saldo restante: ${saldoStr}
• Método de pago: ${paymentMethod}

¿Todo correcto para registrar la venta, señor?`;

        const spokenSummary = `Resumen de la venta: Cliente ${formatSpokenName(clientName)}, ${product}, Total ${formatSpokenAmount(totalPrice)}, Seña ${finalSena > 0 ? formatSpokenAmount(finalSena) : 'no aplica'}, Saldo restante ${formatSpokenAmount(saldo)}, por ${paymentMethod}. ¿Todo correcto para registrar la venta, señor?`;

        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: summaryReply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'registro',
              title: `Confirmar Venta: ${formatSpokenName(clientName)}`,
              subtitle: `${product} • Total: ${totalStr} • Saldo: ${saldoStr}`,
              targetTab: 'registro'
            }
          }
        ]);
        speak(summaryReply, spokenSummary);
        return;
      }

      // Si faltan datos obligatorios, actualizar estado y consultar de forma concisa en grupos lógicos
      setSaleWizard({
        active: true,
        step: 'collecting',
        clientName,
        date,
        displayDate,
        product,
        totalPrice,
        sena,
        hasSena,
        paymentMethod
      });

      let nextPrompt = '';
      let spokenPrompt = '';

      // Grupo 1: Cliente y/o Fecha
      if (!clientName && !date) {
        nextPrompt = "Con gusto, señor. Comencemos con los datos principales: ¿A nombre de qué cliente registramos la venta y en qué fecha se realizó?";
        spokenPrompt = "Con gusto, señor. ¿A nombre de qué cliente registramos la venta y en qué fecha se realizó?";
      } else if (!clientName && date) {
        nextPrompt = `Perfecto, fecha ${displayDate || formatNaturalDate(date)} registrada. ¿A nombre de qué cliente registramos la venta, señor?`;
        spokenPrompt = "Perfecto. ¿A nombre de qué cliente registramos la venta, señor?";
      } else if (clientName && !date) {
        nextPrompt = `Anotado el cliente ${formatSpokenName(clientName)}. ¿En qué fecha se realizó la venta? (puede indicar 'hoy' o una fecha específica)`;
        spokenPrompt = `Anotado ${formatSpokenName(clientName)}. ¿En qué fecha se realizó la venta, señor?`;
      }
      // Grupo 2: Producto y/o Precio Total (cliente y fecha ya presentes)
      else if (!product && (!totalPrice || totalPrice <= 0)) {
        nextPrompt = `Comprendido para ${formatSpokenName(clientName)}. ¿Qué prenda o ítem se vendió y cuál es el precio total de la venta?`;
        spokenPrompt = `Comprendido. ¿Qué prenda se vendió y cuál es el precio total, señor?`;
      } else if (!product && totalPrice) {
        nextPrompt = `Excelente, precio total de $${totalPrice.toLocaleString('es-AR')} para ${formatSpokenName(clientName)}. ¿Qué prenda o ítem se vendió?`;
        spokenPrompt = `Excelente. ¿Qué prenda o ítem se vendió para ${formatSpokenName(clientName)}?`;
      } else if (product && (!totalPrice || totalPrice <= 0)) {
        nextPrompt = `Anotado el ítem (${product}) para ${formatSpokenName(clientName)}. ¿Cuál es el precio total acordado para la venta?`;
        spokenPrompt = `Anotado un ${product} para ${formatSpokenName(clientName)}. ¿Cuál es el precio total de la venta, señor?`;
      }
      // Grupo 3: Seña y/o Método de Pago (cliente, fecha, producto y precio total ya presentes)
      else if ((sena === undefined && hasSena === undefined) && !paymentMethod) {
        nextPrompt = `Muy bien, precio de $${totalPrice!.toLocaleString('es-AR')} registrado. ¿El cliente pagó alguna seña (indique el monto o 'no aplica') y cuál fue el método de pago (efectivo, transferencia o tarjeta)?`;
        spokenPrompt = "Precio registrado. ¿El cliente pagó alguna seña y cuál fue el método de pago, señor?";
      } else if ((sena === undefined && hasSena === undefined) && paymentMethod) {
        nextPrompt = `Anotado método de pago: ${paymentMethod}. ¿El cliente pagó una seña? (indique el monto exacto o 'no aplica')`;
        spokenPrompt = `Anotado pago por ${paymentMethod}. ¿El cliente pagó alguna seña, señor?`;
      } else if ((sena !== undefined || hasSena !== undefined) && !paymentMethod) {
        nextPrompt = "Comprendido. ¿Cuál es el método de pago utilizado (efectivo, transferencia, tarjeta o dólares)?";
        spokenPrompt = "¿Cuál fue el método de pago utilizado, señor?";
      }

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: nextPrompt,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      speak(nextPrompt, spokenPrompt);
      return;
    }

    // =============================================================
    // 1. MOTOR PREDICTIVO E INTERACTIVO DE AGENDAMIENTO (SIN INVENTAR NADA)
    // =============================================================
    const currentWizard = appointmentWizardRef.current;
    const isAppTrigger = !currentWizard.active && (nlpResult.intent === 'SCHEDULE_APPOINTMENT' || isAppointmentIntent(query)) && nlpResult.intent !== 'QUERY_APPOINTMENTS';

    if (currentWizard.active || isAppTrigger) {
      // Opción de cancelación
      if (lower === 'cancelar' || lower === 'salir' || lower === 'no' || lower.includes('cancelar cita') || lower.includes('no agendes') || nlpResult.intent === 'CANCEL_ACTION') {
        setAppointmentWizard({ active: false, step: 'ask_name' });
        const cancelReply = "Operación de agendamiento cancelada. ¿En qué más puedo ayudarte?";
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: cancelReply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        speak(cancelReply);
        return;
      }

      let clientName = currentWizard.clientName;
      let date = currentWizard.date;
      let time = currentWizard.time;
      let interest = currentWizard.interest;

      if (!currentWizard.active) {
        // Primera invocación (ej: "agendame una cita" o "agendame una cita con Diego para mañana a las 16hs por un ambo")
        const extracted = extractEntitiesFromText(query, allKnownClients, false);
        const validNlpName = isValidClientName(nlpResult.entities?.clientName) ? nlpResult.entities?.clientName : undefined;
        const validExtractedName = isValidClientName(extracted.clientName) ? extracted.clientName : undefined;
        clientName = validNlpName || validExtractedName;
        date = nlpResult.entities?.date || extracted.date;
        time = nlpResult.entities?.time || extracted.time;
        interest = nlpResult.entities?.interest || extracted.interest;
      } else {
        // Flujo paso a paso interactivo ya activo
        if (currentWizard.step === 'ask_name') {
          const cleanName = cleanSpokenClientName(query, allKnownClients);
          if (isValidClientName(cleanName)) {
            clientName = cleanName.toUpperCase();
          } else {
            // Sentido común: si no es un nombre real (ej: "para", "mañana", "no sé", etc.)
            const reply = "Ese no parece un nombre de persona válido, señor. ¿A nombre de qué cliente agendamos la cita?";
            setMessages(prev => [
              ...prev,
              {
                id: `msg-jarvis-${Date.now()}`,
                sender: 'jarvis',
                text: reply,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              }
            ]);
            speak(reply);
            return;
          }
        } else if (currentWizard.step === 'ask_date') {
          const parsedDate = parseDateString(query) || nlpResult.entities?.date;
          if (parsedDate) {
            date = parsedDate;
          }
        } else if (currentWizard.step === 'ask_time') {
          const parsedTime = parseTimeString(query, true) || nlpResult.entities?.time;
          if (parsedTime) {
            time = parsedTime;
          }
        } else if (currentWizard.step === 'ask_interest') {
          const cleanInt = query.replace(/^(el\s+motivo\s+es|es\s+por|por\s+motivo|interes\s*:?|consulta\s+por)\s+/i, '').trim();
          if (cleanInt.length >= 2) {
            interest = cleanInt;
          }
        }
      }

      // Predecir el siguiente dato faltante
      if (!clientName || !isValidClientName(clientName)) {
        setAppointmentWizard({ active: true, step: 'ask_name', date, time, interest });
        const reply = "¿A nombre de qué cliente agendamos la cita?";
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        speak(reply, "Dale, ¿a nombre de quién agendamos la cita?");
        return;
      }

      if (!date) {
        setAppointmentWizard({ active: true, step: 'ask_date', clientName, time, interest });
        const reply = `Anotado ${formatSpokenName(clientName)}. ¿Qué día sería la cita?`;
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        speak(reply, `Anotado ${formatSpokenName(clientName)}. ¿Para qué día la agendamos?`);
        return;
      }

      if (!time) {
        setAppointmentWizard({ active: true, step: 'ask_time', clientName, date, interest });
        const reply = "Anotado. ¿A qué hora?";
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        speak(reply, "Bárbaro, ¿a qué hora te queda bien?");
        return;
      }

      if (!interest) {
        setAppointmentWizard({ active: true, step: 'ask_interest', clientName, date, time });
        const reply = "Anotado. ¿Cuál es el motivo de la consulta?";
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        speak(reply, "Anotado, ¿y qué motivo o prenda le pongo?");
        return;
      }

      // ¡TODOS LOS 4 DATOS ESTÁN LISTOS!
      const newApp: ProspectAppointment = {
        id: `APP-${Date.now()}`,
        clientName: clientName.toUpperCase(),
        date: date,
        time: time,
        interest: interest,
        status: 'confirmada',
        notes: 'Agendado predictivamente por Jarvis Voice',
        createdAt: new Date().toISOString(),
        createdBy: currentUser?.initial || 'T'
      };

      setAppointmentWizard({ active: false, step: 'ask_name' });

      try {
        await saveProspectAppointmentData(newApp);
        const displayDate = formatNaturalDate(newApp.date);
        const reply = `Cita agendada para ${formatSpokenName(newApp.clientName)} el ${displayDate} a las ${newApp.time} hs por ${newApp.interest}.`;
        const spokenReply = `¡Listo! Ya te agendé la cita para ${formatSpokenName(newApp.clientName)} el ${displayDate} a las ${newApp.time} por ${newApp.interest}.`;
        
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'appointment_created',
              title: `Cita Agendada: ${formatSpokenName(newApp.clientName)}`,
              subtitle: `${displayDate} a las ${newApp.time} hs • ${newApp.interest}`,
              targetTab: 'agenda'
            }
          }
        ]);
        speak(reply, spokenReply);
        return;
      } catch (err: any) {
        const errReply = `Error al guardar la cita en la base de datos: ${err.message}`;
        setMessages(prev => [...prev, { id: `msg-jarvis-${Date.now()}`, sender: 'jarvis', text: errReply, timestamp: '' }]);
        speak(errReply);
        return;
      }
    }

    // =============================================================
    // 1. CONSULTAS DE FECHA Y HORA EN TIEMPO REAL (QUÉ DÍA ES HOY / QUÉ HORA ES)
    // =============================================================
    const isTimeInquiry = 
      (nlpResult.intent === 'QUERY_TIME_DATE' && (lower.includes('hora') || lower.includes('tiempo'))) ||
      /\b(que hora es|qué hora es|la hora|que hora tenes|qué hora tenés|me decis la hora|me decís la hora|que hora tenemos|hora actual|decime la hora|decir la hora)\b/i.test(lower);

    const isDateInquiry = 
      nlpResult.intent === 'QUERY_TIME_DATE' ||
      /\b(que dia es hoy|qué día es hoy|que fecha es|qué fecha es|en que dia estamos|en qué día estamos|que dia de la semana|cual es la fecha|cuál es la fecha|fecha de hoy|que dia del mes|qué día del mes|que mes estamos|qué mes estamos|en que mes estamos|en qué mes estamos|en que ano estamos|en qué año estamos|que anio es|qué año es)\b/i.test(lower);

    if (isTimeInquiry) {
      const timeInfo = getFormattedCurrentTime();
      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: timeInfo.naturalText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'calendar',
            title: `Hora Actual: ${timeInfo.timeDigital} hs`,
            subtitle: timeInfo.spokenText,
            targetTab: 'agenda'
          }
        }
      ]);
      speak(timeInfo.naturalText, timeInfo.spokenText);
      return;
    }

    if (isDateInquiry) {
      const dateInfo = getFormattedCurrentDate();
      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: dateInfo.naturalText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'calendar',
            title: `Fecha: ${dateInfo.fullDateStr}`,
            subtitle: `Ver agenda del día`,
            targetTab: 'agenda'
          }
        }
      ]);
      speak(dateInfo.naturalText, dateInfo.spokenText);
      return;
    }

    // =============================================================
    // 2. CONSULTA DE COTIZACIÓN DE DÓLAR BLUE
    // =============================================================
    const isDolarInquiry = 
      nlpResult.intent === 'QUERY_DOLAR' ||
      /\b(dolar|dólar|dolar blue|dólar blue|cotizacion|cotización|precio del dolar|precio del dólar|a cuanto esta el dolar|a cuánto está el dólar|dolares|dólares)\b/i.test(lower);

    if (isDolarInquiry) {
      const reply = `La cotización del dólar blue es de $${dolarBlueVenta.toLocaleString('es-AR')} pesos para la venta.`;
      const spokenReply = `El dólar blue cotiza actualmente a ${formatSpokenAmount(dolarBlueVenta)} pesos para la venta.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'balance',
            title: `Dólar Blue Venta: $${dolarBlueVenta.toLocaleString('es-AR')}`,
            subtitle: `Cotización en tiempo real`,
            targetTab: 'balance'
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 3. CONSULTA DE ESTADO GENERAL DEL SISTEMA / TALLER
    // =============================================================
    const isSystemStatusInquiry = 
      nlpResult.intent === 'GENERAL_SYSTEM_STATUS' ||
      /\b(como venimos|cómo venimos|como vamos|cómo vamos|resumen general|estado general|estado del sistema|como esta el taller|cómo está el taller|resumen del taller)\b/i.test(lower);

    if (isSystemStatusInquiry) {
      const activeOrdersCount = orders.filter(o => !o.status.toLowerCase().includes('entregado')).length;
      const ordersWithSaldo = orders.filter(o => (Number(o.saldo) || 0) > 0);
      const totalGlobalDebt = ordersWithSaldo.reduce((sum, o) => sum + (Number(o.saldo) || 0), 0);
      const citasHoy = prospectAppointments.filter(a => a.date === todayStr);

      const reply = `Resumen general de Sastrería Ragucci: Tenemos ${orders.length} pedidos totales (${activeOrdersCount} activos en proceso), ${citasHoy.length} cita(s) para hoy, un saldo por cobrar de $${totalGlobalDebt.toLocaleString('es-AR')} en ${ordersWithSaldo.length} cliente(s), y ${stockItems.length} rollos/telas en inventario.`;
      const spokenReply = `Venimos con ${activeOrdersCount} pedidos activos en proceso, ${citasHoy.length} citas hoy en agenda, y ${ordersWithSaldo.length} clientes con saldo pendiente por cobrar.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'balance',
            title: `Resumen General Ragucci`,
            subtitle: `${activeOrdersCount} activos • ${citasHoy.length} citas hoy • $${totalGlobalDebt.toLocaleString('es-AR')} saldo`,
            targetTab: 'balance'
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 4. IDENTIDAD Y CAPACIDADES DE JARVIS
    // =============================================================
    const isIdentityInquiry = 
      nlpResult.intent === 'QUERY_IDENTITY' ||
      /\b(quien sos|quién sos|como te llamas|cómo te llamás|tu nombre|quien te creo|quién te creó|quien te programo|quién te programó)\b/i.test(lower);

    if (isIdentityInquiry) {
      const reply = `Soy Jarvis, el asistente de inteligencia artificial y cerebro operativo de Sastrería Ragucci. Te ayudo a controlar clientes, pedidos, turnos, stock de telas, talleres y finanzas en tiempo real.`;
      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      speak(reply);
      return;
    }

    const isCapabilitiesInquiry = 
      nlpResult.intent === 'QUERY_CAPABILITIES' ||
      /\b(que podes hacer|qué podés hacer|que haces|qué hacés|en que me podes ayudar|en qué me podés ayudar|como funcionas|cómo funcionás|para que servis|para qué servís|que funciones tenes|qué funciones tenés)\b/i.test(lower);

    if (isCapabilitiesInquiry) {
      const reply = `Conozco todas las operaciones de Sastrería Ragucci. Podés preguntarme por saldos y compras de clientes, agendar citas en el calendario, cargar pedidos de trajes, ver el estado de confección en talleres, consultar ventas del mes, cotizaciones del dólar blue, o preguntarme la hora y la fecha cuando quieras.`;
      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      speak(reply);
      return;
    }

    // =============================================================
    // 2. AUDITORÍA DE BALANCES, RENTABILIDAD FINANCIERA & VENTAS MENSUALES
    // (Sincronización visual completa con la pantalla de Balances y selección de mes)
    // =============================================================
    let requestedMonthIndex: number | null = null;
    MONTH_NAMES.forEach((mName, idx) => {
      if (lower.includes(mName)) {
        requestedMonthIndex = idx;
      }
    });

    if (requestedMonthIndex === null) {
      if (lower.includes('este mes') || lower.includes('mes actual') || lower.includes('mes en curso')) {
        requestedMonthIndex = currentMonthIndex;
      } else if (lower.includes('mes pasado') || lower.includes('mes anterior') || lower.includes('ultimo mes') || lower.includes('último mes')) {
        requestedMonthIndex = (currentMonthIndex - 1 + 12) % 12;
      } else if (conversationContextRef.current.activeTopic === 'balance' && conversationContextRef.current.focusedMonth) {
        // Heredar mes del turno anterior en contexto
        requestedMonthIndex = parseInt(conversationContextRef.current.focusedMonth, 10) - 1;
      }
    }

    const hasMonthOrPeriod = 
      requestedMonthIndex !== null || 
      lower.includes('mes') || 
      lower.includes('periodo') || 
      lower.includes('período') || 
      lower.includes('balance') ||
      lower.includes('balances') ||
      lower.includes('rentabilidad') ||
      lower.includes('año') ||
      lower.includes('ano');

    const isBalanceOrSalesQuery = 
      nlpResult.intent === 'QUERY_MONTH_SALES' ||
      nlpResult.intent === 'QUERY_METRICS' ||
      lower.includes('balance') || 
      lower.includes('balances') || 
      lower.includes('rentabilidad') || 
      lower.includes('ganancia neta') ||
      lower.includes('flujo de caja') ||
      (
        (
          lower.includes('cuanto') || 
          lower.includes('cuánto') || 
          lower.includes('vendimos') || 
          lower.includes('ventas') || 
          lower.includes('venta') || 
          lower.includes('vendio') || 
          lower.includes('vendió') || 
          lower.includes('facturacion') || 
          lower.includes('facturación') ||
          lower.includes('ganancia') ||
          lower.includes('ganancias') ||
          lower.includes('dinero real') ||
          lower.includes('recaudo') ||
          lower.includes('recaudamos') ||
          lower.includes('recaudado') ||
          lower.includes('ingreso') ||
          lower.includes('ingresos') ||
          lower.includes('ingresado') ||
          lower.includes('pendiente a cobrar') ||
          lower.includes('pendiente de cobro')
        ) && hasMonthOrPeriod
      );

    if (isBalanceOrSalesQuery) {
      // 1. Determinar el mes y año objetivo
      const targetMonthIdx = requestedMonthIndex !== null ? requestedMonthIndex : currentMonthIndex;
      const targetMonthName = MONTH_NAMES[targetMonthIdx];
      const targetMonthNumStr = (targetMonthIdx + 1).toString();

      const yearMatch = lower.match(/\b(202[0-9])\b/);
      const targetYearStr = yearMatch ? yearMatch[1] : new Date().getFullYear().toString();

      // 2. Ingresar inmediatamente al módulo de Balances en pantalla y posicionar el filtro de mes/año
      setActiveTab('balance');
      setBalanceFilterMonth(targetMonthNumStr);
      if (targetYearStr) {
        setBalanceFilterYear(targetYearStr);
      }

      // Registrar en memoria de contexto conversacional multi-turno
      conversationContextRef.current.activeTopic = 'balance';
      conversationContextRef.current.focusedMonth = targetMonthNumStr;
      conversationContextRef.current.focusedMonthName = targetMonthName;
      conversationContextRef.current.focusedYear = targetYearStr;

      // 3. Calcular las métricas auditadas exactas del BalanceDashboard
      const balanceMetrics = calculateDetailedBalanceMetrics(
        orders,
        cashMovements,
        financialCommitments,
        config,
        dolarBlueVenta,
        targetYearStr,
        targetMonthNumStr
      );

      const ventaStr = `$${balanceMetrics.ventaBrutaTotal.toLocaleString('es-AR')}`;
      const ingresoStr = `$${balanceMetrics.dineroRealIngresado.toLocaleString('es-AR')}`;
      const pendienteStr = `$${balanceMetrics.pendienteACobrar.toLocaleString('es-AR')}`;
      const gananciaStr = `$${balanceMetrics.gananciaNetaReal.toLocaleString('es-AR')}`;
      const cantVentas = balanceMetrics.cantidadOrdenes;

      // Detectar si el usuario consultó puntualmente por una métrica específica
      let specificFocusIntro = '';
      let specificSpokenFocus = '';
      if (lower.includes('ganancia')) {
        specificFocusIntro = `La **Ganancia Neta Real** de **${targetMonthName.toUpperCase()}** es de **${gananciaStr}**.\n\n`;
        specificSpokenFocus = `La ganancia neta real de ${targetMonthName} fue de ${formatSpokenAmount(balanceMetrics.gananciaNetaReal)}. `;
      } else if (lower.includes('dinero real') || lower.includes('ingresado') || lower.includes('recaudado')) {
        specificFocusIntro = `El **Dinero Real Ingresado** a caja en **${targetMonthName.toUpperCase()}** es de **${ingresoStr}**.\n\n`;
        specificSpokenFocus = `El dinero real ingresado en ${targetMonthName} fue de ${formatSpokenAmount(balanceMetrics.dineroRealIngresado)}. `;
      } else if (lower.includes('pendiente') || lower.includes('cobrar') || lower.includes('falta cobrar')) {
        specificFocusIntro = `El monto **Pendiente a Cobrar** de **${targetMonthName.toUpperCase()}** es de **${pendienteStr}**.\n\n`;
        specificSpokenFocus = `El saldo pendiente a cobrar de ${targetMonthName} es de ${formatSpokenAmount(balanceMetrics.pendienteACobrar)}. `;
      } else if (lower.includes('venta') || lower.includes('vendio') || lower.includes('vendió') || lower.includes('vendimos')) {
        specificFocusIntro = `La **Venta Bruta Total** en **${targetMonthName.toUpperCase()}** fue de **${ventaStr}** en ${cantVentas} orden${cantVentas === 1 ? '' : 'es'}.\n\n`;
        specificSpokenFocus = `La venta bruta total en ${targetMonthName} fue de ${formatSpokenAmount(balanceMetrics.ventaBrutaTotal)} en ${cantVentas} ventas. `;
      }

      const reply = `${specificFocusIntro}Auditoría del **Balance de Rentabilidad Financiera** para **${targetMonthName.toUpperCase()} ${targetYearStr}**, señor:

• **Venta Bruta Total:** ${ventaStr} (${cantVentas} orden${cantVentas === 1 ? '' : 'es'})
• **Pendiente a Cobrar:** ${pendienteStr}
• **Dinero Real Ingresado:** ${ingresoStr}
• **Ganancia Neta Real:** ${gananciaStr}

He seleccionado el mes de **${targetMonthName.toUpperCase()}** en el módulo de Balances para que pueda apreciar todos los indicadores en vivo en pantalla.`;

      const spokenReply = specificSpokenFocus
        ? `${specificSpokenFocus}Mes desplegado en pantalla.`
        : `En ${targetMonthName}, venta bruta de ${formatSpokenAmount(balanceMetrics.ventaBrutaTotal)} y ganancia de ${formatSpokenAmount(balanceMetrics.gananciaNetaReal)}.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'balance',
            title: `Balance: ${targetMonthName.toUpperCase()} ${targetYearStr}`,
            subtitle: `Venta: ${ventaStr} • Ganancia Neta: ${gananciaStr}`,
            targetTab: 'balance',
            details: [
              { label: 'Venta Bruta Total', value: ventaStr, color: 'emerald', highlight: true },
              { label: 'Pendiente a Cobrar', value: pendienteStr, color: 'rose' },
              { label: 'Dinero Real Ingresado', value: ingresoStr, color: 'sky' },
              { label: 'Ganancia Neta Real', value: gananciaStr, color: 'amber' }
            ],
            chips: [
              { label: 'Ver Flujo de Caja', actionQuery: 'flujo de caja' },
              { label: 'Ver Desglose de Gastos', actionQuery: 'gastos fijos' },
              { label: 'Ver Metas y Retiros', actionQuery: 'metas de venta' }
            ]
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 5. MOTOR DE CONSULTA DE CLIENTES, SALDOS PENDIENTES Y REGISTRO DE PEDIDOS
    // (MÁXIMA PRIORIDAD: Rastreo profundo en pedidos, citas y cuentas por cobrar)
    // =============================================================

    const normQuery = normalizeText(query);
    const stopWords = new Set([
      'cuanto', 'cuánto', 'debe', 'deben', 'deuda', 'deudas', 'pendiente', 'pendientes',
      'saldo', 'saldos', 'mostrar', 'ver', 'buscar', 'historial', 'pedidos', 'pedido',
      'compras', 'compra', 'cliente', 'clientes', 'de', 'del', 'a', 'al', 'el', 'la',
      'los', 'las', 'le', 'les', 'vendimos', 'vendio', 'vendió', 'tiene', 'para',
      'info', 'informacion', 'información', 'que', 'qué', 'por', 'favor', 'dame',
      'decime', 'saber', 'estado', 'cuenta', 'registrado', 'registro', 'quien', 'quién',
      'es', 'son', 'era', 'fue', 'mas', 'más', 'menos', 'mayor', 'menor', 'primero', 'primer',
      'segundo', 'tercero', 'top', 'total', 'totales', 'cual', 'cuál', 'cuales', 'cuáles',
      'un', 'una', 'unos', 'unas', 'ranking', 'todos', 'todas', 'tienen', 'alguno', 'alguien',
      'me', 'te', 'se', 'nos', 'os', 'dar', 'decir', 'deudores',
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre',
      'octubre', 'noviembre', 'diciembre', 'mes', 'meses', 'año', 'ano', 'en'
    ]);

    const isTopDebtorQuery = 
      nlpResult.intent === 'QUERY_TOP_DEBTOR' ||
      /\b(el\s+que\s+m[aá]s\s+debe|qui[eé]n\s+debe\s+m[aá]s|qui[eé]n\s+es\s+el\s+que\s+m[aá]s|mayor\s+deudor|mayor\s+deuda|m[aá]s\s+deuda|m[aá]s\s+endeudado|m[aá]s\s+saldo|cliente\s+con\s+m[aá]s\s+deuda|cliente\s+que\s+m[aá]s\s+debe|top\s+deudor|mayor\s+saldo|m[aá]ximo\s+deudor|deuda\s+m[aá]s\s+alta|saldo\s+m[aá]s\s+alto)\b/i.test(normQuery) ||
      (/\b(qui[eé]n|cu[aá]l)\b/i.test(normQuery) && /\b(m[aá]s\s+debe|debe\s+m[aá]s|mayor\s+deuda|mayor\s+saldo)\b/i.test(normQuery));

    const isLeastDebtorQuery =
      /\b(el\s+que\s+menos\s+debe|qui[eé]n\s+debe\s+menos|qui[eé]n\s+es\s+el\s+que\s+menos|menor\s+deudor|menor\s+deuda|menos\s+deuda|menos\s+saldo|cliente\s+con\s+menos\s+deuda|cliente\s+que\s+menos\s+debe|deuda\s+m[aá]s\s+baja|saldo\s+m[aá]s\s+bajo)\b/i.test(normQuery) ||
      (/\b(qui[eé]n|cu[aá]l)\b/i.test(normQuery) && /\b(menos\s+debe|debe\s+menos|menor\s+deuda|menor\s+saldo)\b/i.test(normQuery));

    const isDebtInquiry = 
      nlpResult.intent === 'QUERY_CLIENT_DEBT' ||
      nlpResult.intent === 'QUERY_ALL_DEBTS' ||
      nlpResult.intent === 'QUERY_TOP_DEBTOR' ||
      isTopDebtorQuery ||
      isLeastDebtorQuery ||
      /\b(debe|deben|deuda|deudas|saldo|saldos|pendiente|pendientes|adeuda|adeudan|cobrar)\b/i.test(query);

    const isClientHistoryInquiry =
      nlpResult.intent === 'QUERY_CLIENT_HISTORY' ||
      /\b(vendimos|vendio|vendió|compro|compró|compras|historial|pedidos?|prenda|prendas|trajes?|sacos?|confeccionamos)\b/i.test(query);

    const isFabricInquiry =
      nlpResult.intent === 'QUERY_FABRICS' ||
      /\b(tela|telas|forrer[ií]a|forreria|forro|insumo|insumos|pa[ñn]o|paños|genero|género)\b/i.test(query);

    const isDateSaleInquiry =
      /\b(cu[aá]ndo\s+fue|qu[eé]\s+fecha\s+fue|fecha\s+de\s+venta|cu[aá]ndo\s+compr[oó]|cu[aá]ndo\s+se\s+vendi[oó]|d[ií]a\s+de\s+la\s+venta|fecha\s+del\s+pedido)\b/i.test(query) ||
      (/\bcu[aá]ndo\b/i.test(query) && /\b(venta|pedido|orden|compr[oó])\b/i.test(query));

    const isPartnerQuery =
      nlpResult.intent === 'QUERY_PARTNER_WITHDRAWALS' ||
      (/\b(retiro|retiros|sueldo|sueldos|cobro|ganancia)\b/i.test(query) && /\b(socio|socios|charly|lu|lucas)\b/i.test(query)) ||
      (/\b(charly)\b/i.test(query) && /\b(retiro|sueldo|cuanto\s+saca|cuanto\s+cobra)\b/i.test(query));

    // Extraer tokens relevantes del query que podrían ser el nombre del cliente
    const queryTokens = normQuery.split(/\s+/).filter(t => t.length >= 2 && !stopWords.has(t));

    // A. BÚSQUEDA DE CLIENTE ESPECÍFICO EN EL REGISTRO DE PEDIDOS Y BASE DE DATOS
    let matchedClientName: string | null = null;
    let bestScore = 0;

    // 0) Detección de Corrección Activa (ej: "No, me refería a Diego Lugones", "No, te pregunté por Torres Juan")
    const isCorrection = 
      nlpResult.intent === 'CORRECT_ACTIVE_SUBJECT' ||
      /(?:no,?\s*(?:me referia|me refería|te referias|te referías|te pregunte|te pregunté|te pedi|te pedí|hablaba|era|es|quise decir|me refiero|estoy hablando|hablo))\s+(?:a|de|por|del cliente|de la persona)?\s*([a-z\s]+)/i.test(normQuery) ||
      /(?:no\s*,\s*es\s+para|no\s*,\s*es|no\s+es\s+ese\s*,\s*es)\s+([a-z\s]+)/i.test(normQuery);

    const correctionMatch = normQuery.match(/(?:no,?\s*(?:me referia|me refería|te referias|te referías|te pregunte|te pregunté|te pedi|te pedí|hablaba|era|es|quise decir|me refiero|estoy hablando|hablo))\s+(?:a|de|por|del cliente|de la persona)?\s*([a-z\s]+)/i) ||
      normQuery.match(/(?:no\s*,\s*es\s+para|no\s*,\s*es|no\s+es\s+ese\s*,\s*es)\s+([a-z\s]+)/i);

    if (correctionMatch && correctionMatch[1]) {
      const rawCorrected = correctionMatch[1].trim();
      for (const clientName of allKnownClients) {
        const normClient = normalizeText(clientName);
        if (rawCorrected.includes(normClient) || normClient.includes(rawCorrected)) {
          matchedClientName = clientName;
          bestScore = 100;
          break;
        }
      }
      if (!matchedClientName && rawCorrected.length >= 2) {
        matchedClientName = rawCorrected.toUpperCase();
        bestScore = 95;
      }
    }

    // 1) Intentar match por entidad extraída por IA Gemini
    if (!matchedClientName && nlpResult.entities?.clientName) {
      const targetNorm = normalizeText(nlpResult.entities.clientName);
      for (const clientName of allKnownClients) {
        const normClient = normalizeText(clientName);
        if (normClient === targetNorm) {
          matchedClientName = clientName;
          bestScore = 100;
          break;
        } else if (normClient.includes(targetNorm) || targetNorm.includes(normClient)) {
          matchedClientName = clientName;
          bestScore = 90;
        }
      }
      if (!matchedClientName && targetNorm.length >= 2) {
        matchedClientName = nlpResult.entities.clientName.toUpperCase();
        bestScore = 85;
      }
    }

    // 2) Búsqueda exhaustiva por tokens y similitud semántica sobre todos los clientes conocidos
    if (!matchedClientName || bestScore < 80) {
      for (const clientName of allKnownClients) {
        const normClient = normalizeText(clientName);
        const clientTokens = normClient.split(/\s+/).filter(t => t.length >= 2);

        let score = 0;
        if (normQuery === normClient) {
          score = 100;
        } else if (normQuery.includes(normClient)) {
          score = 95;
        } else if (normClient.includes(normQuery) && normQuery.length >= 3) {
          score = 85;
        } else if (clientTokens.length > 0 && clientTokens.every(ct => normQuery.includes(ct))) {
          score = 90;
        } else if (queryTokens.length > 0 && queryTokens.every(qt => normClient.includes(qt))) {
          score = 85;
        } else if (queryTokens.length > 0 && queryTokens.some(qt => qt.length >= 3 && clientTokens.includes(qt))) {
          score = 70;
        }

        if (score > bestScore) {
          bestScore = score;
          matchedClientName = clientName;
        }
      }
    }

    // 3) Si no se detectó nombre explícito, buscar pronombres anafóricos o preguntas de seguimiento para heredar el cliente activo
    const currentFocusedClient = conversationContextRef.current.focusedClient || activeClientRef.current;
    const isSuperlativeOrList = isTopDebtorQuery || isLeastDebtorQuery || /\b(qui[eé]n|cu[aá]l|cu[aá]les|todos|todas|lista|ranking|m[aá]s|menos|mayor|menor|deudores)\b/i.test(normQuery);
    const hasPronounOrRef = /\b(el|él|ella|ese|este|le|lo|la|su|sus|compro|compró|vendio|vendió|vendimos|debe|deben|saldo|deuda|pedido|orden|confeccion|confección|prueba|entrega|saco|traje|ambo|prenda|cuanto|cuánto|tela|telas|forrer|insumo|paño|cuando|cuándo|fecha|cita|turno|hora)\b/i.test(normQuery);
    if (!isSuperlativeOrList && !matchedClientName && currentFocusedClient && (hasPronounOrRef || isClientHistoryInquiry || isDebtInquiry || isFabricInquiry || isDateSaleInquiry || normQuery.startsWith('y ') || normQuery.startsWith('e '))) {
      matchedClientName = currentFocusedClient;
      bestScore = 95;
    }

    // SI ENCONTRAMOS UN CLIENTE ESPECÍFICO
    if (!isPartnerQuery && (matchedClientName && bestScore >= 70)) {
      // Guardar en memoria de contexto para los siguientes turnos de la conversación
      setActiveClient(matchedClientName);
      activeClientRef.current = matchedClientName;
      conversationContextRef.current.activeTopic = 'client';
      conversationContextRef.current.focusedClient = matchedClientName;

      const clientOrders = orders.filter(
        o => o.client && (
          normalizeText(o.client) === normalizeText(matchedClientName!) ||
          normalizeText(o.client).includes(normalizeText(matchedClientName!)) ||
          normalizeText(matchedClientName!).includes(normalizeText(o.client)) ||
          (queryTokens.length > 0 && queryTokens.every(qt => normalizeText(o.client).includes(qt)))
        )
      );

      const clientApps = prospectAppointments.filter(
        a => a.clientName && (
          normalizeText(a.clientName) === normalizeText(matchedClientName!) ||
          normalizeText(a.clientName).includes(normalizeText(matchedClientName!)) ||
          normalizeText(matchedClientName!).includes(normalizeText(a.clientName))
        )
      );

      const totalVendido = clientOrders.reduce((sum, o) => sum + (Number(o.sale) || 0), 0);
      const totalSena = clientOrders.reduce((sum, o) => sum + (Number(o.sena) || 0), 0);
      const totalSaldo = clientOrders.reduce((sum, o) => sum + (Number(o.saldo) || 0), 0);
      const correctionPrefix = isCorrection ? 'Mis disculpas por la imprecisión, señor. ' : '';

      // CASO A0.1: CONSULTA DE TELAS, FORRERÍAS E INSUMOS (CON DESAMBIGUACIÓN PROACTIVA)
      if (isFabricInquiry) {
        const allGarments: IndexedGarment[] = [];
        clientOrders.forEach(ord => {
          allGarments.push(...extractIndexedGarments(ord));
        });

        if (allGarments.length === 0) {
          const reply = `${correctionPrefix}No encontré prendas registradas para ${formatSpokenName(matchedClientName)} en el registro.`;
          setMessages(prev => [
            ...prev,
            {
              id: `msg-jarvis-${Date.now()}`,
              sender: 'jarvis',
              text: reply,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }
          ]);
          speak(reply);
          return;
        }

        // Si el usuario ya especificó la prenda en la misma consulta (ej: "qué tela usó Blanco Jose para el sobretodo")
        const normQ = normalizeText(query);
        const specificGarment = allGarments.find(g => {
          const normDesc = normalizeText(g.description);
          const tokens = normDesc.split(' ').filter(t => t.length > 2);
          return tokens.some(tok => normQ.includes(tok));
        });

        if (specificGarment) {
          let insumoDesc = '';
          const hasTela = specificGarment.tela && specificGarment.tela !== 'Sin Especificar';
          const hasForreria = specificGarment.forreria && specificGarment.forreria !== 'Sin Especificar';

          if (hasTela && hasForreria) {
            insumoDesc = `tiene tela ${specificGarment.proveedorTela !== 'Sin Especificar' ? `${specificGarment.proveedorTela} ` : ''}'${specificGarment.tela}' y forrería ${specificGarment.proveedorForreria !== 'Sin Especificar' ? `${specificGarment.proveedorForreria}: ` : ''}'${specificGarment.forreria}'.`;
          } else if (hasForreria) {
            insumoDesc = `tiene asignada forrería ${specificGarment.proveedorForreria !== 'Sin Especificar' ? `${specificGarment.proveedorForreria}: ` : ''}'${specificGarment.forreria}'.`;
          } else if (hasTela) {
            insumoDesc = `tiene tela asignada ${specificGarment.proveedorTela !== 'Sin Especificar' ? `${specificGarment.proveedorTela}: ` : ''}'${specificGarment.tela}'.`;
          } else {
            insumoDesc = `los insumos figuran como 'Sin Especificar' o pendientes de elección.`;
          }

          const dateStr = formatDateDDMMAAAA(specificGarment.orderDate);
          const reply = `${correctionPrefix}Para el ${specificGarment.description} de ${formatSpokenName(matchedClientName)}${dateStr !== 'Sin Fecha' ? ` (orden del ${dateStr})` : ''}, ${insumoDesc} Estado actual: ${specificGarment.status.toLowerCase()}.`;

          setMessages(prev => [
            ...prev,
            {
              id: `msg-jarvis-${Date.now()}`,
              sender: 'jarvis',
              text: reply,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              actionCard: {
                type: 'registro',
                title: `${specificGarment.description}: ${specificGarment.tela !== 'Sin Especificar' ? specificGarment.tela : specificGarment.forreria}`,
                subtitle: `Cliente: ${formatSpokenName(matchedClientName)} • ${specificGarment.status}`,
                targetTab: 'registro'
              }
            }
          ]);
          speak(reply);
          return;
        }

        // Si tiene una sola prenda en su haber
        if (allGarments.length === 1) {
          const g = allGarments[0];
          let insumoDesc = '';
          const hasTela = g.tela && g.tela !== 'Sin Especificar';
          const hasForreria = g.forreria && g.forreria !== 'Sin Especificar';

          if (hasTela && hasForreria) {
            insumoDesc = `tiene tela ${g.proveedorTela !== 'Sin Especificar' ? `${g.proveedorTela} ` : ''}'${g.tela}' y forrería ${g.proveedorForreria !== 'Sin Especificar' ? `${g.proveedorForreria}: ` : ''}'${g.forreria}'.`;
          } else if (hasForreria) {
            insumoDesc = `tiene asignada forrería ${g.proveedorForreria !== 'Sin Especificar' ? `${g.proveedorForreria}: ` : ''}'${g.forreria}'.`;
          } else if (hasTela) {
            insumoDesc = `tiene tela asignada ${g.proveedorTela !== 'Sin Especificar' ? `${g.proveedorTela}: ` : ''}'${g.tela}'.`;
          } else {
            insumoDesc = `los insumos figuran como 'Sin Especificar' o pendientes de elección.`;
          }

          const dateStr = formatDateDDMMAAAA(g.orderDate);
          const reply = `${correctionPrefix}Para el ${g.description} de ${formatSpokenName(matchedClientName)}${dateStr !== 'Sin Fecha' ? ` (orden del ${dateStr})` : ''}, ${insumoDesc} Estado actual: ${g.status.toLowerCase()}.`;

          setMessages(prev => [
            ...prev,
            {
              id: `msg-jarvis-${Date.now()}`,
              sender: 'jarvis',
              text: reply,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              actionCard: {
                type: 'registro',
                title: `${g.description}: ${g.tela !== 'Sin Especificar' ? g.tela : g.forreria}`,
                subtitle: `Cliente: ${formatSpokenName(matchedClientName)} • ${g.status}`,
                targetTab: 'registro'
              }
            }
          ]);
          speak(reply);
          return;
        }

        // CASO CANÓNICO 1: Desambiguación proactiva cuando hay múltiples prendas
        const orderDates = [...new Set(allGarments.map(g => g.orderDate).filter(Boolean))];
        const dateFormatted = orderDates.length > 0 ? formatDateDDMMAAAA(orderDates[0]) : '';
        const garmentNames = allGarments.map(g => g.description);
        const formattedGarmentList = garmentNames.length === 2
          ? `un ${garmentNames[0]} y un ${garmentNames[1]}`
          : garmentNames.map(g => `un ${g}`).join(', ');

        const reply = `${formatSpokenName(matchedClientName)} tiene registradas varias prendas${dateFormatted ? ` el ${dateFormatted}` : ''}: ${formattedGarmentList}. ¿Para cuál de los dos necesitás saber la tela o forrería?`;

        setPendingClarification({
          type: 'fabric_choice',
          clientName: matchedClientName,
          garments: allGarments
        });
        pendingClarificationRef.current = {
          type: 'fabric_choice',
          clientName: matchedClientName,
          garments: allGarments
        };

        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'registro',
              title: `${formatSpokenName(matchedClientName)}: ${allGarments.length} prendas registradas`,
              subtitle: `Elegí: ${garmentNames.join(' | ')}`,
              targetTab: 'registro',
              chips: allGarments.map(g => ({
                label: `🧥 ${g.description}`,
                actionQuery: `Para el ${g.description.toLowerCase()}`
              }))
            }
          }
        ]);
        speak(reply);
        return;
      }

      // CASO A0.2: CONSULTA DE FECHA DE VENTA, ESTADO FINANCIERO Y PRENDAS (CASO CANÓNICO 2)
      if (isDateSaleInquiry) {
        if (clientOrders.length === 0) {
          const reply = `${correctionPrefix}No encontré ventas registradas para ${formatSpokenName(matchedClientName)} en el sistema.`;
          setMessages(prev => [
            ...prev,
            {
              id: `msg-jarvis-${Date.now()}`,
              sender: 'jarvis',
              text: reply,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }
          ]);
          speak(reply);
          return;
        }

        const latestOrder = [...clientOrders].sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
        const orderDateStr = formatDateDDMMAAAA(latestOrder.date);
        const deliveryDateStr = formatDateDDMMAAAA(latestOrder.deliveryDate);
        const totalSale = Number(latestOrder.sale) || 0;
        const currentSaldo = Number(latestOrder.saldo) || 0;

        const garments = extractIndexedGarments(latestOrder);
        const garmentsDesc = garments.map(g => {
          const detail = g.forreria && g.forreria !== 'Sin Especificar'
            ? ` (Forrería ${g.forreria}${g.proveedorForreria !== 'Sin Especificar' ? ` ${g.proveedorForreria}` : ''})`
            : (g.tela && g.tela !== 'Sin Especificar' ? ` (Tela ${g.tela})` : '');
          return `${g.description}${detail}`;
        }).join(' y ');

        let financialText = '';
        if (currentSaldo > 0) {
          financialText = `El total fue de $${totalSale.toLocaleString('es-AR')} y mantiene un saldo pendiente de $${currentSaldo.toLocaleString('es-AR')}.`;
        } else {
          financialText = `El total fue de $${totalSale.toLocaleString('es-AR')} y la cuenta está completamente saldada.`;
        }

        const deliveryText = deliveryDateStr !== 'Sin Fecha' ? ` (entrega pactada para el ${deliveryDateStr})` : '';
        const reply = `${correctionPrefix}La venta fue el ${orderDateStr}${deliveryText}. ${financialText} Incluye ${garmentsDesc || 'las prendas del pedido'}.`;
        const spokenReply = `La venta fue el ${orderDateStr}${deliveryText}. ${financialText}`;

        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'registro',
              title: `${formatSpokenName(matchedClientName)}: Venta ${orderDateStr}`,
              subtitle: `Total: $${totalSale.toLocaleString('es-AR')} • Saldo: $${currentSaldo.toLocaleString('es-AR')}`,
              targetTab: 'registro'
            }
          }
        ]);
        speak(reply, spokenReply);
        return;
      }

      // CASO A1: CONSULTA DE SALDO / DEUDA DEL CLIENTE
      if (isDebtInquiry || (!isClientHistoryInquiry && totalSaldo > 0 && !isCorrection)) {
        let reply = '';
        let spokenReply = '';
        if (clientOrders.length > 0) {
          if (totalSaldo > 0) {
            if (clientOrders.length === 1) {
              const ord = clientOrders[0];
              const prodInfo = formatOrderProducts(ord);
              reply = `${correctionPrefix}${formatSpokenName(matchedClientName)} tiene un saldo pendiente de $${totalSaldo.toLocaleString('es-AR')} por su ${prodInfo.detailedList}. Total: $${(ord.sale || 0).toLocaleString('es-AR')} (Seña: $${(ord.sena || 0).toLocaleString('es-AR')}, Estado: "${ord.status}").`;
              spokenReply = `${correctionPrefix}${formatSpokenName(matchedClientName)} tiene un saldo pendiente de ${formatSpokenAmount(totalSaldo)} por su ${prodInfo.spokenSummary}, que está en ${ord.status.toLowerCase()}.`;
            } else {
              const pendingOrders = clientOrders.filter(o => (Number(o.saldo) || 0) > 0);
              reply = `${correctionPrefix}${formatSpokenName(matchedClientName)} debe un total de $${totalSaldo.toLocaleString('es-AR')} en ${pendingOrders.length} pedido(s) con saldo pendiente:\n`;
              pendingOrders.forEach((ord, idx) => {
                const prodInfo = formatOrderProducts(ord);
                reply += `• ${prodInfo.detailedList} (${ord.date || 'Sin fecha'}): saldo $${(ord.saldo || 0).toLocaleString('es-AR')} de $${(ord.sale || 0).toLocaleString('es-AR')} (${ord.status})\n`;
              });
              spokenReply = `${correctionPrefix}${formatSpokenName(matchedClientName)} debe en total ${formatSpokenAmount(totalSaldo)} en ${pendingOrders.length} pedidos.`;
            }
          } else {
            const totalItemsCount = clientOrders.reduce((sum, o) => sum + formatOrderProducts(o).itemCount, 0);
            reply = `${correctionPrefix}${formatSpokenName(matchedClientName)} no debe nada. Su cuenta está completamente saldada al día (Total comprado: $${totalVendido.toLocaleString('es-AR')} en ${clientOrders.length} pedido(s) / ${totalItemsCount} prenda(s) y artículos).`;
            spokenReply = `${correctionPrefix}${formatSpokenName(matchedClientName)} no debe nada, tiene su cuenta completamente al día.`;
          }
        } else if (clientApps.length > 0) {
          reply = `${correctionPrefix}${formatSpokenName(matchedClientName)} no registra pedidos con deuda (tiene una cita agendada para el ${formatNaturalDate(clientApps[0].date)} a las ${clientApps[0].time || '16:00'} hs por ${clientApps[0].interest || 'Consulta'}).`;
          spokenReply = `${correctionPrefix}${formatSpokenName(matchedClientName)} no tiene deudas registradas. Tiene una cita agendada para el ${formatNaturalDate(clientApps[0].date)} a las ${clientApps[0].time || '16:00'}.`;
        } else {
          reply = `${correctionPrefix}No encontré pedidos con saldo pendiente para ${formatSpokenName(matchedClientName)} en el registro.`;
          spokenReply = `${correctionPrefix}No encontré pedidos con saldo pendiente para ${formatSpokenName(matchedClientName)}.`;
        }

        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'saldos',
              title: `${formatSpokenName(matchedClientName)}: ${totalSaldo > 0 ? `Debe $${totalSaldo.toLocaleString('es-AR')}` : 'Cuenta Saldada'}`,
              subtitle: totalSaldo > 0 ? `Saldo pendiente de cobro en Registro` : `Total comprado: $${totalVendido.toLocaleString('es-AR')}`,
              targetTab: totalSaldo > 0 ? 'saldos' : 'registro'
            }
          }
        ]);
        speak(reply, spokenReply);
        return;
      }

      // CASO A2: CONSULTA DE HISTORIAL Y VENTAS DEL CLIENTE
      if (clientOrders.length > 0) {
        let reply = '';
        let spokenReply = '';
        if (clientOrders.length === 1) {
          const ord = clientOrders[0];
          const prodInfo = formatOrderProducts(ord);
          reply = `${correctionPrefix}A ${formatSpokenName(matchedClientName)} le vendimos: ${prodInfo.detailedList} el ${formatNaturalDate(ord.date)} por $${(ord.sale || 0).toLocaleString('es-AR')}. Estado actual: "${ord.status}".`;
          if (ord.saldo > 0) {
            reply += ` Tiene un saldo pendiente de $${(ord.saldo || 0).toLocaleString('es-AR')}.`;
          } else {
            reply += ` Cuenta completamente saldada.`;
          }
          spokenReply = `${correctionPrefix}A ${formatSpokenName(matchedClientName)} le vendimos ${prodInfo.spokenSummary} por ${formatSpokenAmount(ord.sale)}, actualmente en ${ord.status.toLowerCase()}.`;
        } else {
          const totalItemsCount = clientOrders.reduce((sum, o) => sum + formatOrderProducts(o).itemCount, 0);
          reply = `${correctionPrefix}A ${formatSpokenName(matchedClientName)} le vendimos ${clientOrders.length} pedido(s) (${totalItemsCount} prendas/artículos en total) por un total acumulado de $${totalVendido.toLocaleString('es-AR')}:\n`;
          clientOrders.forEach((ord, i) => {
            const prodInfo = formatOrderProducts(ord);
            reply += `${i + 1}) ${prodInfo.detailedList} (${ord.date || 'S/F'}) por $${(ord.sale || 0).toLocaleString('es-AR')} (${ord.status})\n`;
          });
          if (totalSaldo > 0) {
            reply += `Saldo total pendiente por cobrar: $${totalSaldo.toLocaleString('es-AR')}.`;
          } else {
            reply += `Cuenta completamente saldada.`;
          }
          spokenReply = `${correctionPrefix}A ${formatSpokenName(matchedClientName)} le vendimos ${totalItemsCount} prendas y artículos por un total de ${formatSpokenAmount(totalVendido)}.`;
        }

        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'orders',
              title: `Cliente: ${formatSpokenName(matchedClientName)} ($${totalVendido.toLocaleString('es-AR')})`,
              subtitle: `${clientOrders.length} pedido(s) registrado(s) • Saldo: $${totalSaldo.toLocaleString('es-AR')}`,
              targetTab: 'registro'
            }
          }
        ]);
        speak(reply, spokenReply);
        return;
      } else if (clientApps.length > 0) {
        const app = clientApps[0];
        const displayDate = formatNaturalDate(app.date);
        const reply = `${formatSpokenName(matchedClientName)} no tiene pedidos de confección registrados aún, pero tiene una cita agendada en el calendario para el ${displayDate} a las ${app.time || '16:00'} hs (${app.interest || 'Consulta'}).`;
        const spokenReply = `${formatSpokenName(matchedClientName)} tiene una cita agendada para el ${displayDate} a las ${app.time || '16:00'} por ${app.interest || 'consulta'}.`;

        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'calendar',
              title: `Cita de ${formatSpokenName(matchedClientName)}`,
              subtitle: `${displayDate} a las ${app.time || '16:00'} hs`,
              targetTab: 'agenda'
            }
          }
        ]);
        speak(reply, spokenReply);
        return;
      }
    }

    // A2. CONSULTA ESPECÍFICA DEL CLIENTE QUE MÁS DEBE / MAYOR DEUDOR / MENOR DEUDOR
    if (!isPartnerQuery && (isTopDebtorQuery || isLeastDebtorQuery)) {
      const ordersWithSaldo = orders.filter(o => (Number(o.saldo) || 0) > 0);
      const totalGlobalDebt = ordersWithSaldo.reduce((sum, o) => sum + (Number(o.saldo) || 0), 0);

      const clientDebts: Record<string, { totalDebt: number; ordersCount: number; orders: typeof orders }> = {};
      ordersWithSaldo.forEach(o => {
        const client = (o.client || 'CLIENTE').toUpperCase();
        const saldo = Number(o.saldo) || 0;
        if (!clientDebts[client]) {
          clientDebts[client] = { totalDebt: 0, ordersCount: 0, orders: [] };
        }
        clientDebts[client].totalDebt += saldo;
        clientDebts[client].ordersCount += 1;
        clientDebts[client].orders.push(o);
      });

      const sortedDebtors = Object.entries(clientDebts).sort((a, b) => b[1].totalDebt - a[1].totalDebt);

      if (sortedDebtors.length === 0) {
        const reply = `No hay clientes con saldo pendiente en el sistema, señor. Todas las cuentas están completamente al día y saldadas.`;
        const spokenReply = `No hay clientes con saldo pendiente en el sistema. Todas las cuentas están al día.`;
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        speak(reply, spokenReply);
        return;
      }

      // Navegar a la sección de saldos para mostrar la planilla
      setActiveTab('saldos');

      const isSecond = /\b(segundo|2do|segunda|puesto\s+2)\b/i.test(normQuery);
      const isThird = /\b(tercero|3ro|tercera|puesto\s+3)\b/i.test(normQuery);
      let targetIndex = 0;
      if (isLeastDebtorQuery) {
        targetIndex = sortedDebtors.length - 1;
      } else if (isThird && sortedDebtors.length >= 3) {
        targetIndex = 2;
      } else if (isSecond && sortedDebtors.length >= 2) {
        targetIndex = 1;
      }

      const [targetClient, targetData] = sortedDebtors[targetIndex];
      const pct = totalGlobalDebt > 0 ? ((targetData.totalDebt / totalGlobalDebt) * 100).toFixed(1) : '0';

      let titleDesc = 'El cliente que más debe actualmente';
      if (isLeastDebtorQuery) titleDesc = 'El cliente con menor saldo pendiente';
      else if (isSecond) titleDesc = 'El segundo cliente que más debe';
      else if (isThird) titleDesc = 'El tercer cliente que más debe';

      let runnerUpText = '';
      let spokenRunnerUp = '';
      if (!isLeastDebtorQuery && targetIndex === 0 && sortedDebtors.length > 1) {
        const [secondClient, secondData] = sortedDebtors[1];
        runnerUpText = `\n\nLe sigue **${formatSpokenName(secondClient)}** con un saldo pendiente de **$${secondData.totalDebt.toLocaleString('es-AR')}**.`;
        spokenRunnerUp = ` Le sigue ${formatSpokenName(secondClient)} con ${formatSpokenAmount(secondData.totalDebt)}.`;
      }

      const reply = `${titleDesc} es **${formatSpokenName(targetClient)}**, con un saldo pendiente de **$${targetData.totalDebt.toLocaleString('es-AR')}** en ${targetData.ordersCount} pedido(s) (representa el ${pct}% del saldo global de $${totalGlobalDebt.toLocaleString('es-AR')}).${runnerUpText}\n\nHe abierto la sección de Saldos en pantalla para su revisión.`;
      const spokenReply = `${titleDesc} es ${formatSpokenName(targetClient)}, con ${formatSpokenAmount(targetData.totalDebt)} pendientes.${spokenRunnerUp}`;

      setActiveClient(targetClient);
      activeClientRef.current = targetClient;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'saldos',
            title: `${formatSpokenName(targetClient)}: $${targetData.totalDebt.toLocaleString('es-AR')}`,
            subtitle: `${targetData.ordersCount} pedido(s) con saldo • Total deudores: ${sortedDebtors.length}`,
            targetTab: 'saldos'
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // B. CONSULTA GLOBAL DE TODOS LOS SALDOS PENDIENTES (GENERAL)
    if (!isPartnerQuery && (nlpResult.intent === 'QUERY_ALL_DEBTS' || (isDebtInquiry && queryTokens.length === 0))) {
      const ordersWithSaldo = orders.filter(o => (Number(o.saldo) || 0) > 0);
      const totalGlobalDebt = ordersWithSaldo.reduce((sum, o) => sum + (Number(o.saldo) || 0), 0);

      // Agrupar por cliente
      const clientDebts: Record<string, number> = {};
      ordersWithSaldo.forEach(o => {
        const client = (o.client || 'CLIENTE').toUpperCase();
        clientDebts[client] = (clientDebts[client] || 0) + (Number(o.saldo) || 0);
      });

      const clientEntries = Object.entries(clientDebts).sort((a, b) => b[1] - a[1]);

      let reply = '';
      let spokenReply = '';
      if (clientEntries.length > 0) {
        reply = `Hay un saldo total pendiente de cobro de $${totalGlobalDebt.toLocaleString('es-AR')} en ${clientEntries.length} cliente(s):\n`;
        clientEntries.slice(0, 5).forEach(([client, debt], i) => {
          reply += `${i + 1}) ${formatSpokenName(client)}: $${debt.toLocaleString('es-AR')}\n`;
        });
        if (clientEntries.length > 5) {
          reply += `... y ${clientEntries.length - 5} cliente(s) más.`;
        }
        const topClient = clientEntries[0];
        spokenReply = `Total a cobrar: ${formatSpokenAmount(totalGlobalDebt)}. El mayor deudor es ${formatSpokenName(topClient[0])} con ${formatSpokenAmount(topClient[1])}.`;
      } else {
        reply = `No hay clientes con saldo pendiente en el sistema. Todas las cuentas están al día y saldadas.`;
        spokenReply = `No hay clientes con saldo pendiente en el sistema. Todas las cuentas están al día.`;
      }

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'saldos',
            title: `Saldos Pendientes: $${totalGlobalDebt.toLocaleString('es-AR')}`,
            subtitle: `${clientEntries.length} cliente(s) con saldo`,
            targetTab: 'saldos'
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // C. SI EL USUARIO PREGUNTÓ EXPLÍCITAMENTE POR UN CLIENTE QUE NO EXISTE EN LA BASE DE DATOS
    if (!isPartnerQuery && (isDebtInquiry || isClientHistoryInquiry) && queryTokens.length > 0) {
      const searchedName = nlpResult.entities?.clientName || queryTokens.join(' ').toUpperCase();
      const reply = `No encontré ningún cliente llamado "${formatSpokenName(searchedName)}" en el registro de pedidos ni en la agenda de Sastrería Ragucci.`;
      const spokenReply = `No encontré ningún registro para ${formatSpokenName(searchedName)} en el sistema.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 2.8 CONSULTAS Y CONTROL VISUAL DE CAJA & CAPITALES (INTERACTIVO)
    // =============================================================
    const isEfectivoQuery = lower.includes('efectivo') || lower.includes('dinero en mano') || lower.includes('plata en mano') || (lower.includes('dinero') && !lower.includes('banco') && !lower.includes('dolar') && !lower.includes('dólar'));
    const isBancoQuery = lower.includes('banco') || lower.includes('mercadopago') || lower.includes('mercado pago') || lower.includes('transferencia');
    const isDolarQuery = (lower.includes('dolar') || lower.includes('dólar') || lower.includes('usd')) && !lower.includes('cotizacion') && !lower.includes('blue') && !lower.includes('precio del dolar');
    const isCapitalTotalQuery = lower.includes('capital total') || lower.includes('total en caja') || lower.includes('arqueo') || lower.includes('cuanto dinero hay') || lower.includes('total de caja');
    const isCajaGeneral = /^(?:caja|control\s+de\s+capitales?|ver\s+caja|abrir\s+caja|como\s+esta\s+la\s+caja|como\s+va\s+la\s+caja|estado\s+de\s+la\s+caja|plata\s+en\s+caja|dinero\s+en\s+caja)$/i.test(lower) || 
      (lower.includes('caja') && !isEfectivoQuery && !isBancoQuery && !isDolarQuery && !isCapitalTotalQuery);

    if (isCajaGeneral || isEfectivoQuery || isBancoQuery || isDolarQuery || isCapitalTotalQuery) {
      const balances = calculateCajaBalances(orders, cashMovements, dolarBlueVenta);
      const totalDolarArs = Math.round(balances.dolar * balances.rate);

      let reply = '';
      let spokenReply = '';
      let cardTitle = '';
      let cardSubtitle = '';
      let details: Array<{ label: string; value: string; color?: string; highlight?: boolean }> = [];

      if (isEfectivoQuery) {
        reply = `En **Caja Efectivo** tenemos actualmente **$${balances.efectivo.toLocaleString('es-AR')}** pesos argentinos en mano.`;
        spokenReply = `En caja efectivo tenemos ${formatSpokenAmount(balances.efectivo)} en mano.`;
        cardTitle = `Caja Efectivo: $${balances.efectivo.toLocaleString('es-AR')}`;
        cardSubtitle = 'Dinero físico disponible en el taller';
        details = [
          { label: 'Caja Efectivo (ARS)', value: `$${balances.efectivo.toLocaleString('es-AR')}`, color: 'emerald', highlight: true },
          { label: 'Banco / MP (ARS)', value: `$${balances.banco.toLocaleString('es-AR')}`, color: 'sky' },
          { label: 'Caja Dólares (USD)', value: `U$D ${balances.dolar.toLocaleString('es-AR')}`, color: 'amber' },
          { label: 'Capital Total', value: `$${balances.totalArsEquivalent.toLocaleString('es-AR')}`, color: 'emerald' }
        ];
      } else if (isBancoQuery) {
        reply = `En **Banco y MercadoPago** el saldo acumulado disponible es de **$${balances.banco.toLocaleString('es-AR')}** pesos argentinos.`;
        spokenReply = `En banco y MercadoPago tenemos un saldo de ${formatSpokenAmount(balances.banco)}.`;
        cardTitle = `Banco / MercadoPago: $${balances.banco.toLocaleString('es-AR')}`;
        cardSubtitle = 'Saldo digital bancario acumulado';
        details = [
          { label: 'Banco / MP (ARS)', value: `$${balances.banco.toLocaleString('es-AR')}`, color: 'sky', highlight: true },
          { label: 'Caja Efectivo (ARS)', value: `$${balances.efectivo.toLocaleString('es-AR')}`, color: 'emerald' },
          { label: 'Caja Dólares (USD)', value: `U$D ${balances.dolar.toLocaleString('es-AR')}`, color: 'amber' },
          { label: 'Capital Total', value: `$${balances.totalArsEquivalent.toLocaleString('es-AR')}`, color: 'emerald' }
        ];
      } else if (isDolarQuery) {
        reply = `En **Caja Dólares** disponemos de **U$D ${balances.dolar.toLocaleString('es-AR')}** (equivalente a **$${totalDolarArs.toLocaleString('es-AR')}** pesos argentinos al tipo de cambio blue de $${balances.rate.toLocaleString('es-AR')}).`;
        spokenReply = `En caja dólares disponemos de ${balances.dolar} dólares, equivalentes a ${formatSpokenAmount(totalDolarArs)} a cotización blue.`;
        cardTitle = `Caja Dólares: U$D ${balances.dolar.toLocaleString('es-AR')}`;
        cardSubtitle = `Equiv. ARS: $${totalDolarArs.toLocaleString('es-AR')} (Cotización Blue: $${balances.rate})`;
        details = [
          { label: 'Caja Dólares (USD)', value: `U$D ${balances.dolar.toLocaleString('es-AR')}`, color: 'amber', highlight: true },
          { label: 'Cotización Blue', value: `$${balances.rate.toLocaleString('es-AR')}`, color: 'slate' },
          { label: 'Equivalente en ARS', value: `$${totalDolarArs.toLocaleString('es-AR')}`, color: 'emerald' },
          { label: 'Capital Total', value: `$${balances.totalArsEquivalent.toLocaleString('es-AR')}`, color: 'emerald' }
        ];
      } else if (isCapitalTotalQuery) {
        reply = `El **Capital Total Consolidado en Caja** es de **$${balances.totalArsEquivalent.toLocaleString('es-AR')}** pesos argentinos.\n\n• **Efectivo en mano:** $${balances.efectivo.toLocaleString('es-AR')}\n• **Banco / MP:** $${balances.banco.toLocaleString('es-AR')}\n• **Dólares (USD):** U$D ${balances.dolar.toLocaleString('es-AR')} (~$${totalDolarArs.toLocaleString('es-AR')})`;
        spokenReply = `El capital total consolidado en caja es de ${formatSpokenAmount(balances.totalArsEquivalent)}, sumando efectivo, banco y dólares.`;
        cardTitle = `Capital Total: $${balances.totalArsEquivalent.toLocaleString('es-AR')}`;
        cardSubtitle = 'Arqueo consolidado neto de todas las cuentas';
        details = [
          { label: 'Efectivo en Mano (ARS)', value: `$${balances.efectivo.toLocaleString('es-AR')}`, color: 'emerald' },
          { label: 'Banco / MP (ARS)', value: `$${balances.banco.toLocaleString('es-AR')}`, color: 'sky' },
          { label: 'Caja Dólares (USD)', value: `U$D ${balances.dolar.toLocaleString('es-AR')} (~$${totalDolarArs.toLocaleString('es-AR')})`, color: 'amber' },
          { label: 'Capital Total Consolidado', value: `$${balances.totalArsEquivalent.toLocaleString('es-AR')}`, color: 'emerald', highlight: true }
        ];
      } else {
        reply = `Acá tenés el estado de **Caja y Control de Capitales**. El Capital Total consolidado es de **$${balances.totalArsEquivalent.toLocaleString('es-AR')}**.\n\n¿Qué querés consultar en detalle? Podés elegir o decirme: **dinero en efectivo**, **saldo en banco/MercadoPago**, **caja en dólares** o el **capital total**.`;
        spokenReply = `Acá tenés la caja del taller. El capital total es de ${formatSpokenAmount(balances.totalArsEquivalent)}. ¿Qué querés consultar? Efectivo en mano, banco, dólares o el total.`;
        cardTitle = `Caja & Control de Capitales`;
        cardSubtitle = `Capital Total: $${balances.totalArsEquivalent.toLocaleString('es-AR')}`;
        details = [
          { label: 'Efectivo (ARS)', value: `$${balances.efectivo.toLocaleString('es-AR')}`, color: 'emerald' },
          { label: 'Banco / MP (ARS)', value: `$${balances.banco.toLocaleString('es-AR')}`, color: 'sky' },
          { label: 'Caja USD', value: `U$D ${balances.dolar.toLocaleString('es-AR')} (~$${totalDolarArs.toLocaleString('es-AR')})`, color: 'amber' },
          { label: 'Capital Total', value: `$${balances.totalArsEquivalent.toLocaleString('es-AR')}`, color: 'emerald', highlight: true }
        ];
      }

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'caja',
            title: cardTitle,
            subtitle: cardSubtitle,
            targetTab: 'capitales',
            details,
            chips: [
              { label: '💵 Dinero en Efectivo', actionQuery: 'dinero en efectivo' },
              { label: '🏦 Saldo en Banco / MP', actionQuery: 'saldo en banco' },
              { label: '💵 Caja en Dólares', actionQuery: 'caja en dolares' },
              { label: '📊 Capital Total', actionQuery: 'capital total en caja' },
              { label: '📋 Ir a Caja', actionQuery: 'abrir capitales' }
            ]
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 2.9 CONSULTAS DE TAREAS & APROVISIONAMIENTO DE TELAS
    // =============================================================
    if (
      lower === 'tareas' || 
      lower === 'ver tareas' || 
      lower === 'abrir tareas' || 
      lower.includes('insumo') || 
      lower.includes('cuello de botella') || 
      (lower.includes('tela') && (lower.includes('pedir') || lower.includes('pendiente') || lower.includes('demora') || lower.includes('falta')))
    ) {
      let faltaPedir = 0;
      let demoradas15 = 0;
      let enCamino = 0;

      orders.forEach(o => {
        const status = (o.status || '').toUpperCase();
        const created = o.date ? new Date(o.date).getTime() : Date.now();
        const diffDays = Math.floor((Date.now() - created) / (1000 * 60 * 60 * 24));

        if (status.includes('PENDIENTE')) {
          faltaPedir++;
          if (diffDays > 15) demoradas15++;
        } else if (status.includes('PEDI') || status.includes('TELA PEDIDA')) {
          enCamino++;
          if (diffDays > 15) demoradas15++;
        }
      });

      const reply = `En el módulo **Tareas (Telas y Forrerías)** tenemos el monitoreo de insumos:\n\n• 🔴 **Falta Pedir:** ${faltaPedir} pedidos\n• 🟡 **Demora Crítica (+15 días):** ${demoradas15} pedidos\n• 🟣 **En Camino (<15 días):** ${enCamino} pedidos\n\n¿Querés revisar las órdenes demoradas o ir al tablero de aprovisionamiento?`;
      const spokenReply = `En tareas tenemos ${faltaPedir} pedidos con telas sin pedir, ${demoradas15} con demora de más de 15 días, y ${enCamino} en camino.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'tareas',
            title: 'Tareas: Aprovisionamiento de Telas & Forrerías',
            subtitle: `${demoradas15 > 0 ? `⚠️ ${demoradas15} insumos con más de 15 días de demora` : 'Insumos al día'}`,
            targetTab: 'tareas',
            details: [
              { label: '🔴 Falta Pedir', value: `${faltaPedir} pedidos`, color: 'amber' },
              { label: '🟡 Demora (+15 días)', value: `${demoradas15} críticos`, color: demoradas15 > 0 ? 'amber' : 'emerald', highlight: demoradas15 > 0 },
              { label: '🟣 En Camino', value: `${enCamino} pedidos`, color: 'purple' }
            ],
            chips: [
              { label: '📋 Ver Tablero Tareas', actionQuery: 'abrir tareas' },
              { label: '⚠️ Ver Insumos Demorados', actionQuery: 'insumos demorados' },
              { label: '📦 Ver Stock Telas', actionQuery: 'abrir telas' }
            ]
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 2.95 CONSULTA DE RENTABILIDAD Y MÁRGENES (CÁLCULO REAL EN VIVO)
    // =============================================================
    if (lower.includes('rentabilidad') || lower.includes('margen') || lower.includes('ganancia teorica') || lower.includes('ganancia real')) {
      const ordersThisMonth = orders.filter(o => o.date && o.date.startsWith(currentMonthPrefix));
      const totalVenta = ordersThisMonth.reduce((acc, o) => acc + (Number(o.sale) || 0), 0);
      const totalCobrado = ordersThisMonth.reduce((acc, o) => acc + ((Number(o.sale) || 0) - (Number(o.saldo) || 0)), 0);
      const comisiones = Math.round(totalVenta * 0.10);
      const costoConfeccionEstimado = Math.round(totalVenta * 0.35);
      const aviosEstimados = ordersThisMonth.length * 4500;
      const logisticaEstimada = ordersThisMonth.length * 5000;
      const costosTotales = costoConfeccionEstimado + comisiones + aviosEstimados + logisticaEstimada;
      const gananciaTeorica = Math.max(0, totalVenta - costosTotales);
      const margenPorcentaje = totalVenta > 0 ? Math.round((gananciaTeorica / totalVenta) * 100) : 0;

      const reply = `La **Rentabilidad Teórica** se calcula deduciendo todos los costos de la orden:\n\n• **Ventas Mes (${currentMonthName}):** $${totalVenta.toLocaleString('es-AR')}\n• **Total Cobrado:** $${totalCobrado.toLocaleString('es-AR')}\n• **Costos Deducibles (Confección + Envíos + Comisiones 10% + Avíos):** ~$${costosTotales.toLocaleString('es-AR')}\n• **Ganancia Teórica Neta:** ~$${gananciaTeorica.toLocaleString('es-AR')} (${margenPorcentaje}% de margen).`;
      const spokenReply = `En ${currentMonthName} la ganancia teórica neta ronda los ${formatSpokenAmount(gananciaTeorica)}, con un margen estimado del ${margenPorcentaje} por ciento deduciendo confección, avíos y comisiones.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'rentabilidad',
            title: `Rentabilidad Mes: ${margenPorcentaje}% Margen Teórico`,
            subtitle: `Ganancia Neta Estimada: ~$${gananciaTeorica.toLocaleString('es-AR')}`,
            targetTab: 'balance',
            details: [
              { label: 'Ventas Totales', value: `$${totalVenta.toLocaleString('es-AR')}`, color: 'emerald' },
              { label: 'Total Cobrado', value: `$${totalCobrado.toLocaleString('es-AR')}`, color: 'sky' },
              { label: 'Costos Totales', value: `~$${costosTotales.toLocaleString('es-AR')}`, color: 'amber' },
              { label: 'Ganancia Neta Teórica', value: `~$${gananciaTeorica.toLocaleString('es-AR')} (${margenPorcentaje}%)`, color: 'emerald', highlight: true }
            ],
            chips: [
              { label: '➕ Cargar Nueva Venta', actionQuery: 'abrir carga' },
              { label: '📊 Ver Balance General', actionQuery: 'abrir balance' },
              { label: '💵 Ver Caja', actionQuery: 'caja' }
            ]
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 3. CONSULTAS DE RETIROS DE SOCIOS (CHARLY Y LU) - ESTRICTO
    // =============================================================
    if (isPartnerQuery) {
      const retirosCharly = config.sueldo_charly || 5000000;
      const retirosLu = config.sueldo_lu || 3500000;
      const totalRetiros = retirosCharly + retirosLu;

      const reply = `Los retiros mensuales fijados son $${retirosCharly.toLocaleString('es-AR')} para Charly y $${retirosLu.toLocaleString('es-AR')} para Lu, sumando un total de $${totalRetiros.toLocaleString('es-AR')} mensuales.`;
      const spokenReply = `Charly retira 5 millones y Lu 3 millones y medio por mes, sumando 8 millones y medio en total.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'balance',
            title: `Retiros Mensuales: $${totalRetiros.toLocaleString('es-AR')}`,
            subtitle: `Charly $5.000.000 • Lu $3.500.000`,
            targetTab: 'balance'
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 4. CONSULTA DE COMISIÓN DE TOMY (10%)
    // =============================================================
    if (lower.includes('comision') || lower.includes('comisión') || lower.includes('tomy')) {
      const ordersThisMonth = orders.filter(o => o.date && o.date.startsWith(currentMonthPrefix));
      const ventasMes = ordersThisMonth.reduce((sum, o) => sum + (Number(o.sale) || 0), 0);
      const comisionMes = Math.round(ventasMes * 0.10);

      const reply = `La comisión comercial de Tomy es del 10% sobre las ventas. En el mes de ${currentMonthName} acumula $${comisionMes.toLocaleString('es-AR')}.`;
      const spokenReply = `Tomy tiene una comisión fijada del 10% sobre las ventas cobradas. En ${currentMonthName} acumula ${formatSpokenAmount(comisionMes)}.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'balance',
            title: `Comisión Tomy (10%): $${comisionMes.toLocaleString('es-AR')}`,
            subtitle: `Sobre ventas de ${currentMonthName}`,
            targetTab: 'balance'
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 5. CONSULTAR CITAS Y CALENDARIO
    // =============================================================
    const isCalendarQuery = 
      nlpResult.intent === 'QUERY_APPOINTMENTS' ||
      /\b(pr[oó]ximas?\s+(?:citas?|turnos?|compromisos?|eventos?)|que\s+citas?|qu[eé]\s+citas?|cu[aá]les\s+(?:son\s+las\s+)?citas?|citas?\s+tengo|turnos?\s+tengo|compromisos?\s+tengo|agenda|calendario|turnos?|compromisos?|eventos?)\b/i.test(lower) ||
      /\b(qu[eé]\s+tengo\s+(?:agendado|hoy|mañana|el)?|qu[eé]\s+hay\s+en\s+la\s+agenda|ver\s+agenda|mostrar\s+agenda|consultar\s+agenda)\b/i.test(lower) ||
      lower.includes('cita') || 
      lower.includes('citas');

    if (isCalendarQuery) {
      // 1. Unificar todos los eventos del calendario desde las fuentes de datos directas (sin cortes ni límites de UI)
      interface UnifiedCalendarEvent {
        id: string;
        date: string; // YYYY-MM-DD
        time: string; // HH:mm
        type: 'cita' | 'prueba' | 'entrega' | 'visita' | 'arreglo';
        typeLabel: string;
        clientName: string;
        detail: string;
        source: 'prospect' | 'order';
      }

      const allCalendarEvents: UnifiedCalendarEvent[] = [];

      // 1.1 Citas de clientes y prospectos (ProspectAppointments)
      prospectAppointments.forEach(p => {
        if (!p.date) return;
        if (p.status === 'cancelada') return;

        let evType: 'cita' | 'prueba' | 'entrega' | 'visita' | 'arreglo' = 'cita';
        let typeLabel = 'Cita';
        const combinedText = `${p.interest || ''} ${p.notes || ''}`.toLowerCase();
        if (combinedText.includes('arreglo')) {
          evType = 'arreglo';
          typeLabel = 'Arreglo';
        } else if (combinedText.includes('prueba')) {
          evType = 'prueba';
          typeLabel = 'Prueba de calce';
        } else if (combinedText.includes('visita')) {
          evType = 'visita';
          typeLabel = 'Visita';
        } else if (combinedText.includes('entrega')) {
          evType = 'entrega';
          typeLabel = 'Entrega';
        }

        const clientClean = formatSpokenName(p.clientName || 'Cliente');
        const detailClean = p.interest || p.notes || '';

        allCalendarEvents.push({
          id: p.id || `prospect-${Math.random()}`,
          date: p.date,
          time: p.time || '16:00',
          type: evType,
          typeLabel,
          clientName: clientClean,
          detail: detailClean,
          source: 'prospect'
        });
      });

      // 1.2 Entregas de Pedidos (Orders con fecha de entrega no entregados)
      orders.forEach(o => {
        const isDelivered = (o.status || '').toLowerCase().includes('entregado');
        const isCancelled = (o.status || '').toLowerCase().includes('cancelad');
        if (o.deliveryDate && !isDelivered && !isCancelled) {
          const clientClean = formatSpokenName(o.client || 'Cliente');
          const productsSummary = o.products?.map(prod => prod.description).filter(Boolean).join(', ') || 'Pedido de sastrería';
          const saldoNum = Number(o.saldo) || 0;
          const detail = `${productsSummary}${saldoNum > 0 ? ` • Saldo: $${saldoNum.toLocaleString('es-AR')}` : ''}`;

          allCalendarEvents.push({
            id: `order-delivery-${o.id || Math.random()}`,
            date: o.deliveryDate,
            time: (o as any).deliveryTime || '17:00',
            type: 'entrega',
            typeLabel: 'Entrega',
            clientName: clientClean,
            detail,
            source: 'order'
          });
        }

        // 1.3 Pruebas de Calce en Taller (Orders en estado prueba o con fechaPrueba)
        const pruebaDate = (o as any).fechaPrueba || (o as any).fittingDate || (o.status === '🔵 Prueba' && o.date ? o.date : null);
        if (pruebaDate && !isDelivered && !isCancelled) {
          const clientClean = formatSpokenName(o.client || 'Cliente');
          const productsSummary = o.products?.map(prod => prod.description).filter(Boolean).join(', ') || 'Prenda en confección';

          allCalendarEvents.push({
            id: `order-prueba-${o.id || Math.random()}`,
            date: pruebaDate,
            time: (o as any).horaPrueba || '16:30',
            type: 'prueba',
            typeLabel: 'Prueba de calce',
            clientName: clientClean,
            detail: productsSummary,
            source: 'order'
          });
        }
      });

      // 2. Orden cronológico estricto: fecha ASC, hora ASC
      allCalendarEvents.sort((a, b) => {
        if (a.date !== b.date) {
          return a.date.localeCompare(b.date);
        }
        return (a.time || '00:00').localeCompare(b.time || '00:00');
      });

      // 3. Determinar si el usuario preguntó por una fecha en particular o por las próximas citas
      let requestedDate: string | null = null;
      let requestedDateLabel: string | null = null;

      if (lower.includes('hoy')) {
        requestedDate = todayStr;
        requestedDateLabel = 'hoy';
      } else if (lower.includes('pasado mañana') || lower.includes('pasado manana')) {
        const pDate = new Date();
        pDate.setDate(pDate.getDate() + 2);
        const year = pDate.getFullYear();
        const month = String(pDate.getMonth() + 1).padStart(2, '0');
        const day = String(pDate.getDate()).padStart(2, '0');
        requestedDate = `${year}-${month}-${day}`;
        requestedDateLabel = 'pasado mañana (' + formatNaturalDateWithDay(requestedDate) + ')';
      } else if (lower.includes('mañana') || lower.includes('manana')) {
        const pDate = new Date();
        pDate.setDate(pDate.getDate() + 1);
        const year = pDate.getFullYear();
        const month = String(pDate.getMonth() + 1).padStart(2, '0');
        const day = String(pDate.getDate()).padStart(2, '0');
        requestedDate = `${year}-${month}-${day}`;
        requestedDateLabel = 'mañana (' + formatNaturalDateWithDay(requestedDate) + ')';
      } else {
        const parsed = parseDateString(query) || nlpResult.entities?.date;
        if (parsed) {
          requestedDate = parsed;
          requestedDateLabel = formatNaturalDateWithDay(parsed);
        }
      }

      let reply = '';
      let spokenReply = '';

      if (requestedDate) {
        // CASO A: Consulta de un día específico
        const eventsOnDate = allCalendarEvents.filter(e => e.date === requestedDate);
        if (eventsOnDate.length > 0) {
          reply = `📅 Para **${requestedDateLabel}** tienes ${eventsOnDate.length} compromiso(s) agendado(s):\n\n` +
            eventsOnDate.map(e => `• **${e.time} hs** - ${e.typeLabel} con **${e.clientName}**${e.detail ? ` (${e.detail})` : ''}`).join('\n');

          spokenReply = `Para ${requestedDateLabel} tenés ${eventsOnDate.length} compromiso${eventsOnDate.length > 1 ? 's' : ''}: ` +
            eventsOnDate.map(e => `${e.clientName} a las ${e.time} hs`).join(', y ') + '.';
        } else {
          // Si no hay ese día, buscar la fecha más cercana posterior
          const nextFutureEvents = allCalendarEvents.filter(e => e.date > requestedDate!);
          if (nextFutureEvents.length > 0) {
            const nextDate = nextFutureEvents[0].date;
            const nextDayEvents = nextFutureEvents.filter(e => e.date === nextDate);
            const nextDayLabel = formatNaturalDateWithDay(nextDate);
            reply = `No tienes compromisos agendados para **${requestedDateLabel}**.\n\n📅 El próximo día con actividad en agenda es el **${nextDayLabel}** (${nextDayEvents.length} evento${nextDayEvents.length > 1 ? 's' : ''}):\n` +
              nextDayEvents.map(e => `• **${e.time} hs** - ${e.typeLabel} con **${e.clientName}**${e.detail ? ` (${e.detail})` : ''}`).join('\n');

            spokenReply = `No tenés citas para ${requestedDateLabel}. Lo más próximo es el ${nextDayLabel}: ` +
              nextDayEvents.map(e => `${e.clientName} a las ${e.time} hs`).join(', y ') + '.';
          } else {
            reply = `No tienes compromisos agendados para **${requestedDateLabel}** ni fechas posteriores registradas.`;
            spokenReply = `No tenés compromisos agendados para ${requestedDateLabel} en la agenda.`;
          }
        }
      } else {
        // CASO B: Consulta general de próximas citas / agenda / calendario
        const upcomingEvents = allCalendarEvents.filter(e => e.date >= todayStr);

        if (upcomingEvents.length === 0) {
          reply = `No tienes citas ni compromisos agendados actualmente en el calendario de hoy en adelante.`;
          spokenReply = `No tenés citas agendadas registradas por el momento en el calendario.`;
        } else {
          // Agrupar por fecha manteniendo el orden cronológico estricto
          const dateGroups = new Map<string, UnifiedCalendarEvent[]>();
          upcomingEvents.forEach(e => {
            if (!dateGroups.has(e.date)) dateGroups.set(e.date, []);
            dateGroups.get(e.date)!.push(e);
          });

          const sortedDates = Array.from(dateGroups.keys()).sort();
          const datesToShow = sortedDates.slice(0, 3); // Mostrar hasta las próximas 3 fechas relevantes

          reply = `📅 **Próximos compromisos agendados:**\n\n`;
          datesToShow.forEach(dStr => {
            const evs = dateGroups.get(dStr)!;
            const isToday = dStr === todayStr;
            const dayTitle = isToday ? `Hoy (${formatNaturalDateWithDay(dStr)})` : formatNaturalDateWithDay(dStr);
            reply += `**${dayTitle.charAt(0).toUpperCase() + dayTitle.slice(1)}:**\n`;
            evs.forEach(ev => {
              reply += `• **${ev.time} hs** - ${ev.typeLabel} con **${ev.clientName}**${ev.detail ? ` (${ev.detail})` : ''}\n`;
            });
            reply += `\n`;
          });

          if (sortedDates.length > datesToShow.length) {
            const remainingCount = sortedDates.slice(3).reduce((acc, d) => acc + dateGroups.get(d)!.length, 0);
            reply += `_Y ${remainingCount} compromiso(s) más en fechas posteriores._`;
          }

          // Armado de voz natural y concisa para TTS
          const firstDate = sortedDates[0];
          const firstEvs = dateGroups.get(firstDate)!;
          const firstDateLabel = firstDate === todayStr ? 'hoy' : `el ${formatNaturalDateWithDay(firstDate)}`;

          if (firstEvs.length === 1) {
            spokenReply = `Tu próxima cita es ${firstDateLabel} a las ${firstEvs[0].time} hs con ${firstEvs[0].clientName}.`;
          } else {
            spokenReply = `Tus próximas citas son ${firstDateLabel}: tenés a ` +
              firstEvs.map(e => `${e.clientName} a las ${e.time} hs`).join(', y a ') + `.`;
          }

          // Si hay una segunda fecha (ej: 10 de septiembre tras el 9 de septiembre), incluirla en el audio
          if (sortedDates.length > 1) {
            const secondDate = sortedDates[1];
            const secondEvs = dateGroups.get(secondDate)!;
            const secondDateLabel = secondDate === todayStr ? 'hoy' : `el ${formatNaturalDateWithDay(secondDate)}`;
            if (secondEvs.length === 1) {
              spokenReply += ` Luego, ${secondDateLabel}, tenés a ${secondEvs[0].clientName} a las ${secondEvs[0].time} hs.`;
            } else {
              spokenReply += ` Luego, ${secondDateLabel}, tenés a ` +
                secondEvs.map(e => `${e.clientName} a las ${e.time} hs`).join(', y a ') + `.`;
            }
          }

          if (firstEvs.length > 0) {
            conversationContextRef.current.activeTopic = 'calendar';
            conversationContextRef.current.focusedClient = firstEvs[0].clientName.toUpperCase();
            conversationContextRef.current.lastMentionedClients = firstEvs.map(e => e.clientName.toUpperCase());
            setActiveClient(firstEvs[0].clientName.toUpperCase());
          }
        }
      }

      // Conmutar automáticamente a la pestaña de agenda para que el usuario visualice el calendario
      setActiveTab('agenda');

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'calendar',
            title: `Agenda del Calendario`,
            subtitle: `Ver citas, pruebas y entregas agendadas`,
            targetTab: 'agenda'
          }
        }
      ]);
      speak(reply, spokenReply);
      return;
    }

    // =============================================================
    // 6. CARGAR / CREAR PEDIDO DE SASTRERÍA
    // =============================================================
    if (
      lower.includes('anotar') || 
      lower.includes('cargar pedido') || 
      lower.includes('crear pedido') || 
      lower.includes('nuevo pedido') || 
      lower.includes('registrar pedido') ||
      lower.includes('anota un') ||
      lower.includes('anotame un') ||
      (lower.includes('traje para') && (lower.includes('anota') || lower.includes('crea') || lower.includes('carga')))
    ) {
      // Extraer nombre del cliente
      let clientName = 'CLIENTE NUEVO';
      const nameMatch = query.match(/(?:para|de|cliente)\s+([A-Za-zÁÉÍÓÚáéíóúñÑ\s]+?)(?:\s+(?:por|de|con|en|\$|\d|para el)|$)/i);
      if (nameMatch && nameMatch[1]) {
        clientName = nameMatch[1].trim();
      }

      // Extraer tipo de prenda
      let garmentType = 'Ambo 2 Piezas a Medida';
      if (lower.includes('ambo')) garmentType = 'Ambo 2 Piezas';
      else if (lower.includes('saco') || lower.includes('blazer')) garmentType = 'Saco / Blazer';
      else if (lower.includes('pantalon') || lower.includes('pantalón')) garmentType = 'Pantalón a Medida';
      else if (lower.includes('smoking')) garmentType = 'Smoking';
      else if (lower.includes('camisa')) garmentType = 'Camisa a Medida';
      else if (lower.includes('sobretodo')) garmentType = 'Sobretodo';

      // Extraer monto
      let salePrice = 2900000;
      if (lower.includes('2.9m') || lower.includes('2.9') || lower.includes('2900000') || lower.includes('2.900.000')) {
        salePrice = 2900000;
      } else {
        const numMatch = query.match(/(\d[\d\.\,]*\d|\d+)/);
        if (numMatch) {
          const parsed = parseInt(numMatch[1].replace(/[\.\,]/g, ''), 10);
          if (parsed >= 100000) salePrice = parsed;
        }
      }

      // Extraer seña
      let senaAmount = Math.round(salePrice / 2);
      if (lower.includes('seña de') || lower.includes('sena de')) {
        const senaMatch = query.match(/seña\s+(?:de\s+)?(\d[\d\.\,]*\d|\d+)/i);
        if (senaMatch) {
          const parsedSena = parseInt(senaMatch[1].replace(/[\.\,]/g, ''), 10);
          if (parsedSena > 0) senaAmount = parsedSena;
        }
      }
      const saldoAmount = Math.max(0, salePrice - senaAmount);

      const newOrder: Order = {
        id: Date.now(),
        client: clientName.toUpperCase(),
        phone: '',
        date: todayStr,
        deliveryDate: '',
        origin: 'Jarvis Voice Assistant',
        status: 'Corte / Confección',
        sale: salePrice,
        sena: senaAmount,
        saldo: saldoAmount,
        method: 'Efectivo',
        paymentHistory: [
          {
            date: todayStr,
            amount: senaAmount,
            method: 'Efectivo / Jarvis'
          }
        ],
        products: [
          {
            description: garmentType,
            proveedorTela: 'Capetown',
            catalogoTela: 'Lana 100% S130',
            notes: 'Cargado automáticamente por Jarvis',
            costs: {
              telas: 450000,
              forreria: 50000,
              sastre: 360000,
              camisero: 0,
              arreglos: 75000
            }
          }
        ],
        costs: {
          telas: 450000,
          forreria: 50000,
          sastre: 360000,
          camisero: 0,
          arreglos: 75000,
          pterminado: 0,
          envios: 15000,
          avios: 10370,
          comision: Math.round(salePrice * 0.10),
          otros: 0
        },
        totalCost: 1250370,
        profit: Math.max(0, salePrice - 1250370)
      };

      try {
        await saveOrderData(newOrder);
        const reply = `¡Listo! Cargué en la base de datos el pedido de ${garmentType} para ${newOrder.client} por $${salePrice.toLocaleString('es-AR')}, con seña de $${senaAmount.toLocaleString('es-AR')} y saldo de $${saldoAmount.toLocaleString('es-AR')}. Ya podés verlo en el Registro de Pedidos.`;
        
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionCard: {
              type: 'order_created',
              title: `Pedido Guardado: ${newOrder.client}`,
              subtitle: `${garmentType} • $${salePrice.toLocaleString('es-AR')} • Comisión Tomy: $${Math.round(salePrice * 0.1).toLocaleString('es-AR')}`,
              targetTab: 'registro'
            }
          }
        ]);
        speak(reply);
        return;
      } catch (err: any) {
        const errReply = `No pude guardar la orden: ${err.message}`;
        setMessages(prev => [...prev, { id: `msg-jarvis-${Date.now()}`, sender: 'jarvis', text: errReply, timestamp: '' }]);
        speak(errReply);
        return;
      }
    }

    // =============================================================
    // 7. CONSULTAR TELAS, FORRERÍAS Y REGLAS DE CAPETOWN
    // =============================================================
    if (lower.includes('tela') || lower.includes('telas') || lower.includes('capetown') || lower.includes('forreria') || lower.includes('forrería') || lower.includes('rollo') || lower.includes('scabal')) {
      let reply = `Reglas de Sastrería Ragucci: La forrería es ÚNICAMENTE provista por Capetown y su estado se unifica automáticamente a la prenda cuando llega al local (si el ambo está en taller, la forrería ya está con él).`;
      reply += ` En el inventario tenemos ${stockItems.length} rollos y artículos de tela registrados.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'fabrics',
            title: 'Telas & Forrería Capetown',
            subtitle: 'Catálogo de telas a medida y rollos',
            targetTab: 'telas'
          }
        }
      ]);
      speak(reply);
      return;
    }

    // =============================================================
    // 8. CONSULTAR TALLERES / SASTRES / SANTIAGO / CAMISEROS
    // =============================================================
    if (lower.includes('taller') || lower.includes('santiago') || lower.includes('camisero') || lower.includes('confeccion') || lower.includes('confección') || lower.includes('modista') || lower.includes('arreglos')) {
      const inWorkshop = orders.filter(o => (o.status || '').toLowerCase().includes('corte') || (o.status || '').toLowerCase().includes('taller') || (o.status || '').toLowerCase().includes('confección'));
      const reply = `El taller principal de trajes es confeccionado por Santiago (costo base $360.000). Los camiseros son Diego y Guillermo. Actualmente tenemos ${inWorkshop.length} pedido(s) activos en etapa de taller/confección.`;

      setMessages(prev => [
        ...prev,
        {
          id: `msg-jarvis-${Date.now()}`,
          sender: 'jarvis',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionCard: {
            type: 'orders',
            title: `Talleres: ${inWorkshop.length} pedidos en confección`,
            subtitle: 'Sastre Santiago • Camiseros Diego/Guillermo',
            targetTab: 'talleres'
          }
        }
      ]);
      speak(reply);
      return;
    }

    // =============================================================
    // 9. NAVEGACIÓN DIRECTA ENTRE PESTAÑAS
    // =============================================================
    if (lower.includes('ir a') || lower.includes('abrir') || lower.includes('mostrar') || lower.includes('ver')) {
      let target: TabType | null = null;
      let label = '';

      if (lower.includes('balance')) { target = 'balance'; label = 'Balance y Finanzas'; }
      else if (lower.includes('agenda') || lower.includes('calendario')) { target = 'agenda'; label = 'Agenda y Calendario'; }
      else if (lower.includes('registro') || lower.includes('pedidos')) { target = 'registro'; label = 'Registro de Pedidos'; }
      else if (lower.includes('carga') || lower.includes('nuevo')) { target = 'carga'; label = 'Carga de Pedido'; }
      else if (lower.includes('tela')) { target = 'telas'; label = 'Telas y Catálogo'; }
      else if (lower.includes('taller')) { target = 'talleres'; label = 'Pagos a Talleres'; }
      else if (lower.includes('crm') || lower.includes('cliente')) { target = 'crm'; label = 'CRM Clientes'; }
      else if (lower.includes('stock')) { target = 'stock'; label = 'Stock RTW'; }
      else if (lower.includes('tarea')) { target = 'tareas'; label = 'Tareas y Alertas'; }
      else if (lower.includes('saldo')) { target = 'saldos'; label = 'Saldos Pendientes'; }
      else if (lower.includes('caja') || lower.includes('capital')) { target = 'capitales'; label = 'Caja y Control de Capitales'; }
      else if (lower.includes('nueva venta') || lower.includes('calculadora')) { target = 'carga'; label = 'Nueva Venta'; }

      if (target) {
        setActiveTab(target);
        const reply = `Abriendo la sección de ${label}...`;
        setMessages(prev => [
          ...prev,
          {
            id: `msg-jarvis-${Date.now()}`,
            sender: 'jarvis',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        speak(reply);
        return;
      }
    }

    // =============================================================
    // 10. CONVERSACIÓN GENERAL / SALUDOS / RAZONAMIENTO CON GEMINI FLASH
    // =============================================================
    let naturalReply = nlpResult.directReply || '';

    // Consultar al cerebro Gemini Flash con contexto vivo del atelier
    if (!naturalReply || nlpResult.intent === 'GENERAL_CONVERSATION') {
      try {
        const liveBalances = calculateCajaBalances(orders, cashMovements, dolarBlueVenta);
        const geminiHistory: GeminiChatMessage[] = messages.slice(-6).map(m => ({
          role: m.sender === 'user' ? 'user' : 'model',
          text: m.text
        }));

        const ordersWithSaldo = orders.filter(o => (Number(o.saldo) || 0) > 0);
        const totalGlobalDebt = ordersWithSaldo.reduce((sum, o) => sum + (Number(o.saldo) || 0), 0);
        const clientDebtsMap: Record<string, number> = {};
        ordersWithSaldo.forEach(o => {
          const client = (o.client || 'CLIENTE').toUpperCase();
          clientDebtsMap[client] = (clientDebtsMap[client] || 0) + (Number(o.saldo) || 0);
        });
        const sortedDebtList = Object.entries(clientDebtsMap).sort((a, b) => b[1] - a[1]);

        // Extraer citas próximas para el contexto de Gemini
        const upcomingApptsForGemini = prospectAppointments
          .filter(a => a.date && a.date >= todayStr && a.status !== 'cancelada')
          .slice(0, 8)
          .map(a => ({
            client: formatSpokenName(a.clientName),
            date: a.date,
            time: a.time || '16:00',
            type: a.interest?.toLowerCase().includes('prueba') ? 'Prueba' : 'Cita',
            detail: a.interest || a.notes || ''
          }));

        // Extraer pedidos recientes para el contexto de Gemini
        const recentOrdersForGemini = orders.slice(0, 8).map(o => ({
          client: formatSpokenName(o.client),
          products: o.products?.map(p => p.description).filter(Boolean).join(', ') || 'Prenda a medida',
          total: Number(o.sale) || 0,
          saldo: Number(o.saldo) || 0,
          status: o.status,
          date: o.date,
          deliveryDate: o.deliveryDate
        }));

        const geminiRes = await queryJarvisGemini(
          query,
          geminiHistory,
          {
            activeTab,
            cashSummary: {
              cashArs: liveBalances.efectivo,
              bankArs: liveBalances.banco,
              usd: liveBalances.dolar,
              totalIncomes: liveBalances.totalArsEquivalent,
              totalExpenses: 0
            },
            debtsSummary: {
              totalDebt: totalGlobalDebt,
              debtorsCount: sortedDebtList.length,
              topDebtors: sortedDebtList.slice(0, 5).map(([c, d]) => ({ client: c, debt: d }))
            },
            recentOrders: recentOrdersForGemini,
            upcomingAppointments: upcomingApptsForGemini,
            conversationFocus: {
              topic: conversationContextRef.current.activeTopic,
              client: conversationContextRef.current.focusedClient,
              month: conversationContextRef.current.focusedMonthName || conversationContextRef.current.focusedMonth
            },
            activeClient: conversationContextRef.current.focusedClient || activeClientRef.current,
            knownClients: allKnownClients,
            clientsCount: allKnownClients.length,
            recentOrdersCount: orders.length
          }
        );

        if (geminiRes && geminiRes.spokenText) {
          naturalReply = geminiRes.spokenText;
        }
      } catch (geminiErr) {
        console.warn('[Jarvis] Contingencia al consultar Gemini Flash, aplicando respuesta local:', geminiErr);
      }
    }

    if (!naturalReply) {
      if (/\b(hola|buenas|buen dia|buenas tardes|que tal|como andas|como estas|que haces)\b/i.test(lower)) {
        const greetings = [
          "Sistemas en línea, señor. ¿Qué desea consultar hoy?",
          "A su servicio, señor. Indíqueme qué necesita.",
          "Saludos, caballero. Módulos sincronizados y a su disposición."
        ];
        naturalReply = greetings[Math.floor(Math.random() * greetings.length)];
      } else if (/\b(gracias|joya|de diez|buenisimo|excelente|genial|crack|perfecto)\b/i.test(lower)) {
        naturalReply = "Un placer asistirle, señor.";
      } else if (lower.includes('ayuda') || lower.includes('que podes hacer') || lower.includes('qué podés hacer') || lower.includes('como funciona') || lower.includes('cómo funciona')) {
        naturalReply = "Puedo informarle sobre balances de ventas, deudas de clientes, citas en agenda y estado de caja.";
      } else {
        naturalReply = "Comprendo, señor. Indíqueme el módulo o parámetro que desea consultar.";
      }
    }

    setMessages(prev => [
      ...prev,
      {
        id: `msg-jarvis-${Date.now()}`,
        sender: 'jarvis',
        text: naturalReply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    speak(naturalReply);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    unlockSpeechAudio();
    const txt = inputText.trim();
    if (!txt) return;

    if (isLiveMode && liveClientRef.current && (liveStatus === 'connected' || liveStatus === 'listening' || liveStatus === 'speaking')) {
      setMessages(prev => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          sender: 'user',
          text: txt,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      setInputText('');
      liveClientRef.current.sendTextMessage(txt);
      return;
    }

    if (isSpeaking || isSpeakingRef.current || (synthRef.current && (synthRef.current.speaking || synthRef.current.pending))) {
      interruptSpeaking();
    }
    handleProcessCommand(txt);
  };

  const handleQuickPrompt = (prompt: string) => {
    unlockSpeechAudio();
    if (isSpeaking || isSpeakingRef.current || (synthRef.current && (synthRef.current.speaking || synthRef.current.pending))) {
      interruptSpeaking();
    }
    handleProcessCommand(prompt);
  };

  return (
    <>
      {/* BOTÓN FLOTANTE TRIGGER DE JARVIS */}
      <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 flex items-center gap-3">
        {!isOpen && (
          <button
            onClick={() => {
              unlockSpeechAudio();
              setIsOpen(true);
            }}
            className="group relative flex items-center gap-3 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 border border-amber-500/50 hover:border-amber-400 text-amber-100 px-4 py-3 rounded-full shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6),0_0_20px_rgba(217,119,6,0.35)] hover:shadow-[0_0_30px_rgba(245,158,11,0.6)] transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer"
            title="Abrir Jarvis (Asistente de Sastrería Ragucci)"
          >
            {/* Halo animado */}
            <span className="absolute -inset-1 bg-gradient-to-r from-amber-500 to-cyan-500 rounded-full blur opacity-35 group-hover:opacity-70 animate-pulse transition duration-500" />
            
            {/* Icono de Micrófono & Orbe */}
            <div className="relative flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-tr from-amber-500 to-amber-300 text-slate-950 font-bold shadow-inner">
              <Mic className="w-4 h-4" />
            </div>

            <div className="relative flex flex-col text-left">
              <div className="flex items-center gap-1.5">
                <span className="font-serif font-bold text-xs tracking-wider text-amber-300">JARVIS</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              </div>
              <span className="text-[10px] text-slate-300 font-sans hidden sm:inline">Voz & Operaciones</span>
            </div>
          </button>
        )}
      </div>

      {/* VENTANA MODAL / PANEL DE ASISTENTE DE VOZ */}
      {isOpen && (
        <div className={`fixed z-50 transition-all duration-300 ${
          isMinimized 
            ? 'bottom-20 md:bottom-6 right-4 md:right-6 w-80 h-16' 
            : 'bottom-4 md:bottom-6 right-4 md:right-6 w-[92vw] sm:w-[440px] md:w-[500px] h-[620px] max-h-[85vh]'
        } bg-slate-900/95 backdrop-blur-xl border border-amber-500/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100`}>
          
          {/* HEADER DE JARVIS */}
          <div className="p-3.5 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 border-b border-amber-500/20 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="relative flex items-center justify-center w-8 h-8 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300">
                <Bot className="w-4 h-4" />
                {(isListening || isSpeaking) && (
                  <span className="absolute -inset-0.5 rounded-full border border-cyan-400 animate-ping opacity-75" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-serif font-bold text-sm tracking-wide text-amber-200">JARVIS</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono border border-emerald-500/30">ACTIVO</span>
                </div>
                <p className="text-[10px] text-slate-400">Asistente Operativo • Ventas de {currentMonthName}, Citas y Pedidos</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-slate-400">
              {/* BOTÓN GESTIÓN DE MEMORIA Y REGLAS APRENDIDAS */}
              <button
                onClick={() => setIsMemoryModalOpen(true)}
                className="px-2 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition-all border shadow-sm bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30 hover:border-amber-500/60"
                title="Abrir Memoria de Jarvis: Ver, editar o eliminar reglas aprendidas"
              >
                <Brain className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Memoria ({learnedExamples.length})</span>
              </button>

              {/* INTERRUPTOR MODO GEMINI LIVE (AUDIO BIDIRECCIONAL EN TIEMPO REAL) */}
              <button
                onClick={() => {
                  const next = !isLiveMode;
                  setIsLiveMode(next);
                  localStorage.setItem('jarvis_live_mode', String(next));
                  if (!next) {
                    stopLiveSession();
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition-all border shadow-sm ${
                  isLiveMode 
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 shadow-[0_0_15px_rgba(6,182,212,0.35)]' 
                    : 'bg-slate-800/80 text-slate-400 border-slate-700/60 hover:text-slate-200'
                }`}
                title={isLiveMode ? 'Modo Gemini Live Activo: Audio bidireccional en tiempo real con 0 latencia y Barge-in' : 'Cambiar a Modo Gemini Live'}
              >
                <Zap className={`w-3.5 h-3.5 ${isLiveMode ? 'text-cyan-400 animate-pulse' : 'text-slate-500'}`} />
                <span>{isLiveMode ? '⚡ Live' : 'Estándar'}</span>
              </button>

              {/* INTERRUPTOR MODO FLUJO CONTINUO / MANOS LIBRES */}
              <button
                onClick={() => {
                  const nextState = !isContinuousMode;
                  setIsContinuousMode(nextState);
                  if (nextState) {
                    startListening();
                  } else {
                    stopListening();
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition-all border shadow-sm ${
                  isContinuousMode 
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.3)]' 
                    : 'bg-slate-800/80 text-slate-400 border-slate-700/60 hover:text-slate-200'
                }`}
                title={isContinuousMode ? 'Flujo Continuo (Manos Libres) Activado: Escucha pasivamente y envía con pausa de silencio' : 'Flujo Continuo Desactivado: Modo Manual'}
              >
                <Radio className={`w-3.5 h-3.5 ${isContinuousMode ? 'animate-pulse text-emerald-400' : 'text-slate-500'}`} />
                <span className="hidden sm:inline">{isContinuousMode ? 'Flujo Continuo' : 'Manual'}</span>
              </button>

              <button
                onClick={() => setTtsEnabled(!ttsEnabled)}
                className={`p-1.5 rounded-lg hover:bg-slate-800 transition ${ttsEnabled ? 'text-amber-400' : 'text-slate-500'}`}
                title={ttsEnabled ? 'Voz activada' : 'Voz silenciada'}
              >
                {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              <button
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1.5 rounded-lg hover:bg-slate-800 transition text-slate-400 hover:text-slate-200"
                title={isMinimized ? 'Maximizar' : 'Minimizar'}
              >
                {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
              </button>

              <button
                onClick={() => {
                  setIsOpen(false);
                  stopListening();
                  stopLiveSession();
                  if (synthRef.current) synthRef.current.cancel();
                  setIsSpeaking(false);
                  setIsProcessing(false);
                }}
                className="p-1.5 rounded-lg hover:bg-red-500/20 text-slate-400 hover:text-red-300 transition"
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* ORBE CENTRAL Y ESTADO DE VOZ (SOPORTE GEMINI LIVE Y ESTÁNDAR) */}
              <div className="px-4 py-3 bg-slate-950/70 border-b border-slate-800 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-all duration-500 ${
                      isLiveMode
                        ? liveStatus === 'speaking'
                          ? 'bg-cyan-500/20 border-2 border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.6)]'
                          : liveStatus === 'listening' || liveStatus === 'connected'
                            ? 'bg-emerald-500/20 border-2 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.5)]'
                            : liveStatus === 'connecting'
                              ? 'bg-amber-500/20 border-2 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.5)]'
                              : 'bg-slate-800 border border-slate-700'
                        : isSpeaking 
                          ? 'bg-cyan-500/20 border-2 border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.5)]'
                          : isProcessing
                            ? 'bg-amber-500/20 border-2 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.5)]'
                            : isListening 
                              ? 'bg-emerald-500/20 border-2 border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.5)]' 
                              : 'bg-slate-800 border border-slate-700'
                    }`}>
                      {isLiveMode ? (
                        liveStatus === 'speaking' ? (
                          <Volume2 className="w-5 h-5 text-cyan-300 animate-pulse" />
                        ) : liveStatus === 'connecting' ? (
                          <Sparkles className="w-5 h-5 text-amber-300 animate-spin" />
                        ) : liveStatus === 'listening' || liveStatus === 'connected' ? (
                          <Mic className="w-5 h-5 text-emerald-400 animate-pulse" />
                        ) : (
                          <MicOff className="w-5 h-5 text-slate-500" />
                        )
                      ) : isSpeaking ? (
                        <Volume2 className="w-5 h-5 text-cyan-300 animate-pulse" />
                      ) : isProcessing ? (
                        <Sparkles className="w-5 h-5 text-amber-300 animate-spin" />
                      ) : isListening ? (
                        <Mic className="w-5 h-5 text-emerald-400 animate-pulse" />
                      ) : (
                        <MicOff className="w-5 h-5 text-slate-500" />
                      )}
                    </div>

                    <div className="text-left">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold text-slate-200">
                          {isLiveMode
                            ? liveStatus === 'speaking'
                              ? '⚡ Gemini Live respondiendo...'
                              : liveStatus === 'connecting'
                                ? 'Conectando con Gemini Live...'
                                : liveStatus === 'listening' || liveStatus === 'connected'
                                  ? '🎙️ Gemini Live: Escuchando micrófono...'
                                  : 'Gemini Live en pausa'
                            : isSpeaking 
                              ? 'Jarvis respondiendo...' 
                              : isProcessing
                                ? 'Procesando tu consulta...'
                                : isListening 
                                  ? (isContinuousMode ? '🎙️ Flujo Continuo: Escuchando pasivamente...' : 'Escuchando tu orden...') 
                                  : 'Micrófono en pausa'}
                        </p>
                        {isLiveMode && (liveStatus === 'connected' || liveStatus === 'listening') && (
                          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                        )}
                        {!isLiveMode && isContinuousMode && isListening && !isSpeaking && !isProcessing && (
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        )}
                      </div>

                      <p className="text-[11px] text-slate-400 truncate max-w-[250px]">
                        {isLiveMode
                          ? liveStatus === 'connected' || liveStatus === 'listening' || liveStatus === 'speaking'
                            ? 'Audio nativo activo. Hablá libremente o interrumpí.'
                            : 'Presioná "Iniciar Live" para hablar en tiempo real'
                          : transcript 
                            ? `"${transcript}"` 
                            : isContinuousMode 
                              ? 'Hablá con naturalidad, se envía tras una pausa' 
                              : 'Presioná "Hablar" o escribí abajo'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isLiveMode ? (
                      liveStatus === 'connected' || liveStatus === 'listening' || liveStatus === 'speaking' ? (
                        <button
                          type="button"
                          onClick={stopLiveSession}
                          className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all shadow-lg bg-red-600 hover:bg-red-500 text-white animate-pulse active:scale-95 cursor-pointer"
                          title="Detener sesión de Gemini Live"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>Detener Live</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={startLiveSession}
                          disabled={liveStatus === 'connecting'}
                          className="px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold active:scale-95 cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>{liveStatus === 'connecting' ? 'Conectando...' : 'Iniciar Live'}</span>
                        </button>
                      )
                    ) : isSpeaking ? (
                      <button
                        type="button"
                        onClick={interruptSpeaking}
                        className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all shadow-lg bg-red-600 hover:bg-red-500 text-white animate-pulse active:scale-95 cursor-pointer"
                        title="Tocar para interrumpir a Jarvis"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Interrumpir</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={toggleListening}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md ${
                          isListening 
                            ? 'bg-red-600/90 hover:bg-red-600 text-white animate-pulse' 
                            : 'bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-bold'
                        }`}
                      >
                        {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        <span>{isListening ? 'Silenciar' : 'Escuchar'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* MEDIDOR VU DINÁMICO DE AUDIO CUANDO GEMINI LIVE ESTÁ ACTIVO */}
                {isLiveMode && (liveStatus === 'connected' || liveStatus === 'listening' || liveStatus === 'speaking') && (
                  <div className="w-full bg-slate-800/80 rounded-full h-1 overflow-hidden">
                    <div 
                      className="bg-gradient-to-r from-cyan-500 to-emerald-400 h-full transition-all duration-75"
                      style={{ width: `${Math.min(100, liveAudioLevel)}%` }}
                    />
                  </div>
                )}

                {/* BANNER DE INTERRUPCIÓN RÁPIDA CUANDO JARVIS ESTÁ HABLANDO */}
                {isSpeaking && (
                  <button
                    type="button"
                    onClick={interruptSpeaking}
                    className="w-full mt-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-red-600/25 via-red-500/20 to-red-600/25 hover:from-red-600/40 hover:to-red-600/40 border border-red-500/50 text-red-200 flex items-center justify-between transition-all duration-200 cursor-pointer group shadow-[0_0_12px_rgba(239,68,68,0.2)]"
                    title="Interrumpir a Jarvis"
                  >
                    <span className="flex items-center gap-2 text-xs font-medium">
                      <Square className="w-3 h-3 fill-current text-red-400 group-hover:scale-110 transition-transform" />
                      <span>Jarvis hablando... <strong>Tocá para interrumpir</strong></span>
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-red-600/80 group-hover:bg-red-600 px-2 py-0.5 rounded-full text-white">
                      Detener
                    </span>
                  </button>
                )}

                {/* BARRA DE PROGRESO DE SILENCIO / VAD */}
                {transcript && isListening && !isSpeaking && !isProcessing && (
                  <div className="w-full bg-slate-800/80 rounded-full h-1.5 overflow-hidden mt-0.5 border border-slate-700/50">
                    <div 
                      className="bg-gradient-to-r from-emerald-500 via-amber-400 to-cyan-400 h-full transition-all duration-75 ease-out rounded-full"
                      style={{ width: `${silenceProgress}%` }}
                    />
                  </div>
                )}
              </div>

              {/* CHAT LOG / MENSAJES */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
                {messages.map((m) => (
                  <div 
                    key={m.id}
                    className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-1.5 mb-1 px-1">
                      {m.sender === 'user' ? (
                        <>
                          <span className="text-[10px] text-slate-400">{m.timestamp}</span>
                          <span className="font-semibold text-slate-300 flex items-center gap-1">
                            Vos <User className="w-3 h-3 text-slate-400" />
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="font-semibold text-amber-300 flex items-center gap-1">
                            <Bot className="w-3 h-3 text-amber-400" /> Jarvis
                          </span>
                          <span className="text-[10px] text-slate-500">{m.timestamp}</span>
                          <button
                            type="button"
                            onClick={() => {
                              unlockSpeechAudio();
                              speak(m.text);
                            }}
                            className="ml-1 text-amber-400/80 hover:text-amber-300 active:scale-95 p-1 rounded hover:bg-slate-700/60 transition-all flex items-center gap-1 text-[10px]"
                            title="Reproducir audio de esta respuesta"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>

                    <div className={`p-3 rounded-2xl max-w-[88%] leading-relaxed ${
                      m.sender === 'user' 
                        ? 'bg-amber-600/90 text-white rounded-tr-none shadow-md' 
                        : 'bg-slate-800/90 border border-slate-700/80 text-slate-200 rounded-tl-none shadow-lg'
                    }`}>
                      <div className="whitespace-pre-wrap">{m.text}</div>

                      {/* ACTION CARD INTERACTIVO CON DETALLES VISUALES Y CHIPS */}
                      {m.actionCard && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-700/60 flex flex-col gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-bold text-amber-300 text-xs">{m.actionCard.title}</p>
                              {m.actionCard.subtitle && (
                                <p className="text-[11px] text-slate-300 mt-0.5">{m.actionCard.subtitle}</p>
                              )}
                            </div>
                            {m.actionCard.type === 'order_created' && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            )}
                            {m.actionCard.type === 'appointment_created' && (
                              <CalendarCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                            )}
                            {m.actionCard.type === 'learned_rule' && (
                              <BookOpen className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
                            )}
                            {m.actionCard.type === 'caja' && (
                              <DollarSign className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            )}
                            {m.actionCard.type === 'tareas' && (
                              <Layers className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            )}
                            {m.actionCard.type === 'talleres' && (
                              <Scissors className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                            )}
                            {m.actionCard.type === 'rentabilidad' && (
                              <TrendingUp className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                            )}
                          </div>

                          {/* REJILLA DE MÉTRICAS VISUALES */}
                          {m.actionCard.details && m.actionCard.details.length > 0 && (
                            <div className="grid grid-cols-2 gap-1.5 mt-1.5">
                              {m.actionCard.details.map((d, dIdx) => (
                                <div 
                                  key={dIdx}
                                  className={`p-2 rounded-lg border text-left transition-all ${
                                    d.highlight 
                                      ? 'col-span-2 bg-gradient-to-r from-amber-500/20 via-emerald-500/15 to-transparent border-amber-500/50 shadow-sm' 
                                      : 'bg-slate-900/60 border-slate-700/60'
                                  }`}
                                >
                                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">{d.label}</div>
                                  <div className={`text-xs font-bold mt-0.5 ${
                                    d.color === 'emerald' ? 'text-emerald-300' :
                                    d.color === 'amber' ? 'text-amber-300' :
                                    d.color === 'sky' ? 'text-sky-300' :
                                    d.color === 'purple' ? 'text-purple-300' :
                                    'text-white'
                                  }`}>
                                    {d.value}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* BOTONES INTERACTIVOS / CHIPS DE CONSULTA */}
                          {m.actionCard.chips && m.actionCard.chips.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {m.actionCard.chips.map((chip, chipIdx) => (
                                <button
                                  key={chipIdx}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleProcessCommand(chip.actionQuery);
                                  }}
                                  className="px-2.5 py-1 text-[10.5px] font-medium rounded-full bg-slate-900/90 hover:bg-amber-500/20 text-slate-200 hover:text-amber-300 border border-slate-700 hover:border-amber-500/40 transition-all flex items-center gap-1 shadow-sm active:scale-95 cursor-pointer"
                                >
                                  <span>{chip.label}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          {/* ACCESO RÁPIDO A LA PESTAÑA */}
                          {m.actionCard.targetTab && (
                            <button
                              type="button"
                              onClick={() => {
                                if (m.actionCard?.targetTab) {
                                  setActiveTab(m.actionCard.targetTab);
                                }
                              }}
                              className="mt-1 flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/30 text-[11px] font-medium transition cursor-pointer"
                            >
                              <span>Ver en sección {
                                m.actionCard.targetTab === 'capitales' ? 'CAJA / CAPITALES' :
                                m.actionCard.targetTab === 'carga' ? 'NUEVA VENTA' :
                                m.actionCard.targetTab === 'tareas' ? 'TAREAS' :
                                m.actionCard.targetTab === 'talleres' ? 'TALLERES' :
                                m.actionCard.targetTab.toUpperCase()
                              }</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {/* BANNER DE PROGRESO DE REGISTRO DE VENTA PASO A PASO */}
              {saleWizard.active && (
                <div className="px-3.5 py-2 bg-gradient-to-r from-emerald-950 via-slate-900 to-amber-950/80 border-t border-b border-emerald-500/40 flex items-center justify-between text-xs animate-fadeIn">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400 animate-pulse shrink-0" />
                    <span className="font-semibold text-emerald-300 text-[11px]">
                      {saleWizard.step === 'awaiting_confirmation'
                        ? 'Validación Final: ¿Todo correcto para registrar la venta?'
                        : (!saleWizard.clientName || !saleWizard.date)
                        ? `Paso 1 de 3: Datos iniciales (${saleWizard.clientName || 'Cliente'} / ${saleWizard.displayDate || 'Fecha'})`
                        : (!saleWizard.product || !saleWizard.totalPrice)
                        ? `Paso 2 de 3: Prenda y Precio (${saleWizard.product || 'Ítem'} / ${saleWizard.totalPrice ? '$' + saleWizard.totalPrice.toLocaleString('es-AR') : 'Precio'})`
                        : `Paso 3 de 3: Seña y Método de Pago`}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      setSaleWizard({ active: false, step: 'collecting' });
                      const msg = "Operación de carga de venta cancelada, señor.";
                      setMessages(prev => [...prev, { id: `msg-jarvis-${Date.now()}`, sender: 'jarvis', text: msg, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
                      speak(msg);
                    }}
                    className="text-[10px] text-red-300 hover:text-red-200 underline font-semibold cursor-pointer px-1.5 py-0.5 rounded hover:bg-red-500/10 transition"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              {/* BANNER DE PROGRESO DE AGENDAMIENTO PASO A PASO */}
              {appointmentWizard.active && (
                <div className="px-3.5 py-2 bg-gradient-to-r from-indigo-950 via-slate-900 to-amber-950/80 border-t border-b border-amber-500/40 flex items-center justify-between text-xs animate-fadeIn">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-amber-400 animate-pulse shrink-0" />
                    <span className="font-semibold text-amber-300 text-[11px]">
                      {appointmentWizard.step === 'ask_name' && 'Paso 1 de 4: Nombre del Cliente'}
                      {appointmentWizard.step === 'ask_date' && `Paso 2 de 4: Día / Fecha para ${appointmentWizard.clientName}`}
                      {appointmentWizard.step === 'ask_time' && `Paso 3 de 4: Hora para el ${appointmentWizard.date}`}
                      {appointmentWizard.step === 'ask_interest' && `Paso 4 de 4: Motivo / Prenda de interés`}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      setAppointmentWizard({ active: false, step: 'ask_name' });
                      const msg = "Operación de agendamiento cancelada.";
                      setMessages(prev => [...prev, { id: `msg-jarvis-${Date.now()}`, sender: 'jarvis', text: msg, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
                      speak(msg);
                    }}
                    className="text-[10px] text-red-300 hover:text-red-200 underline font-semibold cursor-pointer px-1.5 py-0.5 rounded hover:bg-red-500/10 transition"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              {/* BANNER DE DESAMBIGUACIÓN CONTEXTUAL DE PRENDA */}
              {pendingClarification && pendingClarification.type === 'fabric_choice' && (
                <div className="px-3.5 py-2.5 bg-gradient-to-r from-amber-950/80 via-slate-900 to-indigo-950/80 border-t border-b border-amber-500/40 flex flex-col gap-1.5 text-xs animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-300 text-[11px] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Elegí la prenda de {formatSpokenName(pendingClarification.clientName)}:
                    </span>
                    <button
                      onClick={() => {
                        setPendingClarification(null);
                        pendingClarificationRef.current = null;
                      }}
                      className="text-[10px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                    >
                      Cerrar
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {pendingClarification.garments.map((g, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleProcessCommand(`Para el ${g.description.toLowerCase()}`)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-[11px] text-amber-200 hover:text-amber-100 font-medium transition cursor-pointer"
                      >
                        {g.description}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* QUICK PROMPTS CHIPS */}
              <div className="px-3 py-2 bg-slate-950/80 border-t border-slate-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  onClick={() => handleQuickPrompt(`¿Cuánto vendimos en el mes de ${currentMonthName}?`)}
                  className="whitespace-nowrap px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-amber-300 hover:text-amber-200 transition flex items-center gap-1 font-semibold"
                >
                  📊 Ventas de {currentMonthName}
                </button>
                <button
                  onClick={() => handleQuickPrompt('¿Qué citas tengo hoy en el calendario?')}
                  className="whitespace-nowrap px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-cyan-300 hover:text-cyan-200 transition flex items-center gap-1"
                >
                  <Calendar className="w-3 h-3" /> Citas de Hoy
                </button>
                <button
                  onClick={() => handleQuickPrompt('agendame una cita')}
                  className="whitespace-nowrap px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-emerald-300 hover:text-emerald-200 transition flex items-center gap-1 font-semibold"
                >
                  📅 Agendar Cita
                </button>
                <button
                  onClick={() => handleQuickPrompt('¿Quiénes tienen saldo pendiente?')}
                  className="whitespace-nowrap px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-amber-300 hover:text-amber-200 transition flex items-center gap-1 font-medium"
                >
                  💳 Saldos Pendientes
                </button>
                <button
                  onClick={() => handleQuickPrompt('Cárgame una venta')}
                  className="whitespace-nowrap px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-amber-400 hover:text-amber-300 transition flex items-center gap-1 font-medium"
                >
                  ➕ Cargar Venta
                </button>
                <button
                  onClick={() => handleQuickPrompt('¿Cómo vienen los retiros de Lu y Charly?')}
                  className="whitespace-nowrap px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-slate-300 hover:text-amber-300 transition"
                >
                  🎯 Retiros Socios
                </button>
              </div>

              {/* BARRA DE ENTRADA MANUAL */}
              <form onSubmit={handleSendText} className="p-2.5 bg-slate-950 border-t border-slate-800 flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    saleWizard.active
                      ? (
                          saleWizard.step === 'awaiting_confirmation' ? 'Responda "Sí, correcto" para registrar, o "Cancelar"...' :
                          !saleWizard.clientName ? 'Indique el nombre del cliente...' :
                          !saleWizard.date ? 'Indique la fecha de la venta (ej: hoy, ayer)...' :
                          !saleWizard.product ? 'Indique la prenda o ítem vendido...' :
                          !saleWizard.totalPrice ? 'Indique el precio total de la venta...' :
                          (saleWizard.sena === undefined && saleWizard.hasSena === undefined) ? 'Indique el monto de la seña o "no aplica"...' :
                          'Indique el método de pago (efectivo, transferencia, tarjeta)...'
                        )
                      : appointmentWizard.active
                      ? (
                          appointmentWizard.step === 'ask_name' ? 'Escriba o pronuncie el nombre del cliente...' :
                          appointmentWizard.step === 'ask_date' ? 'Escriba o pronuncie el día (ej: 12 de septiembre, mañana)...' :
                          appointmentWizard.step === 'ask_time' ? 'Escriba o pronuncie la hora (ej: 16:00, 17:30)...' :
                          'Escriba o pronuncie el motivo o prenda de interés...'
                        )
                      : 'Escriba una instrucción o consulta para J.A.R.V.I.S....'
                  }
                  className="flex-1 bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none transition"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="p-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:hover:bg-amber-500 text-slate-950 rounded-xl font-bold transition cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* MODAL DE GESTIÓN DE MEMORIA Y REGLAS DE JARVIS */}
      {isMemoryModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg bg-slate-900 border border-amber-500/40 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] text-slate-100">
            {/* Header del Modal */}
            <div className="p-4 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 border-b border-amber-500/30 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400">
                  <Brain className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-100 flex items-center gap-2">
                    Memoria y Reglas de Jarvis
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono">
                      {learnedExamples.length} {learnedExamples.length === 1 ? 'regla' : 'reglas'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Control total sobre lo que Jarvis aprendió y cómo debe responder
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMemoryModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Buscador & Acciones Rápidas */}
            <div className="p-3 bg-slate-950/60 border-b border-slate-800 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={memorySearchQuery}
                  onChange={(e) => setMemorySearchQuery(e.target.value)}
                  placeholder="Buscar en la memoria de reglas..."
                  className="w-full bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none transition"
                />
                {memorySearchQuery && (
                  <button
                    onClick={() => setMemorySearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs"
                  >
                    ×
                  </button>
                )}
              </div>
              {learnedExamples.length > 0 && (
                <button
                  onClick={handleClearAllRules}
                  className="px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/30 text-xs font-semibold flex items-center gap-1 transition shrink-0 cursor-pointer"
                  title="Eliminar todas las reglas aprendidas"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Vaciar Todo</span>
                </button>
              )}
            </div>

            {/* Lista de Reglas Aprendidas */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 min-h-[160px] max-h-[350px]">
              {(() => {
                const filtered = learnedExamples.filter(r => {
                  const q = memorySearchQuery.toLowerCase().trim();
                  if (!q) return true;
                  const itemText = `${(r as any).trigger || ''} ${(r as any).response || ''} ${r.rule || ''}`.toLowerCase();
                  return itemText.includes(q);
                });

                if (learnedExamples.length === 0) {
                  return (
                    <div className="text-center py-8 text-slate-400 space-y-2">
                      <Brain className="w-10 h-10 mx-auto text-slate-600 opacity-60" />
                      <p className="text-xs font-medium text-slate-300">No hay reglas personalizadas guardadas aún</p>
                      <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                        Podés enseñarle a Jarvis hablándole ("A partir de ahora cuando te diga X respondé Y") o agregando una regla abajo.
                      </p>
                    </div>
                  );
                }

                if (filtered.length === 0) {
                  return (
                    <div className="text-center py-6 text-slate-400">
                      <p className="text-xs text-slate-400">No se encontraron reglas que coincidan con "{memorySearchQuery}"</p>
                    </div>
                  );
                }

                return filtered.map((item: any, idx) => {
                  const trigger = item.trigger || parseLearnedRule(item.rule).trigger;
                  const response = item.response || parseLearnedRule(item.rule).response;
                  const isEditing = editingRuleId === item.id;

                  if (isEditing) {
                    return (
                      <div
                        key={item.id || `rule-${idx}`}
                        className="p-3.5 bg-slate-800 border-2 border-amber-500/80 rounded-xl space-y-3 shadow-xl animate-fadeIn"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase font-mono font-bold tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            Editando Regla #{idx + 1}
                          </span>
                          <span className="text-[10px] text-slate-400">Modificá los campos</span>
                        </div>

                        <div className="space-y-2">
                          <div>
                            <label className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold block mb-1">
                              Si escucha (Trigger / Lo que decís):
                            </label>
                            <input
                              type="text"
                              value={editTrigger}
                              onChange={(e) => setEditTrigger(e.target.value)}
                              placeholder="Ej: como va"
                              className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] uppercase tracking-wider text-cyan-400 font-bold block mb-1">
                              Jarvis responde (Response / Lo que debe contestar):
                            </label>
                            <input
                              type="text"
                              value={editResponse}
                              onChange={(e) => setEditResponse(e.target.value)}
                              placeholder="Ej: Bien y vos?"
                              className="w-full bg-slate-900 border border-slate-700 focus:border-cyan-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-700/60">
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(item.id)}
                            disabled={!editTrigger.trim() || !editResponse.trim()}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Guardar Cambios</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={item.id || `rule-${idx}`}
                      className="p-3 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-xl flex items-start justify-between gap-3 group transition"
                    >
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] uppercase font-mono tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            Regla #{idx + 1}
                          </span>
                          {item.createdAt && (
                            <span className="text-[10px] text-slate-500">
                              {new Date(item.createdAt).toLocaleDateString()}
                            </span>
                          )}
                          {item.updatedAt && (
                            <span className="text-[10px] text-emerald-400/80 font-mono">
                              (editada)
                            </span>
                          )}
                        </div>
                        
                        {trigger ? (
                          <div className="text-xs space-y-0.5">
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-emerald-400 font-semibold text-[11px] shrink-0">Si escucha:</span>
                              <span className="text-slate-200 font-medium">"{trigger}"</span>
                            </div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-cyan-400 font-semibold text-[11px] shrink-0">Jarvis responde:</span>
                              <span className="text-slate-300 font-medium">"{response}"</span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-200 font-medium leading-relaxed">
                            "{item.rule}"
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleStartEdit(item)}
                          className="p-1.5 rounded-lg bg-slate-700/60 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 border border-slate-600/50 hover:border-amber-500/30 transition cursor-pointer"
                          title="Editar regla (trigger y respuesta)"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteRule(item.id, item.rule)}
                          className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/25 text-red-400 hover:text-red-300 border border-red-500/20 transition cursor-pointer"
                          title="Eliminar esta regla"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Agregar Nueva Regla Manualmente */}
            <form onSubmit={handleAddManualRule} className="p-3 bg-slate-950 border-t border-slate-800 space-y-2">
              <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                Agregar regla o respuesta personalizada manualmente:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newRuleInput}
                  onChange={(e) => setNewRuleInput(e.target.value)}
                  placeholder='Ej: "Cuando te diga saludo decí Hola jefe, todo listo"'
                  className="flex-1 bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none transition"
                />
                <button
                  type="submit"
                  disabled={!newRuleInput.trim()}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 rounded-lg font-bold text-xs transition flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
