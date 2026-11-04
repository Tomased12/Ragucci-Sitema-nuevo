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

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    const { supplier, fabricType, query, code } = req.query || {};

    // 1. Consultar inventario físico de telas y stock
    const stockCol = collection(db, "ragucci_stock_items");
    const stockSnapshot = await getDocs(stockCol);
    const fabricItems = [];

    stockSnapshot.forEach((docSnap) => {
      const data = docSnap.data();
      fabricItems.push({
        id: docSnap.id,
        firestoreId: docSnap.id,
        code: data.code || "",
        name: data.name || "",
        category: data.category || "Tela",
        supplier: data.supplier || "Capetown",
        availableMeters: data.meters || data.quantity || 0,
        rollNumber: data.rollNumber || data.code || "",
        composition: data.composition || data.notes || "Lana / Lino / Algodón",
        color: data.color || "",
        costPrice: data.costPrice || 0,
        retailPrice: data.retailPrice || 0,
        notes: data.notes || ""
      });
    });

    // 2. Extraer también telas reales registradas en órdenes activas
    const ordersCol = collection(db, "ragucci_orders");
    const ordersSnapshot = await getDocs(ordersCol);
    const orderFabricsMap = new Map();

    ordersSnapshot.forEach((docSnap) => {
      const order = docSnap.data();
      if (order.products && Array.isArray(order.products)) {
        order.products.forEach((p) => {
          const fabricName = p.catalogoTela || order.details?.fabricCode;
          const provName = p.proveedorTela || order.details?.fabricSupplier;
          if (fabricName && provName) {
            const key = `${provName}_${fabricName}`.toLowerCase();
            if (!orderFabricsMap.has(key)) {
              orderFabricsMap.set(key, {
                id: `order_ref_${docSnap.id}`,
                code: p.catalogoTela || "TELA-MEDIDA",
                name: fabricName,
                category: "Tela a Medida",
                supplier: provName,
                availableMeters: p.ceruttiCalc?.metros || 3.5,
                rollNumber: p.ceruttiCalc?.codigoTela || p.catalogoTela || "",
                composition: p.notes || "Tejido Sastrería",
                color: p.color || "",
                costPrice: p.costs?.telas || 450000,
                notes: `Utilizada en pedido de ${order.client || 'cliente'}`
              });
            }
          }
        });
      }
    });

    // Unificar catálogo completo
    const allFabrics = [...fabricItems, ...Array.from(orderFabricsMap.values())];

    // Aplicar filtros dinámicos
    let filtered = allFabrics;

    if (supplier) {
      const supplierClean = supplier.toLowerCase().trim();
      filtered = filtered.filter((item) =>
        item.supplier.toLowerCase().includes(supplierClean) ||
        item.name.toLowerCase().includes(supplierClean)
      );
    }

    if (fabricType) {
      const typeClean = fabricType.toLowerCase().trim();
      filtered = filtered.filter((item) =>
        item.name.toLowerCase().includes(typeClean) ||
        item.composition.toLowerCase().includes(typeClean) ||
        item.category.toLowerCase().includes(typeClean) ||
        item.notes.toLowerCase().includes(typeClean)
      );
    }

    if (code) {
      const codeClean = code.toLowerCase().trim();
      filtered = filtered.filter((item) =>
        item.code.toLowerCase().includes(codeClean) ||
        item.rollNumber.toLowerCase().includes(codeClean)
      );
    }

    if (query) {
      const qClean = query.toLowerCase().trim();
      filtered = filtered.filter((item) =>
        item.name.toLowerCase().includes(qClean) ||
        item.supplier.toLowerCase().includes(qClean) ||
        item.composition.toLowerCase().includes(qClean) ||
        item.code.toLowerCase().includes(qClean)
      );
    }

    return res.status(200).json({
      success: true,
      count: filtered.length,
      fabrics: filtered
    });
  } catch (error) {
    console.error("Error en API /api/fabrics:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

