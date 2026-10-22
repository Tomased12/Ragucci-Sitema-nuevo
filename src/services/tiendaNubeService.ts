// Servicio de cliente para la integración directa con Tienda Nube (Nuvemshop)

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
      const data = await proxyResp.json();
      if (data.success && data.store) {
        return { success: true, store: data.store };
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
 * Descuenta automáticamente stock en Tienda Nube cuando se vende una prenda RTW
 */
export async function deductTiendaNubeStock(
  config: { tiendaNubeStoreId?: string; tiendaNubeAccessToken?: string; tiendaNubeAutoSync?: boolean },
  item: { desc: string; stockCode?: string; size?: string; qty: number }
): Promise<TiendaNubeDeductResult> {
  const storeId = config.tiendaNubeStoreId?.trim();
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

  try {
    const resp = await fetch('/api/tiendanube?action=deduct_stock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (resp.ok) {
      const result = await resp.json();
      if (result.success) {
        return {
          success: true,
          message: `Stock descontado en Tienda Nube: "${result.productName}" (de ${result.previousStock} a ${result.newStock} u.)`,
          productName: result.productName,
          previousStock: result.previousStock,
          newStock: result.newStock
        };
      } else {
        return {
          success: false,
          message: result.error || "No se pudo actualizar el stock en Tienda Nube.",
          error: result.error
        };
      }
    } else {
      const err = await resp.text();
      return {
        success: false,
        message: `Error de API Tienda Nube (${resp.status})`,
        error: err
      };
    }
  } catch (err: any) {
    console.error("Error sincronizando con Tienda Nube:", err);
    return {
      success: false,
      message: err.message || "Error al comunicarse con la API de Tienda Nube.",
      error: String(err)
    };
  }
}
