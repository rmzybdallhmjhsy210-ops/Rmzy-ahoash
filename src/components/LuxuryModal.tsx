import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface LuxuryModalProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  onClose: () => void;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export const LuxuryModal: React.FC<LuxuryModalProps> = ({
  title,
  subtitle,
  icon,
  size = 'md',
  onClose,
  children,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#141917]/55 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        className={`luxury-modal-panel bg-white w-full ${SIZE_CLASSES[size]} rounded-3xl border border-[#E6E2DA] shadow-[0_24px_64px_-16px_rgba(15,82,59,0.24)] max-h-[88vh] flex flex-col overflow-hidden my-auto`}
      >
        <div className="h-1 w-full bg-gradient-to-l from-[#0F523B] via-[#B68D40] to-[#0F523B] shrink-0" />

        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E6E2DA] bg-[#FAF9F6] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div className="w-10 h-10 rounded-2xl bg-[#EBF7F1] border border-[#0F523B]/15 text-[#0F523B] flex items-center justify-center shrink-0">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#141917] truncate">{title}</h2>
              {subtitle && (
                <p className="text-xs text-[#5C635E] truncate mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-transparent hover:border-[#E6E2DA] hover:bg-white text-[#5C635E] hover:text-[#141917] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

interface ConfirmDeleteModalProps {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  title,
  message,
  confirmLabel = 'تأكيد الحذف',
  cancelLabel = 'تراجع',
  onConfirm,
  onClose,
}) => {
  return (
    <LuxuryModal
      title={title}
      size="sm"
      icon={<AlertTriangle className="w-5 h-5 text-[#B91C1C]" />}
      onClose={onClose}
    >
      <div className="p-5 space-y-5">
        <p className="text-sm text-[#3F4642] leading-relaxed">{message}</p>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#F1EFE9]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-sm font-semibold text-[#141917] cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </LuxuryModal>
  );
};
