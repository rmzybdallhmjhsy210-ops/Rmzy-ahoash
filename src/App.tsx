import React, { useEffect, useMemo, useState } from 'react';
import { DebtsView } from './components/DebtsView';
import { MarketView } from './components/MarketView';
import {
  DesktopSidebar,
  MobileBottomNav,
  MobileTopBar,
} from './components/NavigationShell';
import { PensView } from './components/PensView';
import { SettingsBackupView } from './components/SettingsBackupView';
import { SmartChatView } from './components/SmartChatView';
import { normalizeArabic } from './data/arabicDictionary';
import { createInitialSeedState } from './data/seedData';
import { AppDataState, AppTab, ChatMessage, LearnedWord } from './types/accounting';
import { calculateGlobalSummary } from './utils/calculations';
import { executeChatCommand, learnWordAndRetry } from './utils/chatEngine';
import { loadAppState, saveAppState } from './utils/storage';

export default function App() {
  const [state, setState] = useState<AppDataState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<AppTab>('chat');
  const [selectedPenId, setSelectedPenId] = useState<string | null>(null);
  const [selectedMarketId, setSelectedMarketId] = useState<string | null>(null);
  const [selectedDebtId, setSelectedDebtId] = useState<string | null>(null);

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const summary = useMemo(() => calculateGlobalSummary(state), [state]);

  const handleNavigate = (tab: AppTab, targetId?: string) => {
    setActiveTab(tab);
    if (tab === 'pens') {
      setSelectedPenId(targetId ?? null);
    } else if (tab === 'market' && targetId) {
      setSelectedMarketId(targetId);
    } else if (tab === 'debts' && targetId) {
      setSelectedDebtId(targetId);
    }
  };

  const handleSendMessage = (text: string) => {
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };

    const result = executeChatCommand(state, text);
    const promptId = `learn-${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: `msg-a-${Date.now() + 1}`,
      role: 'assistant',
      text: result.replyText,
      timestamp: Date.now() + 1,
      badges: result.badges,
      pendingLearning:
        result.unknownWords.length > 0
          ? {
              id: promptId,
              unknownWords: result.unknownWords,
              originalInput: text,
              resolved: false,
            }
          : undefined,
    };

    setState({
      ...result.nextState,
      chatMessages: [...result.nextState.chatMessages, userMsg, assistantMsg],
    });
  };

  const handleLearnWord = (
    promptId: string,
    word: string,
    category: LearnedWord['category'],
    originalInput: string
  ) => {
    const result = learnWordAndRetry(state, word, category, originalInput);

    const updatedMessages = result.nextState.chatMessages.map((msg) =>
      msg.pendingLearning?.id === promptId
        ? {
            ...msg,
            pendingLearning: {
              ...msg.pendingLearning,
              resolved: true,
            },
          }
        : msg
    );

    const followUpMsg: ChatMessage = {
      id: `msg-a-${Date.now()}`,
      role: 'assistant',
      text: `تم حفظ «${word}» في قاموس التعلّم الذاتي.\n${result.replyText}`,
      timestamp: Date.now(),
      badges: result.badges,
      pendingLearning:
        result.unknownWords.length > 0
          ? {
              id: `learn-${Date.now()}`,
              unknownWords: result.unknownWords,
              originalInput,
              resolved: false,
            }
          : undefined,
    };

    setState({
      ...result.nextState,
      chatMessages: [...updatedMessages, followUpMsg],
    });
  };

  const handleClearChat = () => {
    setState((prev) => ({
      ...prev,
      chatMessages: [
        {
          id: `msg-reset-${Date.now()}`,
          role: 'assistant',
          text: 'تم بدء جلسة محادثة جديدة. اكتب أو تحدّث بأي أمر محاسبي للأحواش أو شراء النعاج أو الديون.',
          timestamp: Date.now(),
        },
      ],
    }));
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#141917] flex flex-col lg:flex-row">
      <DesktopSidebar
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        summary={summary}
        currency={state.settings.currency}
      />

      <MobileTopBar activeTab={activeTab} onSelectTab={(tab) => handleNavigate(tab)} />

      <main className="flex-1 min-w-0 px-4 py-4 sm:px-6 sm:py-5 pb-24 lg:pb-6">
        {activeTab === 'chat' && (
          <SmartChatView
            messages={state.chatMessages}
            summary={summary}
            currency={state.settings.currency}
            onSendMessage={handleSendMessage}
            onLearnWord={handleLearnWord}
            onNavigate={handleNavigate}
            onClearChat={handleClearChat}
          />
        )}

        {activeTab === 'pens' && (
          <PensView
            pens={state.pens}
            selectedPenId={selectedPenId}
            onSelectPen={setSelectedPenId}
            settings={state.settings}
            onAddPen={(pen) => setState((prev) => ({ ...prev, pens: [pen, ...prev.pens] }))}
            onUpdatePen={(updated) =>
              setState((prev) => ({
                ...prev,
                pens: prev.pens.map((p) => (p.id === updated.id ? updated : p)),
              }))
            }
            onDeletePen={(penId) =>
              setState((prev) => ({
                ...prev,
                pens: prev.pens.filter((p) => p.id !== penId),
              }))
            }
          />
        )}

        {activeTab === 'market' && (
          <MarketView
            ledgers={state.marketLedgers}
            selectedLedgerId={selectedMarketId}
            onSelectLedger={setSelectedMarketId}
            currency={state.settings.currency}
            onAddLedger={(ledger) =>
              setState((prev) => ({
                ...prev,
                marketLedgers: [ledger, ...prev.marketLedgers],
              }))
            }
            onUpdateLedger={(updated) =>
              setState((prev) => ({
                ...prev,
                marketLedgers: prev.marketLedgers.map((l) => (l.id === updated.id ? updated : l)),
              }))
            }
            onDeleteLedger={(id) =>
              setState((prev) => ({
                ...prev,
                marketLedgers: prev.marketLedgers.filter((l) => l.id !== id),
              }))
            }
          />
        )}

        {activeTab === 'debts' && (
          <DebtsView
            accounts={state.debtAccounts}
            selectedAccountId={selectedDebtId}
            onSelectAccount={setSelectedDebtId}
            currency={state.settings.currency}
            onAddAccount={(acc) =>
              setState((prev) => ({
                ...prev,
                debtAccounts: [acc, ...prev.debtAccounts],
              }))
            }
            onUpdateAccount={(updated) =>
              setState((prev) => ({
                ...prev,
                debtAccounts: prev.debtAccounts.map((a) => (a.id === updated.id ? updated : a)),
              }))
            }
            onDeleteAccount={(id) =>
              setState((prev) => ({
                ...prev,
                debtAccounts: prev.debtAccounts.filter((a) => a.id !== id),
              }))
            }
          />
        )}

        {activeTab === 'settings' && (
          <SettingsBackupView
            state={state}
            onUpdateSettings={(nextSettings) =>
              setState((prev) => ({ ...prev, settings: nextSettings }))
            }
            onAddLearnedWord={(word, category) => {
              const norm = normalizeArabic(word);
              setState((prev) => {
                const exists = prev.learnedWords.some((w) => w.normalized === norm);
                if (exists) {
                  return {
                    ...prev,
                    learnedWords: prev.learnedWords.map((w) =>
                      w.normalized === norm ? { ...w, word, category } : w
                    ),
                  };
                }
                return {
                  ...prev,
                  learnedWords: [
                    {
                      id: `lw-${Date.now()}`,
                      word,
                      normalized: norm,
                      category,
                      createdAt: Date.now(),
                    },
                    ...prev.learnedWords,
                  ],
                };
              });
            }}
            onUpdateLearnedWord={(id, word, category) => {
              const norm = normalizeArabic(word);
              setState((prev) => ({
                ...prev,
                learnedWords: prev.learnedWords.map((w) =>
                  w.id === id ? { ...w, word, normalized: norm, category } : w
                ),
              }));
            }}
            onDeleteLearnedWord={(id) =>
              setState((prev) => ({
                ...prev,
                learnedWords: prev.learnedWords.filter((w) => w.id !== id),
              }))
            }
            onImportBackup={(restored) => setState(restored)}
            onResetDemoData={() => setState(createInitialSeedState())}
          />
        )}
      </main>

      <MobileBottomNav activeTab={activeTab} onSelectTab={(tab) => handleNavigate(tab)} />
    </div>
  );
}
