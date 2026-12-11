import React, { useState } from 'react';
import { Check, Copy, MessageSquare, Share2 } from 'lucide-react';
import { LuxuryModal } from './LuxuryModal';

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
    <LuxuryModal
      title={title}
      subtitle="نسخ الكشف أو إرساله عبر الرسائل النصية أو واتساب"
      icon={<Share2 className="w-5 h-5" />}
      size="md"
      onClose={onClose}
    >
      <div className="p-5 space-y-4">
        <pre className="w-full max-h-72 overflow-y-auto whitespace-pre-wrap font-sans text-sm leading-relaxed bg-[#F8F7F4] border border-[#E6E2DA] rounded-2xl p-4 text-[#141917]">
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
    </LuxuryModal>
  );
};
