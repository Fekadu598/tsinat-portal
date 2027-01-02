import React, { useMemo } from 'react';
import {
  Clock,
  Download,
  Eye,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { FamilyId, FamilyMeetingMinute, HibretDocument } from '../../types';

const DISCUSSION_SLOTS = Array.from({ length: 12 }, (_, index) => index + 1);

interface FamilyMeetingMinutesProps {
  familyId: FamilyId;
  minutes: FamilyMeetingMinute[];
  todayDate: string;
  canUpload: boolean;
  canReview: boolean;
  busyById: Record<string, boolean>;
  onStartUpload: (slot: number, meetingDate: string) => void;
  onPreview: (doc: HibretDocument) => void;
  onDownload: (doc: HibretDocument) => void;
  onReview: (minute: FamilyMeetingMinute) => void;
  onDelete: (minute: FamilyMeetingMinute) => void;
}

export const FamilyMeetingMinutes: React.FC<FamilyMeetingMinutesProps> = ({
  familyId,
  minutes,
  todayDate,
  canUpload,
  canReview,
  busyById,
  onStartUpload,
  onPreview,
  onDownload,
  onReview,
  onDelete,
}) => {
  const { t: translateUi } = useI18n();

  const bySlot = useMemo(() => {
    const map = new Map<number, FamilyMeetingMinute>();
    for (const minute of minutes || []) {
      if (Number(minute.familyId) !== Number(familyId)) continue;
      const slot = Number(minute.slot);
      if (slot >= 1 && slot <= 12 && !map.has(slot)) map.set(slot, minute);
    }
    return map;
  }, [minutes, familyId]);

  const securedCount = useMemo(
    () =>
      Array.from(bySlot.values()).filter(
        (minute) => minute.isSecured || minute.status === 'secured'
      ).length,
    [bySlot]
  );

  const firstEmptySlot = DISCUSSION_SLOTS.find((slot) => !bySlot.has(slot)) ?? 1;

  const toDocument = (
    minute: FamilyMeetingMinute,
    locked: boolean
  ): HibretDocument =>
    ({
      id: minute.id,
      docCode: `FAM-${familyId}-MIN-${minute.slot}`,
      titleAm: `የቤተሰብ ውይይት ${minute.slot}${minute.discussionTopic ? ` — ${minute.discussionTopic}` : ''}`,
      summaryAm: [
        minute.attendanceNotes ? `ተሳትፎ፦ ${minute.attendanceNotes}` : '',
        minute.compositionNotes ? `ድምዳሜ/ማስታወሻ፦ ${minute.compositionNotes}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      fileUrl: minute.fileUrl,
      fileName: minute.fileName,
      submittedBy: minute.uploadedByName,
      date: minute.meetingDate,
      status: locked ? 'APPROVED' : 'PENDING',
      scope: 'FAMILY',
      familyId,
    }) as HibretDocument;

  const openUpload = (slot: number) => onStartUpload(slot, todayDate);

  return (
    <section className="mt-6 rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-sm">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-primary dark:text-brand-primary-light">
            {translateUi("የቤተሰብ ውይይት መዝገብ")}
          </p>
          <h2 className="mt-1 font-display text-lg font-bold text-ink-light dark:text-ink-dark">
            {translateUi("የቤተሰብ ውይይቶች (1–12)")}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi("እያንዳንዱ ውይይት የተቃኘ ቃለ-ጉባኤ (ምስል/PDF)፣ ቀን፣ ርዕስ፣ ተሳትፎ እና የገምጋሚ ሁኔታ ይይዛል። በሰብሳቢ/ምክትል ሰብሳቢ ወይም በፖለቲካ ዘርፍ ከተገመገመ በኋላ መዝገቡ ይቆለፋል።")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900">
            {translateUi("የተጠበቁ")} {securedCount}/12
          </span>
          {canUpload && (
            <button
              type="button"
              onClick={() => openUpload(firstEmptySlot)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />{" "}
              <span>{translateUi("የውይይት መዝገብ ጫን")}</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {DISCUSSION_SLOTS.map((slot) => {
          const rec = bySlot.get(slot);
          const locked = Boolean(
            rec && (rec.isSecured || rec.status === 'secured')
          );
          const cardTone = locked
            ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/10"
            : rec
              ? "border-amber-200 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/10"
              : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40";
          const badgeTone = locked
            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
            : rec
              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";

          return (
            <div
              key={slot}
              className={`rounded-[var(--radius-control)] border p-3 ${cardTone}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-ink-light dark:text-ink-dark">
                    {translateUi("የቤተሰብ ውይይት")} {slot}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                    {rec
                      ? rec.meetingDate
                      : translateUi("ገና አልተመዘገበም")}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeTone}`}
                >
                  {locked ? (
                    <>
                      <Lock className="h-3 w-3" /> {translateUi("የተጠበቀ")}
                    </>
                  ) : rec ? (
                    <>
                      <Clock className="h-3 w-3" /> {translateUi("የተመዘገበ")}
                    </>
                  ) : (
                    translateUi("ባዶ")
                  )}
                </span>
              </div>

              {rec ? (
                <div className="mt-2 space-y-1.5">
                  <p className="text-xs font-semibold text-ink-light dark:text-ink-dark line-clamp-2">
                    {rec.discussionTopic}
                  </p>
                  {rec.attendanceNotes && (
                    <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark line-clamp-2">
                      {translateUi("ተሳትፎ፡")} {rec.attendanceNotes}
                    </p>
                  )}
                  {rec.compositionNotes && (
                    <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark line-clamp-2">
                      {translateUi("ቅንብር፡")} {rec.compositionNotes}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {rec.fileUrl && (
                      <button
                        type="button"
                        onClick={() => onPreview(toDocument(rec, locked))}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="h-3 w-3" />{" "}
                        {translateUi("ክፈት / አንብብ")}
                      </button>
                    )}
                    {rec.fileUrl && (
                      <button
                        type="button"
                        onClick={() => onDownload(toDocument(rec, locked))}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="h-3 w-3" /> {translateUi("አውርድ")}
                      </button>
                    )}
                    {canReview && !locked && (
                      <button
                        type="button"
                        onClick={() => onReview(rec)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <ShieldCheck className="h-3 w-3" />{" "}
                        {translateUi("ገምግሞ ቆልፍ")}
                      </button>
                    )}
                    {canUpload && (
                      <button
                        type="button"
                        disabled={Boolean(busyById[rec.id])}
                        onClick={() => onDelete(rec)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 dark:border-red-900 px-2.5 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="h-3 w-3" /> {translateUi("ሰርዝ")}
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {translateUi("የጫነው፡")} {rec.uploadedByName}
                    {rec.uploadedAt
                      ? ` • ${new Date(rec.uploadedAt).toLocaleDateString('am-ET')}`
                      : ''}
                    {locked && rec.reviewedByName
                      ? ` • ገምጋሚ፡ ${rec.reviewedByName}`
                      : ''}
                  </p>
                  {rec.sha256 && (
                    <p className="text-[10px] font-mono text-slate-400 break-all">
                      {translateUi("SHA-256:")} {rec.sha256.slice(0, 16)}…
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-3">
                  {canUpload ? (
                    <button
                      type="button"
                      onClick={() => openUpload(slot)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />{" "}
                      {translateUi("ይህን ቦታ ሙላ")}
                    </button>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      {translateUi("መዝገብ የለም።")}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
