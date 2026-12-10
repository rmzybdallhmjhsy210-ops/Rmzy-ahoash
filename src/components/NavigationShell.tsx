import React from 'react';
import {
  BookOpen,
  MessageSquareText,
  Scale,
  ShoppingBag,
  Users,
  Warehouse,
} from 'lucide-react';
import { AppTab } from '../types/accounting';
import { GlobalDashboardSummary } from '../utils/calculations';
import { formatMoney } from '../utils/formatters';

interface NavigationShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  summary: GlobalDashboardSummary;
  currency: string;
}

const NAV_ITEMS: { id: AppTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'chat', label: 'المحادثة الذكية', shortLabel: 'المحادثة', icon: MessageSquareText },
  { id: 'pens', label: 'الأحواش', shortLabel: 'الأحواش', icon: Warehouse },
  { id: 'market', label: 'شراء النعاج', shortLabel: 'الأسواق', icon: ShoppingBag },
  { id: 'debts', label: 'الديون والحسابات', shortLabel: 'الديون', icon: Users },
  { id: 'settings', label: 'القاموس والنسخ', shortLabel: 'الإعدادات', icon: BookOpen },
];

export const DesktopSidebar: React.FC<NavigationShellProps> = ({
  activeTab,
  onSelectTab,
  summary,
  currency,
}) => {
  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-l border-[#E6E2DA] min-h-screen sticky top-0 h-screen">
      <div className="px-6 py-6 border-b border-[#E6E2DA]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0F523B] text-white flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-[#141917] whitespace-nowrap truncate">
              مِيزان الحلال
            </h1>
            <p className="text-xs text-[#5C635E] whitespace-nowrap truncate">
              محاسبة محلية بلا إنترنت
            </p>
          </div>
        </div>
      </div>

      <nav aria-label="التنقل الرئيسي" className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#0F523B] text-white'
                  : 'text-[#3F4642] hover:bg-[#F1EFE9] hover:text-[#141917]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-5 border-t border-[#E6E2DA] bg-[#FAF9F6] space-y-3 text-xs">
        <div className="font-semibold text-[#141917]">ملخص المحفظة الفوري</div>
        <div className="flex items-center justify-between text-[#5C635E]">
          <span>النعاج الحية بالأحواش</span>
          <span className="font-semibold text-[#141917] tabular-nums">{summary.totalLiveSheep} رأس</span>
        </div>
        <div className="flex items-center justify-between text-[#5C635E]">
          <span>رصيد الأحواش</span>
          <span className="font-semibold text-[#0F523B] tabular-nums">
            {formatMoney(summary.totalPensCapitalBalance, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between text-[#5C635E]">
          <span>صافي الديون</span>
          <span
            className={`font-semibold tabular-nums ${
              summary.netDebtPosition >= 0 ? 'text-[#13734C]' : 'text-[#B91C1C]'
            }`}
          >
            {formatMoney(summary.netDebtPosition, currency)}
          </span>
        </div>
      </div>
    </aside>
  );
};

export const MobileTopBar: React.FC<{
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}> = ({ activeTab, onSelectTab }) => {
  const activeItem = NAV_ITEMS.find((i) => i.id === activeTab);
  return (
    <header className="lg:hidden sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-md border-b border-[#E6E2DA] px-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-lg bg-[#0F523B] text-white flex items-center justify-center shrink-0">
          <Scale className="w-4 h-4" />
        </div>
        <span className="font-display font-bold text-base text-[#141917] whitespace-nowrap">
          مِيزان الحلال
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs font-medium text-[#5C635E] whitespace-nowrap">
          {activeItem?.label}
        </span>
        {activeTab !== 'chat' && (
          <button
            type="button"
            onClick={() => onSelectTab('chat')}
            className="px-2.5 py-1.5 rounded-lg bg-[#0F523B] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            المحادثة
          </button>
        )}
      </div>
    </header>
  );
};

export const MobileBottomNav: React.FC<{
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="شريط التنقل السفلي"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-[#E6E2DA] grid grid-cols-5 items-center px-1"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            aria-label={item.label}
            aria-current={isActive ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-lg transition-colors cursor-pointer ${
              isActive ? 'text-[#0F523B] font-bold' : 'text-[#5C635E] font-medium'
            }`}
          >
            <Icon className="w-5 h-5 shrink-0" />
            <span className="text-[11px] leading-none whitespace-nowrap">{item.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
};
