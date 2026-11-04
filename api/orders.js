import { initializeApp, getApps } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  getDocs, 
  addDoc, 
  doc, 
  setDoc, 
  getDoc 
} from "firebase/firestore";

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
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,POST,PUT,PATCH,DELETE");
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
    // -------------------------------------------------------------
    // a) GET /api/orders -> Consulta la base de datos real (ragucci_orders)
    // -------------------------------------------------------------
    if (req.method === "GET") {
      const { status, client, clientName, id } = req.query || {};

      // Consulta de orden específica por ID
      if (id) {
        const orderDoc = await getDoc(doc(db, "ragucci_orders", id));
        if (!orderDoc.exists()) {
          return res.status(404).json({ success: false, error: "Pedido no encontrado", order: null });
        }
        const data = orderDoc.data();
        const primaryProduct = (data.products && data.products[0]) || {};
        const formattedOrder = {
          id: orderDoc.id,
          firestoreId: orderDoc.id,
          client: data.client || "",
          phone: data.phone || "",
          status: data.status || "Corte / Confección",
          garmentType: extractOrderProductsSummary(data),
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
        };
        return res.status(200).json({ success: true, order: formattedOrder });
      }

      const ordersCol = collection(db, "ragucci_orders");
      const snapshot = await getDocs(ordersCol);
      const orders = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const primaryProduct = (data.products && data.products[0]) || {};

        orders.push({
          id: docSnap.id,
          firestoreId: docSnap.id,
          client: data.client || "",
          phone: data.phone || "",
          status: data.status || "Corte / Confección",
          garmentType: extractOrderProductsSummary(data),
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

      // Filtros opcionales
      let filtered = orders;
      const targetClient = client || clientName;
      if (targetClient) {
        const queryClean = targetClient.toLowerCase().trim();
        filtered = filtered.filter((o) =>
          o.client.toLowerCase().includes(queryClean)
        );
      }
      if (status) {
        const statusClean = status.toLowerCase().trim();
        filtered = filtered.filter((o) =>
          o.status.toLowerCase().includes(statusClean)
        );
      }

      return res.status(200).json({
        success: true,
        count: filtered.length,
        orders: filtered
      });
    }

    // -------------------------------------------------------------
    // b) POST /api/orders -> Inserta registro REAL en ragucci_orders
    // -------------------------------------------------------------
    if (req.method === "POST") {
      const body = req.body || {};
      const { 
        client, 
        garmentType, 
        lapelType, 
        fabric, 
        supplier, 
        dueDate, 
        notes, 
        phone,
        sale,
        sena,
        saldo,
        status,
        measurements 
      } = body;

      if (!client || !garmentType) {
        return res.status(400).json({
          success: false,
          error: "Los campos 'client' y 'garmentType' son obligatorios."
        });
      }

      const saleAmount = Number(sale) || 2900000;
      const senaAmount = Number(sena) || (saleAmount / 2);
      const saldoAmount = saldo !== undefined ? Number(saldo) : Math.max(0, saleAmount - senaAmount);

      const newOrderDocument = {
        client: client.toUpperCase().trim(),
        phone: phone || "",
        date: new Date().toISOString().split("T")[0],
        deliveryDate: dueDate || "",
        origin: "API Externa",
        type: garmentType.toUpperCase(),
        status: status || "Corte / Confección",
        sale: saleAmount,
        sena: senaAmount,
        saldo: saldoAmount,
        method: "Efectivo",
        paymentHistory: [
          {
            date: new Date().toISOString().split("T")[0],
            amount: senaAmount,
            method: "Efectivo / Jarvis"
          }
        ],
        details: {
          garmentType: garmentType,
          lapelType: lapelType || "Solapa Clásica / En Punta",
          fabricSupplier: supplier || "Capetown",
          fabricCode: fabric || "Lana 100% S130",
          notes: notes || ""
        },
        products: [
          {
            description: `${garmentType}${lapelType ? ` (${lapelType})` : ""}`,
            notes: notes || "",
            proveedorTela: supplier || "Capetown",
            catalogoTela: fabric || "Lana 100%",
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
          comision: Math.round(saleAmount * 0.10), // 10% Comisión Tomy
          otros: 0
        },
        totalCost: 1250370,
        profit: Math.max(0, saleAmount - 1250370),
        measurements: measurements || {},
        createdBy: "Jarvis",
        createdAt: new Date().toISOString()
      };

      const docRef = await addDoc(collection(db, "ragucci_orders"), newOrderDocument);

      return res.status(201).json({
        success: true,
        message: "Pedido de sastrería registrado exitosamente en la base de datos",
        id: docRef.id,
        order: {
          id: docRef.id,
          firestoreId: docRef.id,
          ...newOrderDocument
        }
      });
    }

    // -------------------------------------------------------------
    // c) PUT /api/orders/:id -> Actualiza estado o detalles de confección
    // -------------------------------------------------------------
    if (req.method === "PUT" || req.method === "PATCH") {
      const orderId = req.query.id || req.body.id || req.body.firestoreId;
      if (!orderId) {
        return res.status(400).json({
          success: false,
          error: "Se requiere el 'id' del pedido para realizar la actualización."
        });
      }

      const orderRef = doc(db, "ragucci_orders", orderId);
      const existingSnap = await getDoc(orderRef);
      if (!existingSnap.exists()) {
        return res.status(404).json({
          success: false,
          error: `No se encontró ningún pedido con el ID ${orderId}`
        });
      }

      const existingData = existingSnap.data();
      const updates = {};
      const body = req.body || {};

      // Actualizaciones permitidas
      if (body.status !== undefined) updates.status = body.status;
      if (body.deliveryDate !== undefined) updates.deliveryDate = body.deliveryDate;
      if (body.dueDate !== undefined) updates.deliveryDate = body.dueDate;
      if (body.fittingDate !== undefined) updates.fittingDate = body.fittingDate;
      if (body.notes !== undefined) updates.notes = body.notes;
      if (body.measurements !== undefined) updates.measurements = { ...existingData.measurements, ...body.measurements };
      
      // Actualización de detalles técnicos
      if (body.lapelType || body.garmentType || body.fabric || body.supplier) {
        updates.details = {
          ...existingData.details,
          ...(body.lapelType ? { lapelType: body.lapelType } : {}),
          ...(body.garmentType ? { garmentType: body.garmentType } : {}),
          ...(body.fabric ? { fabricCode: body.fabric } : {}),
          ...(body.supplier ? { fabricSupplier: body.supplier } : {})
        };
      }

      updates.updatedAt = new Date().toISOString();
      updates.updatedBy = "Jarvis";

      await setDoc(orderRef, updates, { merge: true });

      const updatedSnap = await getDoc(orderRef);
      return res.status(200).json({
        success: true,
        message: "Pedido actualizado exitosamente en la base de datos",
        id: orderId,
        updatedFields: updates,
        order: { id: orderId, ...updatedSnap.data() }
      });
    }

    return res.status(405).json({ success: false, error: `Método ${req.method} no permitido.` });
  } catch (error) {
    console.error("Error en API /api/orders:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
}
