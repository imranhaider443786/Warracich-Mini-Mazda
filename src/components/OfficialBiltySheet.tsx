import React, { useEffect, useRef, useState } from 'react';
import {
  loadHalftoneTruckDataUrl,
  MANAGER_SIGNATURE_DATA_URL,
  TRUCK_WATERMARK_URL,
} from '../services/biltyArtwork';
import { splitContactNameAndNickname } from '../i18n';
import { AddaSettings, BiltyRecord } from '../types';

interface OfficialBiltySheetProps {
  bilty: BiltyRecord;
  settings: AddaSettings;
  zoomed?: boolean;
}

const SHEET_WIDTH = 794; // 210mm @ 96 DPI (A4 Portrait width)
const SHEET_HEIGHT = 1123; // 297mm @ 96 DPI (Full A4 Portrait height)

const DualOutlineUrdu: React.FC<{
  text: string;
  sizeClass: string;
  backClass?: string;
  frontColorClass?: string;
}> = ({
  text,
  sizeClass,
  backClass = 'bilty-outline-back-sm',
  frontColorClass = 'text-[#dc2626]',
}) => (
  <span className={`relative inline-block ${sizeClass}`}>
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 select-none ${backClass}`}
    >
      {text}
    </span>
    <span className={`relative z-10 ${frontColorClass}`}>{text}</span>
  </span>
);

export const OfficialBiltySheet: React.FC<OfficialBiltySheetProps> = ({
  bilty,
  settings,
  zoomed = false,
}) => {
  const scalerRef = useRef<HTMLDivElement | null>(null);
  const mastheadBoxRef = useRef<HTMLDivElement | null>(null);
  const mastheadTextRef = useRef<HTMLDivElement | null>(null);
  const imranBoxRef = useRef<HTMLDivElement | null>(null);
  const imranTitleRef = useRef<HTMLDivElement | null>(null);
  const imranNumRef = useRef<HTMLSpanElement | null>(null);
  const termsBoxRef = useRef<HTMLDivElement | null>(null);
  const termLineRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const patronBoxRef = useRef<HTMLDivElement | null>(null);
  const patronNameRef = useRef<HTMLSpanElement | null>(null);
  const patronUnionRef = useRef<HTMLSpanElement | null>(null);
  const patronPhoneRef = useRef<HTMLSpanElement | null>(null);

  const [scale, setScale] = useState(1);
  const [mastheadScaleX, setMastheadScaleX] = useState(1);
  const [imranTitleScaleX, setImranTitleScaleX] = useState(1);
  const [imranNumScaleX, setImranNumScaleX] = useState(1.1);
  const [termLineScales, setTermLineScales] = useState<number[]>([]);
  const [patronNameScaleX, setPatronNameScaleX] = useState(1);
  const [patronUnionScaleX, setPatronUnionScaleX] = useState(1);
  const [patronPhoneScaleX, setPatronPhoneScaleX] = useState(1);
  const [truckUrl, setTruckUrl] = useState<string>(TRUCK_WATERMARK_URL);

  const st = settings.biltyStationery;
  const { mainName: contactMainName, nickname: contactNickname } =
    splitContactNameAndNickname(st.primaryContactTitle);
  const patronUnionText = (st.patronDesignationUrdu || '')
    .replace(/\s*\n\s*/g, ' ')
    .trim();

  useEffect(() => {
    let active = true;
    loadHalftoneTruckDataUrl(TRUCK_WATERMARK_URL)
      .then((url) => {
        if (active && url) setTruckUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const el = scalerRef.current;
    if (!el) return;

    const updateScale = () => {
      const available = el.clientWidth;
      if (available > 0) {
        setScale(Math.min(1, available / SHEET_WIDTH));
      }
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    window.addEventListener('resize', updateScale);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const measureFits = () => {
      if (cancelled) return;

      const box = mastheadBoxRef.current;
      const txt = mastheadTextRef.current;
      if (box && txt && box.clientWidth > 0 && txt.scrollWidth > 0) {
        const targetW = box.clientWidth * 0.99;
        setMastheadScaleX(
          Math.max(0.55, Math.min(2.05, targetW / txt.scrollWidth))
        );
      }

      const iBox = imranBoxRef.current;
      const iTitle = imranTitleRef.current;
      const iNum = imranNumRef.current;
      if (iBox && iBox.clientWidth > 20) {
        const usableW = iBox.clientWidth - 10;
        if (iTitle && iTitle.scrollWidth > 0) {
          setImranTitleScaleX(
            iTitle.scrollWidth > usableW
              ? Math.max(0.55, usableW / iTitle.scrollWidth)
              : 1
          );
        }
        if (iNum && iNum.scrollWidth > 0) {
          setImranNumScaleX(
            Math.max(0.85, Math.min(2.25, usableW / iNum.scrollWidth))
          );
        }
      }

      const tBox = termsBoxRef.current;
      if (tBox && tBox.clientWidth > 40) {
        const usableTermW = tBox.clientWidth - 2;
        const nextScales = st.termsUrdu.map((_, idx) => {
          const spanEl = termLineRefs.current[idx];
          if (!spanEl || spanEl.scrollWidth <= 0) return 1;
          if (spanEl.scrollWidth <= usableTermW) return 1;
          return Math.max(0.55, usableTermW / spanEl.scrollWidth);
        });
        setTermLineScales(nextScales);
      }

      const pBox = patronBoxRef.current;
      if (pBox && pBox.clientWidth > 40) {
        const usablePatronW = pBox.clientWidth - 16;
        const pName = patronNameRef.current;
        if (pName && pName.scrollWidth > 0) {
          setPatronNameScaleX(
            pName.scrollWidth > usablePatronW * 0.96
              ? Math.max(0.68, (usablePatronW * 0.96) / pName.scrollWidth)
              : 1
          );
        }

        const pUnion = patronUnionRef.current;
        if (pUnion && pUnion.scrollWidth > 0) {
          setPatronUnionScaleX(
            Math.max(0.5, Math.min(1.1, (usablePatronW * 0.97) / pUnion.scrollWidth))
          );
        }

        const pPhone = patronPhoneRef.current;
        if (pPhone && pPhone.scrollWidth > 0) {
          setPatronPhoneScaleX(
            Math.max(0.85, Math.min(1.9, (usablePatronW * 0.96) / pPhone.scrollWidth))
          );
        }
      }
    };

    measureFits();
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(measureFits);
    }
    const raf = requestAnimationFrame(measureFits);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [
    st.brandTitleUrdu,
    st.primaryContactTitle,
    st.primaryContactPhones,
    st.termsUrdu,
    st.patronLabelUrdu,
    st.patronNameUrdu,
    st.patronDesignationUrdu,
    st.patronPhone,
    st.patronNoteUrdu,
  ]);

  const totalFreight = Math.max(0, Number(bilty.freightAmount) || 0);
  const advanceVal = Math.max(0, Number(bilty.advancePaid) || 0);
  const basePayable = Math.max(0, totalFreight - advanceVal);
  const biltyFee = Math.max(0, Number(bilty.biltyFee) || 0);
  const mazdooriFee = Math.max(0, Number(bilty.mazdooriFee) || 0);
  const hasExtraCharges = biltyFee > 0 || mazdooriFee > 0;
  const finalPayable = Math.max(0, basePayable + biltyFee + mazdooriFee);
  const remarksText = (bilty.notes || '').trim();

  const titleTrimmed = (st.brandTitleUrdu || '').trim();
  const hasSamundriSuffix =
    titleTrimmed.endsWith('سمندری') && titleTrimmed.length > 7;
  const mainMasthead = hasSamundriSuffix
    ? titleTrimmed.slice(0, titleTrimmed.length - 'سمندری'.length).trim()
    : titleTrimmed;
  const citySuffix = hasSamundriSuffix ? 'سمندری' : '';

  const subtitleClean = (st.brandSubtitleUrdu || '')
    .trim()
    .replace(/^گڈز\s+/, '');

  const mottoClean = (st.mottoUrdu || '')
    .replace(/\s*[☆★]?\s*دستخط منیجر\s*$/, '')
    .trim();

  const groupText = (st.groupBadgeUrdu || '').trim();
  const groupParts = groupText.startsWith('43 گروپ')
    ? ['43 گروپ', groupText.slice('43 گروپ'.length).trim()]
    : [groupText];

  const sloganClean = (st.topSloganUrdu || '').replace(/[·•]/g, ' ').trim();
  const isDefaultSlogan =
    sloganClean.includes('جیوے') && sloganClean.includes('786');

  const activeScale = zoomed ? 1 : scale;

  return (
    <div
      className={
        zoomed
          ? 'w-full max-w-full overflow-auto rounded-lg border border-slate-200 bg-slate-100/60 shadow-xs print:overflow-visible print:rounded-none print:border-0 print:bg-white print:shadow-none'
          : 'w-full max-w-full'
      }
    >
      <div
        ref={scalerRef}
        dir="ltr"
        className={`print-sheet-scaler relative mx-auto overflow-hidden print:w-full print:max-w-none print:rounded-none print:border-0 print:bg-white print:shadow-none ${
          zoomed
            ? 'w-[794px]'
            : 'w-full max-w-[794px] rounded-lg border border-slate-200 bg-slate-100/60 shadow-xs'
        }`}
        style={{ height: `${Math.round(SHEET_HEIGHT * activeScale)}px` }}
      >
        <div
          dir="rtl"
          className="print-surface absolute top-0 left-1/2 flex flex-col bg-white px-3 pt-2 pb-2 text-slate-900"
          style={{
            width: `${SHEET_WIDTH}px`,
            height: `${SHEET_HEIGHT}px`,
            transform: `translateX(-50%) scale(${activeScale})`,
            transformOrigin: 'top center',
          }}
        >
        {/* Top Stationery Banner (Enlarged Header & Balanced A4 Portrait) */}
        <div className="grid grid-cols-12 items-stretch gap-2.5 pb-1">
          {/* Right Side: Centered 786 Alone, Larger Masthead with جیوے & رجسٹرڈ Flanking Business Name, Larger Subtitle */}
          <div className="col-span-7 flex flex-col justify-between py-0.5">
            {/* Top Row: Centered 786 alone */}
            <div className="flex items-center justify-center">
              {isDefaultSlogan || sloganClean.includes('786') ? (
                <span
                  className="font-sans text-[20px] font-black leading-none tracking-wide text-slate-900 tabular-nums"
                  dir="ltr"
                >
                  786
                </span>
              ) : (
                <span className="font-nastaliq text-[14px] font-bold leading-[1.4] text-slate-900">
                  {st.topSloganUrdu}
                </span>
              )}
            </div>

            {/* Masthead Block: جیوے above start of وڑائچ, رجسٹرڈ above end of گڈز, Larger Full-Width Business Name */}
            <div className="relative w-full pt-4">
              <span className="font-nastaliq pointer-events-none absolute top-0.5 right-0.5 z-20 text-[14px] font-bold leading-none text-slate-900">
                جیوے
              </span>
              <span className="font-nastaliq pointer-events-none absolute top-0.5 left-0.5 z-20 text-[14px] font-bold leading-none text-slate-900">
                رجسٹرڈ
              </span>

              <div
                ref={mastheadBoxRef}
                className="flex w-full items-center justify-center overflow-visible"
              >
                <div
                  ref={mastheadTextRef}
                  className="inline-flex origin-center items-baseline justify-center gap-2 whitespace-nowrap"
                  style={{
                    transform: `rotate(-0.4deg) scaleX(${mastheadScaleX})`,
                  }}
                >
                  <h2 className="font-nastaliq font-bold leading-[1.24]">
                    <DualOutlineUrdu
                      text={mainMasthead}
                      sizeClass="text-[38px]"
                      backClass="bilty-outline-back-lg"
                      frontColorClass="bilty-masthead-yellow-bold"
                    />
                  </h2>
                  {citySuffix && (
                    <span className="bilty-masthead-outline font-nastaliq text-[26px] font-bold leading-[1.24]">
                      {citySuffix}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Triple-Rule Deduplicated Subtitle */}
            <div className="flex items-center gap-2">
              <div className="flex min-w-[14px] flex-1 flex-col gap-[2.5px]">
                <span className="h-[1.5px] w-full bg-slate-900" />
                <span className="h-[1px] w-full bg-slate-700" />
                <span className="h-[1.5px] w-full bg-slate-900" />
              </div>
              <div className="font-nastaliq shrink-0 text-center text-[11.5px] font-bold leading-[1.6] text-slate-900">
                {subtitleClean}
              </div>
              <div className="flex min-w-[14px] flex-1 flex-col gap-[2.5px]">
                <span className="h-[1.5px] w-full bg-slate-900" />
                <span className="h-[1px] w-full bg-slate-700" />
                <span className="h-[1.5px] w-full bg-slate-900" />
              </div>
            </div>
          </div>

          {/* Left Side: Larger Imran Haider Box + Double-Bordered Egg/Oval Stacked Badges */}
          <div className="col-span-5 grid grid-cols-[1fr_94px] gap-1.5">
            <div
              ref={imranBoxRef}
              className="flex h-[190px] flex-col justify-between overflow-hidden border-2 border-[#d97706] bg-[#fef3c7] px-1.5 pt-1 pb-1 text-center"
            >
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-0.5">
                {contactNickname ? (
                  <>
                    <div
                      ref={imranTitleRef}
                      className="font-nastaliq bilty-bold-urdu inline-block origin-center whitespace-nowrap text-center text-[24px] font-bold leading-[1.95] text-[#dc2626]"
                      style={
                        imranTitleScaleX < 1
                          ? { transform: `scaleX(${imranTitleScaleX})` }
                          : undefined
                      }
                    >
                      {contactMainName}
                    </div>
                    <div className="font-nastaliq bilty-bold-urdu text-center text-[13px] font-bold leading-[1.55] text-[#dc2626]">
                      {contactNickname}
                    </div>
                  </>
                ) : (
                  <div
                    ref={imranTitleRef}
                    className="font-nastaliq bilty-bold-urdu inline-block origin-center text-center text-[18px] font-bold leading-[1.7] text-[#dc2626] text-balance"
                    style={
                      imranTitleScaleX < 1
                        ? { transform: `scaleX(${imranTitleScaleX})` }
                        : undefined
                    }
                  >
                    {contactMainName}
                  </div>
                )}
              </div>
              <div
                className="flex shrink-0 flex-col gap-0 font-condensed text-[21.5px] font-bold leading-[0.9] tracking-tight text-[#dc2626] tabular-nums"
                dir="ltr"
              >
                {st.primaryContactPhones.map((ph, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-center overflow-hidden"
                  >
                    <span
                      ref={idx === 0 ? imranNumRef : undefined}
                      className="inline-block origin-center whitespace-nowrap"
                      style={{ transform: `scaleX(${imranNumScaleX})` }}
                    >
                      {ph}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex h-[190px] flex-col justify-between gap-1.5">
              {/* Top Badge: 43 Group (Double-Bordered Red Egg/Oval Frame) */}
              <div className="flex flex-1 rounded-full border-2 border-[#dc2626] p-[2.5px]">
                <div className="flex w-full flex-col items-center justify-center rounded-full border border-white/95 bg-[#dc2626] px-1.5 py-1 text-center text-white">
                  {groupParts.map((part, idx) => (
                    <span
                      key={idx}
                      className={`font-nastaliq font-bold leading-[1.3] ${
                        idx === 0 ? 'text-[11.5px]' : 'text-[9.2px]'
                      }`}
                    >
                      {part}
                    </span>
                  ))}
                </div>
              </div>

              {/* Bottom Badge: 24 Hours Service (Equal-Height Double-Bordered Green Egg/Oval Frame) */}
              <div className="flex flex-1 rounded-full border-2 border-[#0f7a38] p-[2.5px]">
                <div className="flex w-full flex-col items-center justify-center rounded-full border border-white/95 bg-[#0f7a38] px-1.5 py-1 text-center text-white">
                  <span className="font-sans text-[17px] font-black leading-none tracking-wide">
                    24
                  </span>
                  <span className="font-nastaliq mt-1 text-[10.5px] font-bold leading-[1.3]">
                    گھنٹے سروس
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Physical-Pad Metadata Grid (Larger Entries & Clearer Row Spacing) */}
        <div className="mt-2 space-y-2 text-xs text-slate-900">
          <div className="grid grid-cols-12 items-start gap-3">
            {/* Right Zone: Bilty No + Az / Ta */}
            <div className="col-span-6 space-y-2.5 pt-0.5">
              <div className="flex items-baseline gap-3">
                <span className="font-nastaliq shrink-0 text-[14px] font-bold leading-[1.65] text-slate-800">
                  بلٹی نمبر
                </span>
                <span
                  className="font-mono text-[20px] font-extrabold text-slate-900 tabular-nums"
                  dir="ltr"
                >
                  {bilty.biltyNumber}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-baseline gap-1.5 border-b-[1.5px] border-slate-700 pb-1">
                  <span className="font-nastaliq shrink-0 text-[13.5px] font-bold leading-[1.65] text-[#dc2626]">
                    از:
                  </span>
                  <span className="truncate font-sans text-[15px] font-bold text-slate-900">
                    {bilty.fromCity || ''}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 border-b-[1.5px] border-slate-700 pb-1">
                  <span className="font-nastaliq shrink-0 text-[13.5px] font-bold leading-[1.65] text-[#dc2626]">
                    تا:
                  </span>
                  <span className="truncate font-sans text-[15px] font-bold text-slate-900">
                    {bilty.toCity || ''}
                  </span>
                </div>
              </div>
            </div>

            {/* Left Zone: Date + Gari No on top, Cream Double-Bordered 2-Line Driver Box below */}
            <div className="col-span-6 space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-baseline gap-1.5 border-b-[1.5px] border-slate-700 pb-1">
                  <span className="font-nastaliq shrink-0 text-[13.5px] font-bold leading-[1.65] text-[#dc2626]">
                    تاریخ:
                  </span>
                  <span
                    className="truncate font-mono text-[14.5px] font-bold text-slate-900 tabular-nums"
                    dir="ltr"
                  >
                    {bilty.date || ''}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 border-b-[1.5px] border-slate-700 pb-1">
                  <span className="font-nastaliq shrink-0 text-[13.5px] font-bold leading-[1.65] text-[#dc2626]">
                    گاڑی نمبر:
                  </span>
                  <span
                    className="truncate font-mono text-[14.5px] font-bold text-slate-900"
                    dir="ltr"
                  >
                    {bilty.gariNumber || ''}
                  </span>
                </div>
              </div>

              <div className="border-[1.5px] border-[#15803d] p-[2px]">
                <div className="flex items-center gap-2.5 border border-[#15803d] bg-[#fef9c3] px-2.5 py-1">
                  <div className="font-nastaliq shrink-0 text-right text-[11.5px] font-bold leading-[1.5] text-[#dc2626]">
                    <div>ڈرائیور کا نام</div>
                    <div>اور موبائل نمبر:</div>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
                    <div className="min-h-[19px] truncate border-b border-slate-700 font-sans text-[14.5px] font-bold leading-tight text-slate-900">
                      {bilty.driverName || ''}
                    </div>
                    <div
                      dir="ltr"
                      className="min-h-[19px] truncate border-b border-slate-700 text-right font-mono text-[14px] font-bold leading-tight text-slate-900 tabular-nums"
                    >
                      {bilty.driverPhone || ''}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Side-by-Side Sender (بھیجنے والے:) + Receiver (وصول کرنے والے:) with IDENTICAL Blank Line Lengths */}
          <div className="grid grid-cols-12 gap-3 pt-1">
            <div className="col-span-6 flex items-baseline gap-1.5">
              <span className="font-nastaliq w-[96px] shrink-0 text-right text-[13.5px] font-bold leading-[1.65] text-[#dc2626]">
                بھیجنے والے:
              </span>
              <span className="min-h-[22px] min-w-0 flex-1 truncate border-b-[1.5px] border-slate-700 pb-0.5 font-sans text-[15px] font-bold text-slate-900">
                {[bilty.senderName, bilty.senderPhone].filter(Boolean).join(' · ')}
              </span>
            </div>
            <div className="col-span-6 flex items-baseline gap-1.5">
              <span className="font-nastaliq w-[96px] shrink-0 text-right text-[13.5px] font-bold leading-[1.65] text-[#dc2626]">
                وصول کرنے والے:
              </span>
              <span className="min-h-[22px] min-w-0 flex-1 truncate border-b-[1.5px] border-slate-700 pb-0.5 font-sans text-[15px] font-bold text-slate-900">
                {[bilty.receiverName, bilty.receiverPhone]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          </div>
        </div>

        {/* Balanced 6-Column Consignment / Freight Table (~17% Shorter Box to Give Header Breathing Room) */}
        <div className="relative mt-2 flex min-h-0 flex-1 flex-col overflow-hidden border-[1.5px] border-slate-900">
          {/* Side-view halftone Mazda watermark centered across the entire 6-column table box */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[38px] bottom-3 z-0 flex items-center justify-center px-6"
          >
            <img
              src={truckUrl}
              alt=""
              className="max-h-[82%] w-[74%] max-w-full h-auto object-contain opacity-[0.19] select-none"
            />
          </div>

          <table className="relative z-10 h-full w-full flex-1 table-fixed border-collapse text-center text-sm">
            <thead>
              <tr className="h-[38px] bg-[#0f7a38] font-nastaliq text-[13px] font-bold leading-[1.8] text-white">
                <th className="w-[10%] border-e border-white/60 px-1 py-0.5">
                  تعداد
                </th>
                <th className="w-[31%] border-e border-white/60 px-2 py-0.5">
                  تفصیل مال
                </th>
                <th className="w-[9%] border-e border-white/60 px-1 py-0.5">
                  وزن
                </th>
                <th className="w-[13%] border-e border-white/60 px-1 py-0.5">
                  کل کرایہ
                </th>
                <th className="w-[12%] border-e border-white/60 px-1 py-0.5">
                  پیشگی
                </th>
                <th className="w-[25%] px-1.5 py-0.5">کرایہ قابل ادا</th>
              </tr>
            </thead>
            <tbody>
              <tr className="h-full align-top">
                <td className="border-e border-slate-800 px-1.5 pt-3.5 pb-3 font-sans text-sm font-bold text-slate-900">
                  {bilty.packagesCount || ''}
                </td>
                <td
                  className={`relative border-e border-slate-800 px-2.5 pt-3.5 text-[15px] font-bold text-slate-900 ${
                    remarksText ? 'pb-28' : 'pb-14'
                  }`}
                >
                  <div className="whitespace-pre-wrap leading-relaxed">
                    {bilty.goodsDescription || ''}
                  </div>

                  <div className="absolute inset-x-0 bottom-0 z-10 px-1.5 pb-1.5">
                    {remarksText && (
                      <div className="mb-1.5 w-full border-y border-slate-300 bg-[#fef9c3]/45 px-1.5 py-1 text-right text-[11px] font-semibold leading-snug text-slate-800 whitespace-pre-wrap break-words">
                        {remarksText}
                      </div>
                    )}
                    <div className="flex items-end justify-between gap-1 text-[9px] font-bold">
                      <span className="font-nastaliq shrink-0 leading-[1.7] text-[#dc2626]">
                        {mottoClean} ★
                      </span>
                      <div className="flex shrink-0 items-end gap-1">
                        <span className="font-nastaliq leading-[1.7] text-[#dc2626]">
                          دستخط منیجر
                        </span>
                        <div className="relative flex h-[28px] w-[86px] shrink-0 items-end justify-center border-b border-slate-800 pb-[1px]">
                          <img
                            src={MANAGER_SIGNATURE_DATA_URL}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 -bottom-[2px] h-[26px] w-full object-contain opacity-95 select-none"
                          />
                          <span className="font-nastaliq bilty-bold-urdu relative z-10 -translate-y-[3px] -rotate-[4deg] whitespace-nowrap text-[10.2px] font-bold leading-[1.35] text-[#1d4ed8] select-none">
                            زاہدان نصر وڑائچ
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </td>
                <td className="border-e border-slate-800 px-1.5 pt-4 pb-3 font-sans text-sm font-bold text-slate-900">
                  {bilty.weight || ''}
                </td>
                <td className="border-e border-slate-800 px-1.5 pt-4 pb-12 font-mono text-[15px] font-bold text-slate-900 tabular-nums">
                  <span dir="ltr" className="inline-block">
                    {totalFreight > 0 ? totalFreight.toLocaleString('en-PK') : ''}
                  </span>
                </td>
                <td className="border-e border-slate-800 px-1.5 pt-4 pb-12 font-mono text-[15px] font-bold text-slate-900 tabular-nums">
                  <span dir="ltr" className="inline-block">
                    {advanceVal > 0 ? advanceVal.toLocaleString('en-PK') : ''}
                  </span>
                </td>
                <td className="px-1.5 pt-4 pb-12 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                  <span dir="ltr" className="inline-block">
                    {totalFreight > 0 || basePayable > 0
                      ? basePayable.toLocaleString('en-PK')
                      : ''}
                  </span>

                  {hasExtraCharges && (
                    <div className="mt-3 flex flex-col gap-1.5 px-1">
                      {biltyFee > 0 && (
                        <div className="flex items-center justify-between gap-1.5 rounded-xs border border-slate-800 bg-slate-50/90 px-2 py-1">
                          <span className="font-nastaliq text-[11px] font-bold leading-[1.4] text-[#dc2626]">
                            بلٹی
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono text-[13.5px] font-bold text-slate-900 tabular-nums"
                          >
                            {biltyFee.toLocaleString('en-PK')}
                          </span>
                        </div>
                      )}
                      {mazdooriFee > 0 && (
                        <div className="flex items-center justify-between gap-1.5 rounded-xs border border-slate-800 bg-slate-50/90 px-2 py-1">
                          <span className="font-nastaliq text-[11px] font-bold leading-[1.4] text-[#dc2626]">
                            مزدوری
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono text-[13.5px] font-bold text-slate-900 tabular-nums"
                          >
                            {mazdooriFee.toLocaleString('en-PK')}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            </tbody>
          </table>

          {hasExtraCharges && (
            <div className="pointer-events-none absolute bottom-0 left-0 z-20 flex w-[50%] items-center justify-between border-t-[1.5px] border-r border-slate-900 bg-[#fef9c3]/95 px-3 py-1.5">
              <span className="font-nastaliq text-[12px] font-bold leading-[1.5] text-[#dc2626]">
                کل قابل ادا
              </span>
              <span
                dir="ltr"
                className="font-mono text-[18px] font-extrabold text-slate-900 tabular-nums"
              >
                {finalPayable.toLocaleString('en-PK')}
              </span>
            </div>
          )}
        </div>

        {/* Footer: Compact Bold Top-Right شرائط with Bold 1-Line-Per-Sentence Terms + Filled Patron Box */}
        <div className="mt-1.5 grid grid-cols-[1fr_218px] items-stretch gap-2">
          <div className="border-[1.5px] border-[#d97706] bg-[#fef9c3] px-2.5 py-1 text-[#7f1d1d]">
            <div className="font-nastaliq bilty-bold-urdu text-right text-[10.5px] font-bold leading-[1.4] text-[#dc2626]">
              شرائط:
            </div>
            <div ref={termsBoxRef} className="mt-0.5 w-full space-y-[1px] overflow-hidden">
              {st.termsUrdu.map((clause, idx) => (
                <div key={idx} className="w-full overflow-hidden text-right">
                  <span
                    ref={(el) => {
                      termLineRefs.current[idx] = el;
                    }}
                    className="font-nastaliq bilty-bold-urdu inline-block origin-right whitespace-nowrap text-[9.5px] font-bold leading-[1.46] text-[#7f1d1d]"
                    style={{
                      transform: `scaleX(${termLineScales[idx] ?? 1})`,
                    }}
                  >
                    {clause}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            ref={patronBoxRef}
            className="flex flex-col justify-between border-[1.5px] border-slate-700 bg-[#fef3c7] px-2 py-1 text-center"
          >
            {/* Upper Designation: مرکزی صدر */}
            <div className="font-nastaliq w-full rounded-xs bg-slate-900 px-2 py-[1px] text-[10.5px] font-bold leading-[1.3] text-white">
              {st.patronLabelUrdu}
            </div>

            {/* Name (Unclipped Vertically, Natural Width Bold Nastaliq): شہزاد حیدر وڑائچ */}
            <div className="flex items-center justify-center overflow-x-clip overflow-y-visible py-0.5">
              <span
                ref={patronNameRef}
                className="font-nastaliq inline-block origin-center whitespace-nowrap font-bold leading-[1.7]"
                style={{ transform: `scaleX(${patronNameScaleX})` }}
              >
                <DualOutlineUrdu
                  text={st.patronNameUrdu}
                  sizeClass="text-[20px]"
                  frontColorClass="text-[#dc2626] bilty-bold-urdu"
                />
              </span>
            </div>

            {/* Union Name (1 Auto-Fitted Line, Smaller than Name) */}
            <div className="w-full overflow-x-clip overflow-y-visible text-center">
              <span
                ref={patronUnionRef}
                className="font-nastaliq inline-block origin-center whitespace-nowrap text-[10px] font-bold leading-[1.4] text-slate-900"
                style={{ transform: `scaleX(${patronUnionScaleX})` }}
              >
                {patronUnionText}
              </span>
            </div>

            {/* Mobile Number (Edge-Fitted Condensed Bold) */}
            <div className="flex items-center justify-center overflow-x-clip overflow-y-visible">
              <span
                ref={patronPhoneRef}
                className="font-condensed inline-block origin-center whitespace-nowrap text-[22px] font-bold leading-[0.95] tracking-tight text-slate-900 tabular-nums"
                dir="ltr"
                style={{ transform: `scaleX(${patronPhoneScaleX})` }}
              >
                {st.patronPhone}
              </span>
            </div>

            {/* Bottom Complaint Note */}
            <div className="font-nastaliq text-[8.8px] font-bold leading-[1.32] text-slate-900">
              {st.patronNoteUrdu}
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
};
