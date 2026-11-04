import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  getDocs, 
  addDoc, 
  setDoc, 
  doc, 
  deleteDoc, 
  getDoc,
  onSnapshot
} from "firebase/firestore";
import { Order, AppConfig, CashMovement, ProspectAppointment, StockItem, FinancialCommitment, FabricSupplierPayment, WorkshopPayment } from "../types";
import { DEFAULT_CONFIG } from "../utils/constants";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyC1QJYUQrHpCIwAO-X3zaYU_ixZFfmVJTo",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "sastreria-ragucci.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "sastreria-ragucci",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "sastreria-ragucci.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "49879460829",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:49879460829:web:5beb639d270649daf52434"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

const ordersColRef = collection(db, "ragucci_orders");
const configDocRef = doc(db, "ragucci_settings", "config");
const cashMovementsColRef = collection(db, "ragucci_cash_movements");

export const subscribeOrders = (callback: (orders: Order[]) => void) => {
  return onSnapshot(ordersColRef, (snapshot) => {
    const orders: Order[] = [];
    snapshot.forEach((docSnap) => {
      orders.push({
        firestoreId: docSnap.id,
        ...docSnap.data()
      } as Order);
    });
    callback(orders);
  }, (error) => {
    console.error("Error al escuchar órdenes:", error);
  });
};

export const subscribeCashMovements = (callback: (movements: CashMovement[]) => void) => {
  return onSnapshot(cashMovementsColRef, (snapshot) => {
    const movements: CashMovement[] = [];
    snapshot.forEach((docSnap) => {
      movements.push({
        firestoreId: docSnap.id,
        ...docSnap.data()
      } as CashMovement);
    });
    callback(movements);
  }, (error) => {
    console.error("Error al escuchar movimientos de caja:", error);
  });
};

export const saveCashMovement = async (movementData: CashMovement, firestoreId?: string): Promise<string> => {
  try {
    const { firestoreId: _, ...dataToSave } = movementData;
    const cleanData = JSON.parse(JSON.stringify(dataToSave));

    if (firestoreId) {
      await setDoc(doc(db, "ragucci_cash_movements", firestoreId), cleanData);
      return firestoreId;
    } else {
      const docRef = await addDoc(cashMovementsColRef, cleanData);
      return docRef.id;
    }
  } catch (error) {
    console.error("Error al guardar movimiento de caja:", error);
    throw error;
  }
};

export const deleteCashMovement = async (firestoreId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, "ragucci_cash_movements", firestoreId));
  } catch (error) {
    console.error("Error al eliminar movimiento de caja:", error);
    throw error;
  }
};

export const fetchOrders = async (): Promise<Order[]> => {
  try {
    const querySnapshot = await getDocs(ordersColRef);
    const orders: Order[] = [];
    querySnapshot.forEach((docSnap) => {
      orders.push({
        firestoreId: docSnap.id,
        ...docSnap.data()
      } as Order);
    });
    return orders;
  } catch (error) {
    console.error("Error al cargar órdenes:", error);
    return [];
  }
};

export const fetchConfig = async (): Promise<AppConfig> => {
  try {
    const configSnap = await getDoc(configDocRef);
    let cloudData = configSnap.exists() ? (configSnap.data() as AppConfig) : DEFAULT_CONFIG;
    
    // Check fallback if incomplete
    if (!cloudData.saco || cloudData.saco === 0 || !cloudData.arreglosPrecios?.["MARIA"]) {
      cloudData = DEFAULT_CONFIG;
    }

    cloudData.arreglosPrecios = {
      ...DEFAULT_CONFIG.arreglosPrecios,
      ...(cloudData.arreglosPrecios || {}),
      MARIA: { ...(DEFAULT_CONFIG.arreglosPrecios?.MARIA || {}), ...(cloudData.arreglosPrecios?.MARIA || {}) },
      JESUS: { ...(DEFAULT_CONFIG.arreglosPrecios?.JESUS || {}), ...(cloudData.arreglosPrecios?.JESUS || {}) },
      ARTURO: { ...(DEFAULT_CONFIG.arreglosPrecios?.ARTURO || {}), ...(cloudData.arreglosPrecios?.ARTURO || {}) },
      RAUL: { ...(DEFAULT_CONFIG.arreglosPrecios?.RAUL || {}), ...(cloudData.arreglosPrecios?.RAUL || {}) }
    };
    cloudData.aviosPrecios = { ...DEFAULT_CONFIG.aviosPrecios, ...(cloudData.aviosPrecios || {}) };
    if (!cloudData.rtwPrecios) cloudData.rtwPrecios = DEFAULT_CONFIG.rtwPrecios;
    if (!cloudData.smoking_chaleco) cloudData.smoking_chaleco = DEFAULT_CONFIG.smoking_chaleco;

    localStorage.setItem('ragucci_config', JSON.stringify(cloudData));
    return cloudData;
  } catch (error) {
    console.error("Error al cargar configuración desde la nube:", error);
    const local = localStorage.getItem('ragucci_config');
    return local ? JSON.parse(local) : DEFAULT_CONFIG;
  }
};

export const saveOrder = async (orderData: Order, firestoreId?: string): Promise<string> => {
  try {
    const { firestoreId: _, ...dataToSave } = orderData;
    // Sanitizar objeto eliminando valores undefined para evitar errores de Firestore
    const cleanData = JSON.parse(JSON.stringify(dataToSave));

    if (firestoreId) {
      await setDoc(doc(db, "ragucci_orders", firestoreId), cleanData);
      return firestoreId;
    } else {
      const docRef = await addDoc(ordersColRef, cleanData);
      return docRef.id;
    }
  } catch (error) {
    console.error("Error al guardar orden:", error);
    throw error;
  }
};

export const deleteOrder = async (firestoreId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, "ragucci_orders", firestoreId));
  } catch (error) {
    console.error("Error al eliminar orden:", error);
    throw error;
  }
};

export const saveConfig = async (config: AppConfig): Promise<void> => {
  try {
    await setDoc(configDocRef, config);
    localStorage.setItem('ragucci_config', JSON.stringify(config));
  } catch (error) {
    console.error("Error al guardar configuración:", error);
    throw error;
  }
};

// Prospect Appointments Firestore Services
const prospectAppointmentsColRef = collection(db, "ragucci_prospect_appointments");

export const subscribeProspectAppointments = (callback: (appointments: ProspectAppointment[]) => void) => {
  return onSnapshot(prospectAppointmentsColRef, (snapshot) => {
    const list: ProspectAppointment[] = snapshot.docs.map((docSnap) => ({
      ...(docSnap.data() as ProspectAppointment),
      firestoreId: docSnap.id,
    }));
    callback(list);
  }, (error) => {
    console.error("Error al escuchar citas de prospectos en tiempo real:", error);
  });
};

export const saveProspectAppointment = async (appointmentData: ProspectAppointment, firestoreId?: string): Promise<string> => {
  try {
    const { firestoreId: _, ...dataToSave } = appointmentData;
    const cleanData = JSON.parse(JSON.stringify(dataToSave));

    if (firestoreId) {
      await setDoc(doc(db, "ragucci_prospect_appointments", firestoreId), cleanData);
      return firestoreId;
    } else {
      const docRef = await addDoc(prospectAppointmentsColRef, cleanData);
      return docRef.id;
    }
  } catch (error) {
    console.error("Error al guardar cita de prospecto en Firestore:", error);
    throw error;
  }
};

export const deleteProspectAppointment = async (firestoreId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, "ragucci_prospect_appointments", firestoreId));
  } catch (error) {
    console.error("Error al eliminar cita de prospecto:", error);
    throw error;
  }
};

// Stock Items Firestore Services
const stockColRef = collection(db, "ragucci_stock_items");

export const subscribeStockItems = (callback: (items: StockItem[]) => void) => {
  return onSnapshot(stockColRef, (snapshot) => {
    const list: StockItem[] = snapshot.docs.map((docSnap) => ({
      ...(docSnap.data() as StockItem),
      firestoreId: docSnap.id,
    }));
    callback(list);
  }, (error) => {
    console.error("Error al escuchar inventario de stock en tiempo real:", error);
  });
};

export const saveStockItem = async (itemData: StockItem, firestoreId?: string): Promise<string> => {
  try {
    const { firestoreId: _, ...dataToSave } = itemData;
    const cleanData = JSON.parse(JSON.stringify(dataToSave));

    if (firestoreId) {
      await setDoc(doc(db, "ragucci_stock_items", firestoreId), cleanData);
      return firestoreId;
    } else {
      const docRef = await addDoc(stockColRef, cleanData);
      return docRef.id;
    }
  } catch (error) {
    console.error("Error al guardar item de stock en Firestore:", error);
    throw error;
  }
};

export const deleteStockItem = async (firestoreId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, "ragucci_stock_items", firestoreId));
  } catch (error) {
    console.error("Error al eliminar item de stock:", error);
    throw error;
  }
};

// Financial Commitments (Saldos / Cheques / Préstamos) Firestore Services
const commitmentsColRef = collection(db, "ragucci_commitments");

export const subscribeFinancialCommitments = (callback: (items: FinancialCommitment[]) => void) => {
  return onSnapshot(commitmentsColRef, (snapshot) => {
    const list: FinancialCommitment[] = snapshot.docs.map((docSnap) => ({
      ...(docSnap.data() as FinancialCommitment),
      firestoreId: docSnap.id,
    }));
    callback(list);
  }, (error) => {
    console.error("Error al escuchar compromisos financieros en tiempo real:", error);
  });
};

export const saveFinancialCommitment = async (itemData: FinancialCommitment, firestoreId?: string): Promise<string> => {
  try {
    const { firestoreId: _, ...dataToSave } = itemData;
    const cleanData = JSON.parse(JSON.stringify(dataToSave));

    if (firestoreId) {
      await setDoc(doc(db, "ragucci_commitments", firestoreId), cleanData);
      return firestoreId;
    } else {
      const docRef = await addDoc(commitmentsColRef, cleanData);
      return docRef.id;
    }
  } catch (error) {
    console.error("Error al guardar compromiso financiero en Firestore:", error);
    throw error;
  }
};

export const deleteFinancialCommitment = async (firestoreId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, "ragucci_commitments", firestoreId));
  } catch (error) {
    console.error("Error al eliminar compromiso financiero:", error);
    throw error;
  }
};

// ============================================================================
// REGLAS Y MEMORIA DE JARVIS (PERSISTENCIA PERMANENTE EN FIRESTORE)
// ============================================================================
const jarvisRulesColRef = collection(db, "ragucci_jarvis_rules");

export interface JarvisLearnedRule {
  id?: string;
  firestoreId?: string;
  trigger: string;
  response: string;
  actionTab?: any;
  rule: string;
  createdAt: string;
  updatedAt?: string;
}

export const subscribeJarvisRules = (callback: (rules: JarvisLearnedRule[]) => void) => {
  return onSnapshot(jarvisRulesColRef, (snapshot) => {
    const list: JarvisLearnedRule[] = snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      firestoreId: docSnap.id,
      ...(docSnap.data() as any),
    }));
    callback(list);
  }, (error) => {
    console.warn("Error al escuchar reglas de Jarvis en tiempo real:", error);
  });
};

export const saveJarvisRule = async (ruleData: Partial<JarvisLearnedRule>, id?: string): Promise<string> => {
  try {
    const ruleId = id || ruleData.id || `rule-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    const cleanData = {
      id: ruleId,
      trigger: (ruleData.trigger || '').trim().toLowerCase(),
      response: (ruleData.response || '').trim(),
      actionTab: ruleData.actionTab || null,
      rule: ruleData.rule || `Cuando te diga "${ruleData.trigger}" responde "${ruleData.response}"`,
      createdAt: ruleData.createdAt || new Date().toISOString(),
      updatedAt: ruleData.updatedAt || new Date().toISOString()
    };
    await setDoc(doc(db, "ragucci_jarvis_rules", ruleId), cleanData);
    return ruleId;
  } catch (error) {
    console.error("Error al guardar regla de Jarvis en Firestore:", error);
    throw error;
  }
};

export const deleteJarvisRule = async (ruleId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, "ragucci_jarvis_rules", ruleId));
  } catch (error) {
    console.error("Error al eliminar regla de Jarvis en Firestore:", error);
    throw error;
  }
};

export const clearAllJarvisRules = async (rules: JarvisLearnedRule[]): Promise<void> => {
  try {
    const promises = rules.map(r => {
      const id = r.firestoreId || r.id;
      if (id) return deleteDoc(doc(db, "ragucci_jarvis_rules", id));
      return Promise.resolve();
    });
    await Promise.all(promises);
  } catch (error) {
    console.error("Error al vaciar reglas de Jarvis en Firestore:", error);
    throw error;
  }
};

// ============================================================================
// PAGOS A PROVEEDORES DE TELAS (PERSISTENCIA FIRESTORE)
// ============================================================================
const fabricPaymentsColRef = collection(db, "ragucci_fabric_payments");

export const subscribeFabricSupplierPayments = (callback: (payments: FabricSupplierPayment[]) => void) => {
  return onSnapshot(fabricPaymentsColRef, (snapshot) => {
    const list: FabricSupplierPayment[] = snapshot.docs.map((docSnap) => ({
      ...(docSnap.data() as FabricSupplierPayment),
      firestoreId: docSnap.id,
      id: docSnap.id
    }));
    callback(list);
  }, (error) => {
    console.error("Error al escuchar pagos a proveedores de telas en tiempo real:", error);
  });
};

export const saveFabricSupplierPayment = async (paymentData: FabricSupplierPayment, firestoreId?: string): Promise<string> => {
  try {
    const { firestoreId: _, ...dataToSave } = paymentData;
    const cleanData = JSON.parse(JSON.stringify(dataToSave));

    if (firestoreId) {
      await setDoc(doc(db, "ragucci_fabric_payments", firestoreId), cleanData);
      return firestoreId;
    } else {
      const docRef = await addDoc(fabricPaymentsColRef, cleanData);
      return docRef.id;
    }
  } catch (error) {
    console.error("Error al guardar pago a proveedor de telas en Firestore:", error);
    throw error;
  }
};

export const deleteFabricSupplierPayment = async (firestoreId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, "ragucci_fabric_payments", firestoreId));
  } catch (error) {
    console.error("Error al eliminar pago a proveedor de telas:", error);
    throw error;
  }
};

// ============================================================================
// PAGOS A TALLERES / SASTRES / MODISTAS (PERSISTENCIA FIRESTORE)
// ============================================================================
const workshopPaymentsColRef = collection(db, "ragucci_workshop_payments");

export const subscribeWorkshopPayments = (callback: (payments: WorkshopPayment[]) => void) => {
  return onSnapshot(workshopPaymentsColRef, (snapshot) => {
    const list: WorkshopPayment[] = snapshot.docs.map((docSnap) => ({
      ...(docSnap.data() as WorkshopPayment),
      firestoreId: docSnap.id,
      id: docSnap.id
    }));
    callback(list);
  }, (error) => {
    console.error("Error al escuchar pagos a talleres en tiempo real:", error);
  });
};

export const saveWorkshopPayment = async (paymentData: WorkshopPayment, firestoreId?: string): Promise<string> => {
  try {
    const { firestoreId: _, ...dataToSave } = paymentData;
    const cleanData = JSON.parse(JSON.stringify(dataToSave));

    if (firestoreId) {
      await setDoc(doc(db, "ragucci_workshop_payments", firestoreId), cleanData);
      return firestoreId;
    } else {
      const docRef = await addDoc(workshopPaymentsColRef, cleanData);
      return docRef.id;
    }
  } catch (error) {
    console.error("Error al guardar pago a taller en Firestore:", error);
    throw error;
  }
};

export const deleteWorkshopPayment = async (firestoreId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, "ragucci_workshop_payments", firestoreId));
  } catch (error) {
    console.error("Error al eliminar pago a taller:", error);
    throw error;
  }
};

