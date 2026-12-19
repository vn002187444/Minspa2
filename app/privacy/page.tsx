import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Chính sách bảo mật | Min Nail & Hair Salon',
  description: 'Chính sách bảo vệ dữ liệu khách hàng, thông tin đặt lịch và quyền riêng tư tại Min Nail & Hair Salon.',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#FAF6F0] text-[#2E2421] py-16 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-[#EADDCD]/60 space-y-6">
        <div className="flex items-center justify-between border-b border-[#EADDCD]/50 pb-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#3A2E2B]">
            Chính sách bảo mật thông tin
          </h1>
          <Link href="/" className="text-sm font-semibold text-[#8D6E53] hover:underline">
            ← Trang chủ
          </Link>
        </div>

        <p className="text-sm text-gray-600 leading-relaxed">
          Min Nail &amp; Hair Salon cam kết bảo vệ quyền riêng tư và dữ liệu cá nhân của khách hàng khi đặt lịch trực tuyến, sử dụng gói liệu trình và nhận thông báo nhắc hẹn.
        </p>

        <section className="space-y-2">
          <h2 className="font-bold text-lg text-[#5C4033]">1. Thông tin chúng tôi thu thập</h2>
          <p className="text-sm text-gray-600 leading-relaxed">
            Họ tên, số điện thoại, địa chỉ email (tùy chọn), lịch sử sử dụng dịch vụ và ghi chú chăm sóc (màu sơn gel, công thức tóc, lưu ý dị ứng) nhằm cá nhân hóa trải nghiệm phục vụ tại salon.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-bold text-lg text-[#5C4033]">2. Mục đích sử dụng</h2>
          <p className="text-sm text-gray-600 leading-relaxed">
            Xác nhận và nhắc lịch hẹn tự động, quản lý số buổi còn lại trong gói liệu trình, thông báo khi có khung giờ trống (Waitlist) và gửi ưu đãi khi khách hàng chủ động đăng ký.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-bold text-lg text-[#5C4033]">3. Bảo mật &amp; Quyền của khách hàng</h2>
          <p className="text-sm text-gray-600 leading-relaxed">
            Dữ liệu được mã hóa đường truyền HTTPS/TLS và phân quyền truy cập nghiêm ngặt (RLS). Chúng tôi không chia sẻ hoặc bán thông tin khách hàng cho bên thứ ba. Khách hàng có quyền yêu cầu cập nhật hoặc xóa hồ sơ bất cứ lúc nào tại quầy lễ tân hoặc qua hotline salon.
          </p>
        </section>
      </div>
    </main>
  );
}
