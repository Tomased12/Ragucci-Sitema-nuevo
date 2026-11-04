import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { AppConfig } from '../../types';
import { MoneyInput } from '../common/MoneyInput';
import { UserBadge } from '../common/UserBadge';
import { Save, Plus, Trash2, Package } from 'lucide-react';
import { formatMoney, parseMoney } from '../../utils/formatters';
import { testTiendaNubeConnection, syncTiendaNubeOrders } from '../../services/tiendaNubeService';

export const ConfigForm: React.FC = () => {
  const { config, saveConfigData, setActiveTab, orders, saveOrderData, stockItems, saveStockItemData } = useApp();
  const [localConfig, setLocalConfig] = useState<AppConfig>({ ...config });
  const [testingTn, setTestingTn] = useState<boolean>(false);
  const [syncingTn, setSyncingTn] = useState<boolean>(false);
  const [tnTestResult, setTnTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleBaseChange = (key: keyof AppConfig, val: number) => {
    setLocalConfig({ ...localConfig, [key]: val });
  };

  const handleAviosPriceChange = (key: keyof typeof localConfig.aviosPrecios, val: number) => {
    setLocalConfig({
      ...localConfig,
      aviosPrecios: { ...localConfig.aviosPrecios, [key]: val }
    });
  };

  const handleArregloPriceChange = (modista: string, clave: string, price: number) => {
    setLocalConfig({
      ...localConfig,
      arreglosPrecios: {
        ...localConfig.arreglosPrecios,
        [modista]: {
          ...(localConfig.arreglosPrecios[modista] || {}),
          [clave]: price
        }
      }
    });
  };

  const handleSaveAll = async () => {
    try {
      await saveConfigData(localConfig);
      alert("Configuración guardada en la nube con éxito.");
    } catch (e) {
      alert("Error al guardar la configuración.");
    }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-md border border-ragucci-border">
      <div className="flex flex-wrap items-center justify-between border-b-2 border-ragucci-gold pb-2 mb-4">
        <h2 className="text-lg md:text-xl font-extrabold uppercase text-ragucci-primary tracking-wide">
          Configuración de Costos Base
        </h2>
        {config.lastEditedBy && (
          <UserBadge initial={config.lastEditedBy} actionLabel="Última edición por" size="sm" />
        )}
      </div>
      <p className="text-xs text-ragucci-primary-light mb-6">
        Modifica los precios base para Confección, Camiseros, Avios, Productos Terminados y Arreglos.
      </p>

      {/* Sastrería Base */}
      <div className="border border-ragucci-gold-light p-5 rounded-lg mb-6 bg-white">
        <h3 className="text-sm font-extrabold uppercase text-ragucci-primary border-b-2 border-ragucci-gold pb-1 mb-3 inline-block">
          Confección Base (Sastre - Santiago)
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          {([
            { key: 'saco', label: 'SACO ($)' },
            { key: 'ambo', label: 'AMBO ($)' },
            { key: 'traje', label: 'TRAJE ($)' },
            { key: 'pantalon', label: 'PANTALON ($)' },
            { key: 'sobretodo', label: 'SOBRETODO ($)' },
            { key: 'smoking', label: 'SMOKING ($)' },
            { key: 'smoking_chaleco', label: 'SMOKING C/ CHALECO ($)' },
            { key: 'chaleco', label: 'CHALECO ($)' },
          ] as const).map(({ key, label }) => (
            <div key={key}>
              <label className="block font-bold text-ragucci-primary-light mb-1 uppercase">{label}</label>
              <MoneyInput
                value={localConfig[key] || (key === 'smoking_chaleco' ? 440000 : 0)}
                onValueChange={(val) => handleBaseChange(key, val)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Camiseros Base */}
      <div className="border border-ragucci-gold-light p-5 rounded-lg mb-6 bg-white">
        <h3 className="text-sm font-extrabold uppercase text-ragucci-primary border-b-2 border-ragucci-gold pb-1 mb-3 inline-block">
          Camiseros (Precios Base)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-ragucci-primary-light mb-1">Diego ($)</label>
            <MoneyInput
              value={localConfig.diego || 0}
              onValueChange={(val) => handleBaseChange('diego', val)}
            />
          </div>
          <div>
            <label className="block font-bold text-ragucci-primary-light mb-1">Guillermo ($)</label>
            <MoneyInput
              value={localConfig.guillermo || 0}
              onValueChange={(val) => handleBaseChange('guillermo', val)}
            />
          </div>
        </div>
      </div>

      {/* Avíos Base */}
      <div className="border border-ragucci-gold-light p-5 rounded-lg mb-6 bg-white">
        <h3 className="text-sm font-extrabold uppercase text-ragucci-primary border-b-2 border-ragucci-gold pb-1 mb-3 inline-block">
          Avios y Embalaje (Precios Unitarios Base)
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
          {([
            { key: 'percha', label: 'Percha ($)' },
            { key: 'funda', label: 'Funda ($)' },
            { key: 'bolsa', label: 'Bolsa ($)' },
            { key: 'bolsaplastica', label: 'Bolsa Plástica ($)' },
            { key: 'bolsa_ecom_chica', label: 'Bolsa E-Comers Chica ($)' },
            { key: 'bolsa_ecom_grande', label: 'Bolsa E-Comers Grande ($)' }
          ] as const).map(({ key, label }) => (
            <div key={key}>
              <label className="block font-bold text-ragucci-primary-light mb-1 uppercase truncate" title={label}>{label}</label>
              <MoneyInput
                value={localConfig.aviosPrecios?.[key] || 0}
                onValueChange={(val) => handleAviosPriceChange(key, val)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* RTW Single Source of Truth Banner */}
      <div className="border border-ragucci-gold/40 p-5 rounded-lg mb-6 bg-amber-50/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-extrabold uppercase text-ragucci-primary flex items-center gap-2">
            <Package className="w-5 h-5 text-ragucci-gold" />
            <span>Productos Terminados / RTW (Gestionados Unificadamente en Stock)</span>
          </h3>
          <p className="text-xs text-gray-600 mt-1">
            Todos los productos terminados, precios de costo, precios de venta y desgloses por talle se administran ahora directamente desde la pestaña <strong>📦 Stock</strong>. El autocompletado en ventas y el descuento de stock se realizan automáticamente desde allí.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('stock')}
          className="bg-ragucci-primary text-ragucci-gold font-extrabold px-4 py-2 rounded text-xs uppercase hover:bg-ragucci-primary-light transition-colors whitespace-nowrap shadow-xs cursor-pointer"
        >
          <span>📦 Ir al Inventario de Stock</span>
        </button>
      </div>

      {/* Arreglos por Modista */}
      <div className="border border-ragucci-gold-light p-5 rounded-lg mb-6 bg-white">
        <h3 className="text-sm font-extrabold uppercase text-ragucci-primary border-b-2 border-ragucci-gold pb-1 mb-1 inline-block">
          Precios de Arreglos por Modista (María / Jesús / Arturo / Raúl)
        </h3>
        <p className="text-xs text-gray-500 mb-4">
          Aquí configuras cuánto cobra cada modista por cada tipo de arreglo.
        </p>

        {['MARIA', 'JESUS', 'ARTURO', 'RAUL'].map((modista) => {
          const modistaPrices = localConfig.arreglosPrecios?.[modista] || {};
          const sortedKeys = Object.keys(modistaPrices).sort();

          return (
            <div key={modista} className="mb-6">
              <h4 className="font-extrabold text-sm text-ragucci-primary border-b border-ragucci-gold pb-1 mb-3">
                {modista}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {sortedKeys.map((clave) => (
                  <div key={clave}>
                    <label className="block text-[11px] text-ragucci-primary-light font-semibold mb-1 truncate" title={clave}>
                      {clave} ($)
                    </label>
                    <MoneyInput
                      value={modistaPrices[clave]}
                      onValueChange={(val) => handleArregloPriceChange(modista, clave, val)}
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Integración Directa con Tienda Nube */}
      <div className="border-2 border-amber-300 p-5 rounded-lg mb-6 bg-gradient-to-br from-amber-50/50 to-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ragucci-gold pb-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">☁️</span>
            <div>
              <h3 className="text-sm font-black uppercase text-ragucci-primary">
                Enlace Directo con Tienda Nube (Stock Online)
              </h3>
              <p className="text-[11px] text-gray-500">
                Sincroniza y descuenta automáticamente el stock en tu tienda online al registrar ventas RTW.
              </p>
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded-lg border border-gray-300 hover:border-ragucci-gold shadow-2xs">
            <input
              type="checkbox"
              checked={localConfig.tiendaNubeAutoSync !== false}
              onChange={(e) => setLocalConfig({ ...localConfig, tiendaNubeAutoSync: e.target.checked })}
              className="accent-ragucci-gold w-4 h-4 cursor-pointer"
            />
            <span className="text-xs font-black text-ragucci-primary">
              Descuento Automático Activo
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs mb-4">
          <div>
            <label className="block text-[11px] font-black uppercase text-ragucci-primary mb-1">
              Store ID de Tienda Nube (ID de Tienda)
            </label>
            <input
              type="text"
              placeholder="Ej: 1234567 (figura en la URL de tu panel admin)"
              value={localConfig.tiendaNubeStoreId || ''}
              onChange={(e) => setLocalConfig({ ...localConfig, tiendaNubeStoreId: e.target.value })}
              className="w-full p-2 border border-gray-300 rounded font-mono font-bold text-xs focus:outline-none focus:border-ragucci-gold bg-white"
            />
            <span className="text-[10px] text-gray-500 block mt-1">
              Ej: si entras a <code>admin.tiendanube.com/admin/1234567/</code>, tu Store ID es <code>1234567</code>.
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-ragucci-primary mb-1">
              Access Token (Token de API)
            </label>
            <input
              type="password"
              placeholder="Ej: a1b2c3d4e5f6..."
              value={localConfig.tiendaNubeAccessToken || ''}
              onChange={(e) => setLocalConfig({ ...localConfig, tiendaNubeAccessToken: e.target.value })}
              className="w-full p-2 border border-gray-300 rounded font-mono font-bold text-xs focus:outline-none focus:border-ragucci-gold bg-white"
            />
            <span className="text-[10px] text-gray-500 block mt-1">
              Token de acceso generado en el Portal de Partners o API de Tienda Nube.
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={testingTn}
              onClick={async () => {
                if (!localConfig.tiendaNubeStoreId || !localConfig.tiendaNubeAccessToken) {
                  alert("Ingresa el Store ID y el Access Token para realizar la prueba.");
                  return;
                }
                setTestingTn(true);
                setTnTestResult(null);
                const res = await testTiendaNubeConnection(localConfig.tiendaNubeStoreId, localConfig.tiendaNubeAccessToken);
                setTestingTn(false);
                if (res.success && res.store) {
                  setTnTestResult({
                    success: true,
                    message: `Conexión exitosa con "${res.store.name}" (ID: ${res.store.id}). Tu tienda está enlazada.`
                  });
                } else {
                  setTnTestResult({
                    success: false,
                    message: res.error || "No se pudo conectar con Tienda Nube. Revisa las credenciales."
                  });
                }
              }}
              className="bg-ragucci-primary text-ragucci-gold hover:bg-ragucci-primary-light font-black px-4 py-2 rounded text-xs uppercase flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
            >
              <span>{testingTn ? '⏳ Probando conexión...' : '🔌 Probar Conexión'}</span>
            </button>

            <button
              type="button"
              disabled={syncingTn || testingTn}
              onClick={async () => {
                if (!localConfig.tiendaNubeStoreId || !localConfig.tiendaNubeAccessToken) {
                  alert("Ingresa el Store ID y el Access Token de Tienda Nube.");
                  return;
                }
                setSyncingTn(true);
                setTnTestResult(null);
                try {
                  const res = await syncTiendaNubeOrders(
                    localConfig,
                    orders,
                    saveOrderData,
                    stockItems,
                    saveStockItemData
                  );
                  setSyncingTn(false);
                  setTnTestResult({
                    success: res.success,
                    message: res.message
                  });
                } catch (e: any) {
                  setSyncingTn(false);
                  setTnTestResult({
                    success: false,
                    message: e.message || "Error al sincronizar con Tienda Nube."
                  });
                }
              }}
              className="bg-sky-600 hover:bg-sky-700 text-white font-black px-4 py-2 rounded text-xs uppercase flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
            >
              <span>{syncingTn ? '⏳ Sincronizando órdenes...' : '☁️ Sincronizar e Importar Ventas Ahora'}</span>
            </button>
          </div>

          {tnTestResult && (
            <div className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 ${
              tnTestResult.success 
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300' 
                : 'bg-red-50 text-red-900 border-red-300'
            }`}>
              <span>{tnTestResult.success ? '✅' : '⚠️'}</span>
              <span>{tnTestResult.message}</span>
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={handleSaveAll}
        className="w-full py-3 bg-ragucci-gold hover:bg-ragucci-primary text-ragucci-primary hover:text-ragucci-gold font-extrabold text-sm uppercase tracking-wider rounded transition-colors shadow-md flex items-center justify-center gap-2"
      >
        <Save className="w-5 h-5" />
        <span>Guardar Configuración en la Nube</span>
      </button>
    </div>
  );
};
