export interface PaymentRecord {
  date: string;
  amount: number;
  method: string;
  acreditado?: boolean;
}

export interface ArregloDetalleItem {
  isCustom: boolean;
  tipo: string;
  price?: number;
  qty: number;
}

export interface ProductCosts {
  telas: number;
  forreria: number;
  sastre: number;
  camisero: number;
  arreglos: number;
  otros?: number;
  noTelas?: boolean;
  noForreria?: boolean;
  noArreglos?: boolean;
}

export interface CeruttiFreightCalculation {
  metros?: number;
  pesoKg?: number;
  fleteUSD?: number;
  precioEUR?: number;
  cambioEURUSD?: number;
  subtotalEUR?: number;
  subtotalUSD?: number;
  totalUSD?: number;
  dolarBlue?: number;
  totalARS?: number;
  codigoTela?: string;
}

export interface RedaCalculation {
  book?: string;
  itemCode?: string;
  description?: string;
  cutlengthUSD?: number;
  metros?: number;
  subtotalUSD?: number;
  dolarRate?: number;
  subtotalARS?: number;
  ivaPercent?: number;
  ivaARS?: number;
  totalARS?: number;
}

export interface ProductItem {
  description: string;
  notes?: string;
  color?: string;
  colorHex?: string;
  modista?: string;
  camiseroSelected?: string;
  proveedorTela?: string;
  catalogoTela?: string;
  ceruttiCalc?: CeruttiFreightCalculation;
  redaCalc?: RedaCalculation;
  proveedorForreria?: string;
  arreglosDetalle?: ArregloDetalleItem[];
  costs: ProductCosts;
  price?: number;
  isGift?: boolean;
  status?: string;
  taskNote?: string;
  fechaTelaPedida?: string;
  fechaTelaEnLocal?: string;
  postergarAvisoHasta?: string;
  statusForreria?: string;
  fechaForreriaPedida?: string;
  fechaForreriaEnLocal?: string;
  postergarForreriaHasta?: string;
  taskNoteForreria?: string;
  colorForreria?: string;
  codigoForreria?: string;
}

export interface RTWItem {
  desc: string;
  qty: number;
  price: number;
  salePrice?: number;
  costPrice?: number;
  notes?: string;
  isGift?: boolean;
  status?: string;
  stockId?: string;
  stockCode?: string;
  size?: string;
  color?: string;
  bajadaTiendaNube?: boolean;
  channel?: 'tienda_nube' | 'local';
  modista?: string;
}

export type AviosKey = 'percha' | 'funda' | 'bolsa' | 'bolsaplastica' | 'bolsa_ecom_chica' | 'bolsa_ecom_grande';
export type AviosQuantities = Partial<Record<AviosKey, number>>;
export type AviosPrices = Partial<Record<AviosKey, number>>;

export interface CostsBreakdown {
  telas: number;
  forreria: number;
  sastre: number;
  camisero: number;
  arreglos: number;
  pterminado: number;
  envios: number;
  avios: number;
  comision: number;
  otros: number;
}

export interface MeasurementRevision {
  id: string;
  date: string;
  label?: string;
  measurements: Record<string, string>;
}

export interface ClientMeasurementProfile {
  id: string;
  profileName: string;
  measurements: ClientMeasurements;
  history?: MeasurementRevision[];
}

export interface ClientMeasurements {
  [key: string]: any;
  profiles?: ClientMeasurementProfile[];
  history?: MeasurementRevision[];
  // SACO
  sacoLargoMangas?: string;
  sacoPecho?: string;
  sacoCintura?: string;
  sacoCadera?: string;
  sacoAbdomen?: string;
  sacoLargoTotal?: string;
  sacoHombro?: string;

  // CHALECO
  chalecoPecho?: string;
  chalecoLargoDelantero?: string;
  chalecoLargoTrasero?: string;
  chalecoEscote?: string;

  // PANTALÓN
  pantCintura?: string;
  pantCadera?: string;
  pantLargoConCintura?: string;
  pantTiro?: string;
  pantRodilla?: string;
  pantBota?: string;

  // CAMISA
  camisaCuello?: string;
  camisaEspalda?: string;
  camisaPecho?: string;
  camisaAbdomen?: string;
  camisaCintura?: string;
  camisaLargo?: string;
  camisaManga?: string;
  camisaBicep?: string;
  camisaAntebrazo?: string;
  camisaPunoIzq?: string;
  camisaPunoDer?: string;
  camisaTipoCuello?: string;
  camisaTipoPuno?: string;
  camisaMonograma?: string;

  // Observaciones & Postura
  posturaNotes?: string;

  // Compatibilidad con campos anteriores
  hombro?: string;
  torax?: string;
  cinturaSaco?: string;
  caderaSaco?: string;
  largoSaco?: string;
  largoManga?: string;
  espalda?: string;
  cinturaPant?: string;
  caderaPant?: string;
  largoPant?: string;
  tiro?: string;
  muslo?: string;
  botamanga?: string;
  cuello?: string;
  cinturaCamisa?: string;
  largoMangaCamisa?: string;
  puno?: string;
}

export type UserInitial = 'L' | 'C' | 'T';

export interface ExpensePaymentDetail {
  date: string;
  account: 'efectivo' | 'banco' | 'dolar';
  movementId?: string;
  amount?: number;
  note?: string;
  descontarDeCaja?: boolean;
}

export interface FabricSupplierPayment {
  id: string;
  firestoreId?: string;
  provider: string;
  date: string;
  amount: number;
  account: 'efectivo' | 'banco' | 'dolar';
  notes?: string;
  descontarDeCaja?: boolean;
  movementId?: string;
  createdAt?: number | string;
  createdBy?: UserInitial;
  updatedBy?: UserInitial;
}

export interface WorkshopPayment {
  id: string;
  firestoreId?: string;
  workshopGroup: string;
  date: string;
  amount: number;
  account: 'efectivo' | 'banco' | 'dolar';
  notes?: string;
  descontarDeCaja?: boolean;
  movementId?: string;
  createdAt?: number | string;
  createdBy?: UserInitial;
  updatedBy?: UserInitial;
}

export interface Order {
  firestoreId?: string;
  id?: number;
  date: string;
  deliveryDate?: string;
  client: string;
  phone?: string;
  dni?: string;
  email?: string;
  birthday?: string;
  sale: number;
  method: string;
  sena: number;
  saldo: number;
  paymentHistory?: PaymentRecord[];
  origin: string;
  status: string;
  type?: string;
  notes?: string;
  products: ProductItem[];
  rtwItems?: RTWItem[];
  pterminadoDesc?: string;
  aviosQtys?: AviosQuantities;
  costs: CostsBreakdown;
  paidTalleresMap?: Record<string, boolean>;
  tallerNotesMap?: Record<string, string>;
  tallerPaymentDetailsMap?: Record<string, ExpensePaymentDetail>;
  paidTelasMap?: Record<string, boolean>;
  telaNotesMap?: Record<string, string>;
  telaPaymentDetailsMap?: Record<string, ExpensePaymentDetail>;
  measurements?: ClientMeasurements;
  totalCost: number;
  profit: number;
  acreditado?: boolean;
  hasInvoice?: boolean;
  invoiceNumber?: string;
  invoiceDetails?: string;
  bajadaTiendaNube?: boolean;
  tiendaNubeOrderId?: number | string;
  tiendaNubeOrderNumber?: number | string;
  shippingAddress?: string;
  shippingCarrier?: string;
  createdBy?: UserInitial;
  updatedBy?: UserInitial;
}

export interface AppConfig {
  lastEditedBy?: UserInitial;
  saco: number;
  ambo: number;
  traje: number;
  pantalon: number;
  sobretodo: number;
  smoking: number;
  smoking_chaleco?: number;
  chaleco: number;
  diego: number;
  guillermo: number;
  aviosPrecios: AviosPrices;
  rtwPrecios: Record<string, number>;
  arreglosPrecios: Record<string, Record<string, number>>;
  gasto_expensas?: number;
  gasto_internet?: number;
  gasto_servicios?: number;
  gasto_redes?: number;
  gasto_publicidad?: number;
  gasto_alquiler_usd?: number;
  saldo_anterior_comision_tomy?: number;
  sueldo_charly?: number;
  sueldo_lu?: number;
  tiendaNubeStoreId?: string;
  tiendaNubeAccessToken?: string;
  tiendaNubeAutoSync?: boolean;
}

export interface CashMovement {
  id: string;
  firestoreId?: string;
  date: string;
  type: 'ingreso' | 'egreso' | 'transferencia';
  amount: number;
  account: 'efectivo' | 'banco' | 'dolar';
  toAccount?: 'efectivo' | 'banco' | 'dolar';
  category: string;
  description: string;
  clientOrRef?: string;
  createdAt?: number | string;
  createdBy?: UserInitial;
  updatedBy?: UserInitial;
}

export interface ProspectAppointment {
  id: string;
  firestoreId?: string;
  clientName: string;
  phone?: string;
  date: string;
  time?: string;
  interest: string;
  notes?: string;
  status: 'pendiente' | 'confirmada' | 'concretada' | 'cancelada';
  createdAt?: string;
  createdBy?: UserInitial;
  updatedBy?: UserInitial;
}

export interface StockSizeVariant {
  size: string;
  color?: string;
  quantity: number;
}

export interface StockItem {
  id: string;
  firestoreId?: string;
  code: string;
  name: string;
  category: 'Sacos RTW' | 'Ambos RTW' | 'Pantalones RTW' | 'Sobretodos & Camperas' | 'Camisas' | 'Corbatas & Pañuelos' | 'Accesorios & Zapatos' | 'Otros';
  sizes: StockSizeVariant[];
  size?: string;
  color?: string;
  quantity: number;
  minStockWarning: number;
  costPrice: number;
  retailPrice: number;
  supplier?: string;
  notes?: string;
  lastUpdated?: string;
  createdBy?: UserInitial;
  updatedBy?: UserInitial;
}

export interface FinancialCommitmentInstallment {
  installmentNumber: number;
  dueDate: string; // YYYY-MM-DD
  amount: number;
  status: 'PENDIENTE' | 'DEBITADO' | 'VENCIDO';
  paidDate?: string;
  cashMovementId?: string;
}

export interface FinancialCommitment {
  id: string;
  firestoreId?: string;
  title: string;
  type: 'CHEQUE_DIFERIDO' | 'PRESTAMO' | 'FINANCIACION' | 'DEUDA_PENDIENTE' | 'OTRO';
  entity?: string;
  totalAmount: number;
  totalInstallments: number;
  startMonth: string; // YYYY-MM
  endMonth: string; // YYYY-MM
  dueDayOfMonth: number;
  monthlyAmount: number;
  installments: FinancialCommitmentInstallment[];
  status: 'ACTIVO' | 'SALDADO';
  notes?: string;
  createdAt: string;
  createdBy?: UserInitial;
  updatedBy?: UserInitial;
}

export type TabType = 'carga' | 'registro' | 'tareas' | 'talleres' | 'telas' | 'balance' | 'saldos' | 'agenda' | 'stock' | 'crm' | 'capitales' | 'configuracion' | 'backup';
