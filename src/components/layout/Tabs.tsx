import React from 'react';
import { useApp } from '../../context/AppContext';
import { TabType } from '../../types';
import { PlusCircle, BookOpen, Users, DollarSign, Settings, HardDriveDownload, Crown, Wallet, Calendar, Package, CreditCard, Layers, ClipboardList } from 'lucide-react';

import { getTodayString } from '../../utils/formatters';

export const Tabs: React.FC = () => {
  const { activeTab, setActiveTab, orders } = useApp();

  const pendingTasksCount = React.useMemo(() => {
    let count = 0;
    const todayStr = getTodayString();
    orders.forEach(o => {
      if (o.status === '🟢 Entregado') return;
      if (o.products && o.products.length > 0) {
        o.products.forEach(p => {
          const desc = (p.description || '').toUpperCase();
          const isRTW = desc.includes('RTW') || desc.includes('TERMINADO');
          const isArreglo = desc.includes('ARREGLO');
          if (isRTW || isArreglo) return;

          // 1. Tela check
          if (!p.costs?.noTelas) {
            const pStatus = p.status || o.status || '🔴 Pendiente';
            const isPending = pStatus.startsWith('🔴') || pStatus === '🔴 Pendiente' || pStatus === '🔴 Pendiente de Tela';
            if (isPending) {
              count++;
            } else if (pStatus === '🟣 Tela Pedida') {
              const dateToUse = p.fechaTelaPedida || o.date;
              if (dateToUse) {
                const d = new Date(dateToUse + 'T12:00:00');
                const diffMs = Date.now() - d.getTime();
                const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                if (diffDays >= 15 && (!p.postergarAvisoHasta || p.postergarAvisoHasta <= todayStr)) {
                  count++;
                }
              }
            }
          }

          // 2. Forrería check (Se unifica con la prenda si la prenda ya está en Taller, Prueba o Entregada)
          const pStatus = p.status || o.status || '🔴 Pendiente';
          const isGarmentInTallerOrHigher = pStatus === '🟡 En Taller' || pStatus === '🔵 Prueba' || pStatus === '🟢 Entregado';
          const isForreriaApplicable = !p.costs?.noForreria && (/SACO|AMBO|SOBRETODO|SMOKING|TRAJE|CHALECO|TAPADO/.test(desc) || (Boolean(p.costs?.forreria) && p.costs.forreria > 0));

          if (isForreriaApplicable && !isGarmentInTallerOrHigher) {
            const fStatus = p.statusForreria || '🔴 Falta Pedir Forrería';
            const isForreriaPending = fStatus.startsWith('🔴') || fStatus === '🔴 Falta Pedir Forrería' || fStatus === '🔴 Pendiente';
            if (isForreriaPending) {
              count++;
            } else if (fStatus === '🟣 Forrería Pedida') {
              const fDateToUse = p.fechaForreriaPedida || o.date;
              if (fDateToUse) {
                const d = new Date(fDateToUse + 'T12:00:00');
                const diffMs = Date.now() - d.getTime();
                const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                if (diffDays >= 15 && (!p.postergarForreriaHasta || p.postergarForreriaHasta <= todayStr)) {
                  count++;
                }
              }
            }
          }
        });
      }
    });
    return count;
  }, [orders]);

  const tabs: { id: TabType; label: string; icon: React.ReactNode; badge?: number; isBackup?: boolean }[] = [
    { id: 'carga', label: 'Nueva Venta', icon: <PlusCircle className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'registro', label: 'Registro', icon: <BookOpen className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'tareas', label: 'Tareas', icon: <ClipboardList className="w-3.5 h-3.5 shrink-0" />, badge: pendingTasksCount > 0 ? pendingTasksCount : undefined },
    { id: 'talleres', label: 'Talleres', icon: <Users className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'telas', label: 'Telas', icon: <Layers className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'balance', label: 'Balance', icon: <DollarSign className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'saldos', label: 'Saldos', icon: <CreditCard className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'agenda', label: 'Agenda', icon: <Calendar className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'stock', label: 'Stock', icon: <Package className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'capitales', label: 'Caja', icon: <Wallet className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'crm', label: 'Clientes VIP', icon: <Crown className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'configuracion', label: 'Ajustes', icon: <Settings className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'backup', label: 'Backup', icon: <HardDriveDownload className="w-3.5 h-3.5 shrink-0" />, isBackup: true },
  ];

  return (
    <nav className="flex overflow-x-auto items-center gap-1 md:gap-1.5 mb-6 p-1.5 bg-white rounded-xl shadow-sm border border-ragucci-border scrollbar-none">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-none md:flex-1 flex items-center justify-center gap-1.5 px-3 md:px-2 py-2.5 rounded-lg text-[11px] md:text-xs font-extrabold uppercase tracking-wider transition-all duration-200 cursor-pointer whitespace-nowrap ${
              isActive
                ? 'bg-ragucci-primary text-ragucci-gold shadow border-b-2 border-ragucci-gold'
                : tab.isBackup
                ? 'bg-ragucci-primary-light text-ragucci-gold-light hover:bg-ragucci-primary hover:text-ragucci-gold'
                : 'bg-ragucci-bg text-ragucci-primary hover:bg-ragucci-gold-light hover:text-ragucci-primary'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-black ${
                isActive ? 'bg-red-500 text-white' : 'bg-red-600 text-white animate-pulse'
              }`}>
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
