import { useEffect, useId, useState, type MouseEvent } from 'react';
import {
  BarChart3,
  CalendarClock,
  HelpCircle,
  Megaphone,
  MessageSquare,
  Shield,
  Swords,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ModalPortal } from './ModalPortal';

export type FeatureGuideTopic =
  | 'guild-info'
  | 'event-countdown'
  | 'account-status'
  | 'job-summary'
  | 'member-list'
  | 'raid-lineup'
  | 'fixed-party'
  | 'messages';

interface GuideTopicContent {
  title: string;
  subtitle: string;
  icon: typeof Users;
  iconColorClass: string;
  steps: string[];
  adminNotes?: string[];
}

const GUIDE_TOPICS: Record<FeatureGuideTopic, GuideTopicContent> = {
  'guild-info': {
    title: 'Info Guild & Pengumuman',
    subtitle: 'Identitas guild, tautan komunitas, dan banner info',
    icon: Megaphone,
    iconColorClass: 'bg-rose-50 text-rose-700 border-rose-200/80',
    steps: [
      'Gunakan tombol YouTube dan Discord di kartu guild untuk membuka kanal resmi guild secara cepat.',
      'Jika ada pengumuman aktif, banner berwarna kuning akan tampil di bagian atas halaman agar semua anggota langsung membacanya saat login.',
    ],
    adminNotes: [
      'Tekan kotak logo guild di sebelah nama guild untuk mengganti logo guild.',
      'Gunakan tombol Buat Pengumuman, ikon pensil, atau tempat sampah pada banner untuk menulis, mengubah, atau menghapus pengumuman.',
    ],
  },
  'event-countdown': {
    title: 'Jadwal Event & Izin Hadir',
    subtitle: 'Hitung mundur jadwal event guild dalam waktu WIB',
    icon: CalendarClock,
    iconColorClass: 'bg-indigo-50 text-[#3730A3] border-indigo-200/80',
    steps: [
      'Pilih salah satu dari 3 event terdekat pada bar atas (atau geser kiri/kanan di HP) untuk melihat jadwal dan hitung mundurnya.',
      'Jika berhalangan hadir, tekan tombol Izin Hadir lalu tulis alasan singkat agar Admin tahu saat menyusun party.',
      'Jika ternyata bisa hadir, tekan Batalkan Izin Hadir atau ketuk baris daftar izin untuk melihat anggota lain yang sedang izin.',
    ],
    adminNotes: [
      'Admin dapat membuka Izin Hadir lalu memilih anggota lain dari daftar jika ingin menginput atau membatalkan izin mewakili member.',
    ],
  },
  'account-status': {
    title: 'Kartu Akun & Posisi Lineup',
    subtitle: 'Ringkasan profil pribadi, pesan, dan slot raid Anda',
    icon: UserCheck,
    iconColorClass: 'bg-sky-50 text-sky-700 border-sky-200/80',
    steps: [
      'Bagian Posisi di Lineup otomatis menampilkan semua team dan nomor party tempat karakter Anda ditempatkan.',
      'Tekan tombol Pesan untuk membuka chat pribadi antar anggota; angka di tombol menunjukkan pesan baru yang belum dibaca.',
      'Tekan Edit Data untuk mengubah nick in-game, mengganti job, atau memperbarui kode PIN 6 digit Anda.',
    ],
  },
  'job-summary': {
    title: 'Ringkasan Komposisi Job',
    subtitle: 'Rekap otomatis jumlah setiap job di dalam guild',
    icon: BarChart3,
    iconColorClass: 'bg-teal-50 text-teal-700 border-teal-200/80',
    steps: [
      'Menampilkan total anggota terdaftar berdasarkan job masing-masing secara otomatis dan real-time.',
      'Berguna untuk melihat keseimbangan komposisi job guild sebelum menyusun team Guild League, Siege, atau Polarity.',
    ],
  },
  'member-list': {
    title: 'Daftar Anggota Guild',
    subtitle: 'Direktori seluruh anggota beserta filter dan status izin',
    icon: Users,
    iconColorClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    steps: [
      'Gunakan kotak pencarian untuk mencari nick anggota atau filter berdasarkan job dan tipe job.',
      'Tekan ikon pesan pada baris anggota untuk langsung membuka chat pribadi dengan pemain tersebut, atau Unduh CSV untuk menyimpan data.',
    ],
    adminNotes: [
      'Admin dapat menambahkan anggota baru melalui form di atas ringkasan job.',
      'Admin bisa mengedit data/role anggota, menghapus akun, serta menyeret (drag & drop) baris anggota untuk mengatur urutan tampilan.',
    ],
  },
  'raid-lineup': {
    title: 'Susunan Lineup Raid',
    subtitle: 'Pembagian team Guild League, Siege, dan Polarity',
    icon: Swords,
    iconColorClass: 'bg-amber-50 text-amber-700 border-amber-200/80',
    steps: [
      'Pilih kategori Guild League, Siege, atau Polarity untuk melihat susunan party pada masing-masing event.',
      'Gunakan kolom cari nick untuk menyorot posisi pemain, atau ketuk judul party untuk melipat/membuka daftar slotnya.',
      'Tekan tombol Screenshot di sudut kanan kartu party untuk mengunduh gambar susunan party dalam format landscape.',
    ],
    adminNotes: [
      'Buat team baru dan atur jumlah sub-party (1–8 party) melalui tombol pensil pada header team.',
      'Ketuk slot kosong atau terisi untuk memilih anggota dengan filter Belum Ada Party, Izin, Job, atau Semua Member, serta seret slot/kartu untuk menukar posisi.',
      'Gunakan tombol Publikasikan Lineup untuk menyalin pengumuman susunan party dalam bahasa Indonesia atau Inggris.',
    ],
  },
  'fixed-party': {
    title: 'Party Tetap (5 Slot)',
    subtitle: 'Kelompok party permanen untuk aktivitas rutin guild',
    icon: Shield,
    iconColorClass: 'bg-violet-50 text-violet-700 border-violet-200/80',
    steps: [
      'Menampilkan daftar squad permanen berisi maksimal 5 anggota per team di luar susunan event mingguan.',
      'Gunakan Unduh CSV untuk mengekspor daftar team tetap beserta seluruh anggotanya.',
    ],
    adminNotes: [
      'Admin dapat menambah team baru, mengubah nama, atau menghapus team.',
      'Ketuk slot untuk memilih anggota (tersedia filter anggota yang belum masuk Party Tetap) dan seret slot atau kartu team untuk mengatur ulang.',
    ],
  },
  messages: {
    title: 'Pesan Antar Pemain',
    subtitle: 'Chat pribadi langsung antar sesama anggota guild',
    icon: MessageSquare,
    iconColorClass: 'bg-sky-50 text-sky-700 border-sky-200/80',
    steps: [
      'Pilih anggota dari daftar percakapan atau cari nick di panel kiri untuk memulai obrolan pribadi.',
      'Pesan terkirim secara real-time dengan penanda sudah dibaca dan penghitung pesan belum dibaca.',
      'Tekan Enter untuk mengirim pesan dengan cepat, atau Shift + Enter untuk membuat baris baru.',
    ],
  },
};

interface FeatureHelpButtonProps {
  topic: FeatureGuideTopic;
  isAdmin?: boolean;
  className?: string;
}

export function FeatureHelpButton({
  topic,
  isAdmin = false,
  className = '',
}: FeatureHelpButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();
  const guide = GUIDE_TOPICS[topic];
  const Icon = guide.icon;

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  function handleOpen(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    setIsOpen(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label={`Panduan fitur ${guide.title}`}
        title={`Penjelasan ${guide.title}`}
        className={`relative w-6 h-6 rounded-full border border-slate-200/90 bg-white/85 text-slate-400 hover:text-[#3730A3] hover:border-indigo-200 hover:bg-indigo-50/80 shadow-2xs inline-flex items-center justify-center shrink-0 transition-colors after:content-[''] after:absolute after:-inset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-1 ${className}`}
      >
        <HelpCircle aria-hidden="true" className="w-3.5 h-3.5" />
      </button>

      <AnimatePresence>
        {isOpen && (
          <ModalPortal>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6"
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setIsOpen(false)}
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
              />

              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.98 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 w-full sm:max-w-md max-h-[85dvh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200/90 shadow-[0_24px_60px_rgba(15,23,42,0.22)] flex flex-col overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-slate-200/80 flex items-start justify-between gap-3 shrink-0 bg-slate-50/70">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${guide.iconColorClass}`}
                    >
                      <Icon aria-hidden="true" className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 id={titleId} className="text-base font-bold text-slate-900 leading-snug">
                        {guide.title}
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">{guide.subtitle}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Tutup penjelasan"
                    title="Tutup"
                    className="min-h-[40px] min-w-[40px] -mr-1.5 -mt-1 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                  >
                    <X aria-hidden="true" className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Cara Penggunaan
                    </p>
                    <ul className="space-y-2">
                      {guide.steps.map((step, index) => (
                        <li
                          key={index}
                          className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed"
                        >
                          <span className="w-5 h-5 rounded-full bg-indigo-50 border border-indigo-200/80 text-[11px] font-bold text-[#3730A3] flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1">{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {isAdmin && guide.adminNotes && guide.adminNotes.length > 0 && (
                    <div className="rounded-xl border border-amber-200/90 bg-amber-50/70 p-3.5 space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-amber-900">
                        Fitur Khusus Admin
                      </p>
                      <ul className="space-y-1.5">
                        {guide.adminNotes.map((note, index) => (
                          <li
                            key={index}
                            className="flex items-start gap-2 text-xs sm:text-[13px] text-amber-950 leading-relaxed"
                          >
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0 mt-2"
                            />
                            <span className="min-w-0 flex-1">{note}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="px-5 py-3.5 border-t border-slate-200/80 bg-slate-50/70 flex justify-end shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3730A3] hover:bg-[#312E81] text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2"
                  >
                    Mengerti
                  </button>
                </div>
              </motion.div>
            </div>
          </ModalPortal>
        )}
      </AnimatePresence>
    </>
  );
}
