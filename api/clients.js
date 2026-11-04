import { initializeApp, getApps } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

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

// Helper para setear headers de CORS
function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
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

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    const { name, client, q, phone } = req.query || {};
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
          city: order.city || "",
          address: order.address || "",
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

      // Si esta orden tiene teléfono/datos más completos, los actualizamos
      if (order.phone && !clientRecord.phone) clientRecord.phone = order.phone;
      if (order.city && !clientRecord.city) clientRecord.city = order.city;
      if (order.email && !clientRecord.email) clientRecord.email = order.email;
      if (order.address && !clientRecord.address) clientRecord.address = order.address;

      // Unificar medidas corporales si la orden tiene datos de sastrería
      if (order.measurements && typeof order.measurements === "object") {
        clientRecord.measurements = {
          ...clientRecord.measurements,
          ...order.measurements
        };
      }

      const primaryProduct = (order.products && order.products[0]) || {};
      clientRecord.orders.push({
        orderId: docSnap.id,
        date: order.date || "",
        deliveryDate: order.deliveryDate || "",
        status: order.status || "En Proceso",
        garmentType: extractOrderProductsSummary(order),
        fabric: primaryProduct.catalogoTela || order.details?.fabricCode || "",
        sale: Number(order.sale) || 0,
        saldo: Number(order.saldo) || 0
      });
    });

    let clientList = Array.from(clientMap.values());

    // Filtros por nombre o teléfono
    const searchTarget = name || client || q;
    if (searchTarget) {
      const searchClean = searchTarget.toLowerCase().trim();
      clientList = clientList.filter((c) =>
        c.name.toLowerCase().includes(searchClean)
      );
    }

    if (phone) {
      const phoneClean = phone.replace(/\D/g, "");
      clientList = clientList.filter((c) =>
        c.phone.replace(/\D/g, "").includes(phoneClean)
      );
    }

    return res.status(200).json({
      success: true,
      count: clientList.length,
      clients: clientList
    });
  } catch (error) {
    console.error("Error en API /api/clients:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
}