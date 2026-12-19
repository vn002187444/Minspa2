'use client';

import { useEffect, useState } from 'react';
import { Activity, Play, Download, Database, RefreshCw, Image as ImageIcon, Copy } from 'lucide-react';
import { toast } from 'sonner';
import {
  getCronJobStatuses,
  getSystemHealth,
  triggerCronJob,
  backupDatabase,
  cloneDailyTasks,
} from '../actions/operations';

type CronJobName = 'reminders' | 'marketing' | 'auto_assign' | 'seo_publish' | 'dance_publish';

const CRON_JOBS: { id: CronJobName; label: string; desc: string }[] = [
  { id: 'reminders', label: 'Nhắc lịch hẹn', desc: 'Gửi push nhắc khách & thợ trước 10 phút' },
  { id: 'marketing', label: 'Marketing tự động', desc: 'Chăm sóc khách >30 ngày & chúc sinh nhật' },
  { id: 'auto_assign', label: 'Tự động phân ca', desc: 'Phân bổ lịch hẹn PENDING_RANDOM cho KTV phù hợp' },
  { id: 'seo_publish', label: 'AutoSEO Salon', desc: 'Tự động xuất bản bài SEO Min Nail & Hair' },
  { id: 'dance_publish', label: 'AutoSEO Dance', desc: 'Đồng bộ bài viết đối tác MinDance' },
];

export default function TabOpsControl() {
  const [health, setHealth] = useState<any>(null);
  const [cronLogs, setCronLogs] = useState<any[]>([]);
  const [runningJob, setRunningJob] = useState<string | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [auditingImages, setAuditingImages] = useState(false);
  const [imageAuditResult, setImageAuditResult] = useState<any>(null);

  async function refresh() {
    const [h, c] = await Promise.all([getSystemHealth(), getCronJobStatuses()]);
    setHealth(h);
    setCronLogs(c || []);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function handleRunCron(job: CronJobName) {
    setRunningJob(job);
    try {
      const res = await triggerCronJob(job);
      if (res.success) {
        toast.success(`Đã kích hoạt ${job} thành công!`);
        await refresh();
      } else {
        toast.error(res.error || `Chạy ${job} thất bại`);
      }
    } finally {
      setRunningJob(null);
    }
  }

  async function handleBackupSql() {
    setBackingUp(true);
    try {
      const res = await backupDatabase();
      if (res.success && res.sql) {
        const blob = new Blob([res.sql], { type: 'application/sql;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `minspa-backup-${new Date().toISOString().slice(0, 10)}.sql`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success(`Đã xuất backup ${res.count} bảng SQL!`);
      }
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Lỗi backup');
    } finally {
      setBackingUp(false);
    }
  }

  async function handleImageAudit() {
    setAuditingImages(true);
    try {
      const res = await fetch('/api/admin/image-audit');
      const data = await res.json();
      setImageAuditResult(data);
      if (res.ok) toast.success('Hoàn tất quét ảnh toàn site!');
      else toast.error(data.error || 'Quét ảnh thất bại');
    } catch {
      toast.error('Không thể kết nối /api/admin/image-audit');
    } finally {
      setAuditingImages(false);
    }
  }

  async function handleCloneTasks() {
    try {
      const res = await cloneDailyTasks();
      if ((res as any)?.success !== false) toast.success('Đã nhân bản công việc hàng ngày!');
      else toast.error('Không thể nhân bản công việc.');
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Lỗi nhân bản công việc');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#3A2E2B] flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#8D6E53]" />
            Trung tâm Vận hành, Cron &amp; Xuất dữ liệu
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Giám sát sức khỏe hệ thống, kích hoạt 5 Cron jobs, quét ảnh broken và tải backup SQL/CSV.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refresh()}
          className="px-3.5 py-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Làm mới
        </button>
      </div>

      {/* Health Banner */}
      <div className="p-4 rounded-2xl bg-white border border-gray-200 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className={`w-3 h-3 rounded-full ${health?.status === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          <div>
            <div className="text-sm font-bold text-gray-800">
              Trạng thái hệ thống: {health?.status === 'ok' ? 'Hoạt động ổn định (200 OK)' : 'Đang kiểm tra...'}
            </div>
            <div className="text-xs text-gray-500">
              DB Latency: {health?.dbLatencyMs ?? '—'} ms · Env: {health?.environment ?? 'production'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleBackupSql}
            disabled={backingUp}
            className="px-3.5 py-2 rounded-xl bg-[#5C4033] hover:bg-[#3A2E2B] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            {backingUp ? 'Đang xuất...' : 'Backup SQL'}
          </button>
          <button
            type="button"
            onClick={handleImageAudit}
            disabled={auditingImages}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            {auditingImages ? 'Đang quét...' : 'Quét ảnh lỗi'}
          </button>
          <button
            type="button"
            onClick={handleCloneTasks}
            className="px-3.5 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Nhân bản Task ngày
          </button>
        </div>
      </div>

      {/* 5 Cron Jobs Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {CRON_JOBS.map((job) => {
          const log = cronLogs.find((l) => l.name === job.id)?.lastRun;
          return (
            <div key={job.id} className="p-4 rounded-2xl bg-white border border-gray-200 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#3A2E2B]">{job.label}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    log ? (log.success ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700') : 'bg-gray-100 text-gray-500'
                  }`}>
                    {log ? (log.success ? 'OK' : 'ERROR') : 'Chưa chạy 24h'}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1">{job.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => handleRunCron(job.id)}
                disabled={runningJob === job.id}
                className="w-full py-2 rounded-xl bg-[#FAF6F0] hover:bg-[#EADDCD] text-[#5C4033] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                {runningJob === job.id ? 'Đang chạy...' : 'Chạy ngay'}
              </button>
            </div>
          );
        })}
      </div>

      {/* CSV/JSON Export Strip */}
      <div className="p-4 rounded-2xl bg-white border border-gray-200 space-y-3">
        <div className="text-sm font-bold text-[#3A2E2B] flex items-center gap-2">
          <Download className="w-4 h-4 text-[#8D6E53]" />
          Xuất dữ liệu báo cáo (CSV / JSON)
        </div>
        <div className="flex flex-wrap gap-2">
          {(['appointments', 'customers', 'services'] as const).map((type) => (
            <a
              key={type}
              href={`/api/export?type=${type}&format=csv`}
              className="px-3.5 py-2 rounded-xl border border-[#EADDCD] hover:bg-[#FAF6F0] text-xs font-bold text-[#5C4033]"
            >
              Tải {type}.csv
            </a>
          ))}
        </div>
      </div>

      {imageAuditResult && (
        <pre className="p-4 rounded-2xl bg-gray-950 text-emerald-300 text-xs overflow-x-auto max-h-64">
          {JSON.stringify(imageAuditResult, null, 2)}
        </pre>
      )}
    </div>
  );
}
