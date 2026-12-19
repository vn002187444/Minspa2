'use client';

import { useState } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import { toast } from 'sonner';

export default function FooterNewsletterForm() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = email.trim();
    if (!clean || !clean.includes('@')) {
      toast.error('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || 'Không thể đăng ký lúc này.');
      } else {
        setDone(true);
        setEmail('');
        toast.success('Đăng ký nhận ưu đãi thành công!');
      }
    } catch {
      toast.error('Lỗi kết nối, vui lòng thử lại sau.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="relative flex items-center rounded-xl bg-white/5 border border-white/10 p-1 focus-within:ring-2 focus-within:ring-[#8D6E53] focus-within:border-transparent transition-all"
    >
      <input
        id="newsletter-email"
        name="email"
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Địa chỉ Email của bạn..."
        aria-label="Địa chỉ Email nhận ưu đãi"
        className="w-full pl-3 pr-2 py-2 bg-transparent border-none outline-none text-xs text-white placeholder-gray-400"
      />
      <button
        type="submit"
        disabled={submitting}
        className="bg-[#8D6E53] hover:bg-[#5C4033] disabled:opacity-60 text-white p-2 rounded-lg transition-colors cursor-pointer shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center"
        title="Đăng ký"
        aria-label="Đăng ký nhận ưu đãi"
      >
        {done ? <Check className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
      </button>
    </form>
  );
}
