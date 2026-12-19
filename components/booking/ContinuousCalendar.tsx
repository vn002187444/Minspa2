'use client';

import { useMemo } from 'react';
import { addDays, format, isSameMonth } from 'date-fns';
import { vi } from 'date-fns/locale';

interface ContinuousCalendarProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (dateStr: string) => void;
  daysCount?: number;
}

/**
 * Cal.com-inspired 30-day rolling calendar that crosses month boundaries seamlessly
 * without forcing users to flip tabs at month-end.
 */
export default function ContinuousCalendar({
  selectedDate,
  onSelectDate,
  daysCount = 30,
}: ContinuousCalendarProps) {
  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: daysCount }, (_, i) => {
      const d = addDays(today, i);
      const prev = i > 0 ? addDays(today, i - 1) : null;
      const isNewMonth = !prev || !isSameMonth(d, prev);
      return {
        iso: format(d, 'yyyy-MM-dd'),
        dayNum: format(d, 'dd'),
        weekday: i === 0 ? 'Hôm nay' : format(d, 'EEE', { locale: vi }),
        monthLabel: format(d, "'Th' M", { locale: vi }),
        isNewMonth,
      };
    });
  }, [daysCount]);

  return (
    <div className="space-y-2" role="region" aria-label="Lịch chọn ngày liên tục 30 ngày">
      <div className="flex gap-2 overflow-x-auto pb-2 snap-x">
        {days.map((d) => {
          const isSelected = d.iso === selectedDate;
          return (
            <div key={d.iso} className="flex items-center gap-2 shrink-0 snap-start">
              {d.isNewMonth && (
                <span className="px-2 py-1 rounded-lg bg-[#EADDCD]/50 text-[#5C4033] text-[10px] font-extrabold uppercase tracking-wider">
                  {d.monthLabel}
                </span>
              )}
              <button
                type="button"
                onClick={() => onSelectDate(d.iso)}
                aria-pressed={isSelected}
                className={`min-w-[60px] min-h-[64px] px-2.5 py-2 rounded-2xl border flex flex-col items-center justify-center transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#5C4033] text-white border-[#5C4033] shadow-md'
                    : 'bg-white text-[#3A2E2B] border-[#EADDCD] hover:border-[#8D6E53]'
                }`}
              >
                <span className={`text-[10px] font-bold uppercase ${isSelected ? 'text-[#EADDCD]' : 'text-gray-400'}`}>
                  {d.weekday}
                </span>
                <span className="text-base font-black leading-tight mt-0.5">{d.dayNum}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
