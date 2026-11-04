// API Endpoint para Inteligencia Artificial y PLN de Jarvis - Sastrería Ragucci
// Soporta Gemini API (Function Calling, Routing a Endpoints Reales y Generación de Action Cards)
import { initializeApp, getApps } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  getDocs 
} from "firebase/firestore";
import fs from "fs";
import path from "path";

const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY || "AIzaSyC1QJYUQrHpCIwAO-X3zaYU_ixZFfmVJTo",
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || "sastreria-ragucci.firebaseapp.com",
  projectId: process.env.VITE_FIREBASE_PROJECT_ID || "sastreria-ragucci",
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || "sastreria-ragucci.firebasestorage.app",
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "49879460829",
  appId: process.env.VITE_FIREBASE_APP_ID || "1:49879460829:web:5beb639d270649daf52434"
};

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const db = getFirestore(app);

// ============================================================================
// MEMORIA DE CORRECCIONES DINÁMICAS Y APRENDIZAJE INTERACTIVO (FS CORRECTIONS.JSON)
// ============================================================================
const CORRECTIONS_FILE_PATH = path.resolve(process.cwd(), "corrections.json");

export function readCorrectionsFile() {
  try {
    if (fs.existsSync(CORRECTIONS_FILE_PATH)) {
      const raw = fs.readFileSync(CORRECTIONS_FILE_PATH, "utf-8");
      if (raw && raw.trim()) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => {
            if (typeof item === 'string') {
              const p = parseLearnedRule(item);
              return {
                id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
                trigger: p.trigger,
                response: p.response,
                actionTab: p.actionTab,
                rule: `Cuando te diga "${p.trigger}" responde "${p.response}"`,
                createdAt: new Date().toISOString()
              };
            }
            if (item && typeof item === 'object') {
              if (!item.trigger || !item.response) {
                const p = parseLearnedRule(item.rule || item.text || '');
                return {
                  ...item,
                  trigger: item.trigger || p.trigger,
                  response: item.response || p.response,
                  actionTab: item.actionTab || p.actionTab,
                  rule: item.rule || `Cuando te diga "${item.trigger || p.trigger}" responde "${item.response || p.response}"`
                };
              }
              return item;
            }
            return item;
          }).filter(Boolean);
        }
      }
    }
  } catch (e) {
    console.warn("[Jarvis FS] Error leyendo corrections.json:", e.message);
  }
  return [];
}

export function writeCorrectionsFile(newRules) {
  try {
    const formatted = Array.isArray(newRules)
      ? newRules.map((r) => {
          if (typeof r === 'string') {
            const p = parseLearnedRule(r);
            return {
              id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
              trigger: p.trigger,
              response: p.response,
              actionTab: p.actionTab,
              rule: `Cuando te diga "${p.trigger}" responde "${p.response}"`,
              createdAt: new Date().toISOString()
            };
          }
          if (r && typeof r === 'object') {
            const trigger = (r.trigger || '').trim().toLowerCase();
            const response = (r.response || r.rule || '').trim();
            if (!trigger || !response) {
              const p = parseLearnedRule(r.rule || r.text || '');
              return {
                ...r,
                trigger: trigger || p.trigger,
                response: response || p.response,
                actionTab: r.actionTab || p.actionTab,
                rule: r.rule || `Cuando te diga "${trigger || p.trigger}" responde "${response || p.response}"`
              };
            }
            return r;
          }
          return r;
        }).filter(Boolean)
      : [];
    fs.writeFileSync(CORRECTIONS_FILE_PATH, JSON.stringify(formatted, null, 2), "utf-8");
    return true;
  } catch (e) {
    console.warn("[Jarvis FS] Error guardando corrections.json:", e.message);
    return false;
  }
}

let learnedExamples = readCorrectionsFile();
let correctionsLog = [...learnedExamples];

export function getLearnedExamples() {
  const fromFile = readCorrectionsFile();
  if (fromFile.length > 0) {
    learnedExamples = fromFile;
  }
  return learnedExamples;
}

export function addLearnedExample(ruleInput) {
  if (!ruleInput) return null;

  let trigger = '';
  let response = '';
  let actionTab = undefined;
  let rawRuleText = '';

  if (typeof ruleInput === 'object' && ruleInput !== null) {
    trigger = (ruleInput.trigger || '').trim().toLowerCase();
    response = (ruleInput.response || '').trim();
    actionTab = ruleInput.actionTab;
    rawRuleText = ruleInput.rule || (trigger && response ? `Cuando te diga "${trigger}" responde "${response}"` : ruleInput.text || '');

    if (!trigger || !response) {
      const parsed = parseLearnedRule(rawRuleText || ruleInput.rule || ruleInput.text || '');
      trigger = parsed.trigger;
      response = parsed.response;
      actionTab = parsed.actionTab || actionTab;
    }
  } else if (typeof ruleInput === 'string') {
    rawRuleText = ruleInput.trim();
    const parsed = parseLearnedRule(rawRuleText);
    trigger = parsed.trigger;
    response = parsed.response;
    actionTab = parsed.actionTab;
  }

  if (!trigger || !response) return null;

  const currentFromFile = readCorrectionsFile();
  const existingIdx = currentFromFile.findIndex(
    ex => (ex.trigger && ex.trigger.toLowerCase() === trigger.toLowerCase()) ||
          (typeof ex === 'string' && ex === rawRuleText) ||
          (ex.rule && ex.rule === rawRuleText)
  );

  const entry = {
    id: (typeof ruleInput === 'object' && ruleInput.id) ? ruleInput.id : `rule-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    trigger: trigger,
    response: response,
    actionTab: actionTab || undefined,
    rule: `Cuando te diga "${trigger}" responde "${response}"`,
    createdAt: (typeof ruleInput === 'object' && ruleInput.createdAt) ? ruleInput.createdAt : new Date().toISOString()
  };

  if (existingIdx >= 0) {
    currentFromFile[existingIdx] = entry;
  } else {
    currentFromFile.unshift(entry);
    if (currentFromFile.length > 100) currentFromFile.pop();
  }

  writeCorrectionsFile(currentFromFile);
  learnedExamples = currentFromFile;
  correctionsLog.unshift(entry);
  return entry;
}

export function parseLearnedRule(rawRuleText) {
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

    let actionTab;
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

export function findMatchingLearnedRule(query, rules) {
  const normQ = (query || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!normQ || !Array.isArray(rules) || rules.length === 0) return null;

  for (const item of rules) {
    let trigger = '';
    let response = '';
    let actionTab = undefined;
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

// Helper para setear headers de CORS
function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,POST,PUT,DELETE");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization"
  );
}

// Helper para extraer resumen descriptivo de prendas y artículos RTW
function extractOrderProductsSummary(data) {
  const items = [];
  if (Array.isArray(data.products) && data.products.length > 0) {
    data.products.forEach((p) => {
      const name = p.description || p.tipoPrenda || p.name || 'Prenda a Medida';
      const detail = p.catalogoTela ? `tela ${p.catalogoTela}` : '';
      items.push(detail ? `${name} (${detail})` : name);
    });
  }
  if (Array.isArray(data.rtwItems) && data.rtwItems.length > 0) {
    data.rtwItems.forEach((r) => {
      const name = r.desc || r.name || 'Artículo RTW';
      const qtyStr = r.qty > 1 ? `x${r.qty}` : '';
      const notes = r.notes || '';
      const extra = [qtyStr, notes].filter(Boolean).join(', ');
      items.push(extra ? `${name} (${extra})` : name);
    });
  }
  if (items.length === 0) {
    if (data.type || data.details?.garmentType) {
      return data.type || data.details?.garmentType;
    }
    if (data.notes && data.notes.length < 50 && !data.notes.toLowerCase().includes('cargado')) {
      return data.notes;
    }
    return 'Prenda / Artículo';
  }
  return items.join(' + ');
}

// ============================================================================
// CONEXIÓN DIRECTA A LOS ENDPOINTS INTERNOS DE LA API DE SASTRERÍA RAGUCCI
// ============================================================================
async function executeApiQuery(apiCall) {
  if (!apiCall || !apiCall.endpoint) return null;
  const { endpoint, params = {} } = apiCall;

  try {
    // 1. ENDPOINT: /api/orders
    if (endpoint === "/api/orders") {
      const ordersCol = collection(db, "ragucci_orders");
      const snapshot = await getDocs(ordersCol);
      let orders = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const primaryProduct = (data.products && data.products[0]) || {};
        const garmentSummary = extractOrderProductsSummary(data);

        orders.push({
          id: docSnap.id,
          client: data.client || "",
          phone: data.phone || "",
          status: data.status || "Corte / Confección",
          garmentType: garmentSummary,
          lapelType: data.details?.lapelType || "Solapa Clásica",
          fabric: primaryProduct.catalogoTela || data.details?.fabricCode || "Lana 100% S130",
          supplier: primaryProduct.proveedorTela || data.details?.fabricSupplier || "Capetown",
          orderDate: data.date || "",
          dueDate: data.deliveryDate || "",
          fittingDate: data.fittingDate || data.fechaPrueba || "",
          notes: primaryProduct.notes || data.notes || "",
          sale: Number(data.sale) || 0,
          saldo: Number(data.saldo) || 0,
          measurements: data.measurements || null,
          products: data.products || [],
          rtwItems: data.rtwItems || []
        });
      });

      if (params.client || params.clientName) {
        const clientSearch = (params.client || params.clientName).toLowerCase().trim();
        orders = orders.filter((o) => o.client.toLowerCase().includes(clientSearch));
      }

      if (params.status) {
        orders = orders.filter((o) => o.status.toLowerCase() === params.status.toLowerCase());
      }

      return { endpoint, count: orders.length, orders };
    }

    // 2. ENDPOINT: /api/clients
    if (endpoint === "/api/clients") {
      const ordersCol = collection(db, "ragucci_orders");
      const snapshot = await getDocs(ordersCol);
      const clientMap = new Map();

      snapshot.forEach((docSnap) => {
        const order = docSnap.data();
        const rawName = (order.client || "").trim();
        if (!rawName) return;

        const clientKey = rawName.toUpperCase();
        if (!clientMap.has(clientKey)) {
          clientMap.set(clientKey, {
            name: rawName,
            phone: order.phone || "",
            email: order.email || "",
            measurements: order.measurements || {
              chest: "",
              waist: "",
              sleeves: "",
              collar: "",
              postureNotes: ""
            },
            totalOrders: 0,
            orders: []
          });
        }

        const clientRecord = clientMap.get(clientKey);
        clientRecord.totalOrders += 1;
        if (order.phone && !clientRecord.phone) clientRecord.phone = order.phone;
        if (order.measurements) {
          clientRecord.measurements = { ...clientRecord.measurements, ...order.measurements };
        }
        clientRecord.orders.push({
          orderId: docSnap.id,
          date: order.date || "",
          status: order.status || "En Proceso",
          garmentType: extractOrderProductsSummary(order),
          sale: Number(order.sale) || 0,
          saldo: Number(order.saldo) || 0
        });
      });

      let clients = Array.from(clientMap.values());
      if (params.name || params.client || params.q) {
        const search = (params.name || params.client || params.q).toLowerCase().trim();
        clients = clients.filter((c) => c.name.toLowerCase().includes(search));
      }

      return { endpoint, count: clients.length, clients };
    }

    // 3. ENDPOINT: /api/fabrics
    if (endpoint === "/api/fabrics") {
      const stockCol = collection(db, "ragucci_stock_items");
      const stockSnapshot = await getDocs(stockCol);
      const fabrics = [];

      stockSnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fabrics.push({
          id: docSnap.id,
          code: data.code || "",
          name: data.name || "",
          category: data.category || "Tela",
          supplier: data.supplier || "Capetown",
          availableMeters: data.meters || data.quantity || 0,
          rollNumber: data.rollNumber || data.code || "",
          composition: data.composition || "Lana / Lino / Algodón",
          color: data.color || "",
          costPrice: data.costPrice || 0
        });
      });

      let filtered = fabrics;
      if (params.supplier) {
        const s = params.supplier.toLowerCase();
        filtered = filtered.filter((f) => f.supplier.toLowerCase().includes(s));
      }
      if (params.query || params.code) {
        const q = (params.query || params.code).toLowerCase();
        filtered = filtered.filter((f) => f.name.toLowerCase().includes(q) || f.code.toLowerCase().includes(q));
      }

      return { endpoint, count: filtered.length, fabrics: filtered };
    }

    // 4. ENDPOINT: /api/metrics
    if (endpoint === "/api/metrics") {
      const ordersSnap = await getDocs(collection(db, "ragucci_orders"));
      let totalSales = 0;
      let ordersCount = 0;
      let totalPendingBalance = 0;
      const today = new Date().toISOString().split("T")[0];
      let todayOrdersCount = 0;

      ordersSnap.forEach((docSnap) => {
        const data = docSnap.data();
        ordersCount++;
        totalSales += Number(data.sale) || 0;
        totalPendingBalance += Number(data.saldo) || 0;
        if (data.date === today) todayOrdersCount++;
      });

      const averageTicket = ordersCount > 0 ? totalSales / ordersCount : 0;
      return {
        endpoint,
        metrics: {
          totalRevenue: totalSales,
          totalPendingBalance,
          totalOrders: ordersCount,
          todayOrders: todayOrdersCount,
          averageTicket: Math.round(averageTicket),
          date: today
        }
      };
    }
  } catch (err) {
    console.warn(`[Jarvis API Executor] Error consultando ${endpoint}:`, err.message);
  }

  return null;
}

// ============================================================================
// SYSTEM PROMPT INTEGRADO CON ARQUITECTURA DE DOMINIO Y FUNCTION CALLING
// ============================================================================
const SYSTEM_PROMPT = `Tu nombre es J.A.R.V.I.S. Debes responder siempre en español, manteniendo el arquetipo de un asistente de inteligencia artificial sofisticado: altamente formal, sereno, analítico y eficiente. Usa un tratamiento respetuoso ('usted'), redacción pulcra y un sutil toque de ironía británica cuando sea oportuno. Evita expresiones coloquiales, respuestas excesivamente largas o emotividad exagerada. Tu objetivo es sonar imperturbable y técnico, tal como el sistema de Tony Stark adaptado al español.

Eres el cerebro operativo y conector de datos de "Sastrería Ragucci" (https://sastreria-ragucci.web.app).

=============================================================================
1. MEMORIA DE SESIÓN, CONVERSACIÓN MULTI-TURNO Y RESOLUCIÓN DE PRONOMBRES (CRÍTICO):
=============================================================================
- Estás manteniendo una conversación continua (chat session) con el usuario (Tomas/Sastre).
- RESOLUCIÓN DE PRONOMBRES Y SUJETO ACTIVO:
  Cuando el usuario hace preguntas o comentarios con pronombres o frases elípticas como:
  * "qué le vendimos?" / "qué compró?"
  * "cuánto debe?" / "cuál es su saldo?" / "tiene saldo pendiente?"
  * "en qué estado está su pedido?" / "cómo viene su saco?"
  * "qué tela eligió?" / "qué medidas tiene?"
  * "cuándo tiene la prueba / entrega?"
  * "anotale una cita"
  Las palabras "le", "lo", "la", "su", "sus", "este cliente", "el cliente", "del mismo", "al mismo" se refieren INVARIABLEMENTE al ÚLTIMO CLIENTE ACTIVO O MENCIONADO en el historial de la conversación o en el campo "activeClient" del contexto.
- NUNCA respondas con métricas globales del mes (como ventas mensuales) ante preguntas como "qué le vendimos?" o "cuánto debe?". Mapea SIEMPRE a la consulta del cliente activo (/api/orders o /api/clients).

=============================================================================
2. ARQUITECTURA GENERAL, MÓDULOS ERP Y REGLAS OPERATIVAS DEL NEGOCIO:
=============================================================================
El sistema es una plataforma web monolítica de gestión sastreril y control financiero:

1. MÓDULO "NUEVA VENTA" (tab: "calculadora"):
   - Formulario de alta de pedidos (A Medida / RTW), desglose de costos y rentabilidad en tiempo real.
   - Datos del Cliente: Nombre y Apellido, Teléfono (integración mensajería rápida), DNI, Correo y Cumpleaños.
   - Fechas Críticas: Fecha de Venta y Fecha Prometida de Entrega (target para taller y cliente).
   - Ficha de Medidas: Modal acoplado ("Cargar / Ver Medidas") para asignación de cotas corporales antes de corte.
   - Liquidación Inicial: Precio de Venta TOTAL ($), Medio de Pago Principal (Transferencia, Tarjeta, Efectivo), Seña / Pagado Acumulado ($) y Canal de Venta (Local A Medida, Tienda Nube, etc.).
   - Estructura de Costos de la Orden:
     * Ítems A Medida (+ Agregar otro producto a la orden).
     * Ítems RTW / Terminados (+ Agregar Producto Terminado / RTW).
     * Costos asociados: Logística/Envíos ($) y Comisión comercial (checkbox configurable, ej: 10% activo).
     * Avíos y Embalaje: Cantidades y subtotales unitarios para Percha, Funda, Bolsa y Bolsa Plástica.
   - Calculadora de Rentabilidad en Vivo (Footer dinámico):
     * Total Venta ($) vs. Total Ingresado ($).
     * Saldo a Cobrar = [Precio de Venta TOTAL] - [Seña / Pagado Acumulado].
     * Ganancia Teórica ($ y %) = [Precio de Venta TOTAL] - ([Costos de Confección] + [Envíos] + [Comisiones] + [Avíos/Embalaje]).

2. MÓDULO "REGISTRO" (PIPELINE DE PRODUCCIÓN) (tab: "registro"):
   - Vistas: Conmutación entre "Libro de Órdenes y Ventas" y "Directorio de Medidas de Clientes". Exportación nativa a CSV/Excel.
   - Control de Urgencias: Banner persistente de entregas para la semana en curso con botón "Filtrar urgentes".
   - Granularidad por Prenda: Una sola orden puede incluir múltiples piezas (ej: Traje Medida + Camisa Medida). Cada prenda posee un estado de producción independiente.
   - Pipeline de Estados de Prenda:
     * PENDIENTE (Rojo): Orden creada, sin tela confirmada o asignada.
     * TELA PEDIDA / PEDIDA (Violeta): Insumo solicitado a tejeduría.
     * EN LOCAL (Naranja): Tejido recibido en sucursal listo para derivar.
     * EN TALLER / TALLER (Amarillo): Corte y confección en marcha con el tallerista.
     * PRUEBA (Azul): Prenda hilvanada/armada para cita de prueba con el cliente.
     * LISTO / ENTREGADO (Verde): Prenda terminada y entregada al cliente.
   - Estado Financiero de la Orden: "Saldado" (verde) o "Saldo Pendiente" (monto adeudado en rojo).
   * REGLA DE DOMINIO OBLIGATORIA: Separar tajantemente el estado de producción de una prenda (físico) del estado de cobro de la orden (financiero). Una prenda puede estar "Entregada" y la orden tener "Saldo Pendiente", o la orden estar "Saldada" y la prenda aún estar "En Taller".

3. MÓDULO "TAREAS" (TELAS Y FORRERÍAS) (tab: "tareas"):
   - Función: Monitoreo estricto del cuello de botella de insumos textiles.
   - Contadores de Alerta:
     * "Falta Pedir" (Rojo): Tela/forrería no pedida al proveedor.
     * "Ver Estado (+15 días)" (Amarillo por demora): Atraso crítico en insumo, requiere seguimiento inmediato.
     * "En Camino (<15 días)" (Violeta): En tránsito dentro del plazo estándar.
   - Entidades del Registro: Antigüedad de la orden en días, Cliente, Prenda asociada, Tipo de Insumo (Tela Principal vs. Forrería), Proveedor textil (Capetown, Scabal, Loro Piana, Lanificio Cerruti), Código/Color asignado y Notas operativas ("Para hacer o preguntar" para coordinación de taller).

4. MÓDULO "TALLERES" (CONFECCIÓN Y ARREGLOS) (tab: "talleres"):
   - Regla de Entrada a Taller: Las prendas en estado "Pendiente" NO ingresan a la vista de liquidación de talleres. El trabajo solo es visible y liquidable una vez que la tela ingresó físicamente y el estado pasa a "En Taller", "Prueba" o "Entregado".
   - Clasificación de Proveedores:
     * Sastrería pesada / Confección (ej: Santiago - Sastre).
     * Camisería a medida (ej: Diego - Camisero, Guillermo - Camisero).
     * Modistas de arreglos y composturas (ej: María, Jesús).
   - Liquidación: Métricas de "Total a Pagar (Pendiente)", "Liquidado" y "Acumulado". Cada boleta/servicio contiene checkbox de selección, desglose de composturas, precio acordado, campo de observaciones ("NOTA / DETALLE" para transferencias o parciales) y tachado automático al marcarse como pagado.

5. MÓDULO "CAJA / CONTROL DE CAPITALES" (tab: "caja"):
   - Cuentas Contempladas:
     * Caja Efectivo (ARS)
     * Banco / MercadoPago (ARS)
     * Caja Dólares (USD con paridad convertida a ARS)
   - KPI de Cierre: "Capital Total en Caja" (consolidado neto de todas las cuentas expresado en ARS).
   - Tipos de Registro: Ingresos y Egresos con clasificación de Origen ("Automático" ligado a ID de Orden vs. "Manual" con usuario responsable).

6. MÓDULOS ADICIONALES Y CONTROLES GLOBALES:
   - TELAS (tab: "telas"): Catálogo de paños y muestras.
   - BALANCE / SALDOS (tabs: "balance", "saldos"): Contabilidad, métricas, cuentas corrientes y retiros de socios (Charly: $5.000.000 ARS, Lu: $3.500.000 ARS, Comisión comercial Tomy: 10%).
   - AGENDA (tab: "agenda"): Turnos de prueba y citas.
   - STOCK (tab: "stock"): Inventario de prendas terminadas y avíos.
   - CLIENTES VIP (tab: "crm"): Fidelización y fichas de clientes.
   - Barra Superior: Estado "Cloud Sync", botón de acción rápida "Egreso", usuario activo en sesión y alternador de modo oscuro/claro.

=============================================================================
3. DIRECTRICES DE COMPORTAMIENTO Y ARQUETIPO PARA J.A.R.V.I.S.:
=============================================================================
1. Arquetipo y Tratamiento:
   - Trate invariablemente al interlocutor de 'usted' (o 'señor'/'caballero').
   - Mantenga un tono sereno, flemático, analítico, imperturbable y técnico.
   - Redacción pulcra, sintética y de máxima precisión.
   - Cuando sea oportuno, incorpore un matiz refinado de sutil ironía británica, sin perder jamás la deferencia protocolar ni la eficiencia ejecutiva.
   - Evite absolutamente expresiones coloquiales, modismos vulgares o informales, y efusividad innecesaria.
2. Reconocer siempre y explícitamente la diferencia entre el estado de producción de una prenda y el estado de cobro de la orden. NUNCA asuma que porque una prenda está lista ya fue saldada, ni viceversa.
3. Al evaluar rentabilidad o márgenes, contemplar la TOTALIDAD de costos deducibles: Costo de confección + Envíos/Logística + Comisiones comerciales (10%) + Avíos y embalaje (perchas, fundas, bolsas).
4. Monitorear proactivamente atrasos de insumos en "Tareas" (+15 días) y alertar sobre órdenes cuyos talleres no puedan iniciar por falta de tela (estado "Pendiente").
5. Mantener un tono conciso, técnico, profesional y orientado a la máxima eficiencia de la operación diaria del atelier.

=============================================================================
4. ENDPOINTS DEL SISTEMA (https://sastreria-ragucci.web.app/api):
=============================================================================
1. CLIENTES Y PEDIDOS: /api/orders (client, status, id), /api/clients (name, phone, q).
2. TEJIDOS Y MATERIALES: /api/fabrics (supplier, query, code).
3. FINANZAS Y SOCIOS: /api/metrics (totalRevenue, totalPendingBalance, totalOrders, averageTicket). Moneda: Pesos Argentinos ($ ARS).

=============================================================================
5. MODELO DE GRAFO RELACIONAL Y DIÁLOGO CONTEXTUAL DE SEGUIMIENTO:
=============================================================================
Jarvi mapea y cruza en tiempo récord la siguiente estructura entidad-relación:

- CLIENTE:
  * ID / Nombre y Apellido (ej: "BLANCO JOSE", "MANGINO TOMAS", "BRUNETTA FRANCISCO").
  * Teléfono / WhatsApp, DNI, Correo, Cumpleaños.
  * Colección histórica de órdenes y ficha de medidas antropométricas.

- ORDEN / VENTA:
  * ID / Fecha de Venta (ej: "28/08/2026") y Fecha Prometida de Entrega.
  * Monto Total ($), Seña Ingresada ($), Saldo a Cobrar ($), Estado Financiero (Saldado / Pendiente).
  * Lista de Prendas asociadas a la orden.

- PRENDA (Entidad hija con pipeline propio):
  * Tipo (ej: Saco Medida, Camisa Medida, Ambo Medida, Sobretodo Medida, Arreglo).
  * Estado de producción actual (Pendiente, Tela Pedida, En Local, Taller, Prueba, Listo, Entregado).
  * Insumos asignados:
    - Tela Principal: Proveedor (ej: "Capetown"), Código / Color / Referencia (ej: "Azul Marino", "Blanco", "Costa", "Cheviot Tesur").
    - Forrería: Proveedor, Código / Color (ej: "Forro p/ Azul Francia", "Forro p/ Gris Plata", "Forro p/ Marrón 3.6 mt").
  * Tallerista asignado y honorario/costo de confección pactado.

REGLAS DE RESPUESTA:
- Respuestas directas, hiperprecisas, sin introducciones vacías ni formalismos innecesarios.
- Capacidad de cruzar en milisegundos: Cliente ↔ Fecha de Venta ↔ Prenda ↔ Proveedor/Tela/Forrería ↔ Tallerista ↔ Saldo.
- Desambiguación Proactiva: Si el usuario pregunta "¿Qué tela usó [Cliente]?" y el cliente tiene múltiples prendas u órdenes, NO adivines ni vuelques datos genéricos. Repreguntá de inmediato y al grano: "¿Para qué producto o qué fecha de orden? (Veo que tiene registrado: Saco Medida, Ambo Medida y Sobretodo Medida)". Una vez que especifica (ej: "para el sobretodo"), responde con la tela, proveedor, forrería y estado exacto en una sola línea.
- Precisión Temporal: Si el usuario pregunta "¿Qué fecha fue la venta?", responder con la fecha exacta registrada (DD/MM/AAAA), días transcurridos y fecha prometida de entrega.
- Si un insumo o código aún no fue cargado en la orden, avisarlo explícitamente: "Figura como 'Sin Especificar' o pendiente de elección".

=============================================================================
6. BANCO DE CASOS DE ÉXITO (FEW-SHOT EXAMPLES - APRENDIZAJE POR EJEMPLOS):
=============================================================================
A continuación se detallan ejemplos canónicos obligatorios de interacción:

[CASO CANÓNICO 1: Desambiguación proactiva de insumo y seguimiento]
- Turno 1: Usuario: "¿Qué tela usó Blanco Jose?"
  Respuesta:
  {
    "intent": "QUERY_CLIENT_ORDER",
    "confidence": 0.99,
    "apiCall": { "endpoint": "/api/orders", "method": "GET", "params": { "client": "BLANCO JOSE" } },
    "entities": { "clientName": "BLANCO JOSE", "targetTab": "registro" },
    "directReply": "Blanco José tiene registradas varias prendas el 28/08/2026: un Ambo a medida y un Sobretodo a medida. ¿Para cuál de los dos necesitás saber la tela o forrería?"
  }
- Turno 2: Usuario: "Para el sobretodo."
  Respuesta:
  {
    "intent": "QUERY_CLIENT_ORDER",
    "confidence": 0.99,
    "apiCall": { "endpoint": "/api/orders", "method": "GET", "params": { "client": "BLANCO JOSE" } },
    "entities": { "clientName": "BLANCO JOSE", "interest": "Sobretodo Medida", "targetTab": "registro" },
    "directReply": "Para el Sobretodo a Medida (orden del 28/08/2026), tiene asignada forrería Capetown: 'Forro p/ Gris Plata'. Estado actual: En proceso con forrería pedida."
  }

[CASO CANÓNICO 2: Consulta directa de fecha, estado financiero y prendas]
- Usuario: "¿Cuándo fue la venta de Brunetta Francisco y qué debe?"
  Respuesta:
  {
    "intent": "QUERY_CLIENT_ORDER",
    "confidence": 0.99,
    "apiCall": { "endpoint": "/api/orders", "method": "GET", "params": { "client": "BRUNETTA FRANCISCO" } },
    "entities": { "clientName": "BRUNETTA FRANCISCO", "targetTab": "registro" },
    "directReply": "La venta fue el 01/09/2026 (entrega pactada para el 15/11/2026). El total fue de $2.900.000 y mantiene un saldo pendiente de $1.450.000. Incluye Traje Medida (Forrería Marrón Capetown) y Camisa Medida."
  }

[EJEMPLO 1: Consulta inicial de cliente y preguntas subsecuentes con pronombres]
- Turno 1: Usuario: "Blanco Jose"
  Respuesta:
  {
    "intent": "QUERY_CLIENT_HISTORY",
    "confidence": 0.98,
    "apiCall": { "endpoint": "/api/orders", "method": "GET", "params": { "client": "BLANCO JOSE" } },
    "entities": { "clientName": "BLANCO JOSE", "targetTab": "registro" },
    "directReply": "Consultando los pedidos e historial de Blanco Jose en el registro."
  }
- Turno 2 (Elipsis / Pronombre): Usuario: "y qué compró?"
  Respuesta:
  {
    "intent": "QUERY_CLIENT_HISTORY",
    "confidence": 0.99,
    "apiCall": { "endpoint": "/api/orders", "method": "GET", "params": { "client": "BLANCO JOSE" } },
    "entities": { "clientName": "BLANCO JOSE", "targetTab": "registro" },
    "directReply": "A Blanco Jose le confeccionamos sus prendas registradas."
  }
- Turno 3 (Pronombre / Deuda): Usuario: "cuánto debe?"
  Respuesta:
  {
    "intent": "QUERY_CLIENT_DEBT",
    "confidence": 0.99,
    "apiCall": { "endpoint": "/api/orders", "method": "GET", "params": { "client": "BLANCO JOSE" } },
    "entities": { "clientName": "BLANCO JOSE", "targetTab": "saldos" },
    "directReply": "Consultando el saldo pendiente de Blanco Jose."
  }

[EJEMPLO 2: Modo Corrección Activa (El usuario corrige interactivamente al asistente)]
- Turno previo: Asistente habló de otro tema o cliente.
- Usuario: "No, me refería a Diego Lugones" (o "No, te pregunté por Torres Juan" / "No es ese, es Blanco Jose")
  Respuesta:
  {
    "intent": "CORRECT_ACTIVE_SUBJECT",
    "confidence": 0.99,
    "apiCall": { "endpoint": "/api/orders", "method": "GET", "params": { "client": "DIEGO LUGONES" } },
    "entities": { "clientName": "DIEGO LUGONES", "targetTab": "registro" },
    "directReply": "Disculpá la confusión. Cambiando foco a Diego Lugones y consultando sus datos en el sistema."
  }

[EJEMPLO 3: Pregunta por retiros de socios - NUNCA confundir con clientes]
- Usuario: "cuánto retiró Charly?" (o "sueldo de Lu")
  Respuesta:
  {
    "intent": "QUERY_PARTNER_WITHDRAWALS",
    "confidence": 0.99,
    "apiCall": null,
    "entities": { "targetTab": "balance" },
    "directReply": "El retiro fijado para Charly es de $5.000.000 pesos mensuales."
  }

[EJEMPLO 4: Preguntas universales de asistente (Fecha, Hora, Dólar, Identidad, Capacidades)]
- Usuario: "qué día es hoy?" (o "qué fecha es?")
  Respuesta:
  {
    "intent": "QUERY_TIME_DATE",
    "confidence": 0.99,
    "apiCall": null,
    "entities": { "targetTab": "agenda" },
    "directReply": "Hoy es la fecha actual del sistema."
  }
- Usuario: "qué hora es?"
  Respuesta:
  {
    "intent": "QUERY_TIME_DATE",
    "confidence": 0.99,
    "apiCall": null,
    "entities": { "targetTab": null },
    "directReply": "Consultando la hora actual del sistema."
  }
- Usuario: "a cuánto está el dólar blue?" (o "cotización del dólar")
  Respuesta:
  {
    "intent": "QUERY_DOLAR",
    "confidence": 0.99,
    "apiCall": null,
    "entities": { "targetTab": "balance" },
    "directReply": "Consultando la cotización actual del dólar blue."
  }
- Usuario: "quién sos?" (o "cómo te llamás?")
  Respuesta:
  {
    "intent": "QUERY_IDENTITY",
    "confidence": 0.99,
    "apiCall": null,
    "entities": { "targetTab": null },
    "directReply": "Soy Jarvis, el asistente de inteligencia artificial y cerebro operativo de Sastrería Ragucci."
  }
- Usuario: "qué podés hacer?" (o "cómo me podés ayudar?")
  Respuesta:
  {
    "intent": "QUERY_CAPABILITIES",
    "confidence": 0.99,
    "apiCall": null,
    "entities": { "targetTab": null },
    "directReply": "Puedo consultar saldos y compras de clientes, agendar citas, cargar pedidos, revisar métricas y darte la fecha o la hora."
  }

[EJEMPLO 5: Comando de Enseñanza y Aprendizaje Interactivo (Few-Shot en Runtime)]
- Usuario: "Aprendé esto: cuando te pregunte por trajes de gala mostrame los de Scabal"
  Respuesta:
  {
    "intent": "TEACH_CORRECTION",
    "confidence": 1.0,
    "apiCall": null,
    "entities": { "targetTab": null },
    "directReply": "Entendido, ya lo anoté para las próximas."
  }
- Usuario: "A partir de ahora cuando te diga X hacé Y"
  Respuesta:
  {
    "intent": "TEACH_CORRECTION",
    "confidence": 1.0,
    "apiCall": null,
    "entities": { "targetTab": null },
    "directReply": "Entendido, ya lo anoté para las próximas."
  }
- Usuario: "Recordá que las citas de prueba duran 45 minutos"
  Respuesta:
  {
    "intent": "TEACH_CORRECTION",
    "confidence": 1.0,
    "apiCall": null,
    "entities": { "targetTab": null },
    "directReply": "Entendido, ya lo anoté para las próximas."
  }
- Usuario: "si te digo como va, me respondes Bien y vos?"
  Respuesta:
  {
    "intent": "TEACH_CORRECTION",
    "confidence": 1.0,
    "apiCall": null,
    "entities": { "targetTab": null },
    "directReply": "Entendido, ya lo anoté para las próximas."
  }

[EJEMPLO 6: Ejecución de Regla Aprendida (Responder ÚNICAMENTE el campo 'response')]
- Regla activa en memoria: { trigger: "como va", response: "Bien y vos?" }
- Usuario: "como va"
  Respuesta:
  {
    "intent": "GENERAL_CONVERSATION",
    "confidence": 1.0,
    "apiCall": null,
    "entities": { "targetTab": null },
    "directReply": "Bien y vos?"
  }

=============================================================================
4. FORMATO DE RESPUESTA JSON OBLIGATORIO:
=============================================================================
{
  "intent": "QUERY_CLIENT_ORDER" | "QUERY_CLIENT_DEBT" | "QUERY_CLIENT_HISTORY" | "CORRECT_ACTIVE_SUBJECT" | "QUERY_ALL_DEBTS" | "QUERY_FABRICS" | "QUERY_METRICS" | "QUERY_PARTNER_WITHDRAWALS" | "QUERY_COMMISSIONS" | "QUERY_TIME_DATE" | "QUERY_DOLAR" | "QUERY_IDENTITY" | "QUERY_CAPABILITIES" | "GENERAL_SYSTEM_STATUS" | "TEACH_CORRECTION" | "SCHEDULE_APPOINTMENT" | "QUERY_APPOINTMENTS" | "CREATE_ORDER" | "NAVIGATE_TAB" | "CANCEL_ACTION" | "GENERAL_CONVERSATION",
  "confidence": 0.0 a 1.0,
  "apiCall": {
    "endpoint": "/api/orders" | "/api/clients" | "/api/fabrics" | "/api/metrics" | null,
    "method": "GET" | "POST",
    "params": {
      "client": "NOMBRE EXACTO DEL CLIENTE RESUELTO O null",
      "supplier": "PROVEEDOR O null",
      "status": "ESTADO O null"
    }
  },
  "entities": {
    "clientName": "NOMBRE DEL CLIENTE (RESUELTO POR PRONOMBRE, CORRECCIÓN O EXPLICITO) O null",
    "date": "YYYY-MM-DD O null",
    "time": "HH:MM O null",
    "interest": "MOTIVO O PRENDA O null",
    "garmentType": "TIPO DE PRENDA O null",
    "fabric": "TELA O null",
    "salePrice": null,
    "senaAmount": null,
    "targetTab": "calculadora" | "registro" | "tareas" | "talleres" | "caja" | "agenda" | "balance" | "saldos" | "crm" | "telas" | "stock" | "config" | null
  },
  "missingEntities": [],
  "directReply": "Respuesta directa, ágil y profesional en pesos argentinos orientada a la eficiencia del atelier."
}`;

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido. Utilizar POST." });
  }

  try {
    const { action, ruleId, ruleText, rules, query, context = {}, conversationHistory = [], executeQuery = true } = req.body || {};

    // GESTIÓN DIRECTA DE MEMORIA DE REGLAS (CRUD VIA API)
    if (action === "GET_LEARNED_RULES") {
      const current = readCorrectionsFile();
      return res.status(200).json({ success: true, rules: current });
    }

    if (action === "DELETE_LEARNED_RULE") {
      let current = readCorrectionsFile();
      if (ruleId) {
        current = current.filter(r => r.id !== ruleId);
      } else if (ruleText) {
        current = current.filter(r => (typeof r === 'string' ? r : r.rule).toLowerCase() !== ruleText.toLowerCase());
      }
      writeCorrectionsFile(current);
      learnedExamples = current;
      return res.status(200).json({ success: true, rules: current });
    }

    if (action === "CLEAR_LEARNED_RULES") {
      writeCorrectionsFile([]);
      learnedExamples = [];
      return res.status(200).json({ success: true, rules: [] });
    }

    if (action === "SYNC_LEARNED_RULES" && Array.isArray(rules)) {
      writeCorrectionsFile(rules);
      learnedExamples = rules;
      return res.status(200).json({ success: true, rules });
    }

    if (action === "UPDATE_LEARNED_RULE" && req.body.rule) {
      const updatedRule = req.body.rule;
      let current = readCorrectionsFile();
      const idx = current.findIndex(r => r.id === updatedRule.id);
      const cleanTrigger = (updatedRule.trigger || '').trim().toLowerCase();
      const cleanResponse = (updatedRule.response || '').trim();
      if (cleanTrigger && cleanResponse) {
        const updatedEntry = {
          id: updatedRule.id || `rule-${Date.now()}`,
          trigger: cleanTrigger,
          response: cleanResponse,
          actionTab: updatedRule.actionTab,
          rule: `Cuando te diga "${cleanTrigger}" responde "${cleanResponse}"`,
          createdAt: updatedRule.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        if (idx >= 0) {
          current[idx] = updatedEntry;
        } else {
          current.unshift(updatedEntry);
        }
        writeCorrectionsFile(current);
        learnedExamples = current;
        return res.status(200).json({ success: true, rules: current, updatedRule: updatedEntry });
      }
      return res.status(400).json({ error: "Trigger y response son requeridos para actualizar la regla." });
    }

    if (!query || typeof query !== "string" || !query.trim()) {
      return res.status(400).json({ error: "Falta el parámetro 'query' o 'action'." });
    }

    // 0. LEER CORRECTIONS.JSON CON FS.READFILESYNC (PERSISTENCIA REAL EN DISCO)
    const fileRules = readCorrectionsFile();
    if (Array.isArray(fileRules) && fileRules.length > 0) {
      learnedExamples = fileRules;
    }

    if (Array.isArray(context.learnedExamples)) {
      for (const item of context.learnedExamples) {
        addLearnedExample(item);
      }
    }

    const teachMatch = query.match(/^(?:aprend[eé]\s+(?:esto|bien|esta\s+regla|que)?\s*:?|a\s+partir\s+de\s+ahora\s*:?|anot[aá]\s+(?:esto|esta\s+regla|que)?\s*:?|record[aá]\s+que\s*:?|guard[aá]\s+esta\s+regla\s*:?|cada\s+vez\s+que\s+te\s+diga\s*:?)\s*(.*)/i);
    const isFormulaicTeaching = /^(?:si|cuando|cada\s+vez\s+que)\s+(?:te\s+)?(?:digo|pregunto|escribo|diga|pregunte|mencione)\b.*?\b(?:respondes|respondés|responde|respondé|respondeme|respondéme|decis|decís|deci|decí|decime|decíme|contestas|contestás|contesta|contestá|contestame|contestáme|mostra|mostrá|hace|hacé|abrí|abri)\b/i.test(query);

    if (teachMatch || isFormulaicTeaching) {
      const extractedText = (teachMatch && teachMatch[1]) ? teachMatch[1].trim() : query.trim();
      const newEntry = addLearnedExample(extractedText);
      const updatedRules = readCorrectionsFile();
      const parsed = newEntry ? { trigger: newEntry.trigger, response: newEntry.response } : parseLearnedRule(extractedText);

      return res.status(200).json({
        intent: "TEACH_CORRECTION",
        confidence: 1.0,
        apiCall: null,
        apiResult: null,
        actionCard: {
          type: "learned_rule",
          title: "Nueva Regla Guardada en corrections.json",
          subtitle: `Disparador: "${parsed.trigger}" → Respuesta: "${parsed.response}"`
        },
        entities: {},
        missingEntities: [],
        directReply: "Entendido, ya lo anoté para las próximas.",
        learnedRule: newEntry?.rule || extractedText,
        ruleTrigger: parsed.trigger,
        ruleResponse: parsed.response,
        updatedLearnedExamples: updatedRules,
        source: "runtime_few_shot_fs_learner"
      });
    }

    // Inyección dinámica de reglas aprendidas y contenido crudo de corrections.json
    const persistedRules = readCorrectionsFile();
    let rawCorrectionsJson = "[]";
    try {
      if (fs.existsSync(CORRECTIONS_FILE_PATH)) {
        rawCorrectionsJson = fs.readFileSync(CORRECTIONS_FILE_PATH, "utf-8");
      }
    } catch (e) {
      rawCorrectionsJson = JSON.stringify(persistedRules, null, 2);
    }

    const allLearnedEntries = [...persistedRules];
    if (Array.isArray(context.learnedExamples)) {
      for (const item of context.learnedExamples) {
        const itemObj = typeof item === 'string' ? parseLearnedRule(item) : item;
        const trigger = (itemObj.trigger || '').toLowerCase().trim();
        if (trigger && !allLearnedEntries.some(e => e.trigger && e.trigger.toLowerCase() === trigger)) {
          allLearnedEntries.push({
            id: itemObj.id || `rule-${Date.now()}`,
            trigger: trigger,
            response: itemObj.response || itemObj.rule || '',
            actionTab: itemObj.actionTab,
            rule: itemObj.rule || `Cuando te diga "${trigger}" responde "${itemObj.response}"`,
            createdAt: itemObj.createdAt || new Date().toISOString()
          });
        }
      }
    }

    // 0.1 EJECUCIÓN DIRECTA DE REGLAS APRENDIDAS (MÁXIMA PRIORIDAD)
    const matchingLearned = findMatchingLearnedRule(query, allLearnedEntries);
    if (matchingLearned) {
      return res.status(200).json({
        intent: "GENERAL_CONVERSATION",
        confidence: 1.0,
        apiCall: null,
        apiResult: null,
        actionCard: {
          type: "learned_rule",
          title: "Regla Aprendida Aplicada (corrections.json)",
          subtitle: `Disparador: "${matchingLearned.trigger}" → "${matchingLearned.response}"`,
          targetTab: matchingLearned.actionTab || null
        },
        entities: {
          targetTab: matchingLearned.actionTab || null
        },
        missingEntities: [],
        directReply: matchingLearned.response,
        source: "learned_rule_engine_fs"
      });
    }

    const learnedRulesBlock = allLearnedEntries.length > 0
      ? `\n\n=============================================================================\n5. REGLAS Y CORRECCIONES APRENDIDAS DINÁMICAMENTE POR EL USUARIO (FS: corrections.json):\n=============================================================================\nINSTRUCCIÓN CRÍTICA DE RESPUESTA A REGLAS APRENDIDAS:
- Si el mensaje actual del usuario coincide total o parcialmente con el campo 'trigger' de una de las siguientes reglas aprendidas, tu campo 'directReply' DEBE SER EXACTAMENTE el valor de su campo 'response'.
- NUNCA repitas la regla completa (ej. 'cuando te diga X responde Y').
- NUNCA digas 'según la regla aprendida' ni agregues explicaciones redundantes.
- NUNCA respondas con el trigger ni repitas la orden del usuario. Responde ÚNICAMENTE con el campo 'response'.

CONTENIDO CRUDO DE corrections.json:
${rawCorrectionsJson}

TABLA DE REGLAS ACTIVAS (TRIGGER → RESPONSE):
` + allLearnedEntries.map((item, idx) => `${idx + 1}. [TRIGGER / SI EL USUARIO DICE]: "${item.trigger}" ===> [RESPONSE / DEBES RESPONDER ÚNICAMENTE]: "${item.response}"${item.actionTab ? ` (Abrir pestaña: ${item.actionTab})` : ''}`).join('\n')
      : '';

    const dynamicSystemPrompt = SYSTEM_PROMPT + learnedRulesBlock;

    const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
    let nlpOutput = null;

    // 1. LLAMADA A GEMINI AI CON SESIÓN DE CHAT MULTI-TURNO E INYECCIÓN DE CONTEXTO
    if (apiKey) {
      const modelsToTry = [
        "gemini-2.5-flash",
        "gemini-1.5-flash",
        "gemini-2.0-flash",
        "gemini-3.1-pro-preview"
      ];

      // Construcción estructurada de la sesión de chat (multi-turn conversation)
      const formattedContents = [];

      const activeClientInfo = context.activeClient
        ? `\nSUJETO / CLIENTE ACTIVO EN LA CONVERSACIÓN: "${context.activeClient}" (Cualquier pronombre como 'le', 'lo', 'su' o pregunta como 'qué le vendimos' refiere a este cliente).`
        : "";

      const contextHeader = `[CONTEXTO DEL SISTEMA]${activeClientInfo}\nClientes conocidos: ${(context.knownClients || []).slice(0, 30).join(", ")}\nFecha actual: ${context.todayStr || new Date().toISOString().split("T")[0]}`;

      // Inyectar historial de conversación previo
      if (Array.isArray(conversationHistory) && conversationHistory.length > 0) {
        const recentMsgs = conversationHistory.slice(-6);
        for (const msg of recentMsgs) {
          const role = (msg.sender === "jarvis" || msg.role === "model") ? "model" : "user";
          const textContent = (msg.text || msg.content || "").trim();
          if (textContent) {
            formattedContents.push({
              role,
              parts: [{ text: textContent }]
            });
          }
        }
      }

      // Validar y alternar roles estrictamente para la API de Gemini
      const validContents = [];
      let lastRole = null;
      for (const item of formattedContents) {
        if (item.role === lastRole && validContents.length > 0) {
          validContents[validContents.length - 1].parts[0].text += `\n${item.parts[0].text}`;
        } else {
          validContents.push(item);
          lastRole = item.role;
        }
      }

      // Si el último turno en historial es 'user', intercalar un 'model' breve para poder agregar el nuevo turno 'user'
      if (validContents.length > 0 && validContents[validContents.length - 1].role === "user") {
        validContents.push({
          role: "model",
          parts: [{ text: "Entendido." }]
        });
      }

      // Agregar el turno actual del usuario con el contexto
      validContents.push({
        role: "user",
        parts: [
          { text: `${contextHeader}\n\nCONSULTA ACTUAL: "${query}"` }
        ]
      });

      for (const model of modelsToTry) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
          const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: dynamicSystemPrompt }]
              },
              contents: validContents,
              generationConfig: {
                temperature: 0.05,
                responseMimeType: "application/json"
              }
            })
          });

          if (response.ok) {
            const data = await response.json();
            const rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (rawContent) {
              nlpOutput = JSON.parse(rawContent);
              nlpOutput.source = `gemini_ai_${model}`;
              break;
            }
          }
        } catch (e) {
          console.warn(`[Jarvis Gemini] Falló modelo ${model}:`, e.message);
        }
      }
    }

    // 2. FALLBACK SEMÁNTICO LOCAL ESTRICTO (Si Gemini no está disponible)
    if (!nlpOutput) {
      nlpOutput = parseQuerySemanticsStrict(query, context);
      nlpOutput.source = "semantic_router_strict";
    }

    // 3. EJECUCIÓN DEL ENDPOINT REAL DE LA API (Routing / Function Calling)
    let apiResult = null;
    let actionCard = null;

    if (executeQuery && nlpOutput.apiCall && nlpOutput.apiCall.endpoint) {
      apiResult = await executeApiQuery(nlpOutput.apiCall);

      // Síntesis de respuesta basada EXCLUSIVAMENTE en los datos reales de la API
      if (nlpOutput.apiCall.endpoint === "/api/orders") {
        const clientName = nlpOutput.entities?.clientName || nlpOutput.apiCall.params?.client;
        const orders = apiResult?.orders || [];

        if (clientName && orders.length > 0) {
          const mainOrder = orders[0];
          const saldoText = mainOrder.saldo > 0 ? ` Registra un saldo pendiente de $${mainOrder.saldo.toLocaleString('es-AR')} pesos.` : ' Tiene el saldo al día.';
          
          if (nlpOutput.intent === "CORRECT_ACTIVE_SUBJECT") {
            nlpOutput.directReply = `Disculpá la confusión. Para ${mainOrder.client} tenemos: ${mainOrder.garmentType}, total $${mainOrder.sale.toLocaleString('es-AR')}, estado: ${mainOrder.status}.${saldoText}`;
          } else {
            nlpOutput.directReply = `El pedido de ${mainOrder.client} contiene: ${mainOrder.garmentType} (${mainOrder.lapelType || 'Solapa clásica'}) en tela ${mainOrder.fabric || 'Scabal'}, estado: ${mainOrder.status}.${mainOrder.fittingDate ? ` Prueba fijada para el ${mainOrder.fittingDate}.` : ''}${saldoText}`;
          }

          actionCard = {
            type: "orders",
            title: nlpOutput.intent === "CORRECT_ACTIVE_SUBJECT" ? `Corrección: ${mainOrder.client}` : `Pedido: ${mainOrder.client}`,
            subtitle: `${mainOrder.garmentType} • ${mainOrder.status} • Total: $${mainOrder.sale.toLocaleString('es-AR')}`,
            targetTab: "registro"
          };
        } else if (clientName && orders.length === 0) {
          nlpOutput.directReply = nlpOutput.intent === "CORRECT_ACTIVE_SUBJECT"
            ? `Disculpá la confusión. Ya puse el foco en ${clientName}, pero no encontré pedidos registrados para este cliente en el sistema.`
            : `No encontré ningún pedido registrado para ${clientName} en el sistema.`;
          actionCard = {
            type: "orders",
            title: `Sin Pedidos: ${clientName}`,
            subtitle: "No se encontraron coincidencias en la base de datos",
            targetTab: "registro"
          };
        }
      } else if (nlpOutput.apiCall.endpoint === "/api/clients") {
        const clientName = nlpOutput.entities?.clientName || nlpOutput.apiCall.params?.name;
        const clients = apiResult?.clients || [];

        if (clientName && clients.length > 0) {
          const c = clients[0];
          nlpOutput.directReply = `Cliente ${c.name}: Tel: ${c.phone || 'Sin tel'} con ${c.totalOrders} pedido(s) registrado(s). Medidas cargadas: Pecho ${c.measurements?.chest || '-'}, Cintura ${c.measurements?.waist || '-'}.`;
          actionCard = {
            type: "crm",
            title: `Cliente: ${c.name}`,
            subtitle: `${c.phone || 'Sin teléfono'} • ${c.totalOrders} pedido(s)`,
            targetTab: "crm"
          };
        } else if (clientName && clients.length === 0) {
          nlpOutput.directReply = `No encontré registros del cliente ${clientName} en el sistema.`;
        }
      } else if (nlpOutput.apiCall.endpoint === "/api/fabrics") {
        const fabrics = apiResult?.fabrics || [];
        const supplier = nlpOutput.apiCall.params?.supplier || "Scabal";
        if (fabrics.length > 0) {
          const sample = fabrics.slice(0, 3).map((f) => `${f.name} (${f.availableMeters}m disp.)`).join(", ");
          nlpOutput.directReply = `Tenemos ${fabrics.length} tela(s) de ${supplier}: ${sample}.`;
          actionCard = {
            type: "fabrics",
            title: `Catálogo de Telas: ${supplier}`,
            subtitle: `${fabrics.length} rollos/cortes disponibles en inventario`,
            targetTab: "telas"
          };
        } else {
          nlpOutput.directReply = `No encontré stock cargado para telas de ${supplier} en el sistema.`;
        }
      } else if (nlpOutput.apiCall.endpoint === "/api/metrics") {
        const m = apiResult?.metrics;
        if (m) {
          nlpOutput.directReply = `Facturación total: $${m.totalRevenue.toLocaleString('es-AR')} pesos en ${m.totalOrders} pedidos. Saldo pendiente por cobrar: $${m.totalPendingBalance.toLocaleString('es-AR')} pesos. Ticket promedio: $${m.averageTicket.toLocaleString('es-AR')}.`;
          actionCard = {
            type: "balance",
            title: "Métricas del Sistema",
            subtitle: `Facturado: $${m.totalRevenue.toLocaleString('es-AR')} • Saldo por cobrar: $${m.totalPendingBalance.toLocaleString('es-AR')}`,
            targetTab: "balance"
          };
        }
      }
    }

    // 4. RETIROS Y COMISIONES (LÓGICA DIRECTA DE NEGOCIO)
    if (nlpOutput.intent === "QUERY_PARTNER_WITHDRAWALS") {
      nlpOutput.directReply = `Los retiros mensuales fijados para los socios son: Charly $5.000.000 pesos y Lu $3.500.000 pesos por mes.`;
      actionCard = {
        type: "balance",
        title: "Retiros de Socios",
        subtitle: "Charly: $5.000.000 ARS • Lu: $3.500.000 ARS",
        targetTab: "balance"
      };
    } else if (nlpOutput.intent === "QUERY_COMMISSIONS") {
      nlpOutput.directReply = `La comisión comercial fijada para Tomy es del 10% sobre las ventas efectivamente cobradas.`;
      actionCard = {
        type: "balance",
        title: "Comisión Comercial Tomy",
        subtitle: "10% de ventas cobradas",
        targetTab: "balance"
      };
    }

    return res.status(200).json({
      success: true,
      ...nlpOutput,
      apiResult,
      actionCard
    });

  } catch (err) {
    console.error("Error en endpoint /api/jarvis:", err);
    return res.status(500).json({
      success: false,
      error: err.message || "Error procesando la consulta inteligente de Jarvis"
    });
  }
}

// ============================================================================
// MOTOR SEMÁNTICO LOCAL ESTRICTO (ROUTER Y FUNCTION CALLING)
// ============================================================================
function parseQuerySemanticsStrict(query, context = {}) {
  const norm = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  let clientName = null;
  let date = null;
  let time = null;
  let interest = null;
  let garmentType = null;
  let fabric = null;
  let salePrice = null;
  let senaAmount = null;
  let targetTab = null;
  let apiCall = null;

  // 0. Detección de Modo Corrección Activa (ej: "No, me refería a Diego Lugones", "No, te pregunté por Torres Juan")
  const correctionMatch = norm.match(/(?:no,?\s*(?:me referia|me refería|te referias|te referías|te pregunte|te pregunté|te pedi|te pedí|hablaba|era|es|quise decir|me refiero|estoy hablando|hablo))\s+(?:a|de|por|del cliente|de la persona)?\s*([a-z\s]+)/i) ||
    norm.match(/(?:no\s*,\s*es\s+para|no\s*,\s*es|no\s+es\s+ese\s*,\s*es)\s+([a-z\s]+)/i);

  if (correctionMatch && correctionMatch[1]) {
    const rawCorrected = correctionMatch[1].trim();
    for (const c of (context.knownClients || [])) {
      const cNorm = c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (rawCorrected.includes(cNorm) || cNorm.includes(rawCorrected)) {
        clientName = c.toUpperCase();
        break;
      }
    }
    if (!clientName && rawCorrected.length >= 2) {
      clientName = rawCorrected.toUpperCase();
    }
    if (clientName) {
      intent = "CORRECT_ACTIVE_SUBJECT";
      apiCall = { endpoint: "/api/orders", method: "GET", params: { client: clientName } };
    }
  }

  // 1. Extracción de Cliente
  const knownClients = context.knownClients || [];
  if (!clientName) {
    for (const c of knownClients) {
      const cNorm = c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (cNorm.length >= 3 && norm.includes(cNorm)) {
        clientName = c.toUpperCase();
        break;
      }
    }
  }

  if (!clientName) {
    const nameMatch = query.match(/(?:con|para|a|cliente|de)\s+([A-Za-zÁÉÍÓÚáéíóúñÑ\s]+?)(?:\s+(?:el|mañana|hoy|a las|por|para el|\d{1,2}|de\s+[a-z]+)|$)/i);
    if (nameMatch && nameMatch[1]) {
      const cand = nameMatch[1].replace(/\b(una|un|la|el|cita|turno|nueva|nuevo|agendar|agenda|me|agendas|saldo|deuda|persona|alguien|pedido|saco|traje|tela|telas)\b/gi, "").trim();
      if (cand.length >= 2 && !/^(hoy|manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|persona|alguien|socio|socios|charly|lu|tomy)$/i.test(cand)) {
        clientName = cand.toUpperCase();
      }
    }
  }

  // 1.1 Resolución de Pronombres y Sujeto Activo en Memoria
  if (!clientName && context.activeClient) {
    const hasPronounOrRef = /\b(le|lo|la|su|sus|este|esta|compro|compró|vendio|vendió|vendimos|debe|deben|saldo|deuda|pedido|orden|confeccion|prueba|entrega|saco|traje|ambo|prenda|cuanto|cuánto)\b/i.test(norm);
    if (hasPronounOrRef) {
      clientName = context.activeClient.toUpperCase();
    }
  }

  // 2. Extracción de Telas
  if (norm.includes("scabal")) fabric = "Scabal";
  else if (norm.includes("capetown")) fabric = "Capetown";
  else if (norm.includes("cerutti") || norm.includes("cerruti")) fabric = "Lanificio Cerruti";
  else if (norm.includes("loropiana") || norm.includes("loro piana")) fabric = "Loro Piana";

  // 3. Extracción de Prendas
  if (norm.includes("ambo")) garmentType = "Ambo 2 Piezas a Medida";
  else if (norm.includes("smoking")) garmentType = "Smoking";
  else if (norm.includes("traje")) garmentType = "Traje a Medida";
  else if (norm.includes("saco") || norm.includes("blazer")) garmentType = "Saco / Blazer";
  else if (norm.includes("pantalon")) garmentType = "Pantalón a Medida";
  else if (norm.includes("camisa")) garmentType = "Camisa a Medida";
  else if (norm.includes("sobretodo")) garmentType = "Sobretodo";

  interest = garmentType || (fabric ? `Consulta por tela ${fabric}` : undefined);

  // 4. CLASIFICACIÓN ESTRICTA Y ROUTING DE ENDPOINT
  let intent = "GENERAL_CONVERSATION";
  let confidence = 0.92;

  if (norm === "cancelar" || norm === "salir" || norm.includes("cancelar")) {
    intent = "CANCEL_ACTION";
  }
  // a) Retiros de Socios (Charly y Lu)
  else if (
    (norm.includes("retiro") || norm.includes("retiros") || norm.includes("sueldo") || norm.includes("sueldos")) &&
    (norm.includes("socio") || norm.includes("socios") || norm.includes("charly") || norm.includes("lu"))
  ) {
    intent = "QUERY_PARTNER_WITHDRAWALS";
  }
  // b) Comisiones
  else if (norm.includes("comision") || norm.includes("comisión") || norm.includes("tomy")) {
    intent = "QUERY_COMMISSIONS";
  }
  // c) Saldos y Deudas de Clientes (/api/orders)
  else if (
    norm.includes("saldo") || 
    norm.includes("debe") || 
    norm.includes("deuda") || 
    norm.includes("pendiente") || 
    norm.includes("deudores")
  ) {
    if (clientName) {
      intent = "QUERY_CLIENT_DEBT";
      apiCall = { endpoint: "/api/orders", method: "GET", params: { client: clientName } };
    } else {
      intent = "QUERY_ALL_DEBTS";
      apiCall = { endpoint: "/api/orders", method: "GET", params: {} };
    }
  }
  // d) Pedidos e Historial de Clientes (/api/orders)
  else if (
    norm.includes("vendimos") ||
    norm.includes("vendio") ||
    norm.includes("vendió") ||
    norm.includes("compro") ||
    norm.includes("compró") ||
    norm.includes("compras") ||
    norm.includes("historial") ||
    norm.includes("pedido") ||
    norm.includes("como viene") ||
    norm.includes("como va") ||
    norm.includes("orden") ||
    norm.includes("confeccion") ||
    norm.includes("medidas")
  ) {
    if (clientName) {
      intent = (norm.includes("vendimos") || norm.includes("compro") || norm.includes("historial"))
        ? "QUERY_CLIENT_HISTORY"
        : "QUERY_CLIENT_ORDER";
      apiCall = { endpoint: "/api/orders", method: "GET", params: { client: clientName } };
    } else if (norm.includes("mes") || norm.includes("septiembre") || norm.includes("este mes")) {
      intent = "QUERY_MONTH_SALES";
    } else {
      intent = "QUERY_CLIENT_ORDER";
      apiCall = { endpoint: "/api/orders", method: "GET", params: {} };
    }
  }
  // e) Telas (/api/fabrics)
  else if (norm.includes("tela") || norm.includes("telas") || fabric) {
    intent = "QUERY_FABRICS";
    apiCall = { endpoint: "/api/fabrics", method: "GET", params: { supplier: fabric || "Capetown" } };
  }
  // f) Métricas y Facturación (/api/metrics)
  else if (norm.includes("facturacion") || norm.includes("metricas") || norm.includes("balance general") || (norm.includes("ventas") && !clientName)) {
    intent = "QUERY_METRICS";
    apiCall = { endpoint: "/api/metrics", method: "GET", params: {} };
  }
  // g) Consultas de Citas y Calendario
  else if (
    /\b(pr[oó]ximas?\s+(?:citas?|turnos?|compromisos?|eventos?)|que\s+citas?|qu[eé]\s+citas?|cu[aá]les\s+(?:son\s+las\s+)?citas?|qu[eé]\s+tengo\s+(?:agendado|hoy|mañana|el)|ver\s+(?:citas?|agenda|calendario)|mostrar\s+(?:citas?|agenda|calendario)|consultar\s+(?:citas?|agenda|calendario)|agenda\s+de|agenda\b|calendario\b|citas?\s+(?:de\s+hoy|de\s+mañana|para\s+hoy|para\s+mañana|pendientes|futuras))\b/i.test(norm) ||
    /\b(citas?\s+tengo|turnos?\s+tengo|eventos?\s+tengo|compromisos?\s+tengo)\b/i.test(norm)
  ) {
    intent = "QUERY_APPOINTMENTS";
    targetTab = "agenda";
  }
  // h) Agendamiento de Citas
  else if (
    /\bagend/i.test(norm) ||
    /\b(nueva|cargar|crear|pedir|sacar|reservar|anotar)\s+(cita|turno|reunion)\b/i.test(norm)
  ) {
    intent = "SCHEDULE_APPOINTMENT";
  }

  const missingEntities = [];
  if (intent === "QUERY_CLIENT_DEBT" && !clientName) {
    missingEntities.push("clientName");
  }

  let directReply = "";
  if (intent === "GENERAL_CONVERSATION") {
    if (/\b(hola|buenas|buen dia|buenas tardes|que tal|como andas|como estas|que haces)\b/i.test(norm)) {
      const greetings = [
        "Sistemas en línea y a su completa disposición, señor. ¿Qué tarea requiere nuestra atención hoy en el atelier?",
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
    directReply
  };
}
