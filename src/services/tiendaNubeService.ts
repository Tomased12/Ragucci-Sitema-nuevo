// Servicio de cliente para la integración bidireccional directa con Tienda Nube (Nuvemshop)
import { Order, RTWItem, StockItem } from '../types';
import { getTodayString } from '../utils/formatters';

export interface TiendaNubeStoreInfo {
  id: number;
  name: string;
  email?: string;
  url?: string;
}

export interface TiendaNubeDeductResult {
  success: boolean;
  message: string;
  productName?: string;
  previousStock?: number;
  newStock?: number;
  error?: string;
}

export interface TiendaNubeRawOrder {
  id: number;
  number: number;
  status: string;
  payment_status: string;
  shipping_status: string;
  created_at: string;
  total: string;
  subtotal: string;
  note?: string;
  customer?: {
    id: number;
    name?: string;
    first_name?: string;
    last_name?: string;
    email?: string;
    phone?: string;
  };
  contact_email?: string;
  contact_phone?: string;
  shipping_address?: {
    first_name?: string;
    last_name?: string;
    address?: string;
    number?: string;
    floor?: string;
    locality?: string;
    city?: string;
    province?: string;
    zipcode?: string;
    phone?: string;
  };
  shipping_option?: string;
  shipping_pickup_type?: string;
  shipping_cost_customer?: string;
  products: Array<{
    id: number;
    name: string;
    sku?: string;
    quantity: number;
    price: string;
    variant_values?: string[];
  }>;
}

/**
 * Prueba las credenciales ingresadas contra la API de Tienda Nube
 */
export async function testTiendaNubeConnection(
  storeId: string,
  accessToken: string
): Promise<{ success: boolean; store?: TiendaNubeStoreInfo; error?: string }> {
  const cleanId = String(storeId).trim().replace(/\D/g, '');
  const cleanToken = String(accessToken).trim();

  if (!cleanId || !cleanToken) {
    return { success: false, error: "El Store ID y el Access Token son obligatorios." };
  }

  // 1. Intentar a través del endpoint backend / serverless proxy
  try {
    const proxyResp = await fetch('/api/tiendanube?action=test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeId: cleanId, accessToken: cleanToken, action: 'test' })
    });

    if (proxyResp.ok) {
      const text = await proxyResp.text();
      if (!text.trim().startsWith('<')) {
        const data = JSON.parse(text);
        if (data.success && data.store) {
          return { success: true, store: data.store };
        }
      }
    }
  } catch (proxyErr) {
    console.warn("Proxy local /api/tiendanube no disponible, intentando directo:", proxyErr);
  }

  // 2. Intento directo si el backend no está disponible
  try {
    const directResp = await fetch(`https://api.tiendanube.com/v1/${cleanId}/store`, {
      method: 'GET',
      headers: {
        'Authentication': `bearer ${cleanToken}`,
        'User-Agent': 'Sastreria Ragucci App (info@sastreria-ragucci.com)',
        'Content-Type': 'application/json'
      }
    });

    if (directResp.ok) {
      const storeData = await directResp.json();
      return {
        success: true,
        store: {
          id: storeData.id,
          name: typeof storeData.name === 'object' ? (storeData.name.es || storeData.name.pt || JSON.stringify(storeData.name)) : storeData.name,
          email: storeData.email,
          url: storeData.url_with_protocol || storeData.url
        }
      };
    } else {
      const errText = await directResp.text();
      return { success: false, error: `Error ${directResp.status}: ${errText}` };
    }
  } catch (directErr: any) {
    return {
      success: false,
      error: directErr.message || "No se pudo conectar con Tienda Nube. Verifica las credenciales."
    };
  }
}

/**
 * Descuenta stock directamente contra la API oficial de Tienda Nube
 */
async function deductDirectly(
  cleanStoreId: string,
  cleanToken: string,
  item: { desc: string; stockCode?: string; size?: string; qty: number }
): Promise<TiendaNubeDeductResult> {
  const tnHeaders = {
    'Authentication': `bearer ${cleanToken}`,
    'User-Agent': 'Sastreria Ragucci App (info@sastreria-ragucci.com)',
    'Content-Type': 'application/json'
  };

  const searchQuery = (item.stockCode || item.desc || '').trim();
  const searchResp = await fetch(`https://api.tiendanube.com/v1/${cleanStoreId}/products?q=${encodeURIComponent(searchQuery)}`, {
    headers: tnHeaders
  });

  if (!searchResp.ok) {
    const err = await searchResp.text();
    return { success: false, message: `Error buscando producto en Tienda Nube: ${err}` };
  }

  const products = await searchResp.json();
  if (!Array.isArray(products) || products.length === 0) {
    return { success: false, message: `No se encontró en Tienda Nube el producto "${searchQuery}"` };
  }

  const matchedProd = products[0];
  const variants = matchedProd.variants || [];

  let targetVariant: any = null;
  if (item.stockCode) {
    targetVariant = variants.find((v: any) => (v.sku || '').toUpperCase() === item.stockCode?.toUpperCase());
  }
  if (!targetVariant && item.size) {
    const cleanSize = item.size.trim().toLowerCase();
    targetVariant = variants.find((v: any) => {
      if ((v.sku || '').toLowerCase().includes(cleanSize)) return true;
      if (Array.isArray(v.values)) {
        return v.values.some((val: any) => {
          const strVal = typeof val === 'object' ? (val.es || val.pt || '') : String(val);
          return strVal.toLowerCase().trim() === cleanSize;
        });
      }
      return false;
    });
  }
  if (!targetVariant && variants.length === 1) targetVariant = variants[0];
  if (!targetVariant) targetVariant = variants.find((v: any) => (v.stock || 0) > 0) || variants[0];

  if (!targetVariant) {
    return { success: false, message: `Variante talle ${item.size || 'único'} no encontrada en Tienda Nube.` };
  }

  const currentStock = targetVariant.stock !== null && targetVariant.stock !== undefined ? parseInt(targetVariant.stock) : 0;
  const updatedStock = Math.max(0, currentStock - (item.qty || 1));

  const updateResp = await fetch(`https://api.tiendanube.com/v1/${cleanStoreId}/products/${matchedProd.id}/variants/${targetVariant.id}`, {
    method: 'PUT',
    headers: tnHeaders,
    body: JSON.stringify({ stock: updatedStock })
  });

  if (!updateResp.ok) {
    const err = await updateResp.text();
    return { success: false, message: `Error actualizando stock en Tienda Nube: ${err}` };
  }

  const pName = typeof matchedProd.name === 'object' ? (matchedProd.name.es || matchedProd.name.pt || '') : matchedProd.name;

  return {
    success: true,
    message: `Stock descontado en Tienda Nube: "${pName}" (de ${currentStock} a ${updatedStock} u.)`,
    productName: pName,
    previousStock: currentStock,
    newStock: updatedStock
  };
}

/**
 * Descuenta automáticamente stock en Tienda Nube cuando se vende una prenda RTW
 */
export async function deductTiendaNubeStock(
  config: { tiendaNubeStoreId?: string; tiendaNubeAccessToken?: string; tiendaNubeAutoSync?: boolean },
  item: { desc: string; stockCode?: string; size?: string; qty: number }
): Promise<TiendaNubeDeductResult> {
  const storeId = config.tiendaNubeStoreId?.trim().replace(/\D/g, '');
  const token = config.tiendaNubeAccessToken?.trim();

  if (!storeId || !token) {
    return {
      success: false,
      message: "Tienda Nube no está configurada (faltan credenciales)."
    };
  }

  const payload = {
    storeId,
    accessToken: token,
    action: 'deduct_stock',
    productCode: item.stockCode || '',
    productName: item.desc || '',
    size: item.size || '',
    qty: item.qty || 1
  };

  // 1. Intentar mediante proxy serverless si está disponible
  try {
    const resp = await fetch('/api/tiendanube?action=deduct_stock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (resp.ok) {
      const text = await resp.text();
      if (!text.trim().startsWith('<')) {
        const result = JSON.parse(text);
        if (result.success) {
          return {
            success: true,
            message: `Stock descontado en Tienda Nube: "${result.productName}" (de ${result.previousStock} a ${result.newStock} u.)`,
            productName: result.productName,
            previousStock: result.previousStock,
            newStock: result.newStock
          };
        }
      }
    }
  } catch (err) {
    console.warn("Proxy /api/tiendanube no disponible para descuento, intentando llamada directa:", err);
  }

  // 2. Intento directo contra Tienda Nube
  try {
    return await deductDirectly(storeId, token, item);
  } catch (err: any) {
    console.error("Error en descuento directo de Tienda Nube:", err);
    return {
      success: false,
      message: err.message || "Error al comunicarse con la API de Tienda Nube.",
      error: String(err)
    };
  }
}

/**
 * Obtiene las órdenes de Tienda Nube para importación de ventas online
 */
export async function fetchTiendaNubeOrders(
  config: { tiendaNubeStoreId?: string; tiendaNubeAccessToken?: string },
  status: string = 'any',
  perPage: number = 50
): Promise<{ success: boolean; orders?: TiendaNubeRawOrder[]; error?: string }> {
  const cleanId = String(config.tiendaNubeStoreId || '').trim().replace(/\D/g, '');
  const cleanToken = String(config.tiendaNubeAccessToken || '').trim();

  if (!cleanId || !cleanToken) {
    return { success: false, error: 'Tienda Nube no está configurada.' };
  }

  // 1. Intentar a través de proxy serverless
  try {
    const proxyResp = await fetch('/api/tiendanube?action=get_orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeId: cleanId, accessToken: cleanToken, action: 'get_orders', status, perPage })
    });
    if (proxyResp.ok) {
      const text = await proxyResp.text();
      if (!text.trim().startsWith('<')) {
        const data = JSON.parse(text);
        if (data.success && Array.isArray(data.orders)) {
          return { success: true, orders: data.orders };
        }
      }
    }
  } catch (err) {
    console.warn("Proxy /api/tiendanube no disponible, intentando directo:", err);
  }

  // 2. Intento directo contra la API
  try {
    const qStatus = status === 'any' ? '' : `&status=${status}`;
    const directResp = await fetch(`https://api.tiendanube.com/v1/${cleanId}/orders?per_page=${perPage}${qStatus}`, {
      method: 'GET',
      headers: {
        'Authentication': `bearer ${cleanToken}`,
        'User-Agent': 'Sastreria Ragucci App (info@sastreria-ragucci.com)',
        'Content-Type': 'application/json'
      }
    });

    if (directResp.ok) {
      const ordersData = await directResp.json();
      return { success: true, orders: Array.isArray(ordersData) ? ordersData : [] };
    } else {
      const err = await directResp.text();
      return { success: false, error: `Error ${directResp.status}: ${err}` };
    }
  } catch (err: any) {
    return { success: false, error: err.message || 'Error de conexión con Tienda Nube' };
  }
}

/**
 * Sincroniza órdenes desde Tienda Nube:
 * Importa las ventas online al Libro de Órdenes y descuenta del stock local
 */
export async function syncTiendaNubeOrders(
  config: { tiendaNubeStoreId?: string; tiendaNubeAccessToken?: string },
  existingOrders: Order[],
  saveOrderData: (order: Order, firestoreId?: string) => Promise<void>,
  stockItems: StockItem[],
  saveStockItemData?: (item: StockItem, firestoreId?: string) => Promise<void>
): Promise<{ success: boolean; importedCount: number; message: string; importedOrders: Order[] }> {
  const fetchRes = await fetchTiendaNubeOrders(config, 'any', 50);
  if (!fetchRes.success || !fetchRes.orders) {
    return {
      success: false,
      importedCount: 0,
      message: fetchRes.error || 'No se pudieron obtener las órdenes de Tienda Nube.',
      importedOrders: []
    };
  }

  const rawOrders = fetchRes.orders;
  const importedOrders: Order[] = [];

  for (const tnOrder of rawOrders) {
    // Verificar si ya fue importada previamente
    const alreadyExists = existingOrders.some(o => 
      String(o.tiendaNubeOrderId) === String(tnOrder.id) ||
      (o.tiendaNubeOrderNumber && String(o.tiendaNubeOrderNumber) === String(tnOrder.number)) ||
      (o.notes && o.notes.includes(`Tienda Nube #${tnOrder.number}`))
    );

    if (alreadyExists) continue;

    // Convertir información de cliente
    const customer: any = tnOrder.customer || {};
    const clientName = customer.name || [customer.first_name, customer.last_name].filter(Boolean).join(' ') || (tnOrder.shipping_address?.first_name ? [tnOrder.shipping_address?.first_name, tnOrder.shipping_address?.last_name].filter(Boolean).join(' ') : `Cliente Web #${tnOrder.number}`);
    const phone = customer.phone || tnOrder.contact_phone || tnOrder.shipping_address?.phone || '';
    const email = customer.email || tnOrder.contact_email || '';

    // Convertir dirección de envío
    const sAddr = tnOrder.shipping_address;
    let formattedAddress = '';
    if (sAddr) {
      formattedAddress = [
        sAddr.address ? `${sAddr.address} ${sAddr.number || ''}`.trim() : '',
        sAddr.floor ? `Piso/Dpto: ${sAddr.floor}` : '',
        sAddr.locality || sAddr.city,
        sAddr.province,
        sAddr.zipcode ? `CP ${sAddr.zipcode}` : ''
      ].filter(Boolean).join(', ');
    }

    // Convertir fecha
    const orderDate = tnOrder.created_at ? tnOrder.created_at.split('T')[0] : getTodayString();

    // Convertir totales y cobranza
    const totalSale = parseFloat(tnOrder.total) || 0;
    const isPaid = tnOrder.payment_status === 'paid';
    const senaVal = isPaid ? totalSale : 0;
    const saldoVal = isPaid ? 0 : totalSale;

    // Estado RTW según logística de Tienda Nube
    let rtwStatus = '🔴 Pendiente';
    if (tnOrder.shipping_status === 'fulfilled' || tnOrder.shipping_status === 'shipped') {
      rtwStatus = '📦 Despachado';
    } else if (tnOrder.status === 'closed' || tnOrder.shipping_status === 'delivered') {
      rtwStatus = '🟢 Entregado';
    }

    // Convertir productos a RTWItems
    const rtwItems: RTWItem[] = (tnOrder.products || []).map(p => {
      const pPrice = parseFloat(p.price) || 0;
      const sizeVal = p.variant_values && p.variant_values.length > 0 ? p.variant_values[0] : '';
      const colorVal = p.variant_values && p.variant_values.length > 1 ? p.variant_values[1] : '';

      return {
        desc: p.name,
        qty: p.quantity || 1,
        price: pPrice,
        salePrice: pPrice,
        stockCode: p.sku || '',
        size: sizeVal,
        color: colorVal,
        status: rtwStatus,
        channel: 'tienda_nube',
        bajadaTiendaNube: true
      };
    });

    // Descontar del stock local si existe coincidencia de SKU/nombre y talle
    if (saveStockItemData) {
      for (const item of rtwItems) {
        const cleanDesc = item.desc.toLowerCase().trim();
        const matchedStock = stockItems.find(s => 
          (item.stockCode && s.code.toUpperCase() === item.stockCode.toUpperCase()) ||
          s.name.toLowerCase().trim() === cleanDesc ||
          cleanDesc.includes(s.name.toLowerCase().trim())
        );

        if (matchedStock) {
          const qtyToDeduct = item.qty || 1;
          let updatedSizes = matchedStock.sizes ? [...matchedStock.sizes] : [];
          if (item.size && updatedSizes.length > 0) {
            updatedSizes = updatedSizes.map(sv => {
              if (sv.size.toLowerCase().trim() === item.size?.toLowerCase().trim()) {
                return { ...sv, quantity: Math.max(0, sv.quantity - qtyToDeduct) };
              }
              return sv;
            });
          }
          const newTotal = updatedSizes.length > 0 
            ? updatedSizes.reduce((acc, s) => acc + (s.quantity || 0), 0)
            : Math.max(0, matchedStock.quantity - qtyToDeduct);

          try {
            await saveStockItemData({
              ...matchedStock,
              sizes: updatedSizes,
              quantity: newTotal
            }, matchedStock.firestoreId);
          } catch (stkErr) {
            console.warn("No se pudo descontar del stock local:", stkErr);
          }
        }
      }
    }

    const newOrder: Order = {
      date: orderDate,
      client: clientName,
      phone,
      email,
      sale: totalSale,
      sena: senaVal,
      saldo: saldoVal,
      method: isPaid ? 'MercadoPago / Tienda Nube' : 'Pendiente Pago',
      paymentHistory: isPaid ? [{
        date: orderDate,
        amount: totalSale,
        method: 'MercadoPago / Tienda Nube',
        acreditado: true
      }] : [],
      origin: '☁️ Tienda Nube',
      status: rtwStatus,
      type: 'RTW',
      bajadaTiendaNube: true,
      tiendaNubeOrderId: tnOrder.id,
      tiendaNubeOrderNumber: tnOrder.number,
      shippingAddress: formattedAddress,
      shippingCarrier: tnOrder.shipping_option || 'Envío Tienda Nube',
      products: [],
      rtwItems,
      costs: {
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
      },
      totalCost: 0,
      profit: totalSale,
      notes: `[Tienda Nube #${tnOrder.number}]${formattedAddress ? ` Dirección: ${formattedAddress}.` : ''}${tnOrder.note ? ` Nota cliente: ${tnOrder.note}` : ''}`
    };

    await saveOrderData(newOrder);
    importedOrders.push(newOrder);
  }

  return {
    success: true,
    importedCount: importedOrders.length,
    message: importedOrders.length > 0
      ? `✅ Se importaron ${importedOrders.length} orden${importedOrders.length > 1 ? 'es nuevas' : ' nueva'} de Tienda Nube al Libro de Órdenes.`
      : '✓ No hay órdenes nuevas en Tienda Nube (todo está al día).',
    importedOrders
  };
}
