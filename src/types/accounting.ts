export type PenMovementType = 'capital' | 'purchase' | 'sale' | 'mortality' | 'expense';

export interface PenPartner {
  id: string;
  name: string;
  capital: number;
  profitSharePercent: number; // % of total net profit (or funder pool)
}

export interface PenMovement {
  id: string;
  type: PenMovementType;
  date: string; // YYYY-MM-DD
  amount: number; // Monetary value
  quantity: number; // Sheep head count where applicable
  unitPrice?: number;
  note: string;
  partnerId?: string;
  createdAt: number;
}

export interface Pen {
  id: string;
  name: string;
  breederName: string;
  breederSharePercent: number; // e.g., 50% or 25% of net profit
  partners: PenPartner[]; // Owners / Funders
  durationDays: number; // Default 60, customizable e.g. 70
  startDate: string | null; // Auto-set from first purchase if null
  notes?: string;
  movements: PenMovement[];
  createdAt: number;
}

export interface MarketBatch {
  id: string;
  date: string; // YYYY-MM-DD
  quantity: number;
  unitPrice: number; // Price per head
  rentPerHead: number; // الإيجار / رأس
  feesPerHead: number; // الرسوم / رأس
  additionalExpenses: number; // المصاريف الإضافية
  note: string;
  sellerName?: string;
  createdAt: number;
}

export interface MarketLedger {
  id: string;
  name: string; // Account / ledger name
  marketName: string; // اسم السوق
  phone?: string;
  notes?: string;
  batches: MarketBatch[];
  createdAt: number;
}

export type DebtTxType = 'given' | 'received'; // given = لي عندهم / أعطيت, received = استلمت / سداد / لهم عندي

export interface DebtTransaction {
  id: string;
  type: DebtTxType;
  date: string;
  amount: number;
  note: string;
  createdAt: number;
}

export interface DebtAccount {
  id: string;
  personName: string;
  phone?: string;
  notes?: string;
  transactions: DebtTransaction[];
  createdAt: number;
}

export type DictActionRole =
  | 'create_open'
  | 'capital'
  | 'advance'
  | 'purchase'
  | 'expense'
  | 'sale'
  | 'mortality'
  | 'edit'
  | 'delete'
  | 'inquiry'
  | 'name_marker'
  | 'ignore_filler';

export type DictIntentCategory =
  | DictActionRole
  | 'pen_role'
  | 'market_role'
  | 'sheep_term'
  | 'connector';

export interface DictionaryEntry {
  word: string;
  normalized: string;
  category: DictIntentCategory;
  subLabel: string;
}

export interface LearnedWord {
  id: string;
  word: string;
  normalized: string;
  category: DictActionRole;
  createdAt: number;
}

export interface PendingLearningPrompt {
  id: string;
  unknownWords: string[];
  originalInput: string;
  resolved: boolean;
}

export interface ChatActionBadge {
  label: string;
  targetTab?: AppTab;
  targetId?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  badges?: ChatActionBadge[];
  pendingLearning?: PendingLearningPrompt;
}

export interface AppSettings {
  currency: string;
  defaultCycleDays: number;
  defaultBreederSharePercent: number;
}

export type AppTab = 'chat' | 'pens' | 'market' | 'debts' | 'settings';

export interface AppDataState {
  pens: Pen[];
  marketLedgers: MarketLedger[];
  debtAccounts: DebtAccount[];
  learnedWords: LearnedWord[];
  chatMessages: ChatMessage[];
  settings: AppSettings;
}
