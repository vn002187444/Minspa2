'use client';

import { useEffect, useState } from 'react';
import { Palette, AlertTriangle, Save } from 'lucide-react';
import { toast } from 'sonner';
import {
  getClientTreatmentNotes,
  upsertClientTreatmentNotes,
  type TreatmentNoteRecord,
} from '@/app/staff/actions/treatment-notes';

export default function ClientTreatmentNotesCard({ customerPhone }: { customerPhone?: string }) {
  const [form, setForm] = useState<TreatmentNoteRecord>({
    gel_color_code: '',
    hair_formula: '',
    allergies: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!customerPhone) return;
    let mounted = true;
    getClientTreatmentNotes(customerPhone).then((res) => {
      if (mounted && res.success && res.data) {
        setForm({
          gel_color_code: res.data.gel_color_code || '',
          hair_formula: res.data.hair_formula || '',
          allergies: res.data.allergies || '',
          notes: res.data.notes || '',
        });
      }
    });
    return () => { mounted = false; };
  }, [customerPhone]);

  if (!customerPhone) return null;

  async function handleSave() {
    if (!customerPhone) return;
    setSaving(true);
    try {
      const res = await upsertClientTreatmentNotes(customerPhone, form);
      if (res.success) toast.success('Đã lưu ghi chú công thức & dị ứng khách hàng!');
      else toast.error(res.error || 'Không thể lưu ghi chú.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-3.5 rounded-2xl bg-[#FAF6F0]/70 border border-[#EADDCD] space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-extrabold text-[#5C4033] uppercase tracking-wide flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-[#8D6E53]" />
          Hồ sơ công thức &amp; Dị ứng
        </span>
        {form.allergies && (
          <span className="text-[10px] font-bold bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> Dị ứng
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          type="text"
          value={form.gel_color_code}
          onChange={(e) => setForm({ ...form, gel_color_code: e.target.value })}
          placeholder="Mã màu sơn gel (VD: OPI #A15)"
          className="px-2.5 py-1.5 text-xs bg-white border border-[#EADDCD] rounded-xl outline-none focus:ring-1 focus:ring-[#8D6E53]"
        />
        <input
          type="text"
          value={form.allergies}
          onChange={(e) => setForm({ ...form, allergies: e.target.value })}
          placeholder="Dị ứng / Lưu ý da đầu"
          className="px-2.5 py-1.5 text-xs bg-white border border-[#EADDCD] rounded-xl outline-none focus:ring-1 focus:ring-rose-400"
        />
      </div>

      <input
        type="text"
        value={form.hair_formula}
        onChange={(e) => setForm({ ...form, hair_formula: e.target.value })}
        placeholder="Công thức nhuộm / uốn & thời gian ủ (phút)"
        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#EADDCD] rounded-xl outline-none focus:ring-1 focus:ring-[#8D6E53]"
      />

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          placeholder="Ghi chú sở thích khách quay lại..."
          className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#EADDCD] rounded-xl outline-none focus:ring-1 focus:ring-[#8D6E53]"
        />
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-3 py-1.5 rounded-xl bg-[#8D6E53] hover:bg-[#5C4033] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? '...' : 'Lưu'}
        </button>
      </div>
    </div>
  );
}
