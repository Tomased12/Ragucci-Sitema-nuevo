import React, { useState, useEffect, useMemo } from 'react';
import { RTWItem, StockItem } from '../../types';
import { useApp } from '../../context/AppContext';
import { MoneyInput } from '../common/MoneyInput';
import { formatMoney } from '../../utils/formatters';
import { Trash2, Gift, Package, Check, AlertTriangle, Tag, Palette, Store, Cloud } from 'lucide-react';

interface RTWBlockProps {
  item: RTWItem;
  clientName?: string;
  onChange: (updated: RTWItem) => void;
  onRemove: () => void;
}

const COMMON_COLORS = [
  'Azul', 'Negro', 'Gris', 'Blanco', 'Bordó', 'Verde', 'Beige', 'Marrón', 'Celeste', 'Marino'
];

const STANDARD_SIZES = ['44', '46', '48', '50', '52', '54', '56', 'S', 'M', 'L', 'XL', 'XXL', 'Único'];

export const RTWBlock: React.FC<RTWBlockProps> = ({ item, clientName, onChange, onRemove }) => {
  const { stockItems, orders } = useApp();
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [focusedRtwIdx, setFocusedRtwIdx] = useState<number>(-1);
  const [showCustomSize, setShowCustomSize] = useState<boolean>(false);

  // Infiere color a partir del nombre si no tiene
  const detectColorFromName = (name: string): string => {
    const upper = name.toUpperCase();
    for (const c of COMMON_COLORS) {
      if (upper.includes(c.toUpperCase())) return c;
    }
    return '';
  };

  // Intentar encontrar el item de stock correspondiente de manera flexible
  const matchedStockItem = useMemo(() => {
    if (item.stockId) {
      const byId = stockItems.find(s => s.firestoreId === item.stockId || s.id === item.stockId);
      if (byId) return byId;
    }
    if (item.stockCode) {
      const byCode = stockItems.find(s => s.code.toUpperCase() === item.stockCode?.toUpperCase());
      if (byCode) return byCode;
    }
    if (item.desc && item.desc.trim().length > 1) {
      const clean = item.desc.toLowerCase().trim();

      // 1. Coincidencia exacta por nombre o código
      const exact = stockItems.find(s => s.name.toLowerCase().trim() === clean || s.code.toLowerCase().trim() === clean);
      if (exact) return exact;

      // 2. Coincidencia bidireccional (si uno contiene al otro)
      const contains = stockItems.find(s => {
        const sName = s.name.toLowerCase().trim();
        return sName.includes(clean) || clean.includes(sName);
      });
      if (contains) return contains;

      // 3. Coincidencia por palabras clave normalizadas
      const cleanTokens = clean.replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter(w => w.length > 2);
      if (cleanTokens.length > 0) {
        let bestMatch: StockItem | undefined = undefined;
        let maxMatchCount = 0;
        for (const s of stockItems) {
          const sTokens = s.name.toLowerCase();
          const matchCount = cleanTokens.filter(t => sTokens.includes(t)).length;
          if (matchCount > maxMatchCount && matchCount >= Math.min(2, cleanTokens.length)) {
            maxMatchCount = matchCount;
            bestMatch = s;
          }
        }
        if (bestMatch) return bestMatch;
      }
    }
    return undefined;
  }, [item.stockId, item.stockCode, item.desc, stockItems]);

  // AUTO-SELECCIÓN DE TALLE: si se vincula un producto y aún no se eligió talle, seleccionar automáticamente el primer talle con stock disponible
  useEffect(() => {
    if (matchedStockItem && !item.size) {
      const firstWithStock = matchedStockItem.sizes?.find(s => s.quantity > 0)?.size 
        || matchedStockItem.sizes?.[0]?.size 
        || matchedStockItem.size 
        || '';

      if (firstWithStock) {
        const detectedColor = matchedStockItem.color || detectColorFromName(matchedStockItem.name);
        onChange({
          ...item,
          stockId: item.stockId || matchedStockItem.firestoreId || matchedStockItem.id,
          stockCode: item.stockCode || matchedStockItem.code,
          size: firstWithStock,
          color: item.color || detectedColor
        });
      }
    }
  }, [matchedStockItem, item.size]);

  const filteredStock = stockItems.filter(s => 
    s.name.toLowerCase().includes(item.desc.toLowerCase().trim()) ||
    s.code.toLowerCase().includes(item.desc.toLowerCase().trim())
  );

  const handleSelectStockItem = (stockItem: StockItem) => {
    const saleVal = stockItem.retailPrice > 0 ? stockItem.retailPrice : (stockItem.costPrice || 0);
    const costVal = stockItem.costPrice || 0;

    // Buscar el primer talle con stock > 0
    const firstWithStock = stockItem.sizes?.find(s => s.quantity > 0)?.size 
      || stockItem.sizes?.[0]?.size 
      || stockItem.size 
      || '';

    const colorVal = stockItem.color || detectColorFromName(stockItem.name);

    onChange({ 
      ...item, 
      stockId: stockItem.firestoreId || stockItem.id,
      stockCode: stockItem.code,
      desc: stockItem.name, 
      size: firstWithStock,
      color: colorVal,
      salePrice: item.isGift ? 0 : saleVal,
      costPrice: costVal,
      price: costVal // Mantiene compatibilidad con costs.pterminado
    });
    setShowAutocomplete(false);
    setFocusedRtwIdx(-1);
  };

  const handleRtwKeydown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showAutocomplete || filteredStock.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedRtwIdx(prev => (prev < filteredStock.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedRtwIdx(prev => (prev > 0 ? prev - 1 : filteredStock.length - 1));
    } else if (e.key === 'Enter') {
      if (focusedRtwIdx >= 0 && filteredStock[focusedRtwIdx]) {
        e.preventDefault();
        handleSelectStockItem(filteredStock[focusedRtwIdx]);
      }
    }
  };

  // Buscar precio histórico cobrado por este producto terminado
  const pastRtwReference = useMemo(() => {
    if (!item.desc || item.desc.trim().length < 2) return null;
    const cleanDesc = item.desc.trim().toUpperCase();

    // 1. Prioridad: ¿Se le cobró previamente este RTW a este cliente?
    if (clientName && clientName.trim()) {
      const cUpper = clientName.trim().toUpperCase();
      for (const o of orders) {
        if (o.client?.toUpperCase() === cUpper) {
          const matchR = (o.rtwItems || []).find(r => 
            r.desc && 
            (r.salePrice || r.price) && 
            (r.desc.toUpperCase().includes(cleanDesc) || cleanDesc.includes(r.desc.toUpperCase()))
          );
          if (matchR) {
            const p = matchR.salePrice !== undefined ? matchR.salePrice : matchR.price;
            if (p > 0) {
              return { label: `Último cobrado a ${clientName}`, price: p };
            }
          }
        }
      }
    }

    // 2. Referencia general de compras recientes
    for (const o of orders) {
      const matchR = (o.rtwItems || []).find(r => 
        r.desc && 
        (r.salePrice || r.price) && 
        (r.desc.toUpperCase().includes(cleanDesc) || cleanDesc.includes(r.desc.toUpperCase()))
      );
      if (matchR) {
        const p = matchR.salePrice !== undefined ? matchR.salePrice : matchR.price;
        if (p > 0) {
          return { label: `Último cobrado en sistema (${o.client || 'Cliente'})`, price: p };
        }
      }
    }

    return null;
  }, [item.desc, clientName, orders]);

  // Información de stock disponible para el talle elegido
  const stockAvailability = useMemo(() => {
    if (!matchedStockItem) return null;

    if (item.size && matchedStockItem.sizes && matchedStockItem.sizes.length > 0) {
      const variant = matchedStockItem.sizes.find(
        s => s.size.trim().toLowerCase() === item.size?.trim().toLowerCase()
      );
      if (variant) {
        return {
          hasVariant: true,
          stockQty: variant.quantity,
          isAvailable: variant.quantity >= (item.qty || 1),
          label: `Talle ${item.size}: ${variant.quantity} u. disponibles en stock`
        };
      }
    }

    const totalStock = matchedStockItem.sizes && matchedStockItem.sizes.length > 0
      ? matchedStockItem.sizes.reduce((acc, s) => acc + s.quantity, 0)
      : (matchedStockItem.quantity || 0);

    return {
      hasVariant: false,
      stockQty: totalStock,
      isAvailable: totalStock >= (item.qty || 1),
      label: `Stock total del modelo: ${totalStock} u.`
    };
  }, [matchedStockItem, item.size, item.qty]);

  // Lista de talles disponibles para elegir
  const availableSizesList: { size: string; quantity?: number }[] = useMemo(() => {
    if (matchedStockItem?.sizes && matchedStockItem.sizes.length > 0) {
      return matchedStockItem.sizes;
    }
    return STANDARD_SIZES.map(s => ({ size: s }));
  }, [matchedStockItem]);

  return (
    <div className={`p-4 border-2 rounded-xl shadow-md mb-4 space-y-3.5 transition-all ${
      item.isGift ? 'bg-purple-50/50 border-purple-300' : 'bg-white border-amber-300/80 ring-1 ring-amber-100'
    }`}>
      {/* Fila 1: Producto + Cantidad + Estado + Regalo + Quitar */}
      <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
        <div className="relative flex-2 w-full sm:w-auto">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-black uppercase text-ragucci-primary flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-ragucci-gold" />
              <span>Producto Terminado / RTW</span>
              {matchedStockItem && (
                <span className="text-[9.5px] bg-amber-100 text-amber-950 border border-amber-300 px-1.5 py-0.2 rounded font-mono font-black">
                  {matchedStockItem.code}
                </span>
              )}
            </label>
          </div>

          <input
            type="text"
            placeholder="Escribir o buscar producto (ej: Ambo, Camisa, Zapatos...)..."
            value={item.desc}
            onChange={(e) => {
              onChange({ ...item, desc: e.target.value });
              setShowAutocomplete(true);
              setFocusedRtwIdx(-1);
            }}
            onKeyDown={handleRtwKeydown}
            onFocus={() => setShowAutocomplete(true)}
            className="w-full p-2.5 border-2 border-gray-300 rounded-lg text-sm focus:outline-none focus:border-ragucci-gold font-black text-gray-900 bg-white"
          />

          {/* Selector desplegable directo de productos de stock */}
          <div className="flex items-center gap-1.5 mt-1.5">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">O elegir del Stock:</span>
            <select
              value={matchedStockItem?.firestoreId || matchedStockItem?.id || ''}
              onChange={(e) => {
                const selected = stockItems.find(s => (s.firestoreId === e.target.value) || (s.id === e.target.value));
                if (selected) handleSelectStockItem(selected);
              }}
              className="text-xs py-1 px-2 border border-gray-300 rounded-md font-extrabold text-ragucci-primary bg-amber-50/70 cursor-pointer flex-1 focus:outline-none focus:border-ragucci-gold"
            >
              <option value="">-- Seleccionar producto del inventario ({stockItems.length} registrados) --</option>
              {stockItems.map(s => {
                const totalStock = s.sizes && s.sizes.length > 0 ? s.sizes.reduce((acc, x) => acc + x.quantity, 0) : (s.quantity || 0);
                return (
                  <option key={s.id || s.firestoreId} value={s.firestoreId || s.id}>
                    {s.code} - {s.name} (Stock: {totalStock} u.)
                  </option>
                );
              })}
            </select>
          </div>

          {showAutocomplete && item.desc.trim() && filteredStock.length > 0 && (
            <div className="absolute top-full left-0 right-0 bg-white border border-ragucci-gold-light z-30 max-h-56 overflow-y-auto rounded-b-lg shadow-2xl divide-y divide-gray-100 mt-1">
              {filteredStock.map((stockItem, idx) => {
                const displayPrice = stockItem.retailPrice > 0 ? stockItem.retailPrice : stockItem.costPrice;
                const totalStock = stockItem.sizes && stockItem.sizes.length > 0
                  ? stockItem.sizes.reduce((acc, s) => acc + s.quantity, 0)
                  : (stockItem.quantity || 0);

                const sizesSummary = stockItem.sizes && stockItem.sizes.length > 0
                  ? stockItem.sizes.filter(s => s.quantity > 0).map(s => `${s.size}:${s.quantity}`).join(' ')
                  : '';

                return (
                  <div
                    key={stockItem.id}
                    onClick={() => handleSelectStockItem(stockItem)}
                    className={`p-2.5 cursor-pointer text-xs flex justify-between items-center transition-colors ${
                      idx === focusedRtwIdx
                        ? 'bg-ragucci-primary text-ragucci-gold'
                        : 'hover:bg-amber-50 text-gray-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] bg-gray-100 px-1 rounded text-gray-600 font-bold">
                          {stockItem.code}
                        </span>
                        <strong className="font-bold">{stockItem.name}</strong>
                      </div>
                      <div className="text-[10px] text-gray-500 font-medium mt-0.5">
                        Stock total: <span className="font-bold text-gray-700">{totalStock} u.</span>
                        {sizesSummary && <span className="text-emerald-700 font-bold ml-1">({sizesSummary})</span>}
                      </div>
                    </div>

                    <span className="font-extrabold text-emerald-700 text-xs">
                      ${displayPrice.toLocaleString('es-AR')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="w-20">
          <label className="block text-[10px] font-bold text-gray-400 uppercase text-center mb-0.5">Cant.</label>
          <input
            type="number"
            min="1"
            value={item.qty}
            onChange={(e) => onChange({ ...item, qty: Math.max(1, parseInt(e.target.value) || 1) })}
            className="w-full p-2.5 border-2 border-gray-300 rounded-lg text-sm text-center focus:outline-none focus:border-ragucci-gold font-black bg-white"
          />
        </div>

        {/* Canal de Venta RTW: Tienda Nube vs Comprado en el Local */}
        <div className="flex flex-col gap-0.5 self-end mb-0.5">
          <label className="text-[10px] font-bold text-gray-500 uppercase">Canal:</label>
          <div className="inline-flex rounded-lg border border-gray-300 p-0.5 bg-gray-100 shadow-2xs">
            <button
              type="button"
              onClick={() => {
                const nextStatus = (item.status || '').includes('Taller') ? '🔴 Pendiente' : (item.status || '🔴 Pendiente');
                onChange({ ...item, channel: 'tienda_nube', status: nextStatus });
              }}
              className={`px-2 py-1 text-[11px] font-extrabold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                (item.channel === 'tienda_nube' || (!item.channel && (item.status || '').includes('Despachado')))
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
              title="Venta por Tienda Nube"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Tienda Nube</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const nextStatus = (item.status || '').includes('Despachado') ? '🔴 Pendiente' : (item.status || '🔴 Pendiente');
                onChange({ ...item, channel: 'local', status: nextStatus });
              }}
              className={`px-2 py-1 text-[11px] font-extrabold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                (item.channel === 'local' || (!item.channel && !(item.status || '').includes('Despachado')))
                  ? 'bg-ragucci-primary text-ragucci-gold shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
              title="Comprado en el Local"
            >
              <Store className="w-3.5 h-3.5" />
              <span>En Local</span>
            </button>
          </div>
        </div>

        {/* Estado Prenda RTW (diferenciado según canal) */}
        <div className="flex flex-col gap-0.5 self-end mb-0.5">
          <label className="text-[10px] font-bold text-gray-500 uppercase">Estado:</label>
          <select
            value={item.status || '🔴 Pendiente'}
            onChange={(e) => {
              const newSt = e.target.value;
              let modista: string | undefined = undefined;
              if (newSt.includes('Raúl')) modista = 'RAUL';
              else if (newSt.includes('María')) modista = 'MARIA';
              else if (newSt.includes('Jesús')) modista = 'JESUS';
              else if (newSt.includes('Arturo')) modista = 'ARTURO';
              else if (newSt.includes('Otro')) modista = 'OTRO';
              onChange({
                ...item,
                status: newSt,
                modista: modista !== undefined ? modista : item.modista
              });
            }}
            className="text-xs font-black bg-white border border-gray-300 rounded px-2 py-1.5 text-ragucci-primary focus:outline-none focus:border-ragucci-gold cursor-pointer shadow-2xs"
          >
            {(item.channel === 'local' || (!item.channel && !(item.status || '').includes('Despachado'))) ? (
              <>
                <option value="🔴 Pendiente">🔴 Pendiente</option>
                <optgroup label="🟡 En Taller (Ajustes)">
                  <option value="🟡 En Taller (Raúl)">🟡 En Taller (Raúl)</option>
                  <option value="🟡 En Taller (María)">🟡 En Taller (María)</option>
                  <option value="🟡 En Taller (Jesús)">🟡 En Taller (Jesús)</option>
                  <option value="🟡 En Taller (Arturo)">🟡 En Taller (Arturo)</option>
                  <option value="🟡 En Taller (Otro)">🟡 En Taller (Otro)</option>
                </optgroup>
                <option value="🟢 Entregado">🟢 Entregado</option>
              </>
            ) : (
              <>
                <option value="🔴 Pendiente">🔴 Pendiente</option>
                <option value="📦 Despachado">📦 Despachado</option>
                <option value="🟢 Entregado">🟢 Entregado</option>
              </>
            )}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            const nextGift = !item.isGift;
            onChange({
              ...item,
              isGift: nextGift,
              salePrice: nextGift ? 0 : (item.salePrice !== undefined ? item.salePrice : item.price)
            });
          }}
          className={`p-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer border flex items-center gap-1 self-end mb-0.5 ${
            item.isGift
              ? 'bg-purple-700 text-white border-purple-800'
              : 'bg-purple-50 hover:bg-purple-100 text-purple-900 border-purple-300'
          }`}
          title="Marcar como Regalo / Cortesía"
        >
          <Gift className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{item.isGift ? '🎁 Regalo' : 'Regalo'}</span>
        </button>

        <button
          type="button"
          onClick={onRemove}
          className="p-2.5 text-red-600 hover:text-red-800 font-bold transition-colors cursor-pointer self-end mb-0.5"
          title="Quitar producto"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Fila 2: SELECCIÓN DE TALLE Y COLOR (CRÍTICO PARA CONTROL DE STOCK) */}
      <div className="bg-amber-50/90 border-2 border-amber-300 rounded-xl p-3.5 space-y-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-amber-200/80 pb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase text-ragucci-primary flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-ragucci-gold" />
              <span>Talle a Descontar de Stock:</span>
            </span>
            {item.size ? (
              <span className="bg-ragucci-primary text-ragucci-gold px-2.5 py-0.5 rounded-full font-black text-xs shadow-xs">
                Talle {item.size}
              </span>
            ) : (
              <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                ⚠️ Elige un talle abajo
              </span>
            )}
          </div>

          {stockAvailability && (
            <span className={`text-[10.5px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs ${
              stockAvailability.isAvailable && stockAvailability.stockQty > 0
                ? 'bg-emerald-100 text-emerald-950 border border-emerald-300'
                : 'bg-red-100 text-red-950 border border-red-300 animate-pulse'
            }`}>
              {stockAvailability.isAvailable && stockAvailability.stockQty > 0 ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-red-700" />
              )}
              <span>{stockAvailability.label}</span>
            </span>
          )}
        </div>

        {/* Botones de selección de Talle con indicador de stock */}
        <div>
          <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider block mb-1.5">
            Talles del Producto (clic para seleccionar):
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {availableSizesList.map((sVariant) => {
              const isSelected = (item.size || '').toLowerCase().trim() === sVariant.size.toLowerCase().trim();
              const qty = sVariant.quantity !== undefined ? sVariant.quantity : undefined;
              const hasQty = qty !== undefined;
              const hasStock = hasQty ? qty > 0 : true;

              return (
                <button
                  key={sVariant.size}
                  type="button"
                  onClick={() => onChange({ ...item, size: sVariant.size })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border shadow-2xs ${
                    isSelected
                      ? 'bg-ragucci-primary text-ragucci-gold border-ragucci-gold ring-2 ring-ragucci-gold font-black shadow-md scale-105'
                      : hasStock
                      ? 'bg-white text-gray-900 border-gray-300 hover:border-ragucci-gold hover:bg-amber-100/70 font-extrabold'
                      : 'bg-gray-100 text-gray-400 border-gray-200 hover:bg-gray-200'
                  }`}
                >
                  <span>Talle {sVariant.size}</span>
                  {hasQty && (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                      isSelected 
                        ? 'bg-ragucci-gold text-ragucci-primary font-black' 
                        : qty > 0 
                        ? 'bg-emerald-100 text-emerald-900 font-extrabold' 
                        : 'bg-gray-200 text-gray-500'
                    }`}>
                      {qty} u.
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowCustomSize(!showCustomSize)}
              className="text-xs text-ragucci-primary font-extrabold hover:underline px-2 py-1 cursor-pointer bg-white/80 border border-gray-300 rounded-lg"
            >
              {showCustomSize ? '✕ Cerrar talle manual' : '✏️ Talle manual...'}
            </button>
          </div>
        </div>

        {/* Input manual de Talle si no está en la lista */}
        {showCustomSize && (
          <div className="pt-1 flex items-center gap-2 bg-white p-2 rounded-lg border border-gray-200">
            <span className="text-[11px] font-bold text-gray-700">Talle personalizado:</span>
            <input
              type="text"
              placeholder="Ej: 58, 3XL, Especial..."
              value={item.size || ''}
              onChange={(e) => onChange({ ...item, size: e.target.value })}
              className="p-1.5 px-2.5 border border-gray-300 rounded text-xs font-black w-40 focus:outline-none focus:border-ragucci-gold bg-amber-50/50"
            />
          </div>
        )}

        {/* Campo de Color */}
        <div className="pt-2 border-t border-amber-200/80 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-black uppercase text-ragucci-primary shrink-0">
            <Palette className="w-3.5 h-3.5 text-ragucci-gold" />
            <span>Color / Tono:</span>
          </div>

          <input
            type="text"
            placeholder="Ej: Azul Marino, Negro, Gris..."
            value={item.color || ''}
            onChange={(e) => onChange({ ...item, color: e.target.value })}
            className="p-1.5 px-3 border border-gray-300 rounded-lg text-xs font-black flex-1 min-w-[140px] focus:outline-none focus:border-ragucci-gold bg-white"
          />

          {/* Sugerencias rápidas de colores */}
          <div className="flex flex-wrap items-center gap-1">
            {COMMON_COLORS.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChange({ ...item, color: c })}
                className={`text-[10px] font-extrabold px-2 py-1 rounded border transition-colors cursor-pointer ${
                  (item.color || '').toLowerCase() === c.toLowerCase()
                    ? 'bg-ragucci-primary text-ragucci-gold border-ragucci-gold'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Precios: Venta y Costo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-dashed border-gray-200">
        <div>
          <label className="block text-[11px] font-bold text-ragucci-primary-light mb-0.5 flex justify-between">
            <span>💰 Precio Cobrado al Cliente ($)</span>
            <span className="text-[10px] text-gray-400 font-normal">
              {item.isGift ? 'Regalo ($0)' : 'Venta x unidad'}
            </span>
          </label>
          <MoneyInput
            value={item.salePrice !== undefined ? item.salePrice : (item.price || 0)}
            onValueChange={(val) => onChange({ ...item, salePrice: val })}
            disabled={item.isGift}
          />
          {pastRtwReference && !item.isGift && (
            <div className="mt-1 flex items-center justify-between text-[10px] bg-amber-50 border border-amber-300 px-2 py-0.5 rounded shadow-2xs">
              <span className="text-amber-950 font-medium truncate">
                💡 {pastRtwReference.label}: <strong className="text-emerald-800">${formatMoney(pastRtwReference.price)}</strong>
              </span>
              <button
                type="button"
                onClick={() => onChange({ ...item, salePrice: pastRtwReference.price })}
                className="text-[9.5px] bg-amber-200 hover:bg-amber-300 text-amber-900 font-black px-1.5 py-0.2 rounded shrink-0 ml-1.5 transition-colors cursor-pointer"
                title="Copiar precio de referencia"
              >
                Usar precio
              </button>
            </div>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-bold text-gray-500 mb-0.5 flex justify-between">
            <span>🏷️ Costo Reposición / Inversión ($)</span>
            <span className="text-[10px] text-gray-400 font-normal">Costo x unidad</span>
          </label>
          <MoneyInput
            value={item.costPrice !== undefined ? item.costPrice : item.price}
            onValueChange={(val) => onChange({ ...item, costPrice: val, price: val })}
          />
        </div>
      </div>

      <div>
        <input
          type="text"
          placeholder="Detalle u observaciones opcionales (ej: Modista María, Botones dorados...)"
          value={item.notes || ''}
          onChange={(e) => onChange({ ...item, notes: e.target.value })}
          className="w-full p-2 border border-gray-200 rounded-lg text-xs text-gray-700 bg-gray-50 focus:outline-none focus:border-ragucci-gold font-medium"
        />
      </div>
    </div>
  );
};
