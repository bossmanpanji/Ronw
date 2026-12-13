import { useEffect, useId, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Copy,
  Download,
  Loader2,
  Share2,
  X,
} from 'lucide-react';
import { getCategoryLabel } from '../constants/teams';
import { ModalPortal } from './ModalPortal';
import type {
  GuildEventLeave,
  GuildLeagueSignup,
  GuildLineupParty,
  GuildLineupPartySlot,
} from '../types/signup';
import {
  renderPartyRaidLandscapePng,
  type RenderedPartyScreenshot,
} from '../utils/partyScreenshot';
import type { ToastData } from './Toast';

interface PartyScreenshotModalProps {
  party: GuildLineupParty;
  partySlots: GuildLineupPartySlot[];
  signups: GuildLeagueSignup[];
  leaveBySignupId?: Map<string, GuildEventLeave>;
  guildLogoUrl?: string | null;
  onClose: () => void;
  onNotify: (toast: Omit<ToastData, 'id'>) => void;
}

export function PartyScreenshotModal({
  party,
  partySlots,
  signups,
  leaveBySignupId,
  guildLogoUrl,
  onClose,
  onNotify,
}: PartyScreenshotModalProps) {
  const [rendered, setRendered] = useState<RenderedPartyScreenshot | null>(null);
  const [isGenerating, setIsGenerating] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const titleId = useId();

  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setIsGenerating(true);
    setErrorMessage(null);

    void renderPartyRaidLandscapePng({
      party,
      partySlots,
      signups,
      leaveBySignupId,
      guildLogoUrl,
    })
      .then((result) => {
        if (!cancelled) {
          setRendered(result);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Gagal membuat screenshot party raid.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsGenerating(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [party, partySlots, signups, leaveBySignupId, guildLogoUrl]);

  const supportsClipboardImage =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write) &&
    typeof ClipboardItem !== 'undefined';

  const supportsWebShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function';

  function handleDownload() {
    if (!rendered) return;
    const link = document.createElement('a');
    link.href = rendered.dataUrl;
    link.download = rendered.filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onNotify({
      type: 'success',
      title: 'Screenshot diunduh',
      message: `${party.name} (Landscape 16:9) berhasil diunduh.`,
    });
  }

  async function handleCopyImage() {
    if (!rendered || !supportsClipboardImage) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': rendered.blob }),
      ]);
      setCopiedImage(true);
      onNotify({
        type: 'success',
        title: 'Gambar disalin',
        message: 'Screenshot landscape siap ditempel ke Discord atau WhatsApp.',
      });
      window.setTimeout(() => setCopiedImage(false), 2000);
    } catch {
      onNotify({
        type: 'error',
        title: 'Gagal menyalin gambar',
        message: 'Browser menolak salin gambar. Silakan gunakan tombol Unduh PNG.',
      });
    }
  }

  async function handleShare() {
    if (!rendered || !supportsWebShare || isSharing) return;
    const file = new File([rendered.blob], rendered.filename, { type: 'image/png' });

    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
      handleDownload();
      return;
    }

    setIsSharing(true);
    try {
      await navigator.share({
        title: `${getCategoryLabel(party.category)} · ${party.name}`,
        text: `Lineup Party Raid ${party.name} (${getCategoryLabel(party.category)})`,
        files: [file],
      });
    } catch (err) {
      // Ignore user cancellation; fallback to download on genuine unsupported share error
      if (err instanceof Error && err.name !== 'AbortError') {
        handleDownload();
      }
    } finally {
      setIsSharing(false);
    }
  }

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="px-5 pt-5 pb-3.5 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 id={titleId} className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Camera aria-hidden="true" className="w-5 h-5 text-[#3730A3] shrink-0" />
              <span>Screenshot Party Raid (Landscape)</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5 truncate">
              {getCategoryLabel(party.category)} · {party.name} · 16:9 ({rendered?.width ?? 1760} ×{' '}
              {rendered?.height ?? 990})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
          >
            <X aria-hidden="true" className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-slate-50/70 flex items-center justify-center">
          {isGenerating ? (
            <div className="py-16 flex flex-col items-center gap-3 text-slate-500 text-sm">
              <Loader2 aria-hidden="true" className="w-6 h-6 animate-spin text-[#3730A3]" />
              <span>Membuat screenshot landscape...</span>
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5"
            >
              <AlertCircle aria-hidden="true" className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          ) : rendered ? (
            <div className="w-full rounded-xl border border-slate-200 bg-white shadow-md overflow-hidden">
              <img
                src={rendered.dataUrl}
                alt={`Screenshot landscape ${party.name}`}
                className="w-full h-auto block aspect-video object-contain"
              />
            </div>
          ) : null}
        </div>

        <div className="px-5 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          {supportsClipboardImage && (
            <button
              type="button"
              disabled={!rendered || isGenerating}
              onClick={() => void handleCopyImage()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-50"
            >
              {copiedImage ? (
                <>
                  <Check aria-hidden="true" className="w-4 h-4 text-emerald-600" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="w-4 h-4" />
                  <span>Salin Gambar</span>
                </>
              )}
            </button>
          )}

          {supportsWebShare && (
            <button
              type="button"
              disabled={!rendered || isGenerating || isSharing}
              onClick={() => void handleShare()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs sm:text-sm font-semibold text-[#3730A3] inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-50"
            >
              {isSharing ? (
                <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 aria-hidden="true" className="w-4 h-4" />
              )}
              <span>Bagikan</span>
            </button>
          )}

          <button
            type="button"
            disabled={!rendered || isGenerating}
            onClick={handleDownload}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#3730A3] hover:bg-[#312E81] text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:bg-slate-200 disabled:text-slate-500"
          >
            <Download aria-hidden="true" className="w-4 h-4" />
            <span>Unduh PNG</span>
          </button>
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
