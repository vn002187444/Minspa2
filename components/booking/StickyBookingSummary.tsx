'use client';

import { Calendar, Clock, Sparkles, BellRing } from 'lucide-react';

interface StickyBookingSummaryProps {
  serviceNames: string[];
  totalMinutes: number;
  finalTotal: number;
  selectedDate?: string;
  selectedTime?: string;
  onOpenWaitlist?: () => void;
}

/**
 * Cal.com-style sticky desktop summary rail + compact mobile summary pill.
 */
export default function StickyBookingSummary({
  serviceNames,
  totalMinutes,
  finalTotal,
  selectedDate,
  selectedTime,
  onOpenWaitlist,
}: StickyBookingSummaryProps) {
  if (serviceNames.length === 0) return null;

  return (
    <aside
      aria-label="Tóm tắt lịch hẹn"
      className="hidden lg:block fixed right-6 bottom-8 w-80 bg-white/95 backdrop-blur-md border border-[#EADDCD] rounded-3xl shadow-xl p-5 z-40 space-y-3"
    >
      <div className="flex items-center justify-between border-b border-[#FAF6F0] pb-2.5">
        <div className="flex items-center gap-2 text-[#5C4033] font-extrabold text-sm">
          <Sparkles className="w-4 h-4 text-[#8D6E53]" />
          <span>Tóm tắt lịch hẹn ({serviceNames.length})</span>
        </div>
        <span className="text-xs font-bold text-[#8D6E53] bg-[#FAF6F0] px-2.5 py-0.5 rounded-full">
          ~{totalMinutes} phút
        </span>
      </div>

      <ul className="space-y-1 max-h-28 overflow-y-auto text-xs text-gray-600">
        {serviceNames.map((name, idx) => (
          <li key={idx} className="truncate font-medium text-[#3A2E2B]">
            • {name}
          </li>
        ))}
      </ul>

      {(selectedDate || selectedTime) && (
        <div className="flex items-center gap-3 text-xs text-gray-600 bg-[#FAF6F0] rounded-xl px-3 py-2">
          {selectedDate && (
            <span className="flex items-center gap-1 font-semibold">
              <Calendar className="w-3.5 h-3.5 text-[#8D6E53]" />
              {selectedDate}
            </span>
          )}
          {selectedTime && (
            <span className="flex items-center gap-1 font-semibold">
              <Clock className="w-3.5 h-3.5 text-[#8D6E53]" />
              {selectedTime}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-[#FAF6F0]">
        <span className="text-xs font-semibold text-gray-500">Ước tính</span>
        <span className="text-lg font-black text-[#5C4033]">
          {finalTotal.toLocaleString('vi-VN')}đ
        </span>
      </div>

      {onOpenWaitlist && (
        <button
          type="button"
          onClick={onOpenWaitlist}
          className="w-full py-2 px-3 rounded-xl border border-[#8D6E53]/40 text-[#5C4033] hover:bg-[#FAF6F0] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <BellRing className="w-3.5 h-3.5" />
          Báo khi có lịch trống (Waitlist)
        </button>
      )}
    </aside>
  );
}
