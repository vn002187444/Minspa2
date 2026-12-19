'use client';

import { useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { toast } from 'sonner';
import { joinWaitlist } from '@/app/booking/actions/waitlist';

interface WaitlistModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultName?: string;
  defaultPhone?: string;
  defaultDate: string;
  defaultTime?: string;
  serviceIds: string[];
}

export default function WaitlistModal({
  isOpen,
  onClose,
  defaultName = '',
  defaultPhone = '',
  defaultDate,
  defaultTime = '10:00',
  serviceIds,
}: WaitlistModalProps) {
  const [name, setName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const [desiredTime, setDesiredTime] = useState(defaultTime || '10:00');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await joinWaitlist({
        customerName: name,
        phone,
        desiredDate: defaultDate,
        desiredTime,
        serviceIds,
      });
      if (res.success) {
        toast.success('Đã đăng ký nhận thông báo khi có lịch trống (giữ chỗ ưu tiên 15 phút)!');
        onClose();
      } else {
        toast.error(res.error || 'Không thể đăng ký danh sách chờ.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#EADDCD] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#5C4033] font-extrabold">
            <BellRing className="w-5 h-5 text-[#8D6E53]" />
            <span>Báo khi có lịch trống</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-xl hover:bg-gray-100 text-gray-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-gray-600 leading-relaxed">
          Khi có khách hủy lịch vào ngày <b>{defaultDate}</b>, hệ thống sẽ tự động gửi thông báo ưu tiên giữ chỗ trong 15 phút cho bạn.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Họ và tên của bạn"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#EADDCD] outline-none focus:ring-2 focus:ring-[#8D6E53]"
          />
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Số điện thoại (VD: 0901234567)"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#EADDCD] outline-none focus:ring-2 focus:ring-[#8D6E53]"
          />
          <input
            type="time"
            required
            value={desiredTime}
            onChange={(e) => setDesiredTime(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#EADDCD] outline-none focus:ring-2 focus:ring-[#8D6E53]"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#5C4033] hover:bg-[#3A2E2B] disabled:opacity-50 text-white font-bold text-sm cursor-pointer transition-colors"
          >
            {loading ? 'Đang đăng ký...' : 'Đăng ký nhận thông báo'}
          </button>
        </form>
      </div>
    </div>
  );
}
