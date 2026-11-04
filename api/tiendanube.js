// Backend Serverless Handler para Tienda Nube - Sastrería Ragucci
// Conexión segura con API de Tiendanube (evita CORS y protege tokens)

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,POST,PUT,PATCH,DELETE");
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

  const action = req.query?.action || (req.body && req.body.action) || 'test';
  const { storeId, accessToken } = req.body || {};

  if (!storeId || !accessToken) {
    return res.status(400).json({ 
      success: false, 
      error: "Store ID y Access Token de Tienda Nube son requeridos." 
    });
  }

  const cleanStoreId = String(storeId).trim().replace(/\D/g, '');
  const cleanToken = String(accessToken).trim();

  const tnHeaders = {
    "Authentication": `bearer ${cleanToken}`,
    "User-Agent": "Sastreria Ragucci App (info@sastreria-ragucci.com)",
    "Content-Type": "application/json"
  };

  try {
    // 1. Probar credenciales y conexión con la tienda
    if (action === 'test') {
      const resp = await fetch(`https://api.tiendanube.com/v1/${cleanStoreId}/store`, {
        method: "GET",
        headers: tnHeaders
      });

      if (!resp.ok) {
        const errorText = await resp.text();
        return res.status(resp.status).json({ 
          success: false, 
          error: `Error de Tienda Nube (${resp.status}): ${errorText}` 
        });
      }

      const storeData = await resp.json();
      return res.status(200).json({
        success: true,
        store: {
          id: storeData.id,
          name: typeof storeData.name === 'object' ? (storeData.name.es || storeData.name.pt || JSON.stringify(storeData.name)) : storeData.name,
          email: storeData.email,
          url: storeData.url_with_protocol || storeData.url
        }
      });
    }

    // 2. Obtener lista de productos con variantes y stock
    if (action === 'products') {
      const q = req.body.query ? `?q=${encodeURIComponent(req.body.query)}` : '';
      const resp = await fetch(`https://api.tiendanube.com/v1/${cleanStoreId}/products${q}`, {
        method: "GET",
        headers: tnHeaders
      });

      if (!resp.ok) {
        const errorText = await resp.text();
        return res.status(resp.status).json({ success: false, error: errorText });
      }

      const products = await resp.json();
      return res.status(200).json({ success: true, products });
    }

    // 3. Descontar stock de una variante específica por ID
    if (action === 'update_variant_stock') {
      const { productId, variantId, newStock } = req.body;
      if (!productId || !variantId || newStock === undefined) {
        return res.status(400).json({ success: false, error: "Faltan productId, variantId o newStock" });
      }

      const resp = await fetch(`https://api.tiendanube.com/v1/${cleanStoreId}/products/${productId}/variants/${variantId}`, {
        method: "PUT",
        headers: tnHeaders,
        body: JSON.stringify({ stock: Math.max(0, parseInt(newStock)) })
      });

      if (!resp.ok) {
        const errorText = await resp.text();
        return res.status(resp.status).json({ success: false, error: errorText });
      }

      const updatedVariant = await resp.json();
      return res.status(200).json({ success: true, variant: updatedVariant });
    }

    // 4. Búsqueda y descuento inteligente automático por SKU / Nombre / Talle
    if (action === 'deduct_stock') {
      const { productCode, productName, size, qty } = req.body;
      const qtyToDeduct = Math.max(1, parseInt(qty) || 1);

      // Buscar producto en Tienda Nube
      const searchQuery = (productCode || productName || '').trim();
      const searchResp = await fetch(`https://api.tiendanube.com/v1/${cleanStoreId}/products?q=${encodeURIComponent(searchQuery)}`, {
        method: "GET",
        headers: tnHeaders
      });

      if (!searchResp.ok) {
        const err = await searchResp.text();
        return res.status(searchResp.status).json({ success: false, error: `Error buscando producto: ${err}` });
      }

      const products = await searchResp.json();
      if (!Array.isArray(products) || products.length === 0) {
        return res.status(404).json({ 
          success: false, 
          error: `No se encontró en Tienda Nube ningún producto que coincida con "${searchQuery}"` 
        });
      }

      // Encontrar el producto más coincidente
      const matchedProd = products[0];
      const variants = matchedProd.variants || [];

      // Buscar la variante por SKU o por Talle (en values o en sku)
      let targetVariant = null;
      if (productCode) {
        targetVariant = variants.find(v => (v.sku || '').toUpperCase() === productCode.toUpperCase());
      }

      if (!targetVariant && size) {
        const cleanSize = size.trim().toLowerCase();
        targetVariant = variants.find(v => {
          if ((v.sku || '').toLowerCase().includes(cleanSize)) return true;
          if (Array.isArray(v.values)) {
            return v.values.some(val => {
              const strVal = typeof val === 'object' ? (val.es || val.pt || '') : String(val);
              return strVal.toLowerCase().trim() === cleanSize;
            });
          }
          return false;
        });
      }

      if (!targetVariant && variants.length === 1) {
        targetVariant = variants[0];
      }

      if (!targetVariant) {
        // Fallback al primer variant que tenga stock
        targetVariant = variants.find(v => (v.stock || 0) > 0) || variants[0];
      }

      if (!targetVariant) {
        return res.status(404).json({ 
          success: false, 
          error: `Producto encontrado ("${matchedProd.name?.es || matchedProd.name}"), pero no se encontró la variante para Talle ${size || 'único'}` 
        });
      }

      const currentStock = targetVariant.stock !== null && targetVariant.stock !== undefined ? parseInt(targetVariant.stock) : 0;
      const updatedStock = Math.max(0, currentStock - qtyToDeduct);

      // Actualizar el stock de la variante en Tienda Nube
      const updateResp = await fetch(`https://api.tiendanube.com/v1/${cleanStoreId}/products/${matchedProd.id}/variants/${targetVariant.id}`, {
        method: "PUT",
        headers: tnHeaders,
        body: JSON.stringify({ stock: updatedStock })
      });

      if (!updateResp.ok) {
        const err = await updateResp.text();
        return res.status(updateResp.status).json({ success: false, error: `Error al actualizar stock: ${err}` });
      }

      const updatedVariantData = await updateResp.json();
      return res.status(200).json({
        success: true,
        productName: matchedProd.name?.es || matchedProd.name,
        productId: matchedProd.id,
        variantId: targetVariant.id,
        variantSku: targetVariant.sku,
        previousStock: currentStock,
        newStock: updatedStock,
        deducted: qtyToDeduct
      });
    }

    // 5. Obtener órdenes de Tienda Nube (ventas online)
    if (action === 'get_orders' || action === 'orders') {
      const status = req.body?.status || req.query?.status || 'any';
      const perPage = req.body?.perPage || req.query?.perPage || 50;
      const qStatus = status === 'any' ? '' : `&status=${status}`;

      const resp = await fetch(`https://api.tiendanube.com/v1/${cleanStoreId}/orders?per_page=${perPage}${qStatus}`, {
        method: "GET",
        headers: tnHeaders
      });

      if (!resp.ok) {
        const errorText = await resp.text();
        return res.status(resp.status).json({ success: false, error: `Error obteniendo órdenes: ${errorText}` });
      }

      const orders = await resp.json();
      return res.status(200).json({ 
        success: true, 
        orders: Array.isArray(orders) ? orders : [] 
      });
    }

    return res.status(400).json({ success: false, error: `Acción desconocida: ${action}` });

  } catch (error) {
    console.error("Error en handler de Tienda Nube:", error);
    return res.status(500).json({ success: false, error: error.message || "Error interno del servidor" });
  }
}
