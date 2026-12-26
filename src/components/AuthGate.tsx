import { useState, type FormEvent } from 'react';
import { Factory, ArrowRight, ExternalLink, ShieldCheck, KeyRound } from 'lucide-react';
import { HERO_IMAGE_PATH } from '../lib/constants';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  onFallbackPopupSignIn: () => Promise<void>;
  onAdminSignIn: (username: string, password: string) => Promise<void>;
  onClearAdminError: () => void;
  onEnterDemo: () => void;
  error: string | null;
  adminError: string | null;
  signingIn: boolean;
  adminSigningIn: boolean;
}

export function AuthGate({
  onSignIn,
  onFallbackPopupSignIn,
  onAdminSignIn,
  onClearAdminError,
  onEnterDemo,
  error,
  adminError,
  signingIn,
  adminSigningIn,
}: AuthGateProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [adminFormOpen, setAdminFormOpen] = useState(false);
  const [adminUsername, setAdminUsername] = useState('Admin01');
  const [adminPassword, setAdminPassword] = useState('');
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';
  const busy = signingIn || adminSigningIn;
  const canSubmitAdmin =
    adminUsername.trim().length > 0 && adminPassword.length > 0 && !busy;

  const closeAdminForm = () => {
    setAdminFormOpen(false);
    setAdminPassword('');
    onClearAdminError();
  };

  const handleAdminSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmitAdmin) return;
    void onAdminSignIn(adminUsername, adminPassword);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex flex-col lg:flex-row">
      {/* Left panel: Brand, value proposition & Google sign-in */}
      <div className="lg:w-[46%] xl:w-[42%] flex flex-col justify-between bg-white border-b lg:border-b-0 lg:border-r border-[#E2E8F0] px-8 py-10 sm:px-12 lg:px-14 lg:py-12">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#0F172A] text-white flex items-center justify-center shrink-0">
            <Factory className="w-4 h-4" />
          </div>
          <span className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
            MachLog
          </span>
        </div>

        <div className="my-12 lg:my-0 max-w-md">
          <p className="text-xs font-medium text-[#475569] mb-4">
            ระบบบริหารงานเครื่องจักรและซ่อมบำรุงในโรงงาน
          </p>
          <h1
            className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F172A] leading-[1.2] mb-5"
            style={{ textWrap: 'balance' }}
          >
            บันทึกสถานะเครื่องจักรและแจ้งเตือนการซ่อมบำรุงในที่เดียว
          </h1>
          <p className="text-[15px] text-[#475569] leading-relaxed mb-8">
            ติดตามชั่วโมงเดินเครื่อง ยอดผลิต อุณหภูมิ ความสั่นสะเทือน และรอบ Preventive Maintenance
            พร้อมกราฟสรุปประสิทธิภาพแบบเรียลไทม์สำหรับทีมช่างและผู้จัดการโรงงาน
          </p>

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={onSignIn}
              disabled={busy}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{signingIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onEnterDemo}
              disabled={busy}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-white hover:bg-[#F8FAFC] disabled:opacity-60 text-[#0F172A] border border-[#E2E8F0] text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>โหมดสาธิต (ไม่ต้องเข้าสู่ระบบ)</span>
            </button>
            <p className="text-xs text-[#64748B] leading-relaxed">
              ทดลองใช้งานครบทุกฟังก์ชันได้ทันที ข้อมูลจะถูกเก็บไว้ในเบราว์เซอร์ของคุณเท่านั้น
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#64748B]">
              <button
                type="button"
                onClick={onFallbackPopupSignIn}
                disabled={busy}
                className="underline hover:text-[#0F172A] transition-colors cursor-pointer disabled:opacity-50"
              >
                ลองเข้าสู่ระบบด้วยวิธีสำรอง
              </button>
              {isInIframe && (
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#1D4ED8] hover:text-[#1E40AF] underline"
                >
                  <span>เปิดแอปในแท็บใหม่</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {/* Separate sign-in entry for the admin console account */}
          <div className="mt-6 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-md bg-white border border-[#E2E8F0] text-[#0F172A] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#0F172A]">สำหรับผู้ดูแลระบบ</p>
                <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                  เข้าสู่ระบบด้วยบัญชีผู้ดูแล (Admin01) เพื่อเปิดใช้หน้าหลังบ้านและดูข้อมูลทุกทีม
                </p>
              </div>
            </div>

            {!adminFormOpen ? (
              <button
                type="button"
                onClick={() => {
                  onClearAdminError();
                  setAdminFormOpen(true);
                  setAdminPassword('');
                }}
                disabled={busy}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-[#EFF6FF] disabled:opacity-60 text-[#0F172A] border border-[#CBD5E1] text-sm font-medium rounded-md transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>เข้าสู่ระบบด้วย Admin01</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <form onSubmit={handleAdminSubmit} className="mt-3 space-y-2.5">
                <div>
                  <label
                    htmlFor="admin-username"
                    className="block text-xs font-medium text-[#334155] mb-1"
                  >
                    ชื่อผู้ใช้
                  </label>
                  <input
                    id="admin-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    disabled={adminSigningIn}
                    placeholder="Admin01"
                    className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-md text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/15"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-medium text-[#334155] mb-1"
                  >
                    รหัสผ่าน
                  </label>
                  <input
                    id="admin-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    disabled={adminSigningIn}
                    placeholder="กรอกรหัสผ่านผู้ดูแล"
                    autoFocus
                    className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-md text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/15"
                  />
                </div>
                {adminError && (
                  <p
                    role="alert"
                    className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-md px-3 py-2 leading-relaxed"
                  >
                    {adminError}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={!canSubmitAdmin}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
                  >
                    {adminSigningIn ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบผู้ดูแล'}
                  </button>
                  <button
                    type="button"
                    onClick={closeAdminForm}
                    disabled={adminSigningIn}
                    className="px-4 py-2.5 bg-white hover:bg-[#F1F5F9] disabled:opacity-50 text-[#475569] border border-[#E2E8F0] text-sm font-medium rounded-md transition-colors cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>
              </form>
            )}

            <p className="mt-2.5 text-[11px] leading-relaxed text-[#94A3B8]">
              บัญชีทั่วไปที่เข้าสู่ระบบด้วย Google จะเห็นเฉพาะข้อมูลทีมของตัวเอง และไม่มีเมนูหรือหน้า Admin
            </p>
          </div>

          {error && (
            <div className="mt-4 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-xs text-[#991B1B] leading-relaxed" role="alert">
              <p>{error}</p>
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 mt-2 font-medium text-[#B91C1C] underline"
              >
                <span>เปิดแอปในแท็บใหม่เพื่อเข้าสู่ระบบโดยตรง</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          <div className="mt-10 pt-8 border-t border-[#E2E8F0] grid grid-cols-1 gap-4 text-sm">
            <div>
              <p className="font-medium text-[#0F172A]">แดชบอร์ดกราฟวิเคราะห์ครบถ้วน</p>
              <p className="text-[#64748B] text-[13px] mt-0.5">
                เปรียบเทียบชั่วโมงเดินเครื่อง เวลาหยุดซ่อม และแนวโน้มค่าตรวจวัดรายเครื่อง
              </p>
            </div>
            <div>
              <p className="font-medium text-[#0F172A]">แจ้งเตือนซ่อมบำรุงอัตโนมัติ</p>
              <p className="text-[#64748B] text-[13px] mt-0.5">
                สร้างใบแจ้งเตือนทันทีเมื่อครบเกณฑ์ PM อุณหภูมิหรือความสั่นเกินกำหนด
              </p>
            </div>
            <div>
              <p className="font-medium text-[#0F172A]">ส่งออกรายงานเป็นไฟล์ CSV</p>
              <p className="text-[#64748B] text-[13px] mt-0.5">
                ดาวน์โหลดประวัติการทำงานรองรับภาษาไทยใน Microsoft Excel ทันที
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#64748B]">
          ข้อมูลถูกจัดเก็บอย่างปลอดภัยแยกตามบัญชีผู้ใช้งานบน Cloud Firestore
        </p>
      </div>

      {/* Right panel: High-contrast factory photography with subtle scrim */}
      <div className="relative flex-1 min-h-[320px] lg:min-h-screen bg-[#0F172A] overflow-hidden">
        {!imgFailed ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="สายการผลิตเครื่องจักร CNC ในโรงงานอุตสาหกรรม"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0F172A] to-[#1E293B] text-white/40">
            <Factory className="w-20 h-20" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/20 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-8 sm:p-12 text-white">
          <div className="grid grid-cols-3 gap-6 max-w-xl border-t border-white/20 pt-6">
            <div>
              <p className="text-2xl font-semibold tabular-nums font-mono">PM</p>
              <p className="text-xs text-white/80 mt-1">ติดตามรอบบำรุงรักษา</p>
            </div>
            <div>
              <p className="text-2xl font-semibold tabular-nums font-mono">OEE</p>
              <p className="text-xs text-white/80 mt-1">อัตราความพร้อมใช้งาน</p>
            </div>
            <div>
              <p className="text-2xl font-semibold tabular-nums font-mono">CSV</p>
              <p className="text-xs text-white/80 mt-1">ส่งออกรายงานทันที</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
