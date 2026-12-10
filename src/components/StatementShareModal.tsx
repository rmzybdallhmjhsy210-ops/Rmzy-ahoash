import React, { useState } from 'react';
import { Check, Copy, MessageSquare, Share2, X } from 'lucide-react';

interface StatementShareModalProps {
  title: string;
  statementText: string;
  phone?: string;
  onClose: () => void;
}

export const StatementShareModal: React.FC<StatementShareModalProps> = ({
  title,
  statementText,
  phone,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(statementText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = statementText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const cleanPhone = (phone || '').replace(/[^\d+]/g, '');
  const smsHref = `sms:${cleanPhone}?body=${encodeURIComponent(statementText)}`;
  const waHref = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(statementText)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`مشاركة ${title}`}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#E6E2DA] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E2DA]">
          <div className="flex items-center gap-2.5">
            <Share2 className="w-5 h-5 text-[#0F523B]" />
            <h2 className="text-base font-bold text-[#141917]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة المشاركة"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#F1EFE9] text-[#5C635E] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <pre className="w-full max-h-72 overflow-y-auto whitespace-pre-wrap font-sans text-sm leading-relaxed bg-[#F8F7F4] border border-[#E6E2DA] rounded-xl p-4 text-[#141917]">
            {statementText}
          </pre>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'تم النسخ' : 'نسخ النص'}</span>
            </button>

            <a
              href={smsHref}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-[#141917] text-sm font-semibold flex items-center justify-center gap-2"
            >
              <MessageSquare className="w-4 h-4 text-[#0F523B]" />
              <span>رسالة SMS</span>
            </a>

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-[#141917] text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Share2 className="w-4 h-4 text-[#13734C]" />
              <span>واتساب</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
