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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Credentials", true);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    const ordersSnap = await getDocs(collection(db, "ragucci_orders"));
    let totalSales = 0;
    let ordersCount = 0;
    let todayOrdersCount = 0;
    const today = new Date().toISOString().split("T")[0];

    ordersSnap.forEach((docSnap) => {
      const data = docSnap.data();
      ordersCount++;
      totalSales += Number(data.sale) || 0;
      if (data.date === today) {
        todayOrdersCount++;
      }
    });

    const averageTicket = ordersCount > 0 ? totalSales / ordersCount : 0;

    return res.status(200).json({
      success: true,
      metrics: {
        totalRevenue: totalSales,
        totalOrders: ordersCount,
        todayOrders: todayOrdersCount,
        averageTicket: Math.round(averageTicket),
        date: today
      }
    });
  } catch (error) {
    console.error("API Metrics error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
}
