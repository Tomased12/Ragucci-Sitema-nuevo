import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Order, ExpensePaymentDetail, CashMovement, FabricSupplierPayment } from '../../types';
import { formatDate, formatMoney, getTodayString } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { MoneyInput } from '../common/MoneyInput';
import { ExpensePaymentModal, ExpensePaymentModalItem, ExpensePaymentConfirmData } from '../common/ExpensePaymentModal';
import { 
  Maximize2, 
  Search, 
  CheckCircle2, 
  AlertCircle, 
  Layers, 
  Plus, 
  Trash2, 
  DollarSign, 
  Calendar, 
  CreditCard, 
  Check, 
  Info,
  Building2,
  Wallet
} from 'lucide-react';

interface FabricItem {
  firestoreId?: string;
  key: string;
  client: string;
  garmentDesc: string;
  productNotes?: string;
  fabricCategory: 'Tela' | 'Forrería';
  colorOrCode?: string;
  provider: string;
  unifiedProvider: string;
  subLineBadge: string;
  date: string;
  amount: number;
  isPaid: boolean;
  note: string;
  order: Order;
  paymentDetails?: ExpensePaymentDetail;
  status?: string;
  catalogoTela?: string;
  ceruttiCalc?: any;
  redaCalc?: any;
}

interface FabricGroup {
  totalPending: number;
  totalPaid: number;
  totalAccumulated: number;
  totalLumpSumPaid: number;
  totalPaidCuts: number;
  items: FabricItem[];
  payments: FabricSupplierPayment[];
}

export const resolveFabricProvider = (
  rawProvider: string,
  category: 'Tela' | 'Forrería',
  catalogoTela?: string,
  garmentDesc?: string
): { unifiedProvider: string; subLineBadge: string } => {
  const prov = (rawProvider || '').trim();
  const provUpper = prov.toUpperCase();
  const descUpper = (garmentDesc || '').toUpperCase();
  const isCamisa = descUpper.includes('CAMISA');

  if (provUpper.includes('JUAN MARTÍN') || provUpper.includes('JUAN MARTIN') || provUpper.includes('CANCLINI')) {
    let sub = '✂️ Sastrería';
    if (provUpper.includes('CANCLINI') || isCamisa) {
      sub = '👔 Canclini (Camisería)';
    } else if (catalogoTela === 'Cerutti S130') {
      sub = '🇮🇹 Cerutti S130';
    }
    return { unifiedProvider: 'Juan Martín', subLineBadge: sub };
  }

  if (provUpper.includes('CAPETOWN') || provUpper.includes('ALBINI')) {
    let sub = '✂️ Sastrería (Telas)';
    if (category === 'Forrería') {
      sub = '🪡 Forrería Exclusiva';
    } else if (provUpper.includes('ALBINI') || isCamisa) {
      sub = '👔 Albini (Camisería)';
    } else if (catalogoTela === 'REDA') {
      sub = '🇮🇹 REDA MTM';
    } else if (catalogoTela === 'BARRINGTON') {
      sub = '🏴󠁧󠁢󠁥󠁮󠁧󠁿 Barrington';
    }
    return { unifiedProvider: 'Capetown', subLineBadge: sub };
  }

  if (provUpper.includes('COSTA') || provUpper.includes('DOURMEUIL') || provUpper.includes('PERU') || provUpper.includes('PERÚ')) {
    let sub = '✂️ Sastrería';
    if (provUpper.includes('PERU') || provUpper.includes('PERÚ') || isCamisa) {
      sub = '👔 Costa Perú (Camisería)';
    } else if (provUpper.includes('DOURMEUIL')) {
      sub = '✂️ Dourmeuil (Sastrería)';
    }
    return { unifiedProvider: 'Costa', subLineBadge: sub };
  }

  if (provUpper.includes('TESUR') || provUpper.includes('VITALE')) {
    return { unifiedProvider: 'Tesur (Vitale)', subLineBadge: '✂️ Vitale (Sastrería)' };
  }

  if (provUpper.includes('SCABAL')) {
    return { unifiedProvider: 'Scabal', subLineBadge: '✂️ Scabal (Sastrería)' };
  }

  if (provUpper.includes('RAGUCCI')) {
    return { unifiedProvider: 'RAGUCCI', subLineBadge: isCamisa ? '👔 Tela Propia (Camisería)' : '🧵 Tela Propia (Sastrería)' };
  }

  return { unifiedProvider: 'Otros Proveedores', subLineBadge: prov || 'Sin Especificar' };
};

export const getUnifiedPaymentProvider = (rawProvider: string): string => {
  const pUpper = (rawProvider || '').trim().toUpperCase();
  if (pUpper.includes('JUAN MARTÍN') || pUpper.includes('JUAN MARTIN') || pUpper.includes('CANCLINI')) return 'Juan Martín';
  if (pUpper.includes('CAPETOWN') || pUpper.includes('ALBINI')) return 'Capetown';
  if (pUpper.includes('COSTA') || pUpper.includes('DOURMEUIL') || pUpper.includes('PERU') || pUpper.includes('PERÚ')) return 'Costa';
  if (pUpper.includes('TESUR') || pUpper.includes('VITALE')) return 'Tesur (Vitale)';
  if (pUpper.includes('SCABAL')) return 'Scabal';
  if (pUpper.includes('RAGUCCI')) return 'RAGUCCI';
  return 'Otros Proveedores';
};

export const TelasDashboard: React.FC = () => {
  const { 
    orders, 
    fabricSupplierPayments = [],
    saveFabricSupplierPaymentData,
    removeFabricSupplierPaymentData,
    saveOrderData, 
    saveCashMovementData, 
    removeCashMovementData, 
    dolarBlueVenta,
    currentUser
  } = useApp();

  const [filterMonth, setFilterMonth] = useState('all');
  const [filterYear, setFilterYear] = useState(new Date().getFullYear().toString());
  const [filterPaymentStatus, setFilterPaymentStatus] = useState<'all' | 'pending' | 'paid'>('all');

  const [selectedProviderModal, setSelectedProviderModal] = useState<string | null>(null);
  const [providerModalTab, setProviderModalTab] = useState<'cortes' | 'pagos'>('cortes');
  const [modalSearchTerm, setModalSearchTerm] = useState('');
  const [modalSubLineFilter, setModalSubLineFilter] = useState<string>('all');

  // Payment Modal State for individual cut
  const [paymentModalItem, setPaymentModalItem] = useState<ExpensePaymentModalItem | null>(null);
  const [activeFabricItemForPayment, setActiveFabricItemForPayment] = useState<FabricItem | null>(null);

  // Cut Action Selection Modal (Mark as rendered vs Pay with cash movement)
  const [cutActionModalItem, setCutActionModalItem] = useState<FabricItem | null>(null);

  // Lump Sum Supplier Payment Modal State
  const [showLumpSumModal, setShowLumpSumModal] = useState(false);
  const [lumpSumProvider, setLumpSumProvider] = useState<string>('Juan Martín');
  const [lumpSumAmount, setLumpSumAmount] = useState<number>(0);
  const [lumpSumDate, setLumpSumDate] = useState<string>(() => getTodayString());
  const [lumpSumAccount, setLumpSumAccount] = useState<'banco' | 'efectivo' | 'dolar'>('banco');
  const [lumpSumNote, setLumpSumNote] = useState<string>('');
  const [lumpSumDescontarDeCaja, setLumpSumDescontarDeCaja] = useState<boolean>(true);
  const [isSubmittingLumpSum, setIsSubmittingLumpSum] = useState<boolean>(false);

  const filteredOrders = orders.filter((o) => {
    const d = new Date(o.date + 'T12:00:00');
    const matchYear = d.getFullYear().toString() === filterYear;
    const matchMonth = filterMonth === 'all' || (d.getMonth() + 1).toString() === filterMonth;
    return matchYear && matchMonth;
  });

  const filteredSupplierPayments = fabricSupplierPayments.filter((p) => {
    if (!p.date) return true;
    const d = new Date(p.date + 'T12:00:00');
    const matchYear = d.getFullYear().toString() === filterYear;
    const matchMonth = filterMonth === 'all' || (d.getMonth() + 1).toString() === filterMonth;
    return matchYear && matchMonth;
  });

  const dataProveedores: Record<string, FabricGroup> = {
    'Juan Martín': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidCuts: 0, items: [], payments: [] },
    'Capetown': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidCuts: 0, items: [], payments: [] },
    'Costa': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidCuts: 0, items: [], payments: [] },
    'Tesur (Vitale)': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidCuts: 0, items: [], payments: [] },
    'Scabal': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidCuts: 0, items: [], payments: [] },
    'RAGUCCI': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidCuts: 0, items: [], payments: [] },
    'Otros Proveedores': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidCuts: 0, items: [], payments: [] }
  };

  // 1. Distribute fabric & lining items to provider groups
  filteredOrders.forEach((o) => {
    const clientName = o.client || 'Cliente sin nombre';
    const paidMap = o.paidTelasMap || {};
    const notesMap = o.telaNotesMap || {};
    const paymentDetailsMap = o.telaPaymentDetailsMap || {};
    const orderDate = o.date;

    if (o.products && o.products.length > 0) {
      o.products.forEach((p, pIdx) => {
        const desc = p.description || 'Prenda';
        const color = p.color || '';

        // 1. Costo de Tela
        if (p.costs && p.costs.telas > 0 && !p.costs.noTelas) {
          const rawProvName = p.proveedorTela || 'Otros Proveedores';
          const { unifiedProvider, subLineBadge } = resolveFabricProvider(rawProvName, 'Tela', p.catalogoTela, desc);
          const key = `${o.firestoreId || o.id}_p${pIdx}_tela`;
          const isPaid = !!paidMap[key];
          const note = notesMap[key] || '';
          
          let amount = p.costs.telas;
          const isCerutti = p.catalogoTela === 'Cerutti S130' || !!p.ceruttiCalc;
          let activeCeruttiCalc = p.ceruttiCalc;

          if (isCerutti) {
            const dBlueRate = p.ceruttiCalc?.dolarBlue || (dolarBlueVenta ? Math.round(dolarBlueVenta) : 1350);
            if (p.ceruttiCalc?.totalARS && p.ceruttiCalc.totalARS > 5000) {
              amount = p.ceruttiCalc.totalARS;
            } else if (p.ceruttiCalc?.totalUSD && (amount <= p.ceruttiCalc.totalUSD * 2 || amount < 5000)) {
              amount = Math.round(p.ceruttiCalc.totalUSD * dBlueRate);
            } else if (amount < 5000) {
              amount = Math.round(amount * dBlueRate);
            }

            if (activeCeruttiCalc) {
              activeCeruttiCalc = {
                ...activeCeruttiCalc,
                dolarBlue: dBlueRate,
                totalARS: amount,
                totalUSD: activeCeruttiCalc.totalUSD || (p.costs.telas < 5000 ? p.costs.telas : Number((amount / dBlueRate).toFixed(2)))
              };
            }
          }

          const fabricItem: FabricItem = {
            firestoreId: o.firestoreId,
            key,
            client: clientName,
            garmentDesc: desc,
            productNotes: p.notes || '',
            fabricCategory: 'Tela',
            colorOrCode: p.redaCalc?.itemCode
              ? `${color ? `${color} · ` : ''}REDA: ${p.redaCalc.itemCode} (${p.redaCalc.book})`
              : activeCeruttiCalc?.codigoTela
              ? `${color ? `${color} · ` : ''}Cód: ${activeCeruttiCalc.codigoTela}`
              : color,
            provider: rawProvName,
            unifiedProvider,
            subLineBadge,
            date: orderDate,
            amount,
            isPaid,
            note,
            order: o,
            paymentDetails: paymentDetailsMap[key],
            status: p.status || o.status || '🔴 Pendiente',
            catalogoTela: p.catalogoTela,
            ceruttiCalc: activeCeruttiCalc,
            redaCalc: p.redaCalc
          };

          const targetGroup = dataProveedores[unifiedProvider] || dataProveedores['Otros Proveedores'];
          targetGroup.items.push(fabricItem);
          targetGroup.totalAccumulated += amount;
          if (isPaid) {
            targetGroup.totalPaidCuts += amount;
          }
        }

        // 2. Costo de Forrería
        if (p.costs && p.costs.forreria > 0 && !p.costs.noForreria) {
          const rawProvName = p.proveedorForreria || 'Capetown';
          const { unifiedProvider, subLineBadge } = resolveFabricProvider(rawProvName, 'Forrería', undefined, desc);
          const key = `${o.firestoreId || o.id}_p${pIdx}_forreria`;
          const isPaid = !!paidMap[key];
          const note = notesMap[key] || '';
          const amount = p.costs.forreria;

          const fabricItem: FabricItem = {
            firestoreId: o.firestoreId,
            key,
            client: clientName,
            garmentDesc: `${desc} (Forrería)`,
            productNotes: p.notes || '',
            fabricCategory: 'Forrería',
            colorOrCode: p.colorForreria ? (p.codigoForreria ? `${p.colorForreria} (Cód: ${p.codigoForreria})` : p.colorForreria) : (p.codigoForreria ? `Cód: ${p.codigoForreria}` : color),
            provider: rawProvName,
            unifiedProvider,
            subLineBadge,
            date: orderDate,
            amount,
            isPaid,
            note,
            order: o,
            paymentDetails: paymentDetailsMap[key],
            status: p.statusForreria || '🔴 Falta Pedir Forrería'
          };

          const targetGroup = dataProveedores[unifiedProvider] || dataProveedores['Otros Proveedores'];
          targetGroup.items.push(fabricItem);
          targetGroup.totalAccumulated += amount;
          if (isPaid) {
            targetGroup.totalPaidCuts += amount;
          }
        }
      });
    }
  });

  // 2. Distribute lump sum payments to provider groups
  filteredSupplierPayments.forEach((payment) => {
    const rawProvName = payment.provider || 'Otros Proveedores';
    const unifiedProv = getUnifiedPaymentProvider(rawProvName);
    const targetGroup = dataProveedores[unifiedProv] || dataProveedores['Otros Proveedores'];
    targetGroup.payments.push(payment);
    targetGroup.totalLumpSumPaid += (payment.amount || 0);
  });

  // 3. Calculate Final Paid and Pending totals for each supplier
  Object.keys(dataProveedores).forEach((provName) => {
    const group = dataProveedores[provName];
    // Sort payments from most recent to oldest
    group.payments.sort((a, b) => new Date(b.date + 'T12:00:00').getTime() - new Date(a.date + 'T12:00:00').getTime());
    
    // Sort fabric items from newest to oldest
    group.items.sort((a, b) => new Date(b.date + 'T12:00:00').getTime() - new Date(a.date + 'T12:00:00').getTime());

    // Calculate total paid from all marked cuts as well as direct caja payments
    let totalPaidAllCuts = 0;
    let totalDirectPaidFromCaja = 0;
    group.items.forEach((it) => {
      if (it.isPaid) {
        totalPaidAllCuts += it.amount;
        const isRenderedOnAccount = it.paymentDetails?.descontarDeCaja === false && it.paymentDetails?.note?.includes('Rendido a cuenta');
        if (!isRenderedOnAccount) {
          totalDirectPaidFromCaja += it.amount;
        }
      }
    });

    group.totalPaidCuts = totalPaidAllCuts;
    // Total Pagado = Máximo entre (Cortes marcados como pagados) y (Pagos a cuenta registrados + Pagos individuales de caja)
    group.totalPaid = Math.max(totalPaidAllCuts, group.totalLumpSumPaid + totalDirectPaidFromCaja);
    // Saldo Pendiente = Total Compras - Total Pagado
    group.totalPending = Math.max(0, group.totalAccumulated - group.totalPaid);
  });

  // Global KPIs
  let globalPending = 0;
  let globalPaid = 0;
  let globalTotal = 0;

  Object.values(dataProveedores).forEach((g) => {
    globalPending += g.totalPending;
    globalPaid += g.totalPaid;
    globalTotal += g.totalAccumulated;
  });

  // Handlers for Lump Sum Payment
  const openLumpSumModal = (providerName: string) => {
    setLumpSumProvider(providerName);
    setLumpSumAmount(0);
    setLumpSumDate(getTodayString());
    setLumpSumAccount('banco');
    setLumpSumNote('');
    setLumpSumDescontarDeCaja(true);
    setShowLumpSumModal(true);
  };

  const handleSaveLumpSumPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lumpSumAmount || lumpSumAmount <= 0) {
      alert('Por favor ingresa un monto válido mayor a 0.');
      return;
    }

    try {
      setIsSubmittingLumpSum(true);
      let movementId: string | undefined = undefined;

      // 1. Create Cash Movement if requested
      if (lumpSumDescontarDeCaja) {
        movementId = Date.now().toString();
        const newMov: CashMovement = {
          id: movementId,
          date: lumpSumDate,
          createdAt: Date.now(),
          type: 'egreso',
          amount: lumpSumAmount,
          account: lumpSumAccount,
          category: `🧵 Telas: ${lumpSumProvider}`,
          description: `Pago a cuenta Telas (${lumpSumProvider})${lumpSumNote ? `: ${lumpSumNote}` : ''}`,
          clientOrRef: lumpSumProvider
        };
        await saveCashMovementData(newMov);
      }

      // 2. Create FabricSupplierPayment
      const newPayment: FabricSupplierPayment = {
        id: Date.now().toString(),
        provider: lumpSumProvider,
        date: lumpSumDate,
        amount: lumpSumAmount,
        account: lumpSumAccount,
        notes: lumpSumNote.trim(),
        descontarDeCaja: lumpSumDescontarDeCaja,
        movementId,
        createdAt: Date.now()
      };

      await saveFabricSupplierPaymentData(newPayment);
      setShowLumpSumModal(false);
      setIsSubmittingLumpSum(false);
    } catch (err) {
      console.error('Error al guardar pago a proveedor:', err);
      alert('Error al guardar el pago a proveedor.');
      setIsSubmittingLumpSum(false);
    }
  };

  const handleDeleteLumpSumPayment = async (payment: FabricSupplierPayment) => {
    if (!confirm(`¿Deseas anular el pago de $${formatMoney(payment.amount)} a ${payment.provider}? Si se descontó de caja, se reintegrará automáticamente.`)) {
      return;
    }

    try {
      if (payment.movementId) {
        await removeCashMovementData(payment.movementId);
      }
      const paymentId = payment.firestoreId || payment.id;
      await removeFabricSupplierPaymentData(paymentId);
    } catch (e) {
      console.error('Error al eliminar pago a proveedor:', e);
      alert('Error al eliminar el pago.');
    }
  };

  // Handlers for Individual Cuts
  const handleCutClick = (item: FabricItem) => {
    if (!item.isPaid) {
      // Open selection modal: mark as rendered vs pay with cash deduction
      setCutActionModalItem(item);
    } else {
      // Toggle back to Pending
      handleToggleCutToPending(item);
    }
  };

  const handleMarkCutAsRendered = async (item: FabricItem) => {
    // Mark as paid WITHOUT creating a new cash movement (useful when paid via lump sum)
    const currentPaidMap = item.order.paidTelasMap || {};
    const newPaidMap = { ...currentPaidMap, [item.key]: true };

    const currentDetailsMap = {
      ...(item.order.telaPaymentDetailsMap || {}),
      [item.key]: {
        date: getTodayString(),
        account: 'banco' as const,
        amount: item.amount,
        note: 'Rendido a cuenta / Pago por monto',
        descontarDeCaja: false
      }
    };

    const updatedOrder: Order = {
      ...item.order,
      paidTelasMap: newPaidMap,
      telaPaymentDetailsMap: currentDetailsMap
    };

    try {
      await saveOrderData(updatedOrder, item.order.firestoreId);
      setCutActionModalItem(null);
    } catch (e) {
      alert('Error al actualizar el estado del corte.');
    }
  };

  const handleStartCutExpensePayment = (item: FabricItem) => {
    setCutActionModalItem(null);
    setPaymentModalItem({
      title: `Pago a Proveedor: ${item.provider}`,
      client: item.client,
      detail: `${item.garmentDesc} - ${item.fabricCategory}`,
      providerOrWorkshop: item.provider,
      amount: item.amount,
      categoryType: 'tela'
    });
    setActiveFabricItemForPayment(item);
  };

  const handleToggleCutToPending = async (item: FabricItem) => {
    if (confirm(`¿Deseas marcar este corte de $${formatMoney(item.amount)} de tela a ${item.provider} (${item.client}) nuevamente como 🔴 PENDIENTE?`)) {
      const details = item.order.telaPaymentDetailsMap?.[item.key];
      if (details?.movementId) {
        try {
          await removeCashMovementData(details.movementId);
        } catch (e) {
          console.warn("No se pudo borrar el movimiento de caja:", e);
        }
      }

      const currentPaidMap = item.order.paidTelasMap || {};
      const newPaidMap = { ...currentPaidMap, [item.key]: false };

      const currentDetailsMap = { ...(item.order.telaPaymentDetailsMap || {}) };
      delete currentDetailsMap[item.key];

      const updatedOrder: Order = {
        ...item.order,
        paidTelasMap: newPaidMap,
        telaPaymentDetailsMap: currentDetailsMap
      };

      try {
        await saveOrderData(updatedOrder, item.order.firestoreId);
      } catch (e) {
        alert("Error al revertir el estado del corte.");
      }
    }
  };

  const handleConfirmFabricPayment = async (data: ExpensePaymentConfirmData) => {
    if (!activeFabricItemForPayment) return;
    const it = activeFabricItemForPayment;
    let movementId: string | undefined = undefined;

    try {
      if (data.descontarDeCaja) {
        movementId = Date.now().toString();
        const newMov: CashMovement = {
          id: movementId,
          date: data.date,
          createdAt: Date.now(),
          type: 'egreso',
          amount: it.amount,
          account: data.account,
          category: `🧵 Telas: ${it.provider}`,
          description: `Pago Telas (${it.provider}): ${it.client} - ${it.garmentDesc}${data.note ? ` [${data.note}]` : ''}`,
          clientOrRef: it.client
        };
        await saveCashMovementData(newMov);
      }

      const currentPaidMap = it.order.paidTelasMap || {};
      const newPaidMap = { ...currentPaidMap, [it.key]: true };

      const currentDetailsMap = {
        ...(it.order.telaPaymentDetailsMap || {}),
        [it.key]: {
          date: data.date,
          account: data.account,
          movementId,
          amount: it.amount,
          note: data.note,
          descontarDeCaja: data.descontarDeCaja
        }
      };

      let currentNotesMap = { ...(it.order.telaNotesMap || {}) };
      if (data.note) {
        currentNotesMap[it.key] = data.note;
      }

      const updatedOrder: Order = {
        ...it.order,
        paidTelasMap: newPaidMap,
        telaPaymentDetailsMap: currentDetailsMap,
        telaNotesMap: currentNotesMap
      };

      await saveOrderData(updatedOrder, it.order.firestoreId);
      setActiveFabricItemForPayment(null);
      setPaymentModalItem(null);
    } catch (e) {
      alert("Error al guardar el pago de la tela.");
    }
  };

  const handleSaveNote = async (item: FabricItem, newNote: string) => {
    const { order, key } = item;
    const currentNotesMap = order.telaNotesMap || {};
    const newNotesMap = { ...currentNotesMap, [key]: newNote };

    const updatedOrder: Order = {
      ...order,
      telaNotesMap: newNotesMap
    };

    try {
      await saveOrderData(updatedOrder, order.firestoreId);
    } catch (e) {
      console.error("Error al guardar la nota:", e);
    }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-md border border-ragucci-border space-y-6">
      {/* Header Title & Global Balances */}
      <div className="flex flex-wrap items-center justify-between border-b-2 border-ragucci-gold pb-3 gap-3">
        <div>
          <h2 className="text-lg md:text-xl font-extrabold uppercase text-ragucci-primary tracking-wide flex items-center gap-2">
            <Layers className="w-5 h-5 text-ragucci-gold" />
            <span>Gestión de Pagos a Proveedores de Telas y Forrerías</span>
          </h2>
          <p className="text-xs text-gray-500 font-medium">
            Control de cuenta corriente por montos entregados, saldo pendiente y estado operativo de cortes por cliente.
          </p>
        </div>

        {/* Global Summary Badge */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="bg-red-50 border border-red-200 px-3.5 py-1.5 rounded-xl text-right shadow-2xs">
            <span className="text-[10px] font-black uppercase text-red-700 block">Total Pendiente Telas</span>
            <span className="text-base font-black text-red-700">${formatMoney(globalPending)}</span>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-xl text-right shadow-2xs">
            <span className="text-[10px] font-black uppercase text-emerald-700 block">Total Pagado / Entregado</span>
            <span className="text-base font-black text-emerald-700">${formatMoney(globalPaid)}</span>
          </div>

          <div className="bg-gray-100 border border-gray-200 px-3.5 py-1.5 rounded-xl text-right shadow-2xs hidden sm:block">
            <span className="text-[10px] font-black uppercase text-gray-600 block">Total Compras Período</span>
            <span className="text-base font-black text-ragucci-primary">${formatMoney(globalTotal)}</span>
          </div>
        </div>
      </div>

      {/* Filter Period & Payment Status Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-200 text-xs">
        <div>
          <label className="block text-[11px] font-bold text-ragucci-primary-light mb-1">Filtrar por Mes</label>
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="w-full p-2 border border-gray-300 rounded font-semibold bg-white focus:outline-none focus:border-ragucci-gold"
          >
            <option value="all">Todos los meses (Año completo)</option>
            <option value="1">Enero</option><option value="2">Febrero</option><option value="3">Marzo</option>
            <option value="4">Abril</option><option value="5">Mayo</option><option value="6">Junio</option>
            <option value="7">Julio</option><option value="8">Agosto</option><option value="9">Septiembre</option>
            <option value="10">Octubre</option><option value="11">Noviembre</option><option value="12">Diciembre</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-ragucci-primary-light mb-1">Filtrar por Año</label>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="w-full p-2 border border-gray-300 rounded font-semibold bg-white focus:outline-none focus:border-ragucci-gold"
          >
            <option value="2025">2025</option>
            <option value="2026">2026</option>
            <option value="2027">2027</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-ragucci-primary-light mb-1">Estado de Pago Telas</label>
          <select
            value={filterPaymentStatus}
            onChange={(e) => setFilterPaymentStatus(e.target.value as any)}
            className="w-full p-2 border border-gray-300 rounded font-bold bg-white focus:outline-none focus:border-ragucci-gold text-ragucci-primary cursor-pointer"
          >
            <option value="all">🔍 Mostrar Compras Pendientes y Pagadas</option>
            <option value="pending">🔴 Solo Pendientes de Pago</option>
            <option value="paid">🟢 Solo Telas Pagadas</option>
          </select>
        </div>
      </div>

      {/* Grid Cards of Fabric Suppliers */}
      {(() => {
        const allProviderKeys = Object.keys(dataProveedores);
        const pendingDebtProviders = allProviderKeys
          .filter(p => dataProveedores[p].totalPending > 0)
          .sort((a, b) => dataProveedores[b].totalPending - dataProveedores[a].totalPending);

        const settledZeroProviders = allProviderKeys
          .filter(p => dataProveedores[p].totalPending === 0)
          .sort((a, b) => dataProveedores[b].totalAccumulated - dataProveedores[a].totalAccumulated);

        return (
          <div className="space-y-8">
            {/* 1. SECCIÓN PRINCIPAL: PROVEEDORES CON SALDO PENDIENTE */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
                <h3 className="text-sm font-extrabold uppercase text-ragucci-primary flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600" />
                  <span>Proveedores con Saldo Pendiente de Pago ({pendingDebtProviders.length})</span>
                </h3>
                {pendingDebtProviders.length > 0 && (
                  <span className="text-[11px] font-black text-red-700 bg-red-50 border border-red-200 px-3 py-0.5 rounded-full">
                    Total a Pagar: ${formatMoney(pendingDebtProviders.reduce((acc, p) => acc + dataProveedores[p].totalPending, 0))}
                  </span>
                )}
              </div>

              {pendingDebtProviders.length === 0 ? (
                <div className="bg-emerald-50/80 border-2 border-emerald-300 rounded-xl p-6 text-center shadow-xs space-y-1">
                  <span className="text-2xl">🎉</span>
                  <h4 className="text-sm font-black text-emerald-950 uppercase">¡Todos los proveedores están al día!</h4>
                  <p className="text-xs text-emerald-800 font-medium">No hay compras ni fletes de telas pendientes de pago en el período seleccionado ($0 deuda).</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {pendingDebtProviders.map((provName) => {
                    const group = dataProveedores[provName];
                    const hasItems = group.items.length > 0 || group.payments.length > 0;
                    const displayItems = group.items.filter((item) => {
                      if (filterPaymentStatus === 'pending') return !item.isPaid;
                      if (filterPaymentStatus === 'paid') return item.isPaid;
                      return true;
                    });

                    return (
                      <div
                        key={provName}
                        className="border-2 border-amber-300 bg-white rounded-xl p-4 transition-all shadow-xs hover:shadow-md flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between border-b border-gray-200 pb-2 mb-3">
                            <h3 className="font-extrabold text-sm uppercase text-ragucci-primary tracking-wide flex items-center gap-1.5">
                              <span>🧵 {provName}</span>
                            </h3>
                            <div className="flex items-center gap-1.5">
                              {group.payments.length > 0 && (
                                <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full" title={`${group.payments.length} pago(s) por monto registrados`}>
                                  💳 {group.payments.length} pago(s)
                                </span>
                              )}
                              <span className="text-[10px] font-extrabold bg-ragucci-primary text-ragucci-gold px-2 py-0.5 rounded-full">
                                {group.items.length} corte(s)
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1.5 text-xs mb-4">
                            <div className="flex justify-between items-center bg-red-50 p-2.5 rounded-lg border border-red-100 font-extrabold">
                              <span className="text-red-900 text-[11px] uppercase">Saldo Pendiente:</span>
                              <span className="text-red-700 text-sm font-black">${formatMoney(group.totalPending)}</span>
                            </div>

                            <div className="flex justify-between items-center bg-emerald-50 p-2 rounded-lg border border-emerald-100 font-extrabold">
                              <span className="text-emerald-900 text-[11px] uppercase">
                                {group.totalLumpSumPaid > 0 ? 'Total Pagos / Entregas:' : 'Saldado / Pagado:'}
                              </span>
                              <span className="text-emerald-700 text-xs font-black">${formatMoney(group.totalPaid)}</span>
                            </div>

                            <div className="flex justify-between items-center px-2 py-1 text-[11px] text-gray-500 font-medium">
                              <span>Total Compras / Encargos:</span>
                              <span className="font-bold text-ragucci-primary">${formatMoney(group.totalAccumulated)}</span>
                            </div>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="space-y-2 mt-2">
                          <button
                            type="button"
                            onClick={() => openLumpSumModal(provName)}
                            className="w-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black py-2 px-3 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 text-emerald-200" />
                            <span>➕ Registrar Pago por Monto</span>
                          </button>

                          {hasItems ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProviderModal(provName);
                                setProviderModalTab('cortes');
                                setModalSearchTerm('');
                                setModalSubLineFilter('all');
                              }}
                              className="w-full bg-ragucci-primary hover:bg-ragucci-primary-light text-ragucci-gold text-xs font-black py-2 px-3 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                              <span>Ver Detalle y Cortes ({displayItems.length})</span>
                            </button>
                          ) : (
                            <div className="text-[11px] text-center text-gray-400 italic py-1">
                              Sin compras asignadas en este período
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. SECCIÓN AL FINAL: PROVEEDORES AL DÍA / SALDO $0 (COMPACTOS / NO DESPLEGADOS) */}
            {settledZeroProviders.length > 0 && (
              <div className="pt-6 border-t-2 border-dashed border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-xs font-black uppercase tracking-wide text-gray-600">
                      Proveedores al Día / Saldo $0 ({settledZeroProviders.length})
                    </h3>
                  </div>
                  <span className="text-[10px] font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                    Compacto
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {settledZeroProviders.map((provName) => {
                    const group = dataProveedores[provName];
                    const hasItems = group.items.length > 0 || group.payments.length > 0;
                    const displayItems = group.items.filter((item) => {
                      if (filterPaymentStatus === 'pending') return !item.isPaid;
                      if (filterPaymentStatus === 'paid') return item.isPaid;
                      return true;
                    });

                    return (
                      <div
                        key={provName}
                        className="bg-gray-50/70 hover:bg-white border border-gray-200 hover:border-gray-300 rounded-xl p-3 transition-all flex items-center justify-between gap-2 shadow-2xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className="font-extrabold text-xs text-ragucci-primary truncate">
                              🧵 {provName}
                            </span>
                            {group.items.length > 0 && (
                              <span className="text-[9.5px] font-black bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded-full shrink-0">
                                {group.items.length} corte(s)
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-gray-500 font-medium truncate">
                            {hasItems ? (
                              <span className="text-emerald-700 font-bold">
                                Saldado: ${formatMoney(group.totalPaid)}
                              </span>
                            ) : (
                              <span className="italic text-gray-400">Sin movimientos en período</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openLumpSumModal(provName)}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-black py-1 px-2 rounded-md transition-colors cursor-pointer"
                            title="Registrar pago / entrega"
                          >
                            + Pago
                          </button>
                          {hasItems && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProviderModal(provName);
                                setProviderModalTab('cortes');
                                setModalSearchTerm('');
                                setModalSubLineFilter('all');
                              }}
                              className="bg-ragucci-primary hover:bg-ragucci-primary-light text-ragucci-gold text-[10px] font-black py-1 px-2 rounded-md transition-colors cursor-pointer"
                              title="Ver detalle de cortes"
                            >
                              Ver ({displayItems.length})
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* MODAL: DETALLE Y GESTION POR PROVEEDOR DE TELAS */}
      {selectedProviderModal && (
        <Modal
          isOpen={!!selectedProviderModal}
          onClose={() => setSelectedProviderModal(null)}
          title={`🧵 Cuenta Corriente: ${selectedProviderModal}`}
          maxWidth="max-w-5xl"
        >
          {(() => {
            const group = dataProveedores[selectedProviderModal] || { 
              totalPending: 0, 
              totalPaid: 0, 
              totalAccumulated: 0, 
              totalLumpSumPaid: 0,
              totalPaidCuts: 0,
              items: [], 
              payments: [] 
            };

            const availableSubLines = Array.from(new Set(group.items.map(it => it.subLineBadge).filter(Boolean)));

            const modalItems = group.items.filter((item) => {
              const matchesStatus =
                filterPaymentStatus === 'pending'
                  ? !item.isPaid
                  : filterPaymentStatus === 'paid'
                  ? item.isPaid
                  : true;

              const search = modalSearchTerm.toLowerCase().trim();
              const matchesSearch =
                !search ||
                item.client.toLowerCase().includes(search) ||
                item.garmentDesc.toLowerCase().includes(search) ||
                (item.subLineBadge && item.subLineBadge.toLowerCase().includes(search)) ||
                (item.colorOrCode && item.colorOrCode.toLowerCase().includes(search)) ||
                (item.productNotes && item.productNotes.toLowerCase().includes(search)) ||
                (item.note && item.note.toLowerCase().includes(search));

              const matchesSubLine =
                modalSubLineFilter === 'all' || item.subLineBadge === modalSubLineFilter;

              return matchesStatus && matchesSearch && matchesSubLine;
            });

            return (
              <div className="space-y-4 text-xs">
                {/* Modal KPI Header */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-ragucci-primary text-white p-3.5 rounded-xl border border-ragucci-gold">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-ragucci-gold-light block">Saldo Pendiente</span>
                    <strong className="text-xl font-black text-red-400">${formatMoney(group.totalPending)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-ragucci-gold-light block">Total Pagado / Entregado</span>
                    <strong className="text-xl font-black text-emerald-400">${formatMoney(group.totalPaid)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-ragucci-gold-light block">Total Compras del Período</span>
                    <strong className="text-xl font-black text-ragucci-gold">${formatMoney(group.totalAccumulated)}</strong>
                  </div>
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => openLumpSumModal(selectedProviderModal)}
                      className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs py-2.5 px-3 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>➕ Cargar Pago</span>
                    </button>
                  </div>
                </div>

                {/* Sub-Tabs: Cortes vs Historial de Pagos */}
                <div className="flex border-b border-gray-200 gap-2">
                  <button
                    type="button"
                    onClick={() => setProviderModalTab('cortes')}
                    className={`pb-2 px-3 font-extrabold text-xs uppercase flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                      providerModalTab === 'cortes'
                        ? 'border-ragucci-primary text-ragucci-primary font-black'
                        : 'border-transparent text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <span>📋 Cortes por Cliente ({group.items.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProviderModalTab('pagos')}
                    className={`pb-2 px-3 font-extrabold text-xs uppercase flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                      providerModalTab === 'pagos'
                        ? 'border-ragucci-primary text-ragucci-primary font-black'
                        : 'border-transparent text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>💳 Historial de Pagos al Proveedor ({group.payments.length})</span>
                  </button>
                </div>

                {providerModalTab === 'cortes' && (
                  <div className="space-y-3">
                    {/* Special Prestige S130 Freight Banner for Juan Martín */}
                    {(() => {
                      const ceruttiItems = group.items.filter(it => it.catalogoTela === 'Cerutti S130' || it.ceruttiCalc);
                      if (ceruttiItems.length === 0) return null;

                      const totalMetros = ceruttiItems.reduce((acc, it) => acc + (it.ceruttiCalc?.metros || 0), 0);
                      const totalPesoKg = Number((totalMetros * 0.24).toFixed(3));
                      const totalFleteUSD = Number((totalMetros * 9.60).toFixed(2));

                      return (
                        <div className="bg-gradient-to-r from-amber-50 to-stone-50 border-2 border-ragucci-gold rounded-xl p-3 shadow-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ragucci-gold/40 pb-2 mb-2">
                            <div className="flex items-center gap-2">
                              <span className="text-lg">🇮🇹</span>
                              <div>
                                <h4 className="text-xs font-black uppercase text-ragucci-primary">
                                  Catálogo Cerutti Prestige Super 130'S (Juan Martín)
                                </h4>
                                <p className="text-[10px] text-gray-500 font-bold">
                                  Regla de Envío Internacional: 0.24 kg/mt · $40.00 USD/kg ($9.60 USD/mt)
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-black bg-ragucci-primary text-ragucci-gold px-2.5 py-1 rounded-full uppercase">
                              {ceruttiItems.length} Corte(s) Cerutti
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-center text-xs">
                            <div className="bg-white p-2 rounded-lg border border-ragucci-gold/30">
                              <span className="text-[9.5px] font-bold text-gray-500 uppercase block">Metros Totales</span>
                              <span className="text-sm font-black text-ragucci-primary">{totalMetros.toFixed(2)} mt</span>
                            </div>
                            <div className="bg-white p-2 rounded-lg border border-ragucci-gold/30">
                              <span className="text-[9.5px] font-bold text-gray-500 uppercase block">Peso Estimado Total</span>
                              <span className="text-sm font-black text-ragucci-primary">{totalPesoKg.toFixed(3)} kg</span>
                            </div>
                            <div className="bg-white p-2 rounded-lg border border-amber-300">
                              <span className="text-[9.5px] font-bold text-amber-900 uppercase block">Flete Total por Peso</span>
                              <span className="text-sm font-black text-amber-800">${totalFleteUSD.toFixed(2)} USD</span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Filter Pills for Multiple Sub-Lines (e.g. Canclini vs Cerutti vs Sastrería) */}
                    {availableSubLines.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 p-2 bg-gray-50 rounded-lg border border-gray-200">
                        <span className="text-[10px] font-black text-gray-500 uppercase mr-1">Filtrar Línea / Detalle:</span>
                        <button
                          type="button"
                          onClick={() => setModalSubLineFilter('all')}
                          className={`px-2 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                            modalSubLineFilter === 'all'
                              ? 'bg-ragucci-primary text-ragucci-gold font-black shadow-2xs'
                              : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
                          }`}
                        >
                          Todos ({group.items.length})
                        </button>
                        {availableSubLines.map(sub => {
                          const count = group.items.filter(it => it.subLineBadge === sub).length;
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => setModalSubLineFilter(sub)}
                              className={`px-2 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                                modalSubLineFilter === sub
                                  ? 'bg-purple-800 text-white font-black shadow-2xs'
                                  : 'bg-white text-purple-900 hover:bg-purple-50 border border-purple-200'
                              }`}
                            >
                              {sub} ({count})
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Search Bar inside Modal */}
                    <div className="relative">
                      <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Buscar por cliente, prenda, tipo de tela o código..."
                        value={modalSearchTerm}
                        onChange={(e) => setModalSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-ragucci-gold"
                      />
                    </div>

                    {/* Table of Fabric Purchases */}
                    {modalItems.length === 0 ? (
                      <p className="text-center text-gray-500 py-8 italic">
                        No se encontraron telas encargadas con los filtros seleccionados.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-gray-200 max-h-[55vh]">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-ragucci-primary text-ragucci-gold font-extrabold uppercase text-[10px] tracking-wider sticky top-0 z-10">
                            <tr>
                              <th className="py-2.5 px-3">Fecha</th>
                              <th className="py-2.5 px-3">Cliente</th>
                              <th className="py-2.5 px-3">Prenda & Línea / Insumo</th>
                              <th className="py-2.5 px-3">Tono / Código / Desglose</th>
                              <th className="py-2.5 px-3 text-right">Costo Total ($)</th>
                              <th className="py-2.5 px-3 text-center">Estado de Pago</th>
                              <th className="py-2.5 px-3">Notas</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200">
                            {modalItems.map((item) => (
                              <tr key={item.key} className="hover:bg-amber-50/50 transition-colors">
                                <td className="py-2.5 px-3 whitespace-nowrap font-medium text-gray-600">
                                  {formatDate(item.date)}
                                </td>

                                <td className="py-2.5 px-3 font-extrabold text-ragucci-primary whitespace-nowrap">
                                  {item.client}
                                </td>

                                <td className="py-2.5 px-3 font-bold text-gray-800">
                                  <div className="flex flex-col items-start gap-1">
                                    <span className="inline-flex items-center gap-1 bg-ragucci-primary/10 text-ragucci-primary px-2 py-0.5 rounded font-extrabold text-xs">
                                      {item.garmentDesc}
                                    </span>
                                    {item.subLineBadge && (
                                      <span className="text-[9.5px] font-black bg-purple-100 text-purple-900 border border-purple-300 px-1.5 py-0.2 rounded shadow-2xs">
                                        {item.subLineBadge}
                                      </span>
                                    )}
                                    {item.status && (
                                      <span className="text-[9px] font-black text-gray-500 bg-gray-100 border border-gray-200 px-1.5 py-0.5 rounded-full uppercase">
                                        {item.status}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="py-2.5 px-3 text-gray-700 font-medium">
                                  <div className="font-bold text-gray-900">{item.colorOrCode || <span className="text-gray-400 italic">Sin código / color</span>}</div>
                                  {item.productNotes && (
                                    <div className="mt-1 text-[11px] font-extrabold text-amber-950 bg-amber-50/90 px-2 py-0.5 rounded-md border border-amber-200 inline-flex items-center gap-1 max-w-full break-words shadow-2xs">
                                      <span>📄</span>
                                      <span>{item.productNotes}</span>
                                    </div>
                                  )}
                                  {item.ceruttiCalc && (
                                    <div className="mt-1 p-1.5 bg-amber-50/80 rounded border border-ragucci-gold/40 text-[10px] space-y-0.5">
                                      <div className="font-black text-ragucci-primary">📦 Desglose Oficial Prestige S130:</div>
                                      <div>• Metros solicitados: <strong className="text-ragucci-primary">{item.ceruttiCalc.metros} mt</strong> ({item.ceruttiCalc.pesoKg || (item.ceruttiCalc.metros * 0.24).toFixed(3)} kg)</div>
                                      <div>• Flete por peso ($9.60/mt): <strong className="text-amber-800">${item.ceruttiCalc.fleteUSD || (item.ceruttiCalc.metros * 9.60).toFixed(2)} USD</strong></div>
                                      {item.ceruttiCalc.totalUSD && (
                                        <div>• Total Tela + Flete: <strong className="text-emerald-800">${item.ceruttiCalc.totalUSD} USD</strong> {item.ceruttiCalc.dolarBlue ? <span className="text-blue-800 font-bold">(TC Blue: ${item.ceruttiCalc.dolarBlue})</span> : ''}</div>
                                      )}
                                    </div>
                                  )}
                                  {item.redaCalc && (
                                    <div className="mt-1 p-1.5 bg-blue-50/80 rounded border border-blue-300 text-[10px] space-y-0.5">
                                      <div className="font-black text-blue-900">🇮🇹 Desglose REDA MTM ExtraEU:</div>
                                      <div>• Libro: <strong className="text-ragucci-primary">{item.redaCalc.book}</strong> · Art: <strong>{item.redaCalc.itemCode}</strong> {item.redaCalc.description ? `(${item.redaCalc.description})` : ''}</div>
                                      <div>• Metros: <strong className="text-ragucci-primary">{item.redaCalc.metros} mt</strong> × ${item.redaCalc.cutlengthUSD} USD/mt = <strong className="text-emerald-800">${item.redaCalc.subtotalUSD} USD</strong></div>
                                      <div>• Cotización: <strong className="text-blue-800">${item.redaCalc.dolarRate} ARS</strong> · Subtotal: ${formatMoney(item.redaCalc.subtotalARS)} ARS</div>
                                      <div>• IVA Capetown (10,5%): <strong className="text-amber-800">+${formatMoney(item.redaCalc.ivaARS)} ARS</strong></div>
                                    </div>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 font-black text-right text-ragucci-primary text-sm whitespace-nowrap">
                                  ${formatMoney(item.amount)}
                                </td>

                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleCutClick(item)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all shadow-xs flex items-center justify-center gap-1.5 mx-auto cursor-pointer ${
                                      item.isPaid
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                        : 'bg-red-600 hover:bg-red-700 text-white'
                                    }`}
                                  >
                                    {item.isPaid ? (
                                      <>
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>🟢 PAGADO</span>
                                      </>
                                    ) : (
                                      <>
                                        <AlertCircle className="w-3.5 h-3.5" />
                                        <span>🔴 PENDIENTE</span>
                                      </>
                                    )}
                                  </button>
                                  {item.isPaid && item.paymentDetails && (
                                    <div className="text-[10px] text-emerald-800 font-bold mt-1 text-center">
                                      <span>{formatDate(item.paymentDetails.date)}</span>
                                      <span className="block text-[9px] text-gray-600 font-medium">
                                        {item.paymentDetails.descontarDeCaja === false ? 'A cuenta · ' : ''}
                                        {item.paymentDetails.account === 'efectivo' ? '💵 Efectivo' : item.paymentDetails.account === 'banco' ? '🏦 Banco' : '💵 USD'}
                                      </span>
                                    </div>
                                  )}
                                </td>

                                <td className="py-2.5 px-3">
                                  <input
                                    type="text"
                                    defaultValue={item.note}
                                    onBlur={(e) => handleSaveNote(item, e.target.value)}
                                    placeholder="Añadir nota / nro fardo..."
                                    className="w-full p-1 border border-gray-300 rounded text-[11px] focus:outline-none focus:border-ragucci-gold"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {providerModalTab === 'pagos' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between bg-gray-50 p-3 rounded-lg border border-gray-200">
                      <div>
                        <h4 className="font-extrabold text-sm text-ragucci-primary uppercase">
                          Historial de Pagos / Entregas a {selectedProviderModal}
                        </h4>
                        <p className="text-[11px] text-gray-500">
                          Registro de transferencias y entregas parciales/globales abonadas a cuenta del proveedor.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openLumpSumModal(selectedProviderModal)}
                        className="bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs py-2 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>➕ Nuevo Pago</span>
                      </button>
                    </div>

                    {group.payments.length === 0 ? (
                      <div className="text-center py-10 bg-gray-50 rounded-xl border border-dashed border-gray-300">
                        <CreditCard className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                        <p className="text-gray-600 font-bold">No hay pagos por monto registrados para {selectedProviderModal} en este período.</p>
                        <p className="text-gray-400 text-[11px] mb-3">Puedes cargar un pago parcial o global para actualizar el saldo pendiente.</p>
                        <button
                          type="button"
                          onClick={() => openLumpSumModal(selectedProviderModal)}
                          className="bg-ragucci-primary text-ragucci-gold font-black text-xs px-4 py-2 rounded-lg hover:bg-ragucci-primary-light cursor-pointer shadow-xs"
                        >
                          ➕ Cargar Primer Pago a Cuenta
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-gray-200 max-h-[55vh]">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-ragucci-primary text-ragucci-gold font-extrabold uppercase text-[10px] tracking-wider sticky top-0 z-10">
                            <tr>
                              <th className="py-2.5 px-3">Fecha</th>
                              <th className="py-2.5 px-3 text-right">Monto Pagado ($)</th>
                              <th className="py-2.5 px-3">Medio de Pago</th>
                              <th className="py-2.5 px-3">Caja</th>
                              <th className="py-2.5 px-3">Detalle / Notas</th>
                              <th className="py-2.5 px-3 text-center">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200">
                            {group.payments.map((p) => (
                              <tr key={p.firestoreId || p.id} className="hover:bg-emerald-50/40 transition-colors">
                                <td className="py-2.5 px-3 font-semibold text-gray-700 whitespace-nowrap">
                                  {formatDate(p.date)}
                                </td>
                                <td className="py-2.5 px-3 font-black text-right text-emerald-700 text-sm whitespace-nowrap">
                                  ${formatMoney(p.amount)}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap font-bold text-gray-700">
                                  {p.account === 'banco' ? '🏦 Banco / Transf.' : p.account === 'efectivo' ? '💵 Efectivo' : '💵 Dólar USD'}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  {p.descontarDeCaja ? (
                                    <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full">
                                      Descontado de Caja
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                                      No descontado
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-gray-700 font-medium">
                                  {p.notes || <span className="text-gray-400 italic">Sin observaciones</span>}
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLumpSumPayment(p)}
                                    className="text-red-600 hover:text-red-800 hover:bg-red-50 p-1.5 rounded-md transition-colors cursor-pointer"
                                    title="Anular / Eliminar Pago"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-3 flex justify-between items-center border-t border-gray-200">
                  <span className="text-[11px] text-gray-500 font-medium">
                    {group.items.length} corte(s) encargados · {group.payments.length} pago(s) registrados
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedProviderModal(null)}
                    className="bg-ragucci-primary text-ragucci-gold font-black text-xs uppercase px-5 py-2 rounded-lg cursor-pointer hover:bg-ragucci-primary-light"
                  >
                    Cerrar Detalle
                  </button>
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {/* MODAL: REGISTRAR PAGO A CUENTA / POR MONTO */}
      {showLumpSumModal && (
        <Modal
          isOpen={showLumpSumModal}
          onClose={() => setShowLumpSumModal(false)}
          title={`💳 Registrar Pago / Entrega a: ${lumpSumProvider}`}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSaveLumpSumPayment} className="space-y-4 text-xs font-sans">
            <div className="bg-ragucci-primary text-ragucci-gold p-3 rounded-xl border border-ragucci-gold/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-ragucci-gold-light uppercase font-bold block">Proveedor Seleccionado</span>
                <strong className="text-sm font-black text-white">{lumpSumProvider}</strong>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-ragucci-gold-light uppercase font-bold block">Saldo Pendiente Actual</span>
                <strong className="text-sm font-black text-red-300">
                  ${formatMoney(dataProveedores[lumpSumProvider]?.totalPending || 0)}
                </strong>
              </div>
            </div>

            {/* Monto del Pago */}
            <div>
              <label className="block text-[11px] font-extrabold text-ragucci-primary uppercase mb-1">
                Monto a Pagar ($) *
              </label>
              <MoneyInput
                value={lumpSumAmount}
                onValueChange={(val) => setLumpSumAmount(val)}
                className="w-full text-base font-black text-emerald-800 bg-white border-2 border-emerald-500 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                placeholder="0"
                autoFocus
              />
              <span className="text-[10px] text-gray-500 mt-1 block">
                Ingresa el monto transferido o entregado (ej: 745.000).
              </span>
            </div>

            {/* Fecha y Medio de Pago */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold text-ragucci-primary uppercase mb-1">
                  Fecha de Pago *
                </label>
                <input
                  type="date"
                  value={lumpSumDate}
                  onChange={(e) => setLumpSumDate(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg font-semibold bg-white focus:outline-none focus:border-ragucci-gold"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-ragucci-primary uppercase mb-1">
                  Medio de Pago / Cuenta *
                </label>
                <select
                  value={lumpSumAccount}
                  onChange={(e) => setLumpSumAccount(e.target.value as any)}
                  className="w-full p-2 border border-gray-300 rounded-lg font-bold bg-white focus:outline-none focus:border-ragucci-gold text-ragucci-primary"
                >
                  <option value="banco">🏦 Banco (Transferencia)</option>
                  <option value="efectivo">💵 Efectivo (Caja Local)</option>
                  <option value="dolar">💵 Dólares USD</option>
                </select>
              </div>
            </div>

            {/* Detalle / Nota / Nro Comprobante */}
            <div>
              <label className="block text-[11px] font-extrabold text-ragucci-primary uppercase mb-1">
                Comprobante / Detalle del Pago (Opcional)
              </label>
              <input
                type="text"
                value={lumpSumNote}
                onChange={(e) => setLumpSumNote(e.target.value)}
                placeholder="Ej: Transferencia anticipo fardos agosto / Nro 49302"
                className="w-full p-2 border border-gray-300 rounded-lg font-semibold text-xs focus:outline-none focus:border-ragucci-gold"
              />
            </div>

            {/* Checkbox Descontar de Caja */}
            <div className="bg-amber-50 p-3 rounded-lg border border-amber-200">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-800 text-xs">
                <input
                  type="checkbox"
                  checked={lumpSumDescontarDeCaja}
                  onChange={(e) => setLumpSumDescontarDeCaja(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                />
                <span>Descontar automáticamente de la Caja del negocio (Egreso)</span>
              </label>
              <p className="text-[10px] text-gray-500 mt-1 ml-6">
                Registra un movimiento de egreso bajo la categoría "🧵 Telas: {lumpSumProvider}".
              </p>
            </div>

            {/* Footer Buttons */}
            <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setShowLumpSumModal(false)}
                className="bg-gray-200 hover:bg-gray-300 text-gray-700 font-extrabold text-xs uppercase px-4 py-2 rounded-lg cursor-pointer transition-colors"
                disabled={isSubmittingLumpSum}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs uppercase px-5 py-2 rounded-lg cursor-pointer shadow-md transition-all flex items-center gap-1.5"
                disabled={isSubmittingLumpSum}
              >
                <Check className="w-4 h-4" />
                <span>{isSubmittingLumpSum ? 'Guardando...' : 'Confirmar Pago'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: ACCION PARA CORTE INDIVIDUAL (MARCAR RENDIDO VS PAGAR CON CAJA) */}
      {cutActionModalItem && (
        <Modal
          isOpen={!!cutActionModalItem}
          onClose={() => setCutActionModalItem(null)}
          title={`Control de Corte: ${cutActionModalItem.client}`}
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-xs font-sans">
            <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
              <div className="text-[11px] text-gray-500 font-bold uppercase">Prenda e Insumo</div>
              <div className="text-sm font-black text-ragucci-primary">{cutActionModalItem.garmentDesc}</div>
              <div className="text-xs text-gray-600 font-semibold mt-0.5">
                Proveedor: <strong className="text-ragucci-primary">{cutActionModalItem.provider}</strong> · Importe: <strong className="text-emerald-700">${formatMoney(cutActionModalItem.amount)}</strong>
              </div>
            </div>

            <p className="text-gray-600 font-medium text-xs">
              ¿Cómo deseas registrar este corte de tela?
            </p>

            <div className="space-y-2.5">
              {/* Opción 1: Marcar como Rendido / A cuenta (Sin descontar de caja) */}
              <button
                type="button"
                onClick={() => handleMarkCutAsRendered(cutActionModalItem)}
                className="w-full text-left p-3 rounded-xl border-2 border-emerald-400 bg-emerald-50/50 hover:bg-emerald-100/60 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-emerald-900 text-xs flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>🟢 Marcar como Rendido / Liquidado</span>
                  </span>
                  <span className="text-[10px] bg-emerald-200 text-emerald-900 font-extrabold px-2 py-0.5 rounded">
                    Recomendado
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 font-medium mt-1">
                  Marca el corte como pagado operativamente <strong>sin generar un nuevo movimiento de caja</strong> (ideal si ya hiciste pagos globales o entregas a cuenta al proveedor).
                </p>
              </button>

              {/* Opción 2: Pagar Corte con Egreso de Caja */}
              <button
                type="button"
                onClick={() => handleStartCutExpensePayment(cutActionModalItem)}
                className="w-full text-left p-3 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 transition-all cursor-pointer group"
              >
                <div className="font-extrabold text-ragucci-primary text-xs flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-ragucci-gold" />
                  <span>💵 Pagar Corte con Egreso de Caja</span>
                </div>
                <p className="text-[11px] text-gray-500 font-medium mt-1">
                  Abre el modal para seleccionar medio de pago (Banco/Efectivo/USD) y <strong>descontar los ${formatMoney(cutActionModalItem.amount)} de la caja</strong>.
                </p>
              </button>
            </div>

            <div className="pt-2 flex justify-end border-t border-gray-200">
              <button
                type="button"
                onClick={() => setCutActionModalItem(null)}
                className="text-gray-500 hover:text-gray-700 font-bold text-xs px-3 py-1 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Expense Payment Confirmation Modal for individual cut */}
      <ExpensePaymentModal
        isOpen={!!paymentModalItem}
        onClose={() => {
          setPaymentModalItem(null);
          setActiveFabricItemForPayment(null);
        }}
        item={paymentModalItem}
        onConfirm={handleConfirmFabricPayment}
      />
    </div>
  );
};
