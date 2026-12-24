/**
 * UBIT PRO ERP - CANONICAL PAPER-SCALING INVOICE & DOCUMENT ENGINE
 * Dedicated modular architecture for pixel-aligned A4, Letter, A5, A6,
 * and Thermal (58mm / 80mm / 110mm / Custom) layouts across all 6 GST designs,
 * Original / Duplicate / Triplicate copy parity, and 1:1 Screen / Print / PDF output.
 */

// ---------------------------------------------------------------------------
// Palette & Paper Geometry Algorithms
// ---------------------------------------------------------------------------

function normalizeHexColor(hex, fallback = "#10263c") {
  const raw = String(hex || "").trim();
  const shortMatch = raw.match(/^#([0-9a-fA-F]{3})$/);
  if (shortMatch) {
    const s = shortMatch[1];
    return ("#" + s[0] + s[0] + s[1] + s[1] + s[2] + s[2]).toLowerCase();
  }
  const fullMatch = raw.match(/^#([0-9a-fA-F]{6})$/);
  if (fullMatch) return ("#" + fullMatch[1]).toLowerCase();
  return fallback;
}

function hexToRgb(hex) {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

function mixHexColors(hexA, hexB, weightB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, Number(weightB) || 0));
  const toByte = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return "#" + toByte(a.r * (1 - w) + b.r * w) + toByte(a.g * (1 - w) + b.g * w) + toByte(a.b * (1 - w) + b.b * w);
}

function getRelativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const chan = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function resolveUbitThemePalette(themeHex) {
  const primary = normalizeHexColor(themeHex, "#10263c");
  const lum = getRelativeLuminance(primary);
  const onPrimary = lum > 0.42 ? "#0f172a" : "#ffffff";
  const accentDark = lum > 0.35 ? mixHexColors(primary, "#000000", 0.58) : primary;
  const tintSoft = mixHexColors(primary, "#ffffff", 0.93);
  const tintMedium = mixHexColors(primary, "#ffffff", 0.84);
  const borderSoft = mixHexColors(primary, "#ffffff", 0.62);
  const borderStrong = lum > 0.6 ? mixHexColors(primary, "#000000", 0.35) : primary;
  const hairOnPrimary = lum > 0.42 ? "rgba(15,23,42,0.22)" : "rgba(255,255,255,0.28)";

  return {
    primary,
    onPrimary,
    accentDark,
    tintSoft,
    tintMedium,
    borderSoft,
    borderStrong,
    hairOnPrimary,
    ink: "#0f172a",
    mutedInk: "#475569"
  };
}

function getUbitPaperSpec(paperSize, orientation, customThermalWidth) {
  const raw = String(paperSize || "A4").trim();
  const upper = raw.toUpperCase();
  const isLandscape = String(orientation || "").toLowerCase() === "landscape";

  const isThermal =
    upper.includes("THERMAL") ||
    upper.includes("INCH") ||
    upper.includes("58MM") ||
    upper.includes("80MM") ||
    upper.includes("110MM") ||
    upper.includes("CUSTOM");

  if (isThermal) {
    let widthMm = 80;
    if (upper.includes("CUSTOM")) {
      widthMm = Math.max(48, Math.min(160, Number(customThermalWidth) || 80));
    } else if (upper.includes("2-INCH") || upper.includes("58") || upper.includes("57")) {
      widthMm = 58;
    } else if (upper.includes("4-INCH") || upper.includes("110") || upper.includes("104") || upper.includes("102")) {
      widthMm = 104;
    }
    const scale = widthMm <= 60 ? 0.82 : (widthMm >= 100 ? 1.12 : 1.0);
    const contentWidthPx = Math.round(widthMm * 4.25);
    return {
      key: "THERMAL_" + widthMm,
      paperClass: "ubit-paper-thermal",
      isThermal: true,
      isLandscape: false,
      pageWidthMm: widthMm,
      pageHeightMm: 297,
      marginMm: { top: 2, right: 2, bottom: 2, left: 2 },
      cssPageSize: widthMm + "mm auto",
      contentWidthPx,
      outerPadPx: 6,
      boxPadPx: widthMm <= 60 ? 6 : 10,
      scale,
      baseFontPx: +(9.5 * scale).toFixed(2),
      smallFontPx: +(8.5 * scale).toFixed(2),
      microFontPx: +(7.8 * scale).toFixed(2),
      tableFontPx: +(9.0 * scale).toFixed(2),
      cellPad: widthMm <= 60 ? "2px 2px" : "3px 4px",
      titlePx: +(12.5 * scale).toFixed(2),
      companyNamePx: +(13.5 * scale).toFixed(2),
      copyBadgePx: +(8.0 * scale).toFixed(2),
      qrSize: Math.round(62 * scale),
      upiQrSize: Math.round(78 * scale)
    };
  }

  let family = "A4";
  let wMm = 210;
  let hMm = 297;

  if (upper.includes("A3")) {
    family = "A3";
    wMm = 297;
    hMm = 420;
  } else if (upper.includes("LEGAL")) {
    family = "LEGAL";
    wMm = 215.9;
    hMm = 355.6;
  } else if (upper.includes("LETTER")) {
    family = "LETTER";
    wMm = 215.9;
    hMm = 279.4;
  } else if (upper.includes("A6")) {
    family = "A6";
    wMm = 105;
    hMm = 148;
  } else if (upper.includes("A5")) {
    family = "A5";
    wMm = 148;
    hMm = 210;
  }

  const pageWidthMm = isLandscape ? hMm : wMm;
  const pageHeightMm = isLandscape ? wMm : hMm;
  const a4WidthMm = isLandscape ? 297 : 210;
  const a4HeightMm = isLandscape ? 210 : 297;
  const baseWidthPx = isLandscape ? 1040 : 760;
  const paperScale = +(Math.min(pageWidthMm / a4WidthMm, pageHeightMm / a4HeightMm)).toFixed(4);
  const contentW = Math.round(baseWidthPx * paperScale);
  const scale = 1; // Keep internal A4 layout fixed like an image across all paper sizes
  const paperClass = "ubit-paper-" + family.toLowerCase() + (isLandscape ? " landscape" : "");
  const evenPadMm = family === "A6" ? 4 : (family === "A5" ? 5 : (family === "A3" ? 8 : 6));

  return {
    key: family + (isLandscape ? "_LANDSCAPE" : "_PORTRAIT"),
    family,
    paperClass,
    isThermal: false,
    isLandscape,
    pageWidthMm,
    pageHeightMm,
    marginMm: { top: evenPadMm, right: evenPadMm, bottom: evenPadMm, left: evenPadMm },
    cssPageSize: family + (isLandscape ? " landscape" : " portrait"),
    baseWidthPx,
    paperScale,
    contentWidthPx: contentW,
    outerPadPx: 14,
    boxPadPx: 12,
    scale,
    baseFontPx: 10.5,
    smallFontPx: 9.5,
    microFontPx: 8.5,
    tableFontPx: 9.5,
    cellPad: "4px 6px",
    titlePx: 15,
    companyNamePx: 14,
    copyBadgePx: 9.5,
    qrSize: 64,
    upiQrSize: 88
  };
}

function getQRComponent(comp) {
  if (comp && comp.qrComponent) return comp.qrComponent;
  if (typeof window !== "undefined") {
    if (window.__ubitQRComponent) return window.__ubitQRComponent;
    if (window.Mw) return window.Mw;
  }
  return null;
}

function getUbitItemHsn(it) {
  if (!it) return "";
  return String(it.hsn || it.hsnCode || it.hsnSac || "").trim();
}

function getUbitItemGstRate(it) {
  if (!it) return 0;
  const explicit = [it.gstRate, it.taxRate, it.taxPercent, it.gstPercent, it.gstPercentage, it.gst, it.tax].find(
    v => v !== undefined && v !== null && String(v).trim() !== ""
  );
  if (explicit !== undefined) {
    const parsed = Number(explicit);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const q = Number(it.qty || it.quantity || 1);
  const p = Number(it.price || it.rate || 0);
  const taxable = q * p;
  const tot = Number(it.total || it.amount || 0);
  if (taxable > 0 && tot > taxable + 0.01) {
    return Math.round(((tot - taxable) / taxable) * 10000) / 100;
  }
  return explicit !== undefined ? (Number(explicit) || 0) : 0;
}

function getUbitItemTaxAmount(it, qty, price, rate, lineTotal) {
  if (!it) return 0;
  const taxable = Number(qty || 0) * Number(price || 0);
  const explicitAmt = [it.gstAmount, it.taxAmount].find(v => v !== undefined && v !== null && String(v).trim() !== "");
  if (explicitAmt !== undefined) {
    const parsed = Number(explicitAmt);
    if (Number.isFinite(parsed) && (parsed > 0 || Number(lineTotal || 0) <= taxable + 0.01)) return parsed;
  }
  const compSum = Number(it.cgst || 0) + Number(it.sgst || 0) + Number(it.igst || 0);
  if (compSum > 0) return compSum;
  if (Number(lineTotal || 0) > taxable + 0.01) return Math.max(0, Number(lineTotal) - taxable);
  return (taxable * Number(rate || 0)) / 100;
}

function formatUbitInr(val, decimals = 2) {
  const num = Number(val || 0);
  const clean = Number.isFinite(num) ? num : 0;
  return clean.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function ubitMoney(val, decimals = 2) {
  return "₹\u00A0" + formatUbitInr(val, decimals);
}

function formatUbitDateValue(val, vr) {
  if (val === undefined || val === null) return "-";
  const raw = String(val).trim();
  if (!raw || raw === "-") return "-";
  let out = typeof vr === "function" ? vr(raw) : raw;
  out = String(out || raw).trim();
  const isoMatch = out.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (isoMatch) return isoMatch[3] + "/" + isoMatch[2] + "/" + isoMatch[1];
  const dmyDash = out.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (dmyDash) return dmyDash[1] + "/" + dmyDash[2] + "/" + dmyDash[3];
  return out;
}

// Inject dynamic paper sizing, tooltip fixes, and 1:1 print rules
(function injectInvoiceEngineStyles() {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("ubit-invoice-engine-styles");
  if (existing) existing.remove();

  const style = document.createElement("style");
  style.id = "ubit-invoice-engine-styles";
  style.textContent = `
    /* Tooltip Fix: Always white text on dark navy menu background */
    .recharts-default-tooltip {
      background-color: #10263c !important;
      border: 1px solid #334155 !important;
      color: #ffffff !important;
    }
    .recharts-default-tooltip,
    .recharts-tooltip-label,
    .recharts-default-tooltip .recharts-tooltip-label,
    .recharts-default-tooltip p,
    .recharts-tooltip-item-name,
    .recharts-tooltip-item-value,
    .recharts-tooltip-item-separator {
      color: #ffffff !important;
      font-weight: 600 !important;
    }

    /* Standard Paper Geometry & Fixed-A4 Proportional Scaling Rules */
    .printable-invoice-wrapper {
      box-sizing: border-box !important;
      font-family: 'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif !important;
      -webkit-font-smoothing: auto;
      -moz-osx-font-smoothing: auto;
      text-rendering: optimizeSpeed;
    }
    .printable-invoice-wrapper *,
    .ubit-invoice-outer-box * {
      box-sizing: border-box;
      font-family: 'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
    }
    .ubit-invoice-outer-box {
      width: 100% !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
      font-variant-numeric: tabular-nums lining-nums;
    }
    .ubit-invoice-outer-box table {
      width: 100% !important;
      border-collapse: collapse !important;
      table-layout: auto;
    }
    .ubit-invoice-outer-box th,
    .ubit-invoice-outer-box td {
      overflow-wrap: break-word;
      word-break: normal;
      font-variant-numeric: tabular-nums lining-nums;
    }
    .ubit-print-copy-badge {
      white-space: nowrap !important;
      line-height: 1.2 !important;
      flex-shrink: 0 !important;
    }

    .ubit-paper-thermal table th, .ubit-paper-thermal table td { overflow-wrap: break-word; word-break: normal; }

    /* Print media rules — zero @page margin suppresses browser timestamps/URLs/page numbers; even padding on sheet */
    @media print {
      @page {
        margin: 0mm !important;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .no-print, header, nav, aside, .modal-backdrop, .preview-toolbar {
        display: none !important;
      }
      .printable-invoice-wrapper {
        margin: 0 auto !important;
        padding: 6mm !important;
        box-sizing: border-box !important;
      }
      .ubit-invoice-outer-box {
        width: 100% !important;
        max-width: 100% !important;
        box-shadow: none !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      .ubit-acknowledgement-slip {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      .print-page-block,
      .ubit-copy-container {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        width: 100% !important;
      }
      .ubit-subsequent-copy {
        page-break-before: always !important;
        break-before: page !important;
        margin-top: 0 !important;
        padding-top: 0 !important;
        border-top: none !important;
      }
    }
  `;
  document.head.appendChild(style);
})();

// Top Action Bar Helper
function renderUbitTopActionBar(docNumber, docType, onSavePdf, onPrint, onClose, n) {
  return n.jsxs("div", {
    className: "ubit-popup-header px-6 py-3 border-b border-slate-800 flex items-center justify-between gap-4 no-print text-white shrink-0 whitespace-nowrap select-none",
    style: { backgroundColor: "#10263c", color: "#ffffff" },
    children: [
      n.jsx("div", {
        className: "ubit-popup-doc-pill font-sans tabular-nums text-xs font-bold text-white border border-white/30 bg-white/10 px-2.5 py-1 rounded-md shrink-0",
        children: docNumber || "-"
      }),
      n.jsx("div", {
        className: "ubit-popup-title font-sans font-bold text-sm uppercase tracking-wider text-white text-center flex-1 truncate px-2",
        children: docType || "Document"
      }),
      n.jsxs("div", {
        className: "flex items-center gap-2 shrink-0",
        children: [
          n.jsx("button", {
            type: "button",
            onClick: onSavePdf,
            className: "ubit-save-pdf-modal-btn ubit-popup-action-box px-3 py-1.5 rounded-lg bg-transparent hover:bg-white/10 text-white border border-white/80 text-xs font-bold shadow transition-colors flex items-center gap-1.5 cursor-pointer",
            children: "Save PDF"
          }),
          n.jsx("button", {
            type: "button",
            onClick: onPrint,
            className: "ubit-popup-action-box px-3 py-1.5 rounded-lg bg-transparent hover:bg-white/10 text-white border border-white/80 text-xs font-bold shadow transition-colors flex items-center gap-1.5 cursor-pointer",
            children: "Print"
          }),
          n.jsx("button", {
            type: "button",
            onClick: onClose,
            "aria-label": "Close preview",
            className: "ubit-popup-close-btn p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors ml-1 cursor-pointer",
            children: n.jsx("span", { className: "text-base font-bold leading-none", children: "✕" })
          })
        ]
      })
    ]
  });
}

// Symmetric fixed-track top header ensuring ZERO X/Y shift across Original / Duplicate / Triplicate
function renderUbitDocTopBar(docTitle, copyLabel, n, opts) {
  const spec = (opts && typeof opts === "object" && opts.spec) ? opts.spec : getUbitPaperSpec("A4", "portrait");
  const titleColor = (opts && typeof opts === "object" && opts.color) ? opts.color : "#0f172a";
  return n.jsxs("div", {
    className: "ubit-doc-top-bar w-full mb-1 px-0.5 box-border",
    style: {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
      alignItems: "center",
      gap: "6px",
      width: "100%",
      marginBottom: Math.round(6 * spec.scale) + "px",
      boxSizing: "border-box"
    },
    children: [
      n.jsx("div", { className: "ubit-doc-top-bar-left", style: { minHeight: "1px", minWidth: 0 } }),
      n.jsx("div", {
        className: "ubit-doc-title-text font-black uppercase tracking-wide text-center",
        style: {
          fontWeight: "900",
          fontSize: spec.titlePx + "px",
          lineHeight: "1.2",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          color: titleColor,
          textAlign: "center",
          whiteSpace: "nowrap"
        },
        children: docTitle || "TAX INVOICE"
      }),
      n.jsx("div", {
        className: "ubit-print-copy-badge font-bold tracking-wider uppercase text-right",
        style: {
          fontWeight: "700",
          fontSize: spec.copyBadgePx + "px",
          lineHeight: "1.2",
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          color: (opts && typeof opts === "object" && opts.badgeColor) ? opts.badgeColor : "#475569",
          textAlign: "right",
          whiteSpace: "nowrap",
          minWidth: 0,
          justifySelf: "end"
        },
        children: copyLabel !== undefined ? copyLabel : "ORIGINAL FOR RECIPIENT"
      })
    ]
  });
}

function renderUbitAckSlip(partyName, partyAddress, partyPhone, docNo, docDate, grandTotal, companyName, n, vr, isOrder, themeColor, spec) {
  const isSO = !!isOrder;
  const _dn = String(docNo || "").toUpperCase();
  const isCreditNoteDoc = _dn.startsWith("CN") || _dn.includes("/CN");
  const isDebitNote = _dn.startsWith("DN") || _dn.includes("/DN");
  const isPurchaseDoc = _dn.startsWith("PUR") || _dn.startsWith("BILL");
  const isDeliveryChallan = _dn.startsWith("DC") || _dn.includes("/DC");
  const pal = resolveUbitThemePalette(themeColor);
  const s = spec || getUbitPaperSpec("A4", "portrait");
  const cleanAmt = typeof grandTotal === "number" ? grandTotal : (parseFloat(String(grandTotal || "0").replace(/[^0-9.-]+/g, "")) || 0);
  const formattedAckDate = formatUbitDateValue(docDate, vr);
  const isCompactStack = Boolean(s.isThermal);

  return n.jsxs("div", {
    className: "ubit-acknowledgement-slip w-full text-slate-900",
    style: {
      borderTop: "2px dashed #94a3b8",
      marginTop: Math.round(12 * s.scale) + "px",
      paddingTop: Math.round(8 * s.scale) + "px",
      width: "100%",
      boxSizing: "border-box",
      background: "#ffffff",
      color: "#0f172a",
      fontSize: s.smallFontPx + "px"
    },
    children: [
      n.jsx("div", {
        style: { textAlign: "center", fontWeight: "800", fontSize: s.baseFontPx + "px", textTransform: "uppercase", letterSpacing: "0.08em", color: "#0f172a", marginBottom: "2px" },
        children: "Acknowledgement"
      }),
      n.jsx("div", {
        style: { textAlign: "center", fontWeight: "900", fontSize: Math.round(13 * s.scale) + "px", textTransform: "uppercase", color: pal.accentDark, marginBottom: Math.round(8 * s.scale) + "px" },
        children: companyName || "UBIT DEMO ENTERPRISE"
      }),
      n.jsxs("div", {
        style: isCompactStack
          ? { display: "grid", gridTemplateColumns: "1fr", gap: Math.round(6 * s.scale) + "px", fontSize: s.smallFontPx + "px", lineHeight: "1.35", textAlign: "left" }
          : { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: Math.round(10 * s.scale) + "px", fontSize: s.smallFontPx + "px", lineHeight: "1.35", textAlign: "left", alignItems: "start" },
        children: [
          n.jsxs("div", {
            style: { minWidth: 0 },
            children: [
              n.jsx("div", { style: { fontWeight: "800", color: pal.accentDark, marginBottom: "2px" }, children: isCreditNoteDoc ? "Credit Note To:" : isDebitNote ? "Debit Note To:" : isPurchaseDoc ? "Supplier:" : isDeliveryChallan ? "Deliver To:" : isSO ? "Order To:" : "Invoice To:" }),
              n.jsx("div", { style: { fontWeight: "800", color: "#0f172a" }, children: partyName || "Customer" }),
              partyAddress && n.jsx("div", { style: { color: "#475569", fontSize: s.microFontPx + "px" }, children: partyAddress }),
              partyPhone && n.jsxs("div", { style: { color: "#475569", fontSize: s.microFontPx + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" }, children: ["Ph: ", partyPhone] })
            ]
          }),
          n.jsxs("div", {
            style: { minWidth: 0 },
            children: [
              n.jsx("div", { style: { fontWeight: "800", color: pal.accentDark, marginBottom: "2px" }, children: isCreditNoteDoc ? "Credit Note Details:" : isDebitNote ? "Debit Note Details:" : isPurchaseDoc ? "Bill Details:" : isDeliveryChallan ? "Challan Details:" : isSO ? "Order Details:" : "Invoice Details:" }),
              n.jsxs("div", { style: { whiteSpace: "nowrap" }, children: [(isCreditNoteDoc ? "Credit Note No. : " : isDebitNote ? "Debit Note No. : " : isPurchaseDoc ? "Bill No. : " : isDeliveryChallan ? "Challan No. : " : isSO ? "Order No. : " : "Invoice No. : "), n.jsx("strong", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" }, children: docNo || "-" })] }),
              n.jsxs("div", { style: { whiteSpace: "nowrap" }, children: [(isCreditNoteDoc ? "Credit Note Date : " : isDebitNote ? "Debit Note Date : " : isPurchaseDoc ? "Bill Date : " : isDeliveryChallan ? "Challan Date : " : isSO ? "Order Date : " : "Invoice Date : "), n.jsx("strong", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" }, children: formattedAckDate })] }),
              n.jsxs("div", { style: { whiteSpace: "nowrap" }, children: [(isCreditNoteDoc ? "Credit Amount : " : isDebitNote ? "Debit Amount : " : isPurchaseDoc ? "Bill Amount : " : isDeliveryChallan ? "Challan Amount : " : isSO ? "Order Amount : " : "Invoice Amount : "), n.jsx("strong", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }, children: ubitMoney(cleanAmt) })] })
            ]
          }),
          n.jsxs("div", {
            style: { display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: isCompactStack ? "flex-end" : "center", textAlign: isCompactStack ? "right" : "center", paddingTop: Math.round((isCompactStack ? 12 : 18) * s.scale) + "px" },
            children: [
              n.jsx("div", { style: { borderBottom: "1.5px dashed #94a3b8", width: "100%", maxWidth: Math.round(150 * s.scale) + "px", marginBottom: "4px" } }),
              n.jsx("div", { style: { fontSize: s.microFontPx + "px", fontWeight: "700", color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }, children: "Receiver's Seal & Sign" })
            ]
          })
        ]
      })
    ]
  });
}

function renderUbitHeaderBillDetailsTable(doc, vr, n, themeColor, opts) {
  const d = doc || {};
  const o = opts || {};
  const s = o.spec || getUbitPaperSpec("A4", "portrait");
  const borderColor = o.borderColor || "#000000";
  const invoiceNo = d.invoiceNo || d.orderNo || d.billNo || d.challanNo || d.noteNo || d.creditNoteNo || d.debitNoteNo || "NT/26-27/4610";
  const isDebitNoteDoc = Boolean(
    d.debitNoteNo ||
    d.isDebitNote ||
    o.isDebitNote ||
    String(d.noteType || "").toUpperCase().includes("DEBIT") ||
    String(d.docTitle || "").toUpperCase().includes("DEBIT NOTE") ||
    /^DN\//i.test(String(invoiceNo || "").trim()) ||
    (d.noteNo && (d.isPurchaseDoc || o.isPurchaseDoc))
  );
  const isCreditOrDebit = Boolean(d.noteNo || d.creditNoteNo || d.debitNoteNo || d.noteType || isDebitNoteDoc);

  const _hasVal = v => v !== undefined && v !== null && String(v).trim() !== "" && String(v).trim() !== "-";
  const _winMeta = (typeof window !== "undefined" && window.__ubitActiveCompanyData && window.__ubitActiveCompanyData.meta) || {};
  const _fixedMeta = (!o.isDesignerPreview && typeof getFixedInvoiceDesign === "function") ? getFixedInvoiceDesign(o.company || (typeof window !== "undefined" && window.__ubitActiveCompanyData) || {}) : null;

  const _optHideMktg = Boolean((o.hideMarketingPerson !== undefined ? o.hideMarketingPerson : (d.hideMarketingPerson || (_fixedMeta ? _fixedMeta.hideMarketingPerson : _winMeta.hideMarketingPerson))));
  const _optHideEWay = Boolean((o.hideEWayBill !== undefined ? o.hideEWayBill : (d.hideEWayBill || (_fixedMeta ? _fixedMeta.hideEWayBill : _winMeta.hideEWayBill))));
  const _optHideEInv = Boolean((o.hideEInvoice !== undefined ? o.hideEInvoice : (d.hideEInvoice || (_fixedMeta ? _fixedMeta.hideEInvoice : _winMeta.hideEInvoice))));
  const _optHideVeh = Boolean((o.hideVehicleNo !== undefined ? o.hideVehicleNo : (d.hideVehicleNo || (_fixedMeta ? _fixedMeta.hideVehicleNo : _winMeta.hideVehicleNo))));

  const docDate = formatUbitDateValue(d.date || "27/10/2026", vr);
  const dueDate = d.dueDate ? formatUbitDateValue(d.dueDate, vr) : "";
  const marketingPerson = _optHideMktg ? "" : (d.marketingStaff || d.marketingPerson || d.salesRep || d.salesman || d.salesStaff || "");
  const ewayBill = _optHideEWay ? "" : (d.ewayBillNo || d.ewayBill || d.ewayBillNumber || "");
  const vehicleNo = _optHideVeh ? "" : (d.vehicleNo || d.vehicleNumber || "");
  const einvoice = _optHideEInv ? "" : (d.einvoiceNumber || d.irn || d.eInvoiceNo || "");

  const docNoLabel = d.orderNo ? "Order No" : (d.challanNo ? "Challan No" : (isCreditOrDebit ? (isDebitNoteDoc ? "Debit Note No" : "Credit Note No") : "Invoice No"));
  const docDateLabel = d.orderNo ? "Order Date" : (d.challanNo ? "Challan Date" : (isCreditOrDebit ? "Note Date" : "Bill Date"));

  const labelFontPx = +(Math.max(6.5, 8.2 * s.scale)).toFixed(2);
  const valFontPx = s.smallFontPx;
  const cellPad = s.scale < 0.75 ? "2px 4px" : (s.scale < 0.95 ? "3px 5px" : "4px 6px");
  const innerLine = "1px solid " + borderColor;

  const makeCellContent = (label, val, isMono, isBreakAll) => n.jsxs("div", {
    style: { width: "100%", minWidth: 0 },
    children: [
      n.jsx("div", {
        style: { fontSize: labelFontPx + "px", fontWeight: "700", color: "#64748b", textTransform: "uppercase", marginBottom: "1px", letterSpacing: "0.03em" },
        children: label
      }),
      n.jsx("div", {
        style: {
          fontSize: valFontPx + "px",
          fontWeight: "700",
          lineHeight: "1.2",
          fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums",
          color: "#0f172a",
          whiteSpace: (!isBreakAll && String(label || "").toLowerCase().includes("date")) ? "nowrap" : "normal",
          overflowWrap: isBreakAll ? "anywhere" : "break-word",
          wordBreak: isBreakAll ? "break-all" : "normal"
        },
        children: val
      })
    ]
  });

  const extraCells = [];
  if (_hasVal(marketingPerson)) extraCells.push({ label: "Marketing Person", val: String(marketingPerson).trim(), isMono: false, isBreakAll: false });
  if (_hasVal(dueDate)) extraCells.push({ label: "Due Date", val: dueDate, isMono: true, isBreakAll: false });
  if (_hasVal(ewayBill)) extraCells.push({ label: "E-Way Bill No", val: String(ewayBill).trim(), isMono: true, isBreakAll: true });
  if (_hasVal(einvoice)) extraCells.push({ label: "E-Invoice No", val: String(einvoice).trim(), isMono: true, isBreakAll: true });
  if (_hasVal(vehicleNo)) extraCells.push({ label: "Vehicle No", val: String(vehicleNo).trim(), isMono: true, isBreakAll: false });

  const extraRows = [];
  for (let i = 0; i < extraCells.length; i += 2) {
    const c1 = extraCells[i];
    const c2 = extraCells[i + 1];
    if (c2) {
      extraRows.push(n.jsxs("tr", {
        children: [
          n.jsx("td", {
            style: { borderRight: innerLine, borderBottom: innerLine, padding: cellPad, width: "50%", verticalAlign: "top", background: "#ffffff" },
            children: makeCellContent(c1.label, c1.val, c1.isMono, c1.isBreakAll)
          }),
          n.jsx("td", {
            style: { borderBottom: innerLine, padding: cellPad, width: "50%", verticalAlign: "top", background: "#ffffff" },
            children: makeCellContent(c2.label, c2.val, c2.isMono, c2.isBreakAll)
          })
        ]
      }, "meta_r_" + i));
    } else {
      extraRows.push(n.jsx("tr", {
        children: n.jsx("td", {
          colSpan: 2,
          style: { borderBottom: innerLine, padding: cellPad, verticalAlign: "top", background: "#ffffff" },
          children: makeCellContent(c1.label, c1.val, c1.isMono, c1.isBreakAll)
        })
      }, "meta_r_" + i));
    }
  }

  return n.jsx("table", {
    className: "ubit-header-details-table ubit-header-bill-meta-table w-full font-sans",
    style: {
      width: "100%",
      maxWidth: "100%",
      borderCollapse: "collapse",
      border: o.noOuterBorder ? "none" : ("1px solid " + borderColor),
      fontSize: valFontPx + "px",
      textAlign: "left",
      tableLayout: "fixed",
      boxSizing: "border-box"
    },
    children: n.jsxs("tbody", {
      children: [
        n.jsxs("tr", {
          children: [
            n.jsx("td", {
              style: { borderRight: innerLine, borderBottom: innerLine, padding: cellPad, width: "50%", verticalAlign: "top", background: "#ffffff" },
              children: makeCellContent(docNoLabel, invoiceNo, true, false)
            }),
            n.jsx("td", {
              style: { borderBottom: innerLine, padding: cellPad, width: "50%", verticalAlign: "top", background: "#ffffff" },
              children: makeCellContent(docDateLabel, docDate, true, false)
            })
          ]
        }),
        ...extraRows
      ]
    })
  });
}

function renderUbitEInvoiceQR(einvoiceQrVal, n, spec, comp) {
  const QRComp = getQRComponent(comp);
  if (!QRComp) return null;
  const qrPayload = (einvoiceQrVal && String(einvoiceQrVal).trim()) ? String(einvoiceQrVal).trim() : "GST-EINVOICE-VERIFICATION";
  const s = spec || getUbitPaperSpec("A4", "portrait");
  return n.jsxs("div", {
    className: "ubit-einvoice-qr-box bg-white border border-slate-300 rounded text-center shrink-0 inline-flex flex-col items-center",
    style: {
      padding: Math.max(2, Math.round(4 * s.scale)) + "px",
      background: "#ffffff",
      border: "1px solid #cbd5e1",
      borderRadius: "4px",
      textAlign: "center",
      display: "inline-flex",
      flexDirection: "column",
      alignItems: "center"
    },
    children: [
      n.jsx("span", {
        style: { fontSize: s.microFontPx + "px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.05em", color: "#1e293b", marginBottom: "2px" },
        children: "E-Invoice"
      }),
      n.jsx(QRComp, { value: qrPayload, size: s.qrSize, level: "M" })
    ]
  });
}

function renderUbitTerms(termsText, n, spec) {
  const s = spec || getUbitPaperSpec("A4", "portrait");
  const raw = termsText || "1. Goods once sold will not be taken back.\n2. Subject to local jurisdiction.";
  const points = raw.replace(/\.\s+(?=\d+\.\s*)/g, ".\n").split(/\n+(?=\d+\.\s*)/g).map(p => p.trim()).filter(p => p.length > 0);
  const formatted = points.length > 0 ? points : [raw];

  return n.jsxs("div", {
    className: "text-left",
    style: {
      padding: Math.round(8 * s.scale) + "px " + Math.round(10 * s.scale) + "px",
      background: "#f8fafc",
      borderRadius: "6px",
      border: "1px solid #e2e8f0",
      textAlign: "left",
      height: "100%",
      boxSizing: "border-box"
    },
    children: [
      n.jsx("strong", {
        style: { color: "#0f172a", fontWeight: "800", fontSize: s.smallFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" },
        children: "Terms & Conditions:"
      }),
      n.jsx("div", {
        style: { fontSize: s.microFontPx + "px", lineHeight: "1.4", color: "#334155" },
        children: formatted.map((pt, idx) => {
          const cleanPt = pt.startsWith((idx + 1) + ".") ? pt : (pt.match(/^\d+\./) ? pt : (idx + 1) + ". " + pt);
          return n.jsx("div", { style: { marginBottom: "2px" }, children: cleanPt }, idx);
        })
      })
    ]
  });
}

// ---------------------------------------------------------------------------
// Canonical Thermal Receipt Engine (thermal_template_1..6 + 58/80/110/Custom)
// ---------------------------------------------------------------------------

function renderUbitThermalDesign(templateId, invoice, company, bankAccount, qrUrl, n, vr, isSaleDoc, isSaleOrderDoc, showAck) {
  const tpl = templateId || "thermal_template_1";
  const inv = invoice || {};
  const comp = company || {};
  const spec = getUbitPaperSpec(
    comp.paperSize || inv.paperSize || "Thermal 3-Inch (80mm)",
    "portrait",
    comp.customThermalWidth || inv.customThermalWidth
  );
  const rawInvColor = "#10263c";
  const pal = resolveUbitThemePalette(rawInvColor);
  const hasCustomInvText = false;
  const invTextStyleNode = null;
  const _isDemoCompany = (comp.id === "comp_demo" || comp.id === "comp_demo_workspace" || String(comp.name || comp.companyName || comp.companyDisplayName || "").toLowerCase().includes("ubit demo") || String(comp.email || "").toLowerCase().includes("demo@ubitproerp.com"));
  const _demoRemoved = Boolean(comp._logoRemoved || (comp.meta && comp.meta._logoRemoved));
  const compLogoUrl = comp.logoUrl || ((!_demoRemoved && _isDemoCompany && typeof window !== "undefined" && window.__UBIT_DEMO_LOGO__) ? window.__UBIT_DEMO_LOGO__ : "");
  const QRComp = getQRComponent(comp);
  const toWords = window.__ubitToWords || (num => Number(num).toFixed(2) + " Rupees Only");

  const isMonospace = tpl === "thermal_template_2";
  const isBoxed = tpl === "thermal_template_3";
  const isClean = tpl === "thermal_template_4";
  const isBoldHeader = tpl === "thermal_template_5";
  const isDotted = tpl === "thermal_template_6";

  const dividerStyle = isMonospace
    ? ("1px dotted " + pal.ink)
    : (isBoxed
      ? ("3px double " + pal.borderStrong)
      : (isClean
        ? ("1px solid " + pal.borderSoft)
        : (isBoldHeader
          ? ("2px solid " + pal.primary)
          : (isDotted ? ("1px dotted " + pal.borderSoft) : ("1px dashed " + pal.borderSoft)))));

  const rawHC = comp.hiddenColumns;
  const hiddenCols = Array.isArray(rawHC) ? rawHC : (rawHC && typeof rawHC === "object" ? Object.keys(rawHC).filter(k => !!rawHC[k]) : []);
  const showMrp = !hiddenCols.includes("mrp");
  const showPrice = !hiddenCols.includes("price");
  const showQty = !hiddenCols.includes("qty");

  const isPurchaseDoc = Boolean(comp.isPurchaseDoc || inv.isPurchaseDoc || String(comp.customTitle || inv.docTitle || "").toUpperCase().includes("PURCHASE BILL") || inv.billNo);
  const isDebitNote = Boolean(inv.noteNo && isPurchaseDoc) || String(comp.customTitle || inv.docTitle || "").toUpperCase().includes("DEBIT NOTE");
  const isPurchaseBillOnly = isPurchaseDoc && !isDebitNote;
  const docTitle = comp.customTitle || (isDebitNote ? "DEBIT NOTE (PURCHASE RETURN)" : (isPurchaseDoc ? "PURCHASE BILL" : (isSaleOrderDoc ? "SALE ORDER" : "TAX INVOICE")));
  const copyLabel = comp.activeCopyLabel !== undefined ? comp.activeCopyLabel : (comp.enablePrintCopies ? (
    comp.copyOriginal !== false ? "ORIGINAL FOR RECIPIENT" :
    comp.copyDuplicate ? "DUPLICATE FOR TRANSPORTER" : "TRIPLICATE FOR SUPPLIER"
  ) : "ORIGINAL FOR RECIPIENT");

  const companyName = comp.name || "UBIT DEMO ENTERPRISE";
  const companyAddress = comp.address || "45-B, M.G. Road, Near Town Hall, Salem - 636001";
  const companyPhone = comp.phone || "9842155678";
  const companyGstin = comp.gstin || "33AABCS1429B1Z1";

  const invoiceNo = inv.invoiceNo || inv.orderNo || inv.billNo || "NT/26-27/001";
  const invDate = formatUbitDateValue(inv.date || "27/10/2026", vr);
  const dueDate = inv.dueDate ? formatUbitDateValue(inv.dueDate, vr) : "-";
  const marketingPerson = inv.marketingStaff || inv.marketingPerson || inv.salesman || inv.salesStaff || "-";
  const ewayBillNo = inv.ewayBillNo || inv.ewayBillNumber || "-";
  const vehicleNo = (comp.hideVehicleNo || inv.hideVehicleNo) ? "" : (inv.vehicleNo || inv.vehicleNumber || "");
  const einvoiceNo = inv.einvoiceNumber || inv.irn || inv.eInvoiceNo || "-";
  const showThermalEinvQr = Boolean(QRComp) && (!isPurchaseDoc || einvoiceNo !== "-" || Boolean(inv.signedQrCode || inv.einvoiceQr));
  const einvoiceQr = inv.signedQrCode || inv.einvoiceQr || (einvoiceNo !== "-" ? einvoiceNo : ("GST-EINV|GSTIN:" + companyGstin + "|INV:" + invoiceNo + "|DT:" + invDate + "|AMT:" + Number(inv.grandTotal || 0).toFixed(2)));

  const partyName = inv.partyName || "ACME Enterprises";
  const partyAddress = inv.partyAddress || "123 Commercial Road, Salem";
  const partyPhone = inv.partyPhone || "+91 98765 43210";
  const partyGstin = inv.partyGstin || inv.gstin || "33AAAAA0000A1Z5";

  const items = Array.isArray(inv.items) && inv.items.length > 0 ? inv.items : [
    { name: "Sunflower Oil 1L", mrp: 180, price: 160, qty: 2, gstRate: 18, total: 320 },
    { name: "Basmati Rice 5kg", mrp: 550, price: 490, qty: 1, gstRate: 18, total: 490 }
  ];

  const hasMrpCol = showMrp && items.some(it => Number(it.mrp || 0) > 0);
  const subTotal = items.reduce((a, it) => a + (Number(it.qty || it.quantity || 1) * Number(it.price || it.rate || 0)), 0);
  const mrpTotal = items.reduce((a, it) => a + (Number(it.qty || it.quantity || 1) * Number(it.mrp || it.price || it.rate || 0)), 0);
  const totalQty = items.reduce((a, it) => a + Number(it.qty || it.quantity || 1), 0);
  const cleanGrandTotal = typeof inv.grandTotal === "number" ? inv.grandTotal : (parseFloat(String(inv.grandTotal || "0").replace(/[^0-9.-]+/g, "")) || items.reduce((a, it) => {
    const q = Number(it.qty || it.quantity || 1);
    const p = Number(it.price || it.rate || 0);
    const r = getUbitItemGstRate(it);
    return a + Number(it.total || it.amount || (q * p * (1 + r / 100)));
  }, 0));
  const taxTotal = Math.max(0, cleanGrandTotal - subTotal);
  const savings = Math.max(0, mrpTotal - cleanGrandTotal);

  const userBank = (bankAccount && (bankAccount.bankName || bankAccount.accountName)) ? bankAccount : (
    comp && Array.isArray(comp.bankAccounts) && (comp.bankAccounts.find(bk => bk.isDefault) || comp.bankAccounts[0])
  ) || null;
  const bankName = userBank ? (userBank.bankName || "-") : "State Bank of India";
  const bankAccNo = userBank ? (userBank.accountNumber || userBank.accountNo || "-") : "123456789012";
  const bankIfsc = userBank ? (userBank.ifscCode || userBank.ifsc || "-") : "SBIN0001234";
  const bankBranch = userBank ? (userBank.branch || userBank.branchName || "-") : "Main Branch";
  const rawThermalUpi = userBank ? (userBank.upiId || userBank.upiNumber || comp.upiId || "") : "ubitdemo@oksbi";
  const bankUpi = rawThermalUpi || (comp && comp.upiId) || "-";
  const upiTarget = rawThermalUpi || (bankAccNo.replace(/\s+/g, "") + "@" + (bankIfsc !== "-" ? bankIfsc : "ifsc") + ".ifsc.npci");
  const upiQrPayload = `upi://pay?pa=${upiTarget}&pn=${encodeURIComponent(companyName)}&am=${cleanGrandTotal.toFixed(2)}&cu=INR`;

  const isSaleOrderT = Boolean(isSaleOrderDoc || (inv.orderNo && !isPurchaseDoc) || String(docTitle || "").toUpperCase().includes("SALE ORDER") || String(docTitle || "").toUpperCase().includes("SALES ORDER"));
  const isCreditNoteT = Boolean((inv.noteNo && !isPurchaseDoc) || String(docTitle || "").toUpperCase().includes("CREDIT NOTE"));
  const isChallanT = Boolean(comp.isDeliveryChallanDoc || inv.challanNo || String(docTitle || "").toUpperCase().includes("CHALLAN"));
  const hideThisAckT = Boolean((isSaleOrderT && comp.hideAckSaleOrder) || (isCreditNoteT && comp.hideAckCreditNote) || (isChallanT && comp.hideAckDeliveryChallan) || (isDebitNote && comp.hideAckDebitNote) || (!isSaleOrderT && !isCreditNoteT && !isChallanT && !isDebitNote && !isPurchaseDoc && comp.hideAckSales));
  const shouldShowAck = !hideThisAckT && (isDebitNote ? (comp.showAcknowledgement !== false) : (typeof showAck === "boolean" ? showAck : Boolean(comp.showAcknowledgement)));

  return n.jsx("div", {
    className: "printable-area printable-invoice-wrapper ubit-paper-thermal ubit-inv-sheet bg-white mx-auto",
    style: {
      width: spec.contentWidthPx + "px",
      maxWidth: "100%",
      margin: "0 auto",
      padding: spec.outerPadPx + "px",
      boxSizing: "border-box",
      fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums"
    },
    children: n.jsxs("div", {
      className: "ubit-invoice-outer-box ubit-doc-outer-box bg-white text-slate-900",
      style: {
        border: "1px solid " + pal.borderStrong,
        borderRadius: isBoxed ? "4px" : "2px",
        padding: spec.boxPadPx + "px",
        fontSize: spec.baseFontPx + "px",
        color: pal.ink,
        background: "#ffffff"
      },
      children: [
        invTextStyleNode,
        // Header Block
        n.jsxs("div", {
          "data-inv-solid-accent": isBoldHeader ? "1" : undefined,
          style: {
            textAlign: "center",
            background: isBoldHeader ? pal.primary : (isClean ? pal.tintSoft : "transparent"),
            color: isBoldHeader ? pal.onPrimary : pal.ink,
            padding: (isBoldHeader || isClean) ? "6px 6px" : "2px 0",
            borderRadius: "3px",
            marginBottom: "6px"
          },
          children: [
            compLogoUrl && n.jsx("img", { src: compLogoUrl, alt: "Logo", style: { maxHeight: Math.round(32 * spec.scale) + "px", maxWidth: "100px", objectFit: "contain", margin: "0 auto 4px auto", display: "block" } }),
            n.jsx("div", { style: { fontWeight: "900", fontSize: spec.companyNamePx + "px", textTransform: "uppercase", letterSpacing: "-0.01em" }, children: companyName }),
            companyAddress && n.jsx("div", { style: { fontSize: spec.smallFontPx + "px", opacity: 0.9, lineHeight: "1.25", marginTop: "2px" }, children: companyAddress }),
            companyPhone && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", opacity: 0.9 }, children: ["Ph: ", n.jsx("strong", { children: companyPhone })] }),
            companyGstin && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", fontWeight: "700" }, children: ["GST: ", companyGstin] })
          ]
        }),
        n.jsx("div", { style: { borderBottom: dividerStyle, marginBottom: "6px" } }),

        // Copy & Doc Title Bar
        n.jsxs("div", {
          style: { fontSize: spec.smallFontPx + "px", marginBottom: "6px" },
          children: [
            n.jsxs("div", {
              style: { display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: "800", gap: "4px" },
              children: [
                n.jsx("span", { style: { textTransform: "uppercase", color: pal.accentDark }, children: docTitle }),
                copyLabel && n.jsx("span", { className: "ubit-print-copy-badge", style: { fontSize: spec.copyBadgePx + "px", fontWeight: "700", color: pal.mutedInk, textTransform: "uppercase" }, children: copyLabel })
              ]
            }),
            n.jsxs("div", {
              style: { display: "flex", justifyContent: "space-between", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", marginTop: "2px", gap: "4px" },
              children: [
                n.jsxs("span", { children: ["Invoice No: ", n.jsx("strong", { children: invoiceNo })] }),
                n.jsxs("span", { children: ["Bill Date: ", invDate] })
              ]
            }),
            n.jsxs("div", {
              style: { display: "flex", justifyContent: "space-between", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", gap: "4px", color: pal.mutedInk },
              children: [
                n.jsxs("span", { children: ["Due Date: ", n.jsx("strong", { style: { color: pal.ink }, children: dueDate })] }),
                (marketingPerson && marketingPerson !== "-" && !comp.hideMarketingPerson) ? n.jsxs("span", { children: ["Mktg: ", n.jsx("strong", { style: { color: pal.ink }, children: marketingPerson })] }) : null
              ]
            }),
            (ewayBillNo && ewayBillNo !== "-" && !comp.hideEWayBill) ? n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", overflowWrap: "anywhere" }, children: ["E-Way Bill No: ", n.jsx("strong", { children: ewayBillNo })] }) : null,
            vehicleNo ? n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", overflowWrap: "anywhere" }, children: ["Vehicle No: ", n.jsx("strong", { children: vehicleNo })] }) : null,
            (einvoiceNo && einvoiceNo !== "-" && !comp.hideEInvoice) ? n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", overflowWrap: "anywhere" }, children: ["E-Invoice No: ", n.jsx("strong", { children: einvoiceNo })] }) : null,
            QRComp && n.jsx("div", { style: { textAlign: "center", marginTop: "4px" }, children: renderUbitEInvoiceQR(einvoiceQr, n, spec, comp) })
          ]
        }),
        n.jsx("div", { style: { borderBottom: dividerStyle, marginBottom: "6px" } }),

        // Party Block
        n.jsxs("div", {
          style: {
            fontSize: spec.smallFontPx + "px",
            marginBottom: "6px",
            border: isBoxed ? ("1px solid " + pal.borderStrong) : "none",
            padding: isBoxed ? "4px 6px" : "0",
            borderRadius: "3px"
          },
          children: [
            n.jsx("div", { style: { fontSize: spec.microFontPx + "px", fontWeight: "800", textTransform: "uppercase", color: pal.accentDark }, children: "Customer Details:" }),
            n.jsxs("div", { children: ["Name: ", n.jsx("strong", { children: partyName })] }),
            partyAddress && n.jsxs("div", { style: { color: pal.mutedInk }, children: ["Addr: ", partyAddress] }),
            partyPhone && n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" }, children: ["Ph: ", n.jsx("strong", { children: partyPhone })] }),
            partyGstin && n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" }, children: ["GSTIN: ", n.jsx("strong", { children: partyGstin })] })
          ]
        }),
        n.jsx("div", { style: { borderBottom: dividerStyle, marginBottom: "6px" } }),

        // Items Table
        n.jsxs("table", {
          style: { width: "100%", fontSize: spec.tableFontPx + "px", borderCollapse: "collapse", marginBottom: "6px" },
          children: [
            n.jsx("thead", {
              children: n.jsxs("tr", {
                style: { borderBottom: "1px solid " + pal.borderStrong, background: isClean ? pal.tintSoft : "transparent", fontWeight: "800", color: pal.ink },
                children: [
                  n.jsx("th", { style: { textAlign: "left", padding: spec.cellPad, overflowWrap: "break-word", wordBreak: "normal" }, children: "Product" }),
                  hasMrpCol && n.jsx("th", { style: { textAlign: "right", padding: spec.cellPad, whiteSpace: "nowrap" }, children: "MRP" }),
                  showPrice && n.jsx("th", { style: { textAlign: "right", padding: spec.cellPad, whiteSpace: "nowrap" }, children: "Rate" }),
                  showQty && n.jsx("th", { style: { textAlign: "center", padding: spec.cellPad, whiteSpace: "nowrap" }, children: "Qty" }),
                  n.jsx("th", { style: { textAlign: "right", padding: spec.cellPad, whiteSpace: "nowrap" }, children: "Amount" })
                ]
              })
            }),
            n.jsx("tbody", {
              children: items.map((it, idx) => {
                const q = Number(it.qty || it.quantity || 1);
                const p = Number(it.price || it.rate || 0);
                const r = getUbitItemGstRate(it);
                const tot = Number(it.total || it.amount || (q * p * (1 + r / 100)));
                return n.jsxs("tr", {
                  style: { borderBottom: "1px dashed #cbd5e1" },
                  children: [
                    n.jsx("td", { style: { padding: spec.cellPad, fontWeight: "600", overflowWrap: "break-word", wordBreak: "normal" }, children: it.name || it.itemName }),
                    hasMrpCol && n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }, children: formatUbitInr(it.mrp) }),
                    showPrice && n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }, children: formatUbitInr(p) }),
                    showQty && n.jsx("td", { style: { padding: spec.cellPad, textAlign: "center", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", fontWeight: "700", whiteSpace: "nowrap" }, children: q }),
                    n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", fontWeight: "700", whiteSpace: "nowrap" }, children: formatUbitInr(tot) })
                  ]
                }, idx);
              })
            })
          ]
        }),
        n.jsx("div", { style: { borderBottom: dividerStyle, marginBottom: "6px" } }),

        // Qty & Savings Strip
        n.jsxs("div", {
          style: { display: "flex", justifyContent: "space-between", fontWeight: "700", fontSize: spec.microFontPx + "px", marginBottom: "4px" },
          children: [
            n.jsxs("span", { children: ["Items: ", items.length] }),
            n.jsxs("span", { children: ["Qty: ", totalQty] }),
            savings > 0 && n.jsxs("span", { children: ["MRP: ", ubitMoney(mrpTotal)] })
          ]
        }),
        savings > 0 && n.jsx("div", {
          style: { background: pal.tintSoft, border: "1px dashed " + pal.borderStrong, padding: "3px 4px", textAlign: "center", fontWeight: "900", fontSize: spec.smallFontPx + "px", color: pal.accentDark, marginBottom: "6px" },
          children: "*** YOU SAVED " + ubitMoney(savings) + " ***"
        }),
        n.jsx("div", { style: { borderBottom: dividerStyle, marginBottom: "6px" } }),

        // Totals Breakdown
        n.jsxs("div", {
          style: { fontSize: spec.smallFontPx + "px", marginBottom: "6px" },
          children: [
            n.jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [n.jsx("span", { children: "Sub Total:" }), n.jsx("span", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }, children: ubitMoney(subTotal) })] }),
            n.jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [n.jsx("span", { children: "CGST:" }), n.jsx("span", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }, children: ubitMoney(taxTotal / 2) })] }),
            n.jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [n.jsx("span", { children: "SGST:" }), n.jsx("span", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }, children: ubitMoney(taxTotal / 2) })] }),
            n.jsxs("div", {
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: isBoxed ? "5px 6px" : "4px 2px",
                marginTop: "3px",
                borderTop: "2px solid " + pal.borderStrong,
                borderBottom: "2px solid " + pal.borderStrong,
                background: (isBoxed || isClean) ? pal.tintMedium : "transparent",
                fontWeight: "900"
              },
              children: [
                n.jsx("span", { style: { textTransform: "uppercase" }, children: "NET TOTAL:" }),
                n.jsx("span", { style: { fontSize: spec.companyNamePx + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.accentDark, whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal) })
              ]
            }),
            n.jsxs("div", { style: { fontSize: spec.microFontPx + "px", fontStyle: "italic", color: pal.mutedInk, marginTop: "3px" }, children: ["Words: ", toWords(cleanGrandTotal)] })
          ]
        }),
        n.jsx("div", { style: { borderBottom: dividerStyle, marginBottom: "6px" } }),

        // Mandatory Scan To Pay -> Bank Details -> For Company Sign (with Terms & Conditions below)
        isPurchaseBillOnly ? n.jsxs("div", {
          style: {
            marginBottom: "6px",
            border: isBoxed ? ("1px solid " + pal.borderStrong) : ("1px dashed " + pal.borderStrong),
            padding: "6px",
            borderRadius: "3px",
            background: pal.tintSoft,
            textAlign: "center"
          },
          children: [
            n.jsx("div", { style: { fontSize: spec.microFontPx + "px", fontWeight: "800", color: pal.accentDark }, children: "INWARD VOUCHER" }),
            n.jsx("div", { style: { fontSize: spec.microFontPx + "px", color: pal.mutedInk, marginTop: "2px" }, children: "Checked & Verified" })
          ]
        }) : n.jsxs("div", {
          style: {
            marginBottom: "6px",
            border: isBoxed ? ("1px solid " + pal.borderStrong) : "none",
            padding: isBoxed ? "4px" : "0",
            borderRadius: "3px"
          },
          children: [
            n.jsxs("div", {
              style: {
                display: "grid",
                gridTemplateColumns: isDebitNote ? "auto 1fr" : (spec.contentWidthPx >= 320 ? "auto 1fr auto" : "auto 1fr"),
                alignItems: "center",
                gap: "6px"
              },
              children: [
                QRComp && n.jsxs("div", {
                  style: { textAlign: "center", flexShrink: 0 },
                  children: [
                    n.jsx("div", { style: { padding: "2px", background: "#fff", border: "1px solid " + pal.borderStrong, borderRadius: "2px", display: "inline-block" }, children: n.jsx(QRComp, { value: upiQrPayload, size: spec.upiQrSize, level: "M" }) }),
                    n.jsx("div", { style: { fontSize: spec.microFontPx + "px", fontWeight: "700", marginTop: "2px" }, children: "Scan To Pay" })
                  ]
                }),
                n.jsxs("div", {
                  style: { fontSize: spec.microFontPx + "px", minWidth: 0 },
                  children: [
                    n.jsx("div", { style: { fontWeight: "800", textTransform: "uppercase", borderBottom: "1px solid #e2e8f0", paddingBottom: "1px", marginBottom: "2px", color: pal.accentDark }, children: "Bank Details:" }),
                    n.jsxs("div", { children: ["Bank: ", n.jsx("strong", { children: bankName })] }),
                    n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" }, children: ["A/C: ", n.jsx("strong", { children: bankAccNo })] }),
                    n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" }, children: ["IFSC: ", n.jsx("strong", { children: bankIfsc })] }),
                    n.jsxs("div", { children: ["Branch: ", bankBranch] }),
                    n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", overflowWrap: "anywhere" }, children: ["UPI: ", n.jsx("strong", { children: bankUpi })] })
                  ]
                }),
                !isDebitNote && spec.contentWidthPx >= 320 && n.jsxs("div", {
                  style: { textAlign: "right", fontSize: spec.microFontPx + "px", display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "flex-end", alignSelf: "stretch" },
                  children: [
                    n.jsxs("div", { style: { fontWeight: "700", color: pal.ink }, children: ["For ", companyName] }),
                    comp.signatureUrl ? n.jsx("img", { src: comp.signatureUrl, alt: "Signature", style: { maxHeight: Math.round(28 * spec.scale) + "px", maxWidth: "70px", objectFit: "contain", margin: "2px 0" } }) : n.jsx("div", { style: { borderBottom: "1px solid " + pal.borderStrong, width: "60px", height: "14px", margin: "2px 0" } }),
                    n.jsx("div", { style: { color: pal.mutedInk, fontWeight: "700" }, children: "Authorised Signatory" })
                  ]
                })
              ]
            }),
            !isDebitNote && spec.contentWidthPx < 320 && n.jsxs("div", {
              style: { textAlign: "right", fontSize: spec.microFontPx + "px", borderTop: "1px dashed " + pal.borderSoft, marginTop: "4px", paddingTop: "3px" },
              children: [
                n.jsxs("div", { style: { fontWeight: "700", color: pal.ink }, children: ["For ", companyName] }),
                comp.signatureUrl && n.jsx("img", { src: comp.signatureUrl, alt: "Signature", style: { maxHeight: Math.round(26 * spec.scale) + "px", maxWidth: "70px", objectFit: "contain", marginLeft: "auto", marginTop: "2px" } }),
                n.jsx("div", { style: { color: pal.mutedInk, fontWeight: "700" }, children: "Authorised Signatory" })
              ]
            })
          ]
        }),

        !isPurchaseBillOnly && !isDebitNote && n.jsxs("div", {
          style: { borderTop: dividerStyle, paddingTop: "4px", marginBottom: "6px", fontSize: spec.microFontPx + "px", color: pal.mutedInk },
          children: [
            n.jsx("div", { style: { fontWeight: "700", color: pal.ink }, children: "Terms & Conditions:" }),
            n.jsx("div", { style: { whiteSpace: "pre-line" }, children: comp.termsAndConditions || comp.customTerms || "1. Goods once sold will not be taken back.\n2. Subject to local jurisdiction." })
          ]
        }),

        n.jsx("div", {
          style: { borderTop: dividerStyle, paddingTop: "4px", textAlign: "center", fontWeight: "800", fontSize: spec.smallFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em", color: pal.accentDark },
          children: "*** Thanks Visit Again ***"
        }),
        shouldShowAck && renderUbitAckSlip(partyName, partyAddress, partyPhone, invoiceNo, invDate, cleanGrandTotal, companyName, n, vr, isSaleOrderDoc, pal.primary, spec)
      ]
    })
  });
}

// ---------------------------------------------------------------------------
// Canonical Standard Invoice Engine (gst_template_1 .. gst_template_6)
// ---------------------------------------------------------------------------

function getFixedInvoiceDesign(comp) {
  const c = comp || {};
  const meta = c.meta || c;
  const cid = c.id || meta.id || (typeof window !== "undefined" && window.__ubitActiveCompanyId) || "";
  let stored = null;
  try {
    if (cid && typeof localStorage !== "undefined") {
      const raw = localStorage.getItem("ubit_company_invoice_design_" + cid);
      if (raw) stored = JSON.parse(raw);
    }
  } catch (_e) {}
  return {
    templateId: (stored && stored.templateId) || meta.templateId || meta.invoiceTemplate || c.templateId || c.invoiceTemplate || "gst_template_1",
    paperSize: (stored && stored.paperSize) || meta.paperSize || c.paperSize || "A4",
    orientation: (stored && stored.orientation) || meta.orientation || c.orientation || "portrait",
    printType: (stored && stored.printType) || meta.printType || c.printType || "standard",
    customThermalWidth: (stored && stored.customThermalWidth) || meta.customThermalWidth || c.customThermalWidth || 80,
    hideEWayBill: (stored && typeof stored.hideEWayBill === "boolean") ? stored.hideEWayBill : Boolean(meta.hideEWayBill || c.hideEWayBill),
    hideEInvoice: (stored && typeof stored.hideEInvoice === "boolean") ? stored.hideEInvoice : Boolean(meta.hideEInvoice || c.hideEInvoice),
    hideVehicleNo: (stored && typeof stored.hideVehicleNo === "boolean") ? stored.hideVehicleNo : Boolean(meta.hideVehicleNo || c.hideVehicleNo),
    hideMarketingPerson: (stored && typeof stored.hideMarketingPerson === "boolean") ? stored.hideMarketingPerson : Boolean(meta.hideMarketingPerson || c.hideMarketingPerson),
    showAcknowledgement: (stored && typeof stored.showAcknowledgement === "boolean") ? stored.showAcknowledgement : (meta.showAcknowledgement !== false && meta.showAckSlip !== false),
    hideAckSales: (stored && typeof stored.hideAckSales === "boolean") ? stored.hideAckSales : Boolean(meta.hideAckSales),
    hideAckSaleOrder: (stored && typeof stored.hideAckSaleOrder === "boolean") ? stored.hideAckSaleOrder : Boolean(meta.hideAckSaleOrder),
    hideAckCreditNote: (stored && typeof stored.hideAckCreditNote === "boolean") ? stored.hideAckCreditNote : Boolean(meta.hideAckCreditNote),
    hideAckDeliveryChallan: (stored && typeof stored.hideAckDeliveryChallan === "boolean") ? stored.hideAckDeliveryChallan : Boolean(meta.hideAckDeliveryChallan),
    hideAckDebitNote: (stored && typeof stored.hideAckDebitNote === "boolean") ? stored.hideAckDebitNote : Boolean(meta.hideAckDebitNote),
    hiddenColumns: (stored && stored.hiddenColumns) || meta.hiddenColumns || c.hiddenColumns || null
  };
}

function renderUbitUnifiedDesign(templateId, invoice, company, bankAccount, qrUrl, n, vr, isSaleDoc, isSaleOrderDoc, showAck) {
  const inv = invoice || {};
  const comp = company || {};
  const isDesignerPreview = Boolean(comp._isDesignerPreview);
  const fixedDesign = isDesignerPreview ? null : getFixedInvoiceDesign(comp);
  const tpl = isDesignerPreview
    ? (templateId || "gst_template_1")
    : ((fixedDesign && fixedDesign.templateId) || templateId || "gst_template_1");

  // Route thermal designs cleanly if invoked via unified dispatcher
  const rawPaperSize = isDesignerPreview
    ? (comp.paperSize || inv.paperSize || (comp.meta && comp.meta.paperSize) || (typeof window !== "undefined" && window.__ubitActivePaperSize) || "A4")
    : ((fixedDesign && fixedDesign.paperSize) || comp.paperSize || inv.paperSize || "A4");
  const effectivePrintType = isDesignerPreview ? comp.printType : ((fixedDesign && fixedDesign.printType) || comp.printType);
  if (String(tpl).startsWith("thermal_") || String(effectivePrintType || "").toLowerCase() === "thermal" || /Thermal|58mm|80mm|110mm|Custom Size/i.test(String(rawPaperSize))) {
    return renderUbitThermalDesign(tpl, invoice, company, bankAccount, qrUrl, n, vr, isSaleDoc, isSaleOrderDoc, showAck);
  }

  const effectiveOrientation = isDesignerPreview
    ? (comp.orientation === "landscape" || comp.isLandscape === true || inv.orientation === "landscape")
    : (((fixedDesign && fixedDesign.orientation) || comp.orientation) === "landscape" || comp.isLandscape === true);
  const orientation = effectiveOrientation ? "landscape" : "portrait";
  const spec = getUbitPaperSpec(rawPaperSize, orientation, (fixedDesign && fixedDesign.customThermalWidth) || comp.customThermalWidth);
  const rawInvColor = "#10263c";
  const pal = resolveUbitThemePalette(rawInvColor);
  const hasCustomInvText = false;
  const invTextStyleNode = null;
  const _isDemoCompany = (comp.id === "comp_demo" || comp.id === "comp_demo_workspace" || String(comp.name || comp.companyName || comp.companyDisplayName || "").toLowerCase().includes("ubit demo") || String(comp.email || "").toLowerCase().includes("demo@ubitproerp.com"));
  const _demoRemoved = Boolean(comp._logoRemoved || (comp.meta && comp.meta._logoRemoved));
  const compLogoUrl = comp.logoUrl || ((!_demoRemoved && _isDemoCompany && typeof window !== "undefined" && window.__UBIT_DEMO_LOGO__) ? window.__UBIT_DEMO_LOGO__ : "");
  const QRComp = getQRComponent(comp);
  const toWords = window.__ubitToWords || (num => Number(num).toFixed(2) + " Rupees Only");

  const isPurchaseDoc = Boolean(comp.isPurchaseDoc || inv.isPurchaseDoc || String(comp.customTitle || inv.docTitle || "").toUpperCase().includes("PURCHASE BILL") || inv.billNo || (inv.id && String(inv.id).startsWith("PUR")));
  const isPurchaseOrder = Boolean(inv.orderNo && isPurchaseDoc) || String(comp.customTitle || "").toUpperCase().includes("PURCHASE ORDER");
  const _noteNoUp = String(inv.noteNo || inv.invoiceNo || "").toUpperCase();
  const isDebitNote = Boolean(inv.noteNo && isPurchaseDoc) || _noteNoUp.startsWith("DN") || String(comp.customTitle || "").toUpperCase().includes("DEBIT NOTE");
  const isDeliveryChallan = Boolean(comp.isDeliveryChallanDoc || inv.challanNo || String(comp.customTitle || "").toUpperCase().includes("CHALLAN"));
  const isSaleOrder = isSaleOrderDoc || Boolean(inv.orderNo && !isPurchaseDoc) || String(comp.customTitle || "").toUpperCase().includes("SALE ORDER");
  const isCreditNoteDoc = !isDebitNote && (Boolean(inv.noteNo && !isPurchaseDoc) || _noteNoUp.startsWith("CN") || String(comp.customTitle || "").toUpperCase().includes("CREDIT NOTE"));

  const docTitle = comp.customTitle || (
    isPurchaseOrder ? "PURCHASE ORDER" :
    isDebitNote ? "DEBIT NOTE (PURCHASE RETURN)" :
    isPurchaseDoc ? "PURCHASE BILL" :
    isDeliveryChallan ? "DELIVERY CHALLAN" :
    isCreditNoteDoc ? "CREDIT NOTE (SALE RETURN)" :
    isSaleOrder ? "SALE ORDER" :
    "TAX INVOICE"
  );

  const hideEInvoice = isDesignerPreview ? Boolean(comp.hideEInvoice || inv.hideEInvoice) : Boolean(fixedDesign ? fixedDesign.hideEInvoice : (comp.hideEInvoice || inv.hideEInvoice));
  const hideEWayBill = isDesignerPreview ? Boolean(comp.hideEWayBill || inv.hideEWayBill) : Boolean(fixedDesign ? fixedDesign.hideEWayBill : (comp.hideEWayBill || inv.hideEWayBill));
  const hideVehicleNo = isDesignerPreview ? Boolean(comp.hideVehicleNo || inv.hideVehicleNo) : Boolean(fixedDesign ? fixedDesign.hideVehicleNo : (comp.hideVehicleNo || inv.hideVehicleNo));
  const hideMarketingPerson = isDesignerPreview ? Boolean(comp.hideMarketingPerson || inv.hideMarketingPerson) : Boolean(fixedDesign ? fixedDesign.hideMarketingPerson : (comp.hideMarketingPerson || inv.hideMarketingPerson));

  const invoiceNo = inv.invoiceNo || inv.orderNo || inv.noteNo || inv.billNo || inv.challanNo || "NT/26-27/4610";
  const invDate = formatUbitDateValue(inv.date || "27-10-2026", vr);
  const dueDate = formatUbitDateValue(inv.dueDate, vr);
  const _hasVal = v => v !== undefined && v !== null && String(v).trim() !== "" && String(v).trim() !== "-";
  const marketingStaff = hideMarketingPerson ? "" : (inv.marketingStaff || inv.marketingPerson || inv.salesman || inv.salesStaff || "");
  const ewayBillNo = hideEWayBill ? "" : (inv.ewayBillNo || inv.ewayBillNumber || "");
  const vehicleNo = hideVehicleNo ? "" : (inv.vehicleNo || inv.vehicleNumber || "");
  const einvoiceNo = hideEInvoice ? "" : (inv.einvoiceNumber || inv.irn || inv.eInvoiceNo || "");
  const hasSupplierIrn = Boolean(inv.signedQrCode || inv.einvoiceQr || _hasVal(einvoiceNo));
  const einvoiceQr = inv.signedQrCode || inv.einvoiceQr || (_hasVal(einvoiceNo) ? einvoiceNo : ("GST-EINV|GSTIN:" + (comp.gstin || "33AABCS1429B1Z1") + "|INV:" + invoiceNo + "|DT:" + invDate + "|AMT:" + Number(inv.grandTotal || 0).toFixed(2)));
  const einvoiceVal = einvoiceQr;
  const hasEinvoiceQrBox = Boolean(QRComp) && hasSupplierIrn && !hideEInvoice;
  const isA6Portrait = false;

  const _isSampleInv = !inv.partyName;
  const _partiesPool = Array.isArray(comp.parties) ? comp.parties : ((typeof window !== "undefined" && window.__erpCurrentCompany && Array.isArray(window.__erpCurrentCompany.parties)) ? window.__erpCurrentCompany.parties : []);
  const _matchedParty = (!_isSampleInv && _partiesPool.length > 0) ? _partiesPool.find(p => (inv.partyId && p.id === inv.partyId) || (p.name && inv.partyName && p.name.trim().toLowerCase() === String(inv.partyName).trim().toLowerCase())) : null;
  const partyName = inv.partyName || "Customer Name (Dummy Entry)";
  const partyAddress = inv.partyAddress || (_matchedParty && (_matchedParty.billingAddress || _matchedParty.address)) || (_isSampleInv ? "123 Sample Street, Commercial Hub, Salem - 636001" : "");
  const partyPhone = inv.partyPhone || (_matchedParty && _matchedParty.phone) || (_isSampleInv ? "+91 98765 43210" : "");
  const partyState = inv.partyState || (_matchedParty && (_matchedParty.stateCode ? (_matchedParty.stateCode + "-" + (_matchedParty.state || "")) : _matchedParty.state)) || "33-Tamil Nadu";
  const _rawGstin = inv.partyGstin || inv.gstin || (_matchedParty && _matchedParty.gstin) || "";
  const partyGstin = _rawGstin || (_isSampleInv ? "33AAABC0000A1Z5" : "Unregistered");
  const partyPan = inv.partyPan || inv.pan || (_rawGstin && _rawGstin.length >= 12 ? _rawGstin.substring(2, 12) : (_isSampleInv ? "AABC0000A" : "-"));
  const partyPlaceOfSupply = inv.placeOfSupply || partyState || "33 - Tamil Nadu";
  const shippingAddress = inv.shippingAddress || inv.shipToAddress || "";
  const paymentMode = inv.paymentMode || inv.mode || "Credit";

  const companyName = comp.name || "UBIT DEMO ENTERPRISE";
  const companyAddress = comp.address || "45-B, M.G. Road, Near Town Hall, Salem - 636001";
  const companyPhone = comp.phone || "9842155678";
  const companyEmail = comp.email || "demo@ubitproerp.com";
  const companyGstin = comp.gstin || "33AABCS1429B1Z1";
  const companyPan = comp.pan || (companyGstin ? companyGstin.substring(2, 12) : "AABCS1429B");
  const companyState = comp.state || "Tamil Nadu";

  const items = Array.isArray(inv.items) && inv.items.length > 0 ? inv.items : [
    { name: "Sample Item A (Dummy Product)", hsn: "1001", batch: "B-101", mrp: 500, qty: 10, price: 400, gstRate: 5, finalRate: 420, total: 4200 },
    { name: "Sample Item B (Dummy Product)", hsn: "1002", batch: "B-102", mrp: 1000, qty: 5, price: 800, gstRate: 18, finalRate: 944, total: 4720 }
  ];

  const rawHC = comp.hiddenColumns;
  const hiddenCols = Array.isArray(rawHC) ? rawHC : (rawHC && typeof rawHC === "object" ? Object.keys(rawHC).filter(k => !!rawHC[k]) : []);
  const hasHsnData = !hiddenCols.includes("hsn") && items.some(it => { const h = getUbitItemHsn(it); return h !== "" && h !== "-"; });
  const hasBatchData = !hiddenCols.includes("batch") && items.some(it => (it.batchNo || it.batch) && String(it.batchNo || it.batch).trim() !== "" && String(it.batchNo || it.batch).trim() !== "-");
  const hasMrpData = !hiddenCols.includes("mrp") && items.some(it => it.mrp && Number(it.mrp) > 0 && String(it.mrp).trim() !== "-");
  const showQtyCol = !hiddenCols.includes("qty");
  const showPriceCol = !hiddenCols.includes("price");
  const showGstCol = !hiddenCols.includes("gst");
  const showFinalCol = !hiddenCols.includes("finalPrice") && !hiddenCols.includes("finalRate");
  const hideBalanceDue = Boolean(comp.hideBalanceDue || hiddenCols.includes("balanceDue"));

  const rawGrandTotal = inv.grandTotal;
  const parsedGrandTotal = typeof rawGrandTotal === "number"
    ? rawGrandTotal
    : parseFloat(String(rawGrandTotal ?? "").replace(/[^0-9.-]+/g, ""));
  const cleanGrandTotal = Number.isFinite(parsedGrandTotal)
    ? parsedGrandTotal
    : (isDeliveryChallan ? 0 : 8920);
  const totalInWords = toWords(cleanGrandTotal);
  const balanceDueVal = inv.balanceDue !== undefined ? Number(inv.balanceDue) : (inv.partyBalance !== undefined ? Number(inv.partyBalance) : cleanGrandTotal);
  const discountVal = Number(inv.discount || inv.totalDiscount || 0);
  const roundOffVal = Number(inv.roundOff || 0);

  const copyLabel = comp.activeCopyLabel !== undefined ? comp.activeCopyLabel : (comp.enablePrintCopies ? (
    comp.copyOriginal !== false ? "ORIGINAL FOR RECIPIENT" :
    comp.copyDuplicate ? "DUPLICATE FOR TRANSPORTER" : "TRIPLICATE FOR SUPPLIER"
  ) : "ORIGINAL FOR RECIPIENT");

  const userBank = (bankAccount && (bankAccount.bankName || bankAccount.accountName)) ? bankAccount : (
    comp && Array.isArray(comp.bankAccounts) && (comp.bankAccounts.find(bk => bk.isDefault) || comp.bankAccounts[0])
  ) || null;

  const bankAccNo = userBank ? (userBank.accountNumber || userBank.accountNo || "-") : "50200012345678";
  const bankName = userBank ? (userBank.bankName || "-") : "HDFC Bank";
  const bankIfsc = userBank ? (userBank.ifscCode || userBank.ifsc || "-") : "HDFC0000123";
  const bankBranch = userBank ? (userBank.branch || userBank.branchName || "-") : "Town Hall Branch, Salem";
  const rawBankUpi = userBank ? (userBank.upiId || userBank.upiNumber || comp.upiId || "") : "ubitdemo@okaxis";
  const bankUpi = (rawBankUpi || (comp && comp.upiId) || "").trim() || "-";
  const upiQrTarget = (rawBankUpi || (comp && comp.upiId) || "").trim() || ((bankAccNo && bankAccNo !== "-" ? bankAccNo.replace(/\s+/g, "") : "pay") + "@" + (bankIfsc && bankIfsc !== "-" ? bankIfsc : "ifsc") + ".ifsc.npci");

  const totalQty = items.reduce((acc, it) => acc + Number(it.qty || it.quantity || 1), 0);
  const subTotal = items.reduce((acc, it) => acc + (Number(it.qty || it.quantity || 1) * Number(it.price || it.rate || 0)), 0);

  const taxByRate = {};
  let computedTaxSum = 0;
  items.forEach(it => {
    const rate = getUbitItemGstRate(it);
    const q = Number(it.qty || it.quantity || 1);
    const p = Number(it.price || it.rate || 0);
    const taxable = q * p;
    const itTot = Number(it.total || it.amount || (taxable * (1 + rate / 100)));
    const taxAmt = getUbitItemTaxAmount(it, q, p, rate, itTot);
    const hsnVal = getUbitItemHsn(it) || "-";
    computedTaxSum += taxAmt;
    if (!taxByRate[rate]) {
      taxByRate[rate] = { hsn: hsnVal, taxable: 0, cgst: 0, sgst: 0, totalTax: 0 };
    } else if (hsnVal !== "-" && !String(taxByRate[rate].hsn).includes(hsnVal)) {
      taxByRate[rate].hsn = taxByRate[rate].hsn === "-" ? hsnVal : (taxByRate[rate].hsn + ", " + hsnVal);
    }
    taxByRate[rate].taxable += taxable;
    taxByRate[rate].totalTax += taxAmt;
    taxByRate[rate].cgst += taxAmt / 2;
    taxByRate[rate].sgst += taxAmt / 2;
  });
  const taxTotal = Math.max(0, computedTaxSum > 0 ? computedTaxSum : (cleanGrandTotal - subTotal));

  const upiQrPayload = `upi://pay?pa=${upiQrTarget}&pn=${encodeURIComponent(companyName)}&am=${cleanGrandTotal.toFixed(2)}&tn=${encodeURIComponent(invoiceNo)}&cu=INR`;
  const hideThisAck = Boolean((isSaleOrder && comp.hideAckSaleOrder) || (isCreditNoteDoc && comp.hideAckCreditNote) || (isDeliveryChallan && comp.hideAckDeliveryChallan) || (isDebitNote && comp.hideAckDebitNote) || (!isSaleOrder && !isCreditNoteDoc && !isDeliveryChallan && !isDebitNote && !isPurchaseDoc && comp.hideAckSales));
  const shouldShowAck = !hideThisAck && (isDebitNote ? (comp.showAcknowledgement !== false) : (typeof showAck === "boolean" ? showAck : Boolean(comp.showAcknowledgement)));
  const renderAckSlip = (ackTheme) => shouldShowAck ? renderUbitAckSlip(partyName, partyAddress, partyPhone, invoiceNo, invDate, cleanGrandTotal, companyName, n, vr, isSaleOrderDoc, ackTheme || pal.primary, spec) : null;

  // Scaled proportional column width helper (uses % or scaled compact widths so A5/A6 never overflow)
  const thNumStyle = (baseW, align, extraBorder) => ({
    borderRight: extraBorder,
    padding: spec.cellPad,
    width: spec.scale < 0.78 ? "auto" : (Math.round(baseW * spec.scale) + "px"),
    textAlign: align || "right",
    whiteSpace: spec.scale < 0.78 ? "normal" : "nowrap"
  });
  const wrapperStyle = {
    width: (spec.baseWidthPx || 760) + "px",
    maxWidth: "none",
    margin: "0 auto",
    padding: spec.outerPadPx + "px",
    boxSizing: "border-box",
    background: "#ffffff",
    fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif",
    zoom: spec.paperScale && spec.paperScale !== 1 ? spec.paperScale : undefined
  };
  const headerGridCols = hasEinvoiceQrBox ? "5fr 3fr 4fr" : "7fr 5fr";
  const termsContent = comp.termsAndConditions || comp.customTerms || "1. Goods once sold will not be taken back.\n2. Subject to local jurisdiction.";
  const logoMaxH = Math.round(36 * spec.scale) + "px";

  // Unified compliant footer builder: Row 1 = Scan To Pay | Bank Details | For Company Sign; Row 2 = Terms & Conditions
  const renderUbitStandardFooter = (cfg) => {
    const o = cfg || {};
    const bLine = o.borderLine || ("1px solid " + pal.borderStrong);
    const padPx = o.pad || (spec.boxPadPx + "px");
    const cellBg = o.cellBg || "transparent";
    const isPurchaseOnly = Boolean((o.isPurchaseDoc || isPurchaseDoc) && !isDebitNote && !isPurchaseOrder);
    if (isPurchaseOnly) {
      return n.jsxs("div", {
        className: "ubit-footer-section ubit-purchase-inward-footer w-full",
        style: {
          width: "100%",
          boxSizing: "border-box",
          padding: padPx,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          background: cellBg,
          ...(o.outerStyle || {})
        },
        children: [
          n.jsxs("div", {
            style: { display: "flex", alignItems: "center", gap: "10px" },
            children: [
              n.jsx("div", {
                style: { padding: "6px 12px", background: pal.tintSoft, border: "1px dashed " + pal.borderStrong, borderRadius: "4px", fontSize: spec.smallFontPx + "px", fontWeight: "800", color: pal.accentDark, textTransform: "uppercase", letterSpacing: "0.04em" },
                children: "INWARD VOUCHER"
              }),
              n.jsx("div", {
                style: { fontSize: spec.smallFontPx + "px", fontWeight: "600", color: pal.mutedInk },
                children: "Checked & Verified"
              })
            ]
          }),
          o.showPaymentMode && n.jsxs("div", {
            style: { textAlign: "right", fontSize: spec.smallFontPx + "px" },
            children: [
              n.jsx("span", { style: { fontSize: spec.microFontPx + "px", fontWeight: "800", textTransform: "uppercase", color: pal.mutedInk, marginRight: "6px" }, children: "PAYMENT MODE: " }),
              n.jsx("strong", { style: { color: pal.ink }, children: paymentMode })
            ]
          })
        ]
      });
    }
    const rowCols = isDebitNote
      ? (spec.scale < 0.72 ? "minmax(72px, 0.78fr) 1.6fr" : "minmax(98px, 0.8fr) 1.8fr")
      : (spec.scale < 0.72 ? "minmax(72px, 0.78fr) 1.38fr 1fr" : "minmax(98px, 0.8fr) 1.4fr 1fr");
    const suppressBuyerPayQr = Boolean((o.isPurchaseDoc || isPurchaseDoc) && !isDebitNote);
    return n.jsxs("div", {
      className: "ubit-footer-section w-full",
      style: {
        width: "100%",
        boxSizing: "border-box",
        textAlign: "left",
        ...(o.outerStyle || {})
      },
      children: [
        n.jsxs("div", {
          className: "ubit-footer-row",
          style: {
            display: "grid",
            gridTemplateColumns: rowCols,
            alignItems: "stretch",
            width: "100%",
            boxSizing: "border-box",
            fontSize: spec.smallFontPx + "px",
            background: cellBg
          },
          children: [
            // 1. Scan To Pay (Payment QR Code) or Inward Voucher verification for Purchase Orders
            suppressBuyerPayQr ? n.jsxs("div", {
              className: "ubit-footer-scan-to-pay",
              style: {
                padding: padPx,
                borderRight: bLine,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                minWidth: 0
              },
              children: [
                n.jsx("div", {
                  style: { padding: "6px 8px", background: pal.tintSoft, border: "1px dashed " + pal.borderStrong, borderRadius: "4px", fontSize: spec.microFontPx + "px", fontWeight: "800", color: pal.accentDark, textTransform: "uppercase", letterSpacing: "0.03em" },
                  children: "INWARD VOUCHER"
                }),
                n.jsx("div", {
                  style: { fontSize: spec.microFontPx + "px", fontWeight: "600", color: pal.mutedInk, marginTop: "4px" },
                  children: "Checked & Verified"
                })
              ]
            }) : n.jsxs("div", {
              className: "ubit-footer-scan-to-pay",
              style: {
                padding: padPx,
                borderRight: bLine,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                minWidth: 0
              },
              children: [
                QRComp && n.jsx("div", {
                  style: { padding: "4px", background: "#ffffff", border: "1px solid " + pal.borderSoft, borderRadius: "4px", display: "inline-flex" },
                  children: n.jsx(QRComp, { value: upiQrPayload, size: spec.upiQrSize, level: "M" })
                }),
                n.jsx("div", {
                  style: { fontSize: spec.microFontPx + "px", fontWeight: "800", color: pal.accentDark, textTransform: "uppercase", letterSpacing: "0.03em", marginTop: "4px", whiteSpace: "nowrap" },
                  children: "Scan To Pay"
                })
              ]
            }),

            // 2. Bank Details
            n.jsxs("div", {
              className: "ubit-footer-bank-details",
              style: {
                padding: padPx,
                borderRight: isDebitNote ? "none" : bLine,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                minWidth: 0,
                fontSize: spec.smallFontPx + "px"
              },
              children: [
                n.jsx("div", { style: { fontWeight: "800", fontSize: spec.microFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em", color: pal.accentDark, marginBottom: "2px" }, children: "BANK DETAILS:" }),
                n.jsxs("div", { children: ["Bank Name: ", n.jsx("strong", { children: bankName })] }),
                n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", overflowWrap: "anywhere" }, children: ["A/c No: ", n.jsx("strong", { children: bankAccNo })] }),
                n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" }, children: ["IFSC: ", n.jsx("strong", { children: bankIfsc })] }),
                n.jsxs("div", { children: ["Branch: ", bankBranch] }),
                n.jsxs("div", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", overflowWrap: "anywhere" }, children: ["UPI ID: ", n.jsx("strong", { children: bankUpi })] })
              ]
            }),

            // 3. For <Company Name> Sign (omitted on Debit Note)
            !isDebitNote && n.jsxs("div", {
              className: "ubit-footer-signature",
              style: {
                padding: padPx,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                alignItems: "flex-end",
                textAlign: "right",
                minWidth: 0
              },
              children: [
                n.jsxs("div", {
                  children: [
                    o.showPaymentMode && n.jsxs("div", {
                      style: { marginBottom: "4px" },
                      children: [
                        n.jsx("div", { style: { fontSize: spec.microFontPx + "px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.05em", color: pal.mutedInk }, children: "PAYMENT MODE: " }),
                        n.jsx("div", { style: { fontSize: spec.baseFontPx + "px", fontWeight: "700", color: pal.ink }, children: paymentMode })
                      ]
                    }),
                    o.eoeNote && n.jsx("div", { style: { fontSize: spec.microFontPx + "px", color: pal.mutedInk }, children: "(E & O.E.)" }),
                    o.certifiedNote && n.jsx("div", { style: { fontSize: spec.microFontPx + "px", color: pal.mutedInk, marginTop: o.eoeNote ? "2px" : 0 }, children: o.certifiedNote })
                  ]
                }),
                n.jsxs("div", {
                  style: { marginTop: Math.round(10 * spec.scale) + "px", width: "100%", display: "flex", flexDirection: "column", alignItems: "flex-end" },
                  children: [
                    n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", fontWeight: "700", color: pal.ink, marginBottom: "4px" }, children: ["For ", n.jsx("strong", { children: companyName })] }),
                    comp.signatureUrl ? n.jsx("img", { src: comp.signatureUrl, alt: "Signature", style: { maxHeight: sigMaxH, maxWidth: "90px", objectFit: "contain", marginLeft: "auto", marginBottom: "4px" } }) : n.jsx("div", { style: { borderBottom: bLine, width: Math.round(92 * spec.scale) + "px", height: Math.round(18 * spec.scale) + "px", marginLeft: "auto", marginBottom: "4px" } }),
                    n.jsx("div", { style: { fontSize: spec.microFontPx + "px", fontWeight: "700", color: pal.mutedInk }, children: o.signatoryLabel || "Authorised Signatory" })
                  ]
                })
              ]
            })
          ]
        }),

        // Row 2: Terms & Conditions directly below Bank Details & Signature (omitted on Debit Note)
        !isDebitNote && n.jsx("div", {
          className: "ubit-footer-terms",
          style: {
            borderTop: bLine,
            padding: padPx,
            textAlign: "left",
            background: o.termsBg || cellBg,
            boxSizing: "border-box"
          },
          children: renderUbitTerms(termsContent, n, spec)
        })
      ]
    });
  };
  const sigMaxH = Math.round(34 * spec.scale) + "px";

  // =========================================================================
  // DESIGN 2: CLASSIC STATIONERY GRID (Themed Uniformly via pal)
  // =========================================================================
  if (tpl === "gst_template_2") {
    const warmBorder = "1px solid " + pal.borderStrong;
    const taxSummaryParts = Object.keys(taxByRate).map(r => {
      const data = taxByRate[r];
      return `Sale @${r}% = ${formatUbitInr(data.taxable)}, CGST = ${formatUbitInr(data.cgst)}, SGST = ${formatUbitInr(data.sgst)}`;
    }).join(" | ");

    const leadingCols2 = 2 + (hasHsnData ? 1 : 0) + (hasBatchData ? 1 : 0) + (hasMrpData ? 1 : 0);

    return n.jsxs("div", {
      className: "printable-area text-slate-800 printable-invoice-wrapper ubit-inv-sheet w-full leading-normal",
      style: wrapperStyle,
      children: [
        invTextStyleNode,
        n.jsxs("div", {
          className: "ubit-invoice-outer-box ubit-doc-outer-box " + spec.paperClass + " rounded-none overflow-hidden w-full",
          style: { border: "1.5px solid " + pal.borderStrong, background: "#ffffff", color: pal.ink, boxSizing: "border-box", padding: spec.boxPadPx + "px", fontSize: spec.baseFontPx + "px" },
          children: [
            // Symmetric Top Bar: Left Spacer | docTitle (Dead Center) | Copy Badge (.ubit-print-copy-badge)
            n.jsxs("div", {
              style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)", alignItems: "center", gap: "6px", borderBottom: warmBorder, paddingBottom: Math.round(4 * spec.scale) + "px", marginBottom: Math.round(6 * spec.scale) + "px" },
              children: [
                n.jsx("div", { style: { minWidth: 0 } }),
                n.jsx("div", { className: "ubit-doc-title-text", style: { fontWeight: "900", fontSize: spec.titlePx + "px", textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "center", color: pal.accentDark, whiteSpace: "nowrap" }, children: docTitle }),
                n.jsx("div", { className: "ubit-print-copy-badge", style: { fontWeight: "700", fontSize: spec.copyBadgePx + "px", textTransform: "uppercase", textAlign: "right", color: pal.mutedInk, justifySelf: "end" }, children: copyLabel })
              ]
            }),

            // Top Header Grid (Strictly 2 children unless E-Invoice QR exists)
            n.jsxs("div", {
              style: { display: "grid", gridTemplateColumns: headerGridCols, borderBottom: warmBorder, paddingBottom: Math.round(6 * spec.scale) + "px", marginBottom: Math.round(6 * spec.scale) + "px", textAlign: "left", alignItems: "stretch" },
              children: [
                n.jsxs("div", {
                  style: { borderRight: warmBorder, paddingRight: Math.round(8 * spec.scale) + "px", minWidth: 0 },
                  children: [
                    compLogoUrl && n.jsx("img", { src: compLogoUrl, alt: "Logo", style: { maxHeight: logoMaxH, maxWidth: "110px", objectFit: "contain", marginBottom: "2px" } }),
                    n.jsx("div", { style: { fontWeight: "800", fontSize: spec.companyNamePx + "px", textTransform: "uppercase", color: pal.accentDark }, children: companyName }),
                    n.jsx("div", { style: { fontSize: spec.smallFontPx + "px", marginTop: "1px" }, children: companyAddress }),
                    comp.phone && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px" }, children: ["Ph: ", companyPhone] }),
                    n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", fontWeight: "700", marginTop: "1px" }, children: ["GSTIN - ", companyGstin, " | PAN - ", companyPan] })
                  ]
                }),
                hasEinvoiceQrBox && n.jsx("div", {
                  style: { borderRight: warmBorder, padding: "4px 6px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
                  children: renderUbitEInvoiceQR(einvoiceVal, n, spec, comp)
                }),
                n.jsx("div", {
                  style: { paddingLeft: Math.round(8 * spec.scale) + "px", minWidth: 0 },
                  children: renderUbitHeaderBillDetailsTable(inv, vr, n, pal.primary, { spec, borderColor: pal.borderStrong, hideEWayBill, hideEInvoice, hideVehicleNo, hideMarketingPerson, isDesignerPreview, isDebitNote, isPurchaseDoc })
                })
              ]
            }),

            // Party Details
            n.jsxs("div", {
              style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: warmBorder, paddingBottom: Math.round(6 * spec.scale) + "px", marginBottom: Math.round(6 * spec.scale) + "px", textAlign: "left", gap: "8px" },
              children: [
                n.jsxs("div", {
                  style: { flex: "1 1 0%", minWidth: 0 },
                  children: [
                    n.jsx("div", { style: { fontWeight: "800", fontSize: spec.microFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em", color: pal.accentDark, marginBottom: "2px" }, children: isSaleOrderDoc ? "ORDER TO:" : "BILLED TO:" }),
                    n.jsx("div", { style: { fontWeight: "800", fontSize: Math.round(12 * spec.scale) + "px" }, children: partyName }),
                    partyGstin && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px" }, children: ["GSTIN: ", n.jsx("strong", { children: partyGstin })] }),
                    partyAddress && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px" }, children: ["Address: ", partyAddress] }),
                    partyPhone && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px" }, children: ["Phone: ", partyPhone] })
                  ]
                }),
                shippingAddress && n.jsxs("div", {
                  style: { flex: "1 1 0%", minWidth: 0, borderLeft: "1px dashed " + pal.borderSoft, paddingLeft: "8px" },
                  children: [
                    n.jsx("div", { style: { fontWeight: "800", fontSize: spec.microFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em", color: pal.accentDark, marginBottom: "2px" }, children: "SHIPPED TO:" }),
                    n.jsx("div", { style: { fontSize: spec.smallFontPx + "px" }, children: shippingAddress })
                  ]
                }),
                !hideBalanceDue && n.jsxs("div", {
                  style: { textAlign: "right", flexShrink: 0, minWidth: Math.round(105 * spec.scale) + "px", background: pal.tintMedium, padding: Math.round(6 * spec.scale) + "px " + Math.round(8 * spec.scale) + "px", borderRadius: "4px", border: warmBorder },
                  children: [
                    n.jsx("div", { style: { fontWeight: "800", fontSize: spec.microFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em", color: pal.accentDark }, children: isCreditNoteDoc ? "CREDIT AMOUNT:" : isDebitNote ? "DEBIT AMOUNT:" : "BALANCE DUE:" }),
                    n.jsx("div", { style: { fontWeight: "900", fontSize: Math.round(13 * spec.scale) + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.accentDark, marginTop: "2px", whiteSpace: "nowrap" }, children: ubitMoney(balanceDueVal) })
                  ]
                })
              ]
            }),

            // Items Table
            n.jsxs("table", {
              className: "w-full border-collapse text-left",
              style: { width: "100%", borderCollapse: "collapse", border: warmBorder, textAlign: "left", marginBottom: "6px", fontSize: spec.tableFontPx + "px" },
              children: [
                n.jsx("thead", {
                  children: n.jsxs("tr", {
                    "data-inv-solid-accent": "1",
                    style: { background: pal.primary, color: pal.onPrimary, borderBottom: warmBorder, fontWeight: "700", fontSize: spec.tableFontPx + "px", textTransform: "uppercase", letterSpacing: "0.03em" },
                    children: [
                      n.jsx("th", { style: thNumStyle(28, "center", warmBorder), children: "Sr." }),
                      n.jsx("th", { style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "left" }, children: isA6Portrait ? "Item" : "Item Description" }),
                      hasHsnData && n.jsx("th", { style: thNumStyle(62, "center", warmBorder), children: isA6Portrait ? "HSN" : "HSN/SAC" }),
                      hasBatchData && n.jsx("th", { style: thNumStyle(62, "center", warmBorder), children: isA6Portrait ? "Batch" : "Batch No" }),
                      hasMrpData && n.jsx("th", { style: thNumStyle(58, "right", warmBorder), children: "MRP" }),
                      showQtyCol && n.jsx("th", { style: thNumStyle(44, "right", warmBorder), children: "Qty" }),
                      showPriceCol && n.jsx("th", { style: thNumStyle(65, "right", warmBorder), children: "Rate" }),
                      showGstCol && n.jsx("th", { style: thNumStyle(52, "right", warmBorder), children: isA6Portrait ? "GST" : "GST %" }),
                      n.jsx("th", { style: thNumStyle(80, "right", "none"), children: isA6Portrait ? "Amt" : "Amount (₹)" })
                    ]
                  })
                }),
                n.jsx("tbody", {
                  children: items.map((it, idx) => {
                    const q = Number(it.qty || it.quantity || 1);
                    const p = Number(it.price || it.rate || 0);
                    const r = getUbitItemGstRate(it);
                    const tot = Number(it.total || it.amount || (q * p * (1 + r / 100)));
                    return n.jsxs("tr", {
                      style: { borderBottom: warmBorder },
                      children: [
                        n.jsx("td", { style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "center" }, children: idx + 1 }),
                        n.jsx("td", { style: { borderRight: warmBorder, padding: spec.cellPad, fontWeight: "600" }, children: it.name || it.itemName }),
                        hasHsnData && n.jsx("td", { style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "center", whiteSpace: "nowrap" }, children: getUbitItemHsn(it) || "-" }),
                        hasBatchData && n.jsx("td", { style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "center" }, children: it.batchNo || it.batch || "-" }),
                        hasMrpData && n.jsx("td", { style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(it.mrp) }),
                        showQtyCol && n.jsx("td", { style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: q }),
                        showPriceCol && n.jsx("td", { style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(p) }),
                        showGstCol && n.jsx("td", { style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: r + "%" }),
                        n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", fontWeight: "700", whiteSpace: "nowrap" }, children: formatUbitInr(tot) })
                      ]
                    }, idx);
                  })
                }),
                n.jsx("tfoot", {
                  children: n.jsxs("tr", {
                    style: { background: pal.tintMedium, borderTop: warmBorder, fontWeight: "800", color: pal.ink },
                    children: [
                      n.jsx("td", { colSpan: leadingCols2, style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "right" }, children: "Total:" }),
                      showQtyCol && n.jsx("td", { style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: totalQty }),
                      (showPriceCol || showGstCol) && n.jsx("td", { colSpan: (showPriceCol ? 1 : 0) + (showGstCol ? 1 : 0), style: { borderRight: warmBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: "Tax: " + ubitMoney(taxTotal) }),
                      n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal) })
                    ]
                  })
                })
              ]
            }),

            // Amount in words + Tax summary bar
            n.jsxs("div", {
              style: { borderBottom: warmBorder, paddingBottom: "4px", marginBottom: "6px", textAlign: "left", fontSize: spec.smallFontPx + "px" },
              children: [
                n.jsxs("div", { children: ["Amount in Words: ", n.jsx("strong", { children: totalInWords })] }),
                taxSummaryParts && n.jsx("div", { style: { fontSize: spec.microFontPx + "px", opacity: 0.85, marginTop: "2px" }, children: taxSummaryParts })
              ]
            }),

            // Standardized Footer: Scan To Pay | Bank Details | For Company Sign; Terms on Bottom
            renderUbitStandardFooter({
              borderLine: warmBorder,
              cellBg: pal.tintSoft,
              outerStyle: { border: warmBorder },
              pad: Math.round(6 * spec.scale) + "px",
              isPurchaseDoc,
              showPaymentMode: true,
              signatoryLabel: "Authorised Signatory"
            })
          ]
        }),
        renderAckSlip(pal.primary)
      ]
    });
  }

  // =========================================================================
  // DESIGN 3: MODERN ACCENT WITH HSN BREAKDOWN & 4-PILL SUMMARY STRIP
  // =========================================================================
  if (tpl === "gst_template_3") {
    const greyBorder = "1px solid #cbd5e1";
    const leadingCols3 = 2 + (hasHsnData ? 1 : 0) + (hasBatchData ? 1 : 0) + (hasMrpData ? 1 : 0);

    return n.jsxs("div", {
      className: "printable-area text-slate-800 printable-invoice-wrapper ubit-inv-sheet w-full leading-normal",
      style: wrapperStyle,
      children: [
        invTextStyleNode,
        renderUbitDocTopBar(docTitle, copyLabel, n, { spec, color: pal.accentDark }),
        n.jsxs("div", {
          className: "ubit-invoice-outer-box ubit-doc-outer-box " + spec.paperClass + " bg-white overflow-hidden w-full",
          style: { border: "1.5px solid " + pal.borderStrong, color: pal.ink, boxSizing: "border-box", fontSize: spec.baseFontPx + "px" },
          children: [
            // Top Section (Strictly 2 or 3 children matching grid)
            n.jsxs("div", {
              style: { display: "grid", gridTemplateColumns: headerGridCols, borderBottom: greyBorder, alignItems: "stretch" },
              children: [
                n.jsxs("div", {
                  style: { padding: spec.boxPadPx + "px", textAlign: "left", borderRight: greyBorder, minWidth: 0 },
                  children: [
                    compLogoUrl && n.jsx("img", { src: compLogoUrl, alt: "Logo", style: { maxHeight: logoMaxH, maxWidth: "120px", objectFit: "contain", marginBottom: "4px" } }),
                    n.jsx("div", { style: { fontWeight: "800", fontSize: spec.companyNamePx + "px", color: pal.accentDark, textTransform: "uppercase" }, children: companyName }),
                    n.jsx("div", { style: { fontSize: spec.smallFontPx + "px", color: pal.mutedInk }, children: companyAddress }),
                    n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px" }, children: ["Phone: ", companyPhone] }),
                    n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", fontWeight: "700" }, children: ["GSTIN: ", companyGstin] }),
                    n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px" }, children: ["PAN Number: ", companyPan] })
                  ]
                }),
                hasEinvoiceQrBox && n.jsx("div", {
                  style: { borderRight: greyBorder, padding: "4px 6px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
                  children: renderUbitEInvoiceQR(einvoiceVal, n, spec, comp)
                }),
                n.jsxs("div", {
                  style: { padding: 0, textAlign: "left", minWidth: 0 },
                  children: [
                    n.jsx("div", {
                      style: { borderBottom: greyBorder, padding: Math.round(4 * spec.scale) + "px " + Math.round(8 * spec.scale) + "px", background: pal.tintSoft, fontWeight: "900", fontSize: Math.round(11 * spec.scale) + "px", color: pal.accentDark, textTransform: "uppercase", letterSpacing: "0.04em" },
                      children: "INVOICE DETAILS"
                    }),
                    renderUbitHeaderBillDetailsTable(inv, vr, n, pal.primary, { spec, borderColor: "#cbd5e1", noOuterBorder: true, hideEWayBill, hideEInvoice, hideVehicleNo, hideMarketingPerson, isDesignerPreview, isDebitNote, isPurchaseDoc })
                  ]
                })
              ]
            }),

            // Party Details
            n.jsxs("div", {
              style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: greyBorder, padding: spec.boxPadPx + "px", textAlign: "left", gap: "8px" },
              children: [
                n.jsxs("div", {
                  style: { flex: "1 1 0%", minWidth: 0, fontSize: spec.smallFontPx + "px" },
                  children: [
                    n.jsx("div", { style: { fontWeight: "800", color: pal.mutedInk, textTransform: "uppercase", fontSize: spec.microFontPx + "px", letterSpacing: "0.05em" }, children: isSaleOrderDoc ? "ORDER TO:" : "BILLED TO:" }),
                    n.jsx("div", { style: { fontWeight: "800", fontSize: Math.round(12 * spec.scale) + "px" }, children: partyName }),
                    partyAddress && n.jsx("div", { style: { color: pal.mutedInk }, children: partyAddress }),
                    partyPhone && n.jsxs("div", { children: ["Phone: ", partyPhone] }),
                    n.jsxs("div", { children: ["GSTIN: ", n.jsx("strong", { children: partyGstin })] }),
                    n.jsxs("div", { children: ["Place of Supply: ", partyPlaceOfSupply] })
                  ]
                }),
                shippingAddress && n.jsxs("div", {
                  style: { flex: "1 1 0%", minWidth: 0, borderLeft: "1px dashed " + pal.borderSoft, paddingLeft: "8px", fontSize: spec.smallFontPx + "px" },
                  children: [
                    n.jsx("div", { style: { fontWeight: "800", color: pal.mutedInk, textTransform: "uppercase", fontSize: spec.microFontPx + "px", letterSpacing: "0.05em" }, children: "SHIPPED TO:" }),
                    n.jsx("div", { style: { color: pal.mutedInk }, children: shippingAddress })
                  ]
                }),
                !hideBalanceDue && n.jsxs("div", {
                  style: { textAlign: "right", flexShrink: 0, minWidth: Math.round(105 * spec.scale) + "px", background: pal.tintSoft, padding: Math.round(6 * spec.scale) + "px " + Math.round(8 * spec.scale) + "px", borderRadius: "4px", border: "1px solid " + pal.borderSoft },
                  children: [
                    n.jsx("div", { style: { fontWeight: "800", fontSize: spec.microFontPx + "px", color: pal.accentDark, textTransform: "uppercase", letterSpacing: "0.05em" }, children: isCreditNoteDoc ? "CREDIT AMOUNT:" : isDebitNote ? "DEBIT AMOUNT:" : "BALANCE DUE:" }),
                    n.jsx("div", { style: { fontWeight: "900", fontSize: Math.round(13.5 * spec.scale) + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.accentDark, marginTop: "2px", whiteSpace: "nowrap" }, children: ubitMoney(balanceDueVal) })
                  ]
                })
              ]
            }),

            // 4-Pill Summary Strip
            n.jsxs("div", {
              style: { display: "grid", gridTemplateColumns: hideBalanceDue ? "1fr 1fr 1fr" : "1fr 1fr 1fr 1fr", borderBottom: greyBorder, background: "#f8fafc", textAlign: "center", fontWeight: "700", fontSize: spec.smallFontPx + "px" },
              children: [
                n.jsxs("div", { style: { padding: spec.cellPad, borderRight: greyBorder }, children: [n.jsx("span", { style: { color: "#64748b", fontWeight: "600", display: "block", fontSize: spec.microFontPx + "px" }, children: "Total Amount" }), n.jsx("span", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.ink, whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal) })] }),
                n.jsxs("div", { style: { padding: spec.cellPad, borderRight: greyBorder }, children: [n.jsx("span", { style: { color: "#64748b", fontWeight: "600", display: "block", fontSize: spec.microFontPx + "px" }, children: isPurchaseDoc ? "Paid" : "Received" }), n.jsx("span", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: "#15803d", whiteSpace: "nowrap" }, children: ubitMoney(Math.max(0, cleanGrandTotal - balanceDueVal)) })] }),
                !hideBalanceDue && n.jsxs("div", { style: { padding: spec.cellPad, borderRight: greyBorder }, children: [n.jsx("span", { style: { color: "#64748b", fontWeight: "600", display: "block", fontSize: spec.microFontPx + "px" }, children: "Balance Due" }), n.jsx("span", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.accentDark, whiteSpace: "nowrap" }, children: ubitMoney(balanceDueVal) })] }),
                n.jsxs("div", { style: { padding: spec.cellPad }, children: [n.jsx("span", { style: { color: "#64748b", fontWeight: "600", display: "block", fontSize: spec.microFontPx + "px" }, children: "Total Qty" }), n.jsxs("span", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.ink, whiteSpace: "nowrap" }, children: [totalQty, " Items"] })] })
              ]
            }),

            // Items Table
            n.jsxs("table", {
              className: "w-full border-collapse text-left",
              style: { width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: spec.tableFontPx + "px" },
              children: [
                n.jsx("thead", {
                  children: n.jsxs("tr", {
                    "data-inv-solid-accent": "1",
                    style: { background: pal.primary, color: pal.onPrimary, fontWeight: "700", fontSize: spec.tableFontPx + "px", textTransform: "uppercase", letterSpacing: "0.03em" },
                    children: [
                      n.jsx("th", { style: thNumStyle(30, "center", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "Sr." : "S. No." }),
                      n.jsx("th", { style: { borderRight: "1px solid " + pal.hairOnPrimary, padding: spec.cellPad, textAlign: "left" }, children: "Item" }),
                      hasHsnData && n.jsx("th", { style: thNumStyle(62, "center", "1px solid " + pal.hairOnPrimary), children: "HSN" }),
                      hasBatchData && n.jsx("th", { style: thNumStyle(62, "center", "1px solid " + pal.hairOnPrimary), children: "Batch" }),
                      hasMrpData && n.jsx("th", { style: thNumStyle(58, "right", "1px solid " + pal.hairOnPrimary), children: "MRP" }),
                      showQtyCol && n.jsx("th", { style: thNumStyle(52, "right", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "Qty" : "Quantity" }),
                      showPriceCol && n.jsx("th", { style: thNumStyle(68, "right", "1px solid " + pal.hairOnPrimary), children: "Rate" }),
                      showGstCol && n.jsx("th", { style: thNumStyle(54, "right", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "GST" : "Tax %" }),
                      n.jsx("th", { style: thNumStyle(85, "right", "none"), children: isA6Portrait ? "Total" : "Total Amount" })
                    ]
                  })
                }),
                n.jsx("tbody", {
                  children: items.map((it, idx) => {
                    const q = Number(it.qty || it.quantity || 1);
                    const p = Number(it.price || it.rate || 0);
                    const r = getUbitItemGstRate(it);
                    const tot = Number(it.total || it.amount || (q * p * (1 + r / 100)));
                    return n.jsxs("tr", {
                      style: { borderBottom: greyBorder },
                      children: [
                        n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "center" }, children: idx + 1 }),
                        n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, fontWeight: "600" }, children: it.name || it.itemName }),
                        hasHsnData && n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "center", whiteSpace: "nowrap" }, children: getUbitItemHsn(it) || "-" }),
                        hasBatchData && n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "center" }, children: it.batchNo || it.batch || "-" }),
                        hasMrpData && n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(it.mrp) }),
                        showQtyCol && n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: q }),
                        showPriceCol && n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(p) }),
                        showGstCol && n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: r + "%" }),
                        n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", fontWeight: "700", whiteSpace: "nowrap" }, children: formatUbitInr(tot) })
                      ]
                    }, idx);
                  })
                }),
                n.jsx("tfoot", {
                  children: n.jsxs("tr", {
                    style: { background: "#f8fafc", borderTop: "1.5px solid " + pal.borderStrong, fontWeight: "800" },
                    children: [
                      n.jsx("td", { colSpan: leadingCols3, style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right" }, children: "Total:" }),
                      showQtyCol && n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: totalQty }),
                      (showPriceCol || showGstCol) && n.jsx("td", { colSpan: (showPriceCol ? 1 : 0) + (showGstCol ? 1 : 0), style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: "Tax: " + ubitMoney(taxTotal) }),
                      n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", color: pal.accentDark, fontSize: spec.baseFontPx + "px", whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal) })
                    ]
                  })
                })
              ]
            }),

            // Amount in words
            n.jsx("div", {
              style: { borderBottom: greyBorder, padding: Math.round(5 * spec.scale) + "px " + spec.boxPadPx + "px", textAlign: "left", background: "#f8fafc", fontSize: spec.smallFontPx + "px" },
              children: n.jsxs("div", { children: ["Amount In Words: ", n.jsx("strong", { children: totalInWords })] })
            }),

            // GST Breakdown
            n.jsxs("div", {
              style: { borderBottom: greyBorder, padding: Math.round(6 * spec.scale) + "px " + spec.boxPadPx + "px", textAlign: "left" },
              children: [
                n.jsx("div", { style: { fontWeight: "800", fontSize: spec.microFontPx + "px", textTransform: "uppercase", color: pal.mutedInk, marginBottom: "4px" }, children: "GST Tax Breakdown" }),
                n.jsxs("table", {
                  style: { width: "100%", borderCollapse: "collapse", border: greyBorder, fontSize: spec.microFontPx + "px" },
                  children: [
                    n.jsx("thead", {
                      children: n.jsxs("tr", {
                        style: { background: pal.tintSoft, borderBottom: greyBorder, fontWeight: "700" },
                        children: [
                          n.jsx("th", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "center" }, children: "HSN/SAC" }),
                          n.jsx("th", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right" }, children: "Taxable Value" }),
                          n.jsx("th", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right" }, children: "CGST" }),
                          n.jsx("th", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right" }, children: "SGST" }),
                          n.jsx("th", { style: { padding: spec.cellPad, textAlign: "right" }, children: "Total Tax" })
                        ]
                      })
                    }),
                    n.jsx("tbody", {
                      children: Object.keys(taxByRate).map(r => {
                        const d = taxByRate[r];
                        return n.jsxs("tr", {
                          style: { borderBottom: greyBorder },
                          children: [
                            n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "center" }, children: d.hsn || "-" }),
                            n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(d.taxable) }),
                            n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(d.cgst) }),
                            n.jsx("td", { style: { borderRight: greyBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(d.sgst) }),
                            n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(d.totalTax) })
                          ]
                        }, r);
                      })
                    })
                  ]
                })
              ]
            }),

            // Standardized Footer: Scan To Pay | Bank Details | For Company Sign; Terms on Bottom
            renderUbitStandardFooter({
              borderLine: greyBorder,
              pad: spec.boxPadPx + "px",
              isPurchaseDoc,
              showPaymentMode: true,
              signatoryLabel: "Authorised Signatory"
            })
          ]
        }),
        renderAckSlip(pal.primary)
      ]
    });
  }

  // =========================================================================
  // DESIGN 4: EXECUTIVE DOUBLE-BORDER WITH READABLE THEME BANDS
  // =========================================================================
  if (tpl === "gst_template_4") {
    const serifBorder = "1px solid " + pal.borderStrong;
    const leadingCols4 = 2 + (hasHsnData ? 1 : 0) + (hasBatchData ? 1 : 0) + (hasMrpData ? 1 : 0);

    return n.jsxs("div", {
      className: "printable-area text-slate-900 printable-invoice-wrapper ubit-inv-sheet w-full leading-normal font-sans",
      style: { ...wrapperStyle, fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif" },
      children: [
        invTextStyleNode,
        n.jsxs("div", {
          className: "ubit-invoice-outer-box ubit-doc-outer-box " + spec.paperClass + " bg-white overflow-hidden w-full",
          style: { border: "3px double " + pal.borderStrong, boxSizing: "border-box", padding: spec.boxPadPx + "px", fontSize: spec.baseFontPx + "px" },
          children: [
            // Centered Header
            n.jsxs("div", {
              style: { textAlign: "center", paddingBottom: Math.round(6 * spec.scale) + "px" },
              children: [
                compLogoUrl && n.jsx("img", { src: compLogoUrl, alt: "Logo", style: { maxHeight: logoMaxH, maxWidth: "120px", objectFit: "contain", margin: "0 auto 4px auto", display: "block" } }),
                n.jsx("div", { style: { fontWeight: "800", fontSize: spec.companyNamePx + "px", textTransform: "uppercase", color: pal.accentDark }, children: companyName }),
                n.jsx("div", { style: { fontSize: spec.smallFontPx + "px", marginTop: "2px" }, children: companyAddress }),
                n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", fontWeight: "700", marginTop: "2px" }, children: ["GSTIN : ", companyGstin, " | Contact : ", companyPhone] }),
                hasEinvoiceQrBox && n.jsx("div", { style: { marginTop: "4px" }, children: renderUbitEInvoiceQR(einvoiceVal, n, spec, comp) })
              ]
            }),

            // Symmetric Horizontal Title Banner (fixes collision on A5/A6 & Duplicate length)
            n.jsxs("div", {
              "data-inv-solid-accent": "1",
              style: {
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
                alignItems: "center",
                gap: "6px",
                background: pal.primary,
                color: pal.onPrimary,
                borderTop: serifBorder,
                borderBottom: serifBorder,
                padding: Math.round(4 * spec.scale) + "px " + Math.round(10 * spec.scale) + "px",
                margin: "4px 0",
                fontWeight: "900"
              },
              children: [
                n.jsx("div", { style: { minWidth: 0 } }),
                n.jsx("div", { className: "ubit-doc-title-text", style: { fontSize: spec.titlePx + "px", fontWeight: "900", textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "center", whiteSpace: "nowrap" }, children: docTitle }),
                n.jsx("div", { className: "ubit-print-copy-badge", style: { fontSize: spec.copyBadgePx + "px", fontWeight: "700", textTransform: "uppercase", textAlign: "right", color: pal.onPrimary, justifySelf: "end" }, children: copyLabel })
              ]
            }),

            // 2-Column Metadata Grid
            n.jsxs("div", {
              style: { display: "grid", gridTemplateColumns: "1fr 1fr", border: serifBorder, textAlign: "left", margin: "4px 0", fontSize: spec.smallFontPx + "px" },
              children: [
                n.jsxs("div", {
                  style: { borderRight: serifBorder, padding: Math.round(6 * spec.scale) + "px " + Math.round(8 * spec.scale) + "px", minWidth: 0 },
                  children: [
                    n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", borderBottom: serifBorder, paddingBottom: "3px", marginBottom: "3px" }, children: [n.jsx("span", { children: "Invoice No :" }), n.jsx("strong", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", textAlign: "right" }, children: invoiceNo })] }),
                    n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", borderBottom: serifBorder, paddingBottom: "3px", marginBottom: "3px" }, children: [n.jsx("span", { children: "Bill Date :" }), n.jsx("strong", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", textAlign: "right", whiteSpace: "nowrap" }, children: invDate })] }),
                    n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", borderBottom: serifBorder, paddingBottom: "3px", marginBottom: "3px" }, children: [n.jsx("span", { children: "Due Date :" }), n.jsx("strong", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", textAlign: "right", whiteSpace: "nowrap" }, children: dueDate })] }),
                    _hasVal(marketingStaff) ? n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", borderBottom: serifBorder, paddingBottom: "3px", marginBottom: "3px" }, children: [n.jsx("span", { children: "Marketing Person :" }), n.jsx("strong", { style: { textAlign: "right" }, children: marketingStaff })] }) : null,
                    _hasVal(ewayBillNo) ? n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", borderBottom: serifBorder, paddingBottom: "3px", marginBottom: "3px" }, children: [n.jsx("span", { children: "E-Way Bill No :" }), n.jsx("strong", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", textAlign: "right", overflowWrap: "anywhere" }, children: ewayBillNo })] }) : null,
                    _hasVal(vehicleNo) ? n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", borderBottom: serifBorder, paddingBottom: "3px", marginBottom: "3px" }, children: [n.jsx("span", { children: "Vehicle No :" }), n.jsx("strong", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", textAlign: "right", overflowWrap: "anywhere" }, children: vehicleNo })] }) : null,
                    _hasVal(einvoiceNo) ? n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", borderBottom: serifBorder, paddingBottom: "3px", marginBottom: "3px" }, children: [n.jsx("span", { style: { whiteSpace: "nowrap" }, children: "E-Invoice No :" }), n.jsx("strong", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", textAlign: "right", overflowWrap: "anywhere", wordBreak: "break-all" }, children: einvoiceNo })] }) : null,
                    n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px" }, children: [n.jsx("span", { children: "State / Place of Supply :" }), n.jsx("strong", { style: { textAlign: "right" }, children: companyState })] })
                  ]
                }),
                n.jsxs("div", {
                  style: { padding: Math.round(6 * spec.scale) + "px " + Math.round(8 * spec.scale) + "px", display: "flex", flexDirection: "column", justifyContent: "space-between", minWidth: 0 },
                  children: [
                    n.jsxs("div", {
                      children: [
                        n.jsx("div", { style: { fontWeight: "800", fontSize: spec.microFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em", color: pal.accentDark, marginBottom: "2px" }, children: isSaleOrderDoc ? "ORDER TO:" : "BILLED TO:" }),
                        n.jsx("div", { style: { fontWeight: "800", fontSize: Math.round(12 * spec.scale) + "px" }, children: partyName }),
                        partyAddress && n.jsx("div", { children: partyAddress }),
                        partyGstin && n.jsxs("div", { children: ["GSTIN: ", n.jsx("strong", { children: partyGstin })] }),
                        partyPhone && n.jsxs("div", { children: ["Ph: ", partyPhone] }),
                        shippingAddress && n.jsxs("div", { style: { marginTop: "3px", paddingTop: "2px", borderTop: "1px dashed " + pal.borderSoft }, children: ["Ship To: ", shippingAddress] })
                      ]
                    }),
                    !hideBalanceDue && n.jsxs("div", {
                      style: { display: "flex", justifyContent: "space-between", alignItems: "center", border: serifBorder, marginTop: "4px", background: pal.tintMedium, color: pal.ink, padding: "3px 6px" },
                      children: [
                        n.jsx("span", { style: { fontWeight: "800", textTransform: "uppercase", fontSize: spec.microFontPx + "px", letterSpacing: "0.05em", color: pal.accentDark }, children: isCreditNoteDoc ? "CREDIT AMOUNT:" : isDebitNote ? "DEBIT AMOUNT:" : "BALANCE DUE:" }),
                        n.jsx("strong", { style: { fontSize: Math.round(12 * spec.scale) + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.accentDark, whiteSpace: "nowrap" }, children: ubitMoney(balanceDueVal) })
                      ]
                    })
                  ]
                })
              ]
            }),

            // Items Table
            n.jsxs("table", {
              className: "w-full border-collapse text-left",
              style: { width: "100%", borderCollapse: "collapse", border: serifBorder, textAlign: "left", margin: "4px 0", fontSize: spec.tableFontPx + "px" },
              children: [
                n.jsx("thead", {
                  children: n.jsxs("tr", {
                    "data-inv-solid-accent": "1",
                    style: { background: pal.primary, color: pal.onPrimary, borderBottom: serifBorder, fontWeight: "700", fontSize: spec.tableFontPx + "px", textTransform: "uppercase", letterSpacing: "0.03em" },
                    children: [
                      n.jsx("th", { style: thNumStyle(30, "center", "1px solid " + pal.hairOnPrimary), children: "S.No" }),
                      n.jsx("th", { style: { borderRight: "1px solid " + pal.hairOnPrimary, padding: spec.cellPad, textAlign: "left" }, children: isA6Portrait ? "Item" : "Item Description" }),
                      hasHsnData && n.jsx("th", { style: thNumStyle(62, "center", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "HSN" : "HSN/SAC" }),
                      hasBatchData && n.jsx("th", { style: thNumStyle(62, "center", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "Batch" : "Batch No" }),
                      hasMrpData && n.jsx("th", { style: thNumStyle(58, "right", "1px solid " + pal.hairOnPrimary), children: "MRP" }),
                      showQtyCol && n.jsx("th", { style: thNumStyle(44, "right", "1px solid " + pal.hairOnPrimary), children: "Qty" }),
                      showPriceCol && n.jsx("th", { style: thNumStyle(65, "right", "1px solid " + pal.hairOnPrimary), children: "Rate" }),
                      showGstCol && n.jsx("th", { style: thNumStyle(52, "right", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "GST" : "GST %" }),
                      n.jsx("th", { style: thNumStyle(80, "right", "none"), children: isA6Portrait ? "Amt" : "Amount" })
                    ]
                  })
                }),
                n.jsx("tbody", {
                  children: items.map((it, idx) => {
                    const q = Number(it.qty || it.quantity || 1);
                    const p = Number(it.price || it.rate || 0);
                    const r = getUbitItemGstRate(it);
                    const tot = Number(it.total || it.amount || (q * p * (1 + r / 100)));
                    return n.jsxs("tr", {
                      style: { borderBottom: serifBorder },
                      children: [
                        n.jsx("td", { style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "center" }, children: idx + 1 }),
                        n.jsx("td", { style: { borderRight: serifBorder, padding: spec.cellPad, fontWeight: "600" }, children: it.name || it.itemName }),
                        hasHsnData && n.jsx("td", { style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "center", whiteSpace: "nowrap" }, children: getUbitItemHsn(it) || "-" }),
                        hasBatchData && n.jsx("td", { style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "center" }, children: it.batchNo || it.batch || "-" }),
                        hasMrpData && n.jsx("td", { style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(it.mrp) }),
                        showQtyCol && n.jsx("td", { style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: q }),
                        showPriceCol && n.jsx("td", { style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(p) }),
                        showGstCol && n.jsx("td", { style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: r + "%" }),
                        n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", fontWeight: "700", whiteSpace: "nowrap" }, children: formatUbitInr(tot) })
                      ]
                    }, idx);
                  })
                }),
                n.jsx("tfoot", {
                  children: n.jsxs("tr", {
                    style: { background: pal.tintMedium, borderTop: serifBorder, fontWeight: "800", color: pal.ink },
                    children: [
                      n.jsx("td", { colSpan: leadingCols4, style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "right" }, children: "Total:" }),
                      showQtyCol && n.jsx("td", { style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: totalQty }),
                      (showPriceCol || showGstCol) && n.jsx("td", { colSpan: (showPriceCol ? 1 : 0) + (showGstCol ? 1 : 0), style: { borderRight: serifBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: "Tax: " + ubitMoney(taxTotal) }),
                      n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal) })
                    ]
                  })
                })
              ]
            }),

            // Amount in Words
            n.jsx("div", {
              style: { border: serifBorder, padding: "4px 8px", textAlign: "left", margin: "4px 0", fontSize: spec.smallFontPx + "px" },
              children: n.jsxs("div", { children: ["Amount in words : ", n.jsx("strong", { children: totalInWords })] })
            }),

            // Standardized Footer: Scan To Pay | Bank Details | For Company Sign; Terms on Bottom
            renderUbitStandardFooter({
              borderLine: serifBorder,
              outerStyle: { border: serifBorder, margin: "4px 0" },
              pad: Math.round(6 * spec.scale) + "px " + Math.round(8 * spec.scale) + "px",
              isPurchaseDoc,
              showPaymentMode: true,
              certifiedNote: "Certified that the particulars given above are true\u00A0and\u00A0correct.",
              signatoryLabel: "Authorised Signatory"
            }),

            // Bottom Note
            n.jsx("div", {
              style: { textAlign: "center", padding: "3px 4px", background: pal.tintMedium, color: pal.accentDark, border: serifBorder, margin: "4px 0 0 0", fontSize: spec.microFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: "700" },
              children: "Computer Generated Invoice - No Signature Required If Digitally Transmitted"
            })
          ]
        }),
        renderAckSlip(pal.primary)
      ]
    });
  }

  // =========================================================================
  // DESIGN 5: CORPORATE BANNER, CUSTOMER META & TAXABLE/TAX COLUMNS
  // =========================================================================
  if (tpl === "gst_template_5") {
    const darkBorder = "1px solid " + pal.borderStrong;
    const leadingCols5 = 2 + (hasHsnData ? 1 : 0) + (hasBatchData ? 1 : 0) + (hasMrpData ? 1 : 0);

    return n.jsxs("div", {
      className: "printable-area text-slate-800 printable-invoice-wrapper ubit-inv-sheet w-full leading-normal",
      style: wrapperStyle,
      children: [
        invTextStyleNode,
        n.jsxs("div", {
          className: "ubit-invoice-outer-box ubit-doc-outer-box " + spec.paperClass + " bg-white overflow-hidden w-full",
          style: { border: "1.5px solid " + pal.borderStrong, color: pal.ink, boxSizing: "border-box", fontSize: spec.baseFontPx + "px" },
          children: [
            // Company Corporate Header
            n.jsxs("div", {
              style: { padding: spec.boxPadPx + "px " + spec.boxPadPx + "px 4px " + spec.boxPadPx + "px", textAlign: "left" },
              children: [
                compLogoUrl && n.jsx("img", { src: compLogoUrl, alt: "Logo", style: { maxHeight: logoMaxH, maxWidth: "110px", objectFit: "contain", marginBottom: "4px", display: "block" } }),
                n.jsx("div", { style: { fontWeight: "800", fontSize: spec.companyNamePx + "px", color: pal.accentDark, textTransform: "uppercase" }, children: companyName }),
                n.jsx("div", {
                  "data-inv-solid-accent": "1",
                  className: "ubit-doc-title-text",
                  style: { background: pal.primary, color: pal.onPrimary, padding: Math.round(3 * spec.scale) + "px 10px", margin: "4px 0", fontWeight: "800", fontSize: spec.titlePx + "px", textAlign: "center", borderRadius: "2px", textTransform: "uppercase", letterSpacing: "0.05em" },
                  children: docTitle
                }),
                n.jsxs("div", {
                  style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", paddingTop: "2px", fontSize: spec.smallFontPx + "px", color: pal.mutedInk },
                  children: [
                    n.jsxs("div", { children: [n.jsx("div", { children: companyAddress }), n.jsxs("div", { children: ["State: ", companyState] })] }),
                    n.jsxs("div", { style: { textAlign: "right" }, children: [n.jsxs("div", { children: ["Tel : ", companyPhone] }), n.jsxs("div", { children: ["Email : ", companyEmail] })] })
                  ]
                })
              ]
            }),

            // Symmetric Strip: PAN | Spacer | Copy Badge (dark banner above renders TAX INVOICE cleanly once)
            n.jsxs("div", {
              style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)", alignItems: "center", gap: "6px", borderTop: darkBorder, borderBottom: darkBorder, padding: "3px " + spec.boxPadPx + "px", background: pal.tintSoft },
              children: [
                n.jsxs("div", { style: { fontWeight: "700", fontSize: spec.smallFontPx + "px", textAlign: "left" }, children: ["PAN : ", companyPan] }),
                n.jsx("div", { style: { minWidth: 0 } }),
                n.jsx("div", { className: "ubit-print-copy-badge", style: { fontSize: spec.copyBadgePx + "px", fontWeight: "700", color: pal.mutedInk, textAlign: "right", textTransform: "uppercase", justifySelf: "end" }, children: copyLabel })
              ]
            }),

            // Top Meta Grid
            n.jsxs("div", {
              style: { display: "grid", gridTemplateColumns: headerGridCols, borderBottom: darkBorder, textAlign: "left", alignItems: "stretch" },
              children: [
                n.jsxs("div", {
                  style: { padding: spec.boxPadPx + "px", borderRight: darkBorder, fontSize: spec.smallFontPx + "px", minWidth: 0 },
                  children: [
                    n.jsx("div", { style: { fontWeight: "800", fontSize: spec.microFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em", color: pal.accentDark, marginBottom: "2px" }, children: isSaleOrderDoc ? "ORDER TO:" : "BILLED TO:" }),
                    n.jsx("div", { style: { fontWeight: "800", fontSize: Math.round(12 * spec.scale) + "px" }, children: partyName }),
                    partyAddress && n.jsxs("div", { children: ["Address : ", partyAddress] }),
                    partyPhone && n.jsxs("div", { children: ["Phone : ", partyPhone] }),
                    n.jsxs("div", { children: ["GSTIN : ", n.jsx("strong", { children: partyGstin })] }),
                    n.jsxs("div", { children: ["Place of Supply : ", partyPlaceOfSupply] }),
                    shippingAddress && n.jsxs("div", { style: { marginTop: "2px", paddingTop: "2px", borderTop: "1px dashed " + pal.borderSoft }, children: ["Ship To: ", shippingAddress] })
                  ]
                }),
                hasEinvoiceQrBox && n.jsx("div", {
                  style: { borderRight: darkBorder, padding: "4px 6px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
                  children: renderUbitEInvoiceQR(einvoiceVal, n, spec, comp)
                }),
                n.jsxs("div", {
                  style: { padding: 0, display: "flex", flexDirection: "column", justifyContent: "space-between", minWidth: 0 },
                  children: [
                    renderUbitHeaderBillDetailsTable(inv, vr, n, pal.primary, { spec, borderColor: pal.borderStrong, noOuterBorder: true, hideEWayBill, hideEInvoice, hideVehicleNo, hideMarketingPerson, isDesignerPreview, isDebitNote, isPurchaseDoc }),
                    !hideBalanceDue && n.jsxs("div", {
                      style: { display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: darkBorder, padding: "4px 8px", background: pal.tintSoft },
                      children: [
                        n.jsx("span", { style: { fontWeight: "800", textTransform: "uppercase", fontSize: spec.microFontPx + "px", letterSpacing: "0.05em", color: pal.accentDark }, children: isCreditNoteDoc ? "CREDIT AMOUNT:" : isDebitNote ? "DEBIT AMOUNT:" : "BALANCE DUE:" }),
                        n.jsx("strong", { style: { fontSize: Math.round(12 * spec.scale) + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.accentDark, whiteSpace: "nowrap" }, children: ubitMoney(balanceDueVal) })
                      ]
                    })
                  ]
                })
              ]
            }),

            // Items Table (Proportional columns that fit cleanly down to A6!)
            n.jsxs("table", {
              className: "w-full border-collapse text-left",
              style: { width: "100%", borderCollapse: "collapse", borderBottom: darkBorder, textAlign: "left", fontSize: spec.tableFontPx + "px" },
              children: [
                n.jsx("thead", {
                  children: n.jsxs("tr", {
                    style: { background: pal.tintSoft, borderBottom: darkBorder, fontWeight: "700", fontSize: spec.tableFontPx + "px", textTransform: "uppercase", letterSpacing: "0.02em", color: pal.ink },
                    children: [
                      n.jsx("th", { style: thNumStyle(28, "center", darkBorder), children: "Sr." }),
                      n.jsx("th", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "left" }, children: isA6Portrait ? "Product / Service" : "Name of Product / Service" }),
                      hasHsnData && n.jsx("th", { style: thNumStyle(54, "center", darkBorder), children: "HSN" }),
                      hasBatchData && n.jsx("th", { style: thNumStyle(54, "center", darkBorder), children: "Batch" }),
                      hasMrpData && n.jsx("th", { style: thNumStyle(50, "right", darkBorder), children: "MRP" }),
                      showQtyCol && n.jsx("th", { style: thNumStyle(44, "center", darkBorder), children: "Qty" }),
                      showPriceCol && n.jsx("th", { style: thNumStyle(54, "right", darkBorder), children: "Rate" }),
                      n.jsx("th", { style: thNumStyle(62, "right", darkBorder), children: "Taxable" }),
                      showGstCol && n.jsx("th", { style: thNumStyle(58, "right", darkBorder), children: isA6Portrait ? "GST" : "GST Tax" }),
                      n.jsx("th", { style: thNumStyle(66, "right", "none"), children: "Total" })
                    ]
                  })
                }),
                n.jsx("tbody", {
                  children: items.map((it, idx) => {
                    const q = Number(it.qty || it.quantity || 1);
                    const p = Number(it.price || it.rate || 0);
                    const r = getUbitItemGstRate(it);
                    const taxable = q * p;
                    const itTot = Number(it.total || it.amount || (taxable * (1 + r / 100)));
                    const taxAmt = getUbitItemTaxAmount(it, q, p, r, itTot);
                    const hsnVal = getUbitItemHsn(it);
                    return n.jsxs("tr", {
                      style: { borderBottom: darkBorder },
                      children: [
                        n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "center" }, children: idx + 1 }),
                        n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad, fontWeight: "600" }, children: it.name || it.itemName }),
                        hasHsnData && n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "center" }, children: hsnVal || "-" }),
                        hasBatchData && n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "center" }, children: it.batchNo || it.batch || "-" }),
                        hasMrpData && n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(it.mrp || 0) }),
                        showQtyCol && n.jsxs("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "center", whiteSpace: "nowrap" }, children: [q, " ", it.unit || it.uom || "NOS"] }),
                        showPriceCol && n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(p) }),
                        n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(taxable) }),
                        showGstCol && n.jsxs("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: [formatUbitInr(taxAmt), "\u00A0(", r, "%)"] }),
                        n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", fontWeight: "700", whiteSpace: "nowrap" }, children: formatUbitInr(itTot) })
                      ]
                    }, idx);
                  })
                }),
                n.jsx("tfoot", {
                  children: n.jsxs("tr", {
                    style: { background: pal.tintSoft, borderTop: "1.5px solid " + pal.borderStrong, fontWeight: "800" },
                    children: [
                      n.jsx("td", { colSpan: leadingCols5, style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "left" }, children: "Total" }),
                      showQtyCol && n.jsxs("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "center", whiteSpace: "nowrap" }, children: [totalQty, " NOS"] }),
                      showPriceCol && n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad } }),
                      n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(subTotal) }),
                      showGstCol && n.jsx("td", { style: { borderRight: darkBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(taxTotal) }),
                      n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(cleanGrandTotal) })
                    ]
                  })
                })
              ]
            }),

            // Summary Grid
            n.jsxs("div", {
              style: { display: "grid", gridTemplateColumns: "7fr 5fr", borderBottom: darkBorder, textAlign: "left", fontSize: spec.smallFontPx + "px" },
              children: [
                n.jsxs("div", {
                  style: { padding: spec.boxPadPx + "px", borderRight: darkBorder, display: "flex", flexDirection: "column", justifyContent: "center" },
                  children: [
                    n.jsx("div", { style: { textDecoration: "underline", fontWeight: "700" }, children: "Total in words" }),
                    n.jsx("div", { style: { fontWeight: "800", fontSize: spec.baseFontPx + "px" }, children: totalInWords })
                  ]
                }),
                n.jsxs("div", {
                  style: { padding: Math.round(4 * spec.scale) + "px " + Math.round(8 * spec.scale) + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" },
                  children: [
                    n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", padding: "1px 0" }, children: [n.jsx("span", { children: "Taxable Amount" }), n.jsx("strong", { style: { whiteSpace: "nowrap" }, children: ubitMoney(subTotal) })] }),
                    n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", padding: "1px 0" }, children: [n.jsx("span", { children: "Total Tax" }), n.jsx("strong", { style: { whiteSpace: "nowrap" }, children: ubitMoney(taxTotal) })] }),
                    n.jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px", paddingTop: "3px", marginTop: "2px", borderTop: darkBorder, fontWeight: "800", color: pal.accentDark }, children: [n.jsx("span", { children: "Total Amount After Tax" }), n.jsx("strong", { style: { whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal) })] })
                  ]
                })
              ]
            }),

            // Standardized Footer: Scan To Pay | Bank Details | For Company Sign; Terms on Bottom
            renderUbitStandardFooter({
              borderLine: darkBorder,
              outerStyle: { borderBottom: darkBorder },
              pad: spec.boxPadPx + "px",
              eoeNote: true,
              certifiedNote: "Certified that the particulars given above are true and correct.",
              signatoryLabel: "Authorised Signatory",
              isPurchaseDoc: isPurchaseDoc,
              showPaymentMode: true
            }),

            n.jsx("div", {
              style: { textAlign: "center", padding: "3px 0", background: pal.tintSoft, fontWeight: "600", fontSize: spec.smallFontPx + "px", color: pal.accentDark },
              children: "Thank you for shopping with us!"
            })
          ]
        }),
        renderAckSlip(pal.primary)
      ]
    });
  }

  // =========================================================================
  // DESIGN 6: MODERN MINIMALIST CARD WITH CALCULATION SIDEBAR
  // =========================================================================
  if (tpl === "gst_template_6") {
    const cardBorder = "1px solid " + pal.borderSoft;
    const leadingCols6 = 2 + (hasHsnData ? 1 : 0) + (hasBatchData ? 1 : 0) + (hasMrpData ? 1 : 0);

    return n.jsxs("div", {
      className: "printable-area text-slate-800 printable-invoice-wrapper ubit-inv-sheet w-full leading-normal",
      style: wrapperStyle,
      children: [
        invTextStyleNode,
        n.jsxs("div", {
          className: "ubit-invoice-outer-box ubit-doc-outer-box " + spec.paperClass + " bg-white overflow-hidden w-full",
          style: { border: "1.5px solid " + pal.borderStrong, color: pal.ink, boxSizing: "border-box", fontSize: spec.baseFontPx + "px" },
          children: [
            // Header
            n.jsxs("div", {
              style: { padding: spec.boxPadPx + "px " + spec.boxPadPx + "px 6px " + spec.boxPadPx + "px", textAlign: "left" },
              children: [
                // Symmetric Header Pill + Copy Badge (fixes A5/A6 collision & copy shifts)
                n.jsxs("div", {
                  style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)", alignItems: "center", gap: "6px", marginBottom: Math.round(8 * spec.scale) + "px" },
                  children: [
                    n.jsx("div", { style: { minWidth: 0 } }),
                    n.jsx("div", {
                      className: "ubit-doc-title-text",
                      "data-inv-solid-accent": "1",
                style: { background: pal.primary, color: pal.onPrimary, padding: Math.round(4 * spec.scale) + "px " + Math.round(12 * spec.scale) + "px", fontWeight: "900", fontSize: spec.titlePx + "px", textTransform: "uppercase", letterSpacing: "0.05em", borderRadius: "6px", whiteSpace: "nowrap" },
                      children: docTitle
                    }),
                    n.jsx("div", {
                      className: "ubit-print-copy-badge",
                      style: { fontWeight: "700", fontSize: spec.copyBadgePx + "px", color: pal.mutedInk, textTransform: "uppercase", textAlign: "right", justifySelf: "end" },
                      children: copyLabel
                    })
                  ]
                }),
                // Top Company | Optional E-Invoice QR | Bill Metadata
                n.jsxs("div", {
                  style: { display: "grid", gridTemplateColumns: headerGridCols, gap: Math.round(8 * spec.scale) + "px", alignItems: "stretch", paddingTop: "2px" },
                  children: [
                    n.jsxs("div", {
                      style: { minWidth: 0 },
                      children: [
                        compLogoUrl && n.jsx("img", { src: compLogoUrl, alt: "Logo", style: { maxHeight: logoMaxH, maxWidth: "110px", objectFit: "contain", marginBottom: "2px" } }),
                        n.jsx("div", { style: { fontWeight: "800", fontSize: spec.companyNamePx + "px", color: pal.accentDark, textTransform: "uppercase" }, children: companyName }),
                        comp.phone && n.jsxs("div", { style: { color: pal.mutedInk, fontSize: spec.smallFontPx + "px" }, children: ["Phone: ", companyPhone] }),
                        comp.email && n.jsxs("div", { style: { color: pal.mutedInk, fontSize: spec.smallFontPx + "px" }, children: ["Email: ", companyEmail] }),
                        comp.gstin && n.jsxs("div", { style: { color: pal.mutedInk, fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", fontWeight: "700", fontSize: spec.smallFontPx + "px" }, children: ["GSTIN: ", companyGstin] })
                      ]
                    }),
                    hasEinvoiceQrBox && n.jsx("div", {
                      style: { textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
                      children: renderUbitEInvoiceQR(einvoiceVal, n, spec, comp)
                    }),
                    n.jsx("div", {
                      style: { minWidth: 0 },
                      children: renderUbitHeaderBillDetailsTable(inv, vr, n, pal.primary, { spec, borderColor: pal.borderSoft, hideEWayBill, hideEInvoice, hideVehicleNo, hideMarketingPerson, isDesignerPreview, isDebitNote, isPurchaseDoc })
                    })
                  ]
                })
              ]
            }),

            // Theme Divider
            n.jsx("div", { style: { height: "2px", background: pal.primary, margin: "4px 0" } }),

            // Party Details
            n.jsxs("div", {
              style: { padding: Math.round(6 * spec.scale) + "px " + spec.boxPadPx + "px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", textAlign: "left" },
              children: [
                n.jsxs("div", {
                  style: { flex: "1 1 0%", minWidth: 0, fontSize: spec.smallFontPx + "px" },
                  children: [
                    n.jsx("div", { style: { color: pal.accentDark, fontWeight: "800", fontSize: spec.microFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em" }, children: isSaleOrderDoc ? "ORDER TO:" : "BILLED TO:" }),
                    n.jsx("div", { style: { fontWeight: "800", fontSize: Math.round(12 * spec.scale) + "px" }, children: partyName }),
                    partyAddress && n.jsx("div", { style: { color: pal.mutedInk }, children: partyAddress }),
                    partyPhone && n.jsxs("div", { style: { color: pal.mutedInk }, children: ["Phone: ", partyPhone] }),
                    partyGstin && n.jsxs("div", { style: { color: pal.mutedInk }, children: ["GSTIN: ", partyGstin] })
                  ]
                }),
                shippingAddress && n.jsxs("div", {
                  style: { flex: "1 1 0%", minWidth: 0, borderLeft: "1px dashed " + pal.borderSoft, paddingLeft: "8px", fontSize: spec.smallFontPx + "px" },
                  children: [
                    n.jsx("div", { style: { color: pal.accentDark, fontWeight: "800", fontSize: spec.microFontPx + "px", textTransform: "uppercase", letterSpacing: "0.05em" }, children: "SHIPPED TO:" }),
                    n.jsx("div", { style: { color: pal.mutedInk }, children: shippingAddress })
                  ]
                }),
                !hideBalanceDue && n.jsxs("div", {
                  style: { textAlign: "right", flexShrink: 0, minWidth: Math.round(110 * spec.scale) + "px", background: pal.tintMedium, padding: Math.round(6 * spec.scale) + "px " + Math.round(8 * spec.scale) + "px", borderRadius: "6px", border: cardBorder },
                  children: [
                    n.jsx("div", { style: { fontWeight: "800", fontSize: spec.microFontPx + "px", color: pal.accentDark, textTransform: "uppercase", letterSpacing: "0.05em" }, children: isCreditNoteDoc ? "CREDIT AMOUNT:" : isDebitNote ? "DEBIT AMOUNT:" : "BALANCE DUE:" }),
                    n.jsx("div", { style: { fontWeight: "900", fontSize: Math.round(13.5 * spec.scale) + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.accentDark, marginTop: "2px", whiteSpace: "nowrap" }, children: ubitMoney(balanceDueVal) })
                  ]
                })
              ]
            }),

            // Items Table
            n.jsxs("table", {
              className: "w-full border-collapse text-left",
              style: { width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: spec.tableFontPx + "px" },
              children: [
                n.jsx("thead", {
                  children: n.jsxs("tr", {
                    style: { background: pal.tintSoft, borderTop: cardBorder, borderBottom: cardBorder, color: pal.ink, fontWeight: "700", fontSize: spec.tableFontPx + "px", textTransform: "uppercase", letterSpacing: "0.03em" },
                    children: [
                      n.jsx("th", { style: thNumStyle(26, "center", cardBorder), children: "#" }),
                      n.jsx("th", { style: { borderRight: cardBorder, padding: spec.cellPad, textAlign: "left" }, children: isA6Portrait ? "Item" : "Item name" }),
                      hasHsnData && n.jsx("th", { style: thNumStyle(58, "center", cardBorder), children: isA6Portrait ? "HSN" : "HSN/SAC" }),
                      hasBatchData && n.jsx("th", { style: thNumStyle(58, "center", cardBorder), children: isA6Portrait ? "Batch" : "Batch No" }),
                      hasMrpData && n.jsx("th", { style: thNumStyle(54, "right", cardBorder), children: "MRP" }),
                      showQtyCol && n.jsx("th", { style: thNumStyle(48, "center", cardBorder), children: isA6Portrait ? "Qty" : "Quantity" }),
                      n.jsx("th", { style: thNumStyle(38, "center", cardBorder), children: "Unit" }),
                      showPriceCol && n.jsx("th", { style: thNumStyle(62, "right", cardBorder), children: isA6Portrait ? "Rate" : "Price/Unit" }),
                      showGstCol && n.jsx("th", { style: thNumStyle(56, "right", cardBorder), children: "GST" }),
                      n.jsx("th", { style: thNumStyle(76, "right", "none"), children: "Amount" })
                    ]
                  })
                }),
                n.jsx("tbody", {
                  children: items.map((it, idx) => {
                    const q = Number(it.qty || it.quantity || 1);
                    const p = Number(it.price || it.rate || 0);
                    const r = getUbitItemGstRate(it);
                    const taxable = q * p;
                    const itTot = Number(it.total || it.amount || (taxable * (1 + r / 100)));
                    const taxAmt = getUbitItemTaxAmount(it, q, p, r, itTot);
                    const hsnVal = getUbitItemHsn(it);
                    return n.jsxs("tr", {
                      style: { borderBottom: cardBorder },
                      children: [
                        n.jsx("td", { style: { borderRight: cardBorder, padding: spec.cellPad, textAlign: "center" }, children: idx + 1 }),
                        n.jsx("td", { style: { borderRight: cardBorder, padding: spec.cellPad, fontWeight: "600" }, children: it.name || it.itemName }),
                        hasHsnData && n.jsx("td", { style: { borderRight: cardBorder, padding: spec.cellPad, textAlign: "center" }, children: hsnVal || "-" }),
                        hasBatchData && n.jsx("td", { style: { borderRight: cardBorder, padding: spec.cellPad, textAlign: "center" }, children: it.batchNo || it.batch || "-" }),
                        hasMrpData && n.jsx("td", { style: { borderRight: cardBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: formatUbitInr(it.mrp || 0) }),
                        showQtyCol && n.jsx("td", { style: { borderRight: cardBorder, padding: spec.cellPad, textAlign: "center", fontWeight: "700" }, children: q }),
                        n.jsx("td", { style: { borderRight: cardBorder, padding: spec.cellPad, textAlign: "center" }, children: it.unit || it.uom || "Pcs" }),
                        showPriceCol && n.jsx("td", { style: { borderRight: cardBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: ubitMoney(p) }),
                        showGstCol && n.jsxs("td", { style: { borderRight: cardBorder, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: [ubitMoney(taxAmt), "\u00A0(", r, "%)"] }),
                        n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", fontWeight: "700", whiteSpace: "nowrap" }, children: ubitMoney(itTot) })
                      ]
                    }, idx);
                  })
                }),
                n.jsx("tfoot", {
                  children: n.jsxs("tr", {
                    "data-inv-solid-accent": "1",
                    style: { background: pal.primary, color: pal.onPrimary, fontWeight: "800" },
                    children: [
                      n.jsx("td", { colSpan: leadingCols6, style: { padding: spec.cellPad }, children: "Total" }),
                      showQtyCol && n.jsx("td", { style: { padding: spec.cellPad, textAlign: "center" }, children: totalQty }),
                      n.jsx("td", { style: { padding: spec.cellPad } }),
                      showPriceCol && n.jsx("td", { style: { padding: spec.cellPad } }),
                      showGstCol && n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: ubitMoney(taxTotal) }),
                      n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal) })
                    ]
                  })
                })
              ]
            }),

            // Split Lower Section: Amount in Words / Payment Summary (Left) | Calculation Sidebar (Right)
            n.jsxs("div", {
              style: { display: "grid", gridTemplateColumns: "7fr 5fr", textAlign: "left", alignItems: "stretch", fontSize: spec.smallFontPx + "px" },
              children: [
                n.jsxs("div", {
                  style: { padding: spec.boxPadPx + "px", display: "flex", flexDirection: "column", justifyContent: "space-between", minWidth: 0 },
                  children: [
                    n.jsxs("div", {
                      children: [
                        n.jsx("div", { style: { color: pal.accentDark, fontWeight: "700", fontSize: spec.microFontPx + "px", textTransform: "uppercase" }, children: "Invoice Amount In Words" }),
                        n.jsx("div", { style: { fontWeight: "800", fontSize: spec.baseFontPx + "px", marginTop: "2px" }, children: totalInWords })
                      ]
                    }),
                    n.jsxs("div", {
                      style: { marginTop: "8px", paddingTop: "6px", borderTop: cardBorder, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: spec.smallFontPx + "px" },
                      children: [
                        n.jsx("span", { style: { color: pal.mutedInk, fontWeight: "600", textTransform: "uppercase", fontSize: spec.microFontPx + "px" }, children: "Payment Mode" }),
                        n.jsx("strong", { style: { color: pal.ink }, children: paymentMode })
                      ]
                    })
                  ]
                }),
                n.jsxs("div", {
                  style: { borderLeft: cardBorder, background: pal.tintSoft },
                  children: [
                    n.jsxs("div", { style: { padding: "5px 10px", borderBottom: cardBorder, display: "flex", justifyContent: "space-between", gap: "8px" }, children: [n.jsx("span", { children: "Sub Total" }), n.jsx("strong", { style: { whiteSpace: "nowrap" }, children: ubitMoney(subTotal) })] }),
                    n.jsxs("div", { style: { padding: "5px 10px", borderBottom: cardBorder, display: "flex", justifyContent: "space-between", gap: "8px" }, children: [n.jsx("span", { children: "Discount" }), n.jsx("strong", { style: { whiteSpace: "nowrap" }, children: ubitMoney(discountVal) })] }),
                    n.jsxs("div", { style: { padding: "5px 10px", borderBottom: cardBorder, display: "flex", justifyContent: "space-between", gap: "8px" }, children: [n.jsx("span", { children: "SGST" }), n.jsx("strong", { style: { whiteSpace: "nowrap" }, children: ubitMoney(taxTotal / 2) })] }),
                    n.jsxs("div", { style: { padding: "5px 10px", borderBottom: cardBorder, display: "flex", justifyContent: "space-between", gap: "8px" }, children: [n.jsx("span", { children: "CGST" }), n.jsx("strong", { style: { whiteSpace: "nowrap" }, children: ubitMoney(taxTotal / 2) })] }),
                    n.jsxs("div", { style: { padding: "5px 10px", borderBottom: cardBorder, display: "flex", justifyContent: "space-between", gap: "8px" }, children: [n.jsx("span", { children: "Round off" }), n.jsx("strong", { style: { whiteSpace: "nowrap" }, children: ubitMoney(roundOffVal) })] }),
                    n.jsxs("div", { "data-inv-solid-accent": "1", style: { padding: "7px 10px", background: pal.primary, color: pal.onPrimary, fontWeight: "900", fontSize: spec.baseFontPx + "px", display: "flex", justifyContent: "space-between", gap: "8px" }, children: [n.jsx("span", { children: "Total" }), n.jsx("span", { style: { whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal) })] }),
                    n.jsxs("div", { style: { padding: "5px 10px", borderBottom: hideBalanceDue ? "none" : cardBorder, display: "flex", justifyContent: "space-between", gap: "8px" }, children: [n.jsx("span", { children: isPurchaseDoc ? "Paid" : "Received" }), n.jsx("strong", { style: { whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal - balanceDueVal) })] }),
                    !hideBalanceDue && n.jsxs("div", { style: { padding: "5px 10px", display: "flex", justifyContent: "space-between", gap: "8px", color: pal.accentDark, fontWeight: "800" }, children: [n.jsx("span", { children: "Balance" }), n.jsx("span", { style: { whiteSpace: "nowrap" }, children: ubitMoney(balanceDueVal) })] })
                  ]
                })
              ]
            }),

            // Standardized Footer: Scan To Pay | Bank Details | For Company Sign; Terms on Bottom
            renderUbitStandardFooter({
              borderLine: cardBorder,
              outerStyle: { borderTop: cardBorder },
              cellBg: pal.tintMedium,
              termsBg: "#ffffff",
              pad: Math.round(6 * spec.scale) + "px " + spec.boxPadPx + "px",
              isPurchaseDoc: isPurchaseDoc,
              showPaymentMode: false,
              signatoryLabel: "Authorised Signatory"
            })
          ]
        }),
        renderAckSlip(pal.primary)
      ]
    });
  }

  // =========================================================================
  // DEFAULT: DESIGN 1 (Classic Structured GST Invoice)
  // =========================================================================
  const boxBorder1 = "1px solid " + pal.borderStrong;
  return n.jsxs("div", {
    className: "printable-area text-slate-800 bg-white printable-invoice-wrapper ubit-inv-sheet w-full leading-normal",
    style: wrapperStyle,
    children: [
      invTextStyleNode,
      renderUbitDocTopBar(docTitle, copyLabel, n, { spec, color: pal.accentDark }),
      n.jsxs("div", {
        className: "ubit-invoice-outer-box ubit-doc-outer-box " + spec.paperClass + " bg-white overflow-hidden w-full",
        style: {
          border: "1.5px solid " + pal.borderStrong,
          boxSizing: "border-box",
          background: "#ffffff",
          borderRadius: "0px",
          width: "100%",
          fontSize: spec.baseFontPx + "px",
          color: pal.ink
        },
        children: [
          // Top Header
          n.jsxs("div", {
            style: { display: "grid", gridTemplateColumns: headerGridCols, borderBottom: boxBorder1, alignItems: "stretch" },
            children: [
              n.jsxs("div", {
                style: { borderRight: boxBorder1, padding: spec.boxPadPx + "px", textAlign: "left", minWidth: 0 },
                children: [
                  compLogoUrl && n.jsx("img", { src: compLogoUrl, alt: "Logo", style: { maxHeight: logoMaxH, maxWidth: "120px", objectFit: "contain", marginBottom: "4px" } }),
                  n.jsx("div", { style: { fontWeight: "800", fontSize: spec.companyNamePx + "px", textTransform: "uppercase", color: pal.accentDark }, children: companyName }),
                  comp.address && n.jsx("div", { style: { fontSize: spec.smallFontPx + "px", color: "#334155", marginTop: "2px", lineHeight: "1.25" }, children: companyAddress }),
                  comp.phone && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", color: "#334155" }, children: ["Phone no.: ", companyPhone] }),
                  comp.email && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", color: "#334155" }, children: ["Email: ", companyEmail] }),
                  comp.gstin && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", fontWeight: "700", color: pal.ink }, children: ["GSTIN: ", companyGstin] }),
                  comp.state && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", color: "#334155" }, children: ["State: ", companyState] })
                ]
              }),
              hasEinvoiceQrBox && n.jsx("div", {
                style: { borderRight: boxBorder1, padding: "4px 6px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
                children: renderUbitEInvoiceQR(einvoiceVal, n, spec, comp)
              }),
              n.jsx("div", {
                style: { padding: 0, minWidth: 0 },
                children: renderUbitHeaderBillDetailsTable(inv, vr, n, pal.primary, { spec, borderColor: pal.borderStrong, noOuterBorder: true, hideEWayBill, hideEInvoice, hideVehicleNo, hideMarketingPerson, isDesignerPreview, isDebitNote, isPurchaseDoc })
              })
            ]
          }),

          // Party Details
          n.jsxs("div", {
            style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: boxBorder1, padding: spec.boxPadPx + "px", background: "#ffffff", gap: "8px" },
            children: [
              n.jsxs("div", {
                style: { flex: "1 1 0%", minWidth: 0, textAlign: "left" },
                children: [
                  n.jsx("div", { style: { fontSize: spec.microFontPx + "px", color: pal.accentDark, fontWeight: "800", textTransform: "uppercase" }, children: isSaleOrderDoc ? "Order To:" : "Billed to:" }),
                  n.jsx("div", { style: { fontWeight: "800", fontSize: Math.round(12 * spec.scale) + "px", color: pal.ink }, children: partyName }),
                  partyAddress && n.jsx("div", { style: { fontSize: spec.smallFontPx + "px", color: "#334155" }, children: partyAddress }),
                  partyPhone && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", color: "#334155" }, children: ["Contact: ", partyPhone] }),
                  partyGstin && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", color: "#334155", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums" }, children: ["GSTIN: ", partyGstin] }),
                  partyState && n.jsxs("div", { style: { fontSize: spec.smallFontPx + "px", color: "#334155" }, children: ["State: ", partyState] })
                ]
              }),
              shippingAddress && n.jsxs("div", {
                style: { flex: "1 1 0%", minWidth: 0, textAlign: "left", borderLeft: "1px dashed " + pal.borderSoft, paddingLeft: "8px" },
                children: [
                  n.jsx("div", { style: { fontSize: spec.microFontPx + "px", color: pal.mutedInk, fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.05em" }, children: "SHIPPED TO:" }),
                  n.jsx("div", { style: { fontSize: spec.smallFontPx + "px", color: "#334155", marginTop: "2px" }, children: shippingAddress })
                ]
              }),
              !hideBalanceDue && n.jsxs("div", {
                style: { textAlign: "right", flexShrink: 0, minWidth: Math.round(110 * spec.scale) + "px" },
                children: [
                  n.jsx("div", { style: { fontSize: spec.microFontPx + "px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.05em", color: pal.mutedInk }, children: isCreditNoteDoc ? "CREDIT AMOUNT:" : isDebitNote ? "DEBIT AMOUNT:" : "BALANCE DUE:" }),
                  n.jsx("div", { style: { fontSize: Math.round(13.5 * spec.scale) + "px", fontWeight: "900", fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", color: pal.accentDark, marginTop: "2px", whiteSpace: "nowrap" }, children: ubitMoney(balanceDueVal) })
                ]
              })
            ]
          }),

          // Items Table
          n.jsxs("table", {
            className: "w-full border-collapse text-left",
            style: { width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: spec.tableFontPx + "px" },
            children: [
              n.jsx("thead", {
                children: n.jsxs("tr", {
                  "data-inv-solid-accent": "1",
                  style: { borderBottom: boxBorder1, background: pal.primary, color: pal.onPrimary, fontWeight: "700", fontSize: spec.tableFontPx + "px", textTransform: "uppercase", letterSpacing: "0.03em" },
                  children: [
                    n.jsx("th", { style: thNumStyle(28, "center", "1px solid " + pal.hairOnPrimary), children: "#" }),
                    n.jsx("th", { style: { borderRight: "1px solid " + pal.hairOnPrimary, padding: spec.cellPad, textAlign: "left" }, children: isA6Portrait ? "Item" : "Item name" }),
                    hasHsnData && n.jsx("th", { style: thNumStyle(58, "center", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "HSN" : "HSN/SAC" }),
                    hasBatchData && n.jsx("th", { style: thNumStyle(58, "center", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "Batch" : "Batch No" }),
                    hasMrpData && n.jsx("th", { style: thNumStyle(54, "right", "1px solid " + pal.hairOnPrimary), children: "MRP" }),
                    showQtyCol && n.jsx("th", { style: thNumStyle(46, "right", "1px solid " + pal.hairOnPrimary), children: "Qty" }),
                    showPriceCol && n.jsx("th", { style: thNumStyle(68, "right", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "Rate" : "Price/Unit" }),
                    showGstCol && n.jsx("th", { style: thNumStyle(68, "right", "1px solid " + pal.hairOnPrimary), children: "GST" }),
                    showFinalCol && n.jsx("th", { style: thNumStyle(68, "right", "1px solid " + pal.hairOnPrimary), children: isA6Portrait ? "Fin" : "Final Rate" }),
                    n.jsx("th", { style: thNumStyle(82, "right", "none"), children: isA6Portrait ? "Amt" : "Amount" })
                  ]
                })
              }),
              n.jsx("tbody", {
                children: items.map((it, idx) => {
                  const qty = Number(it.qty || it.quantity || 1);
                  const price = Number(it.price || it.rate || 0);
                  const gst = getUbitItemGstRate(it);
                  const finalRate = Number(it.finalRate || it.finalPrice || (price * (1 + gst / 100)));
                  const amount = Number(it.total || it.amount || (qty * finalRate));
                  const taxAmt = getUbitItemTaxAmount(it, qty, price, gst, amount);
                  const hsnVal = getUbitItemHsn(it);
                  return n.jsxs("tr", {
                    style: { borderBottom: boxBorder1 },
                    children: [
                      n.jsx("td", { style: { borderRight: boxBorder1, padding: spec.cellPad, textAlign: "center" }, children: idx + 1 }),
                      n.jsx("td", { style: { borderRight: boxBorder1, padding: spec.cellPad, fontWeight: "600" }, children: it.name || it.itemName || "Item" }),
                      hasHsnData && n.jsx("td", { style: { borderRight: boxBorder1, padding: spec.cellPad, textAlign: "center" }, children: hsnVal || "-" }),
                      hasBatchData && n.jsx("td", { style: { borderRight: boxBorder1, padding: spec.cellPad, textAlign: "center" }, children: it.batchNo || it.batch || "-" }),
                      hasMrpData && n.jsx("td", { style: { borderRight: boxBorder1, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: ubitMoney(it.mrp || 0) }),
                      showQtyCol && n.jsx("td", { style: { borderRight: boxBorder1, padding: spec.cellPad, textAlign: "right", fontWeight: "700", whiteSpace: "nowrap" }, children: qty }),
                      showPriceCol && n.jsx("td", { style: { borderRight: boxBorder1, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: ubitMoney(price) }),
                      showGstCol && n.jsxs("td", { style: { borderRight: boxBorder1, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: [ubitMoney(taxAmt), "\u00A0(", gst, "%)"] }),
                      showFinalCol && n.jsx("td", { style: { borderRight: boxBorder1, padding: spec.cellPad, textAlign: "right", whiteSpace: "nowrap" }, children: ubitMoney(finalRate) }),
                      n.jsx("td", { style: { padding: spec.cellPad, textAlign: "right", fontWeight: "700", whiteSpace: "nowrap" }, children: ubitMoney(amount) })
                    ]
                  }, idx);
                })
              })
            ]
          }),

          // TOTAL Bar
          n.jsxs("div", {
            style: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: Math.round(4 * spec.scale) + "px " + spec.boxPadPx + "px", borderBottom: boxBorder1, fontWeight: "800", background: pal.tintSoft, fontSize: spec.baseFontPx + "px", color: pal.accentDark },
            children: [
              n.jsx("span", { children: "TOTAL" }),
              n.jsx("span", { style: { fontFamily: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif", fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }, children: ubitMoney(cleanGrandTotal) })
            ]
          }),

          // Amount in Words
          n.jsxs("div", {
            style: { padding: spec.boxPadPx + "px", borderBottom: boxBorder1, textAlign: "left" },
            children: [
              n.jsx("div", { style: { fontSize: spec.microFontPx + "px", color: pal.mutedInk, textTransform: "uppercase", fontWeight: "600" }, children: isCreditNoteDoc ? "Credit Note Amount in Words" : isDebitNote ? "Debit Note Amount in Words" : isPurchaseDoc ? "Bill Amount in Words" : isSaleOrder ? "Order Amount in Words" : isDeliveryChallan ? "Challan Amount in Words" : "Invoice Amount in Words" }),
              n.jsx("div", { style: { fontSize: spec.baseFontPx + "px", fontWeight: "700", color: pal.ink }, children: totalInWords })
            ]
          }),

          // Standardized Footer: Scan To Pay | Bank Details | For Company Sign; Terms on Bottom
          renderUbitStandardFooter({
            borderLine: boxBorder1,
            pad: spec.boxPadPx + "px",
            isPurchaseDoc: isPurchaseDoc,
            showPaymentMode: true,
            signatoryLabel: "Authorised Signatory"
          })
        ]
      }),
      renderAckSlip(pal.primary)
    ]
  });
}

if (typeof window !== "undefined") {
  window.__ubitRenderInvoiceDesign = renderUbitUnifiedDesign;
  window.__ubitRenderUnifiedDesign = renderUbitUnifiedDesign;
  window.__ubitRenderInvoiceDocument = renderUbitUnifiedDesign;
  window.renderUbitUnifiedDesign = renderUbitUnifiedDesign;
  window.__ubitRenderThermalDesign = renderUbitThermalDesign;
  window.__ubitGetPaperSpec = getUbitPaperSpec;
  window.__ubitGetFixedInvoiceDesign = getFixedInvoiceDesign;
  window.__ubitResolveInvoicePalette = resolveUbitThemePalette;
  window.__ubitRenderTopActionBar = renderUbitTopActionBar;
  window.__ubitRenderDocTopBar = renderUbitDocTopBar;
  window.__ubitRenderHeaderBillDetailsTable = renderUbitHeaderBillDetailsTable;
  window.__ubitRenderEInvoiceQR = renderUbitEInvoiceQR;
  window.__ubitRenderTerms = renderUbitTerms;
  window.__ubitRenderAckSlip = renderUbitAckSlip;

  const _uEsc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const _uNum = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const _uFmt = (v) => "₹ " + _uNum(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const _uDate = (d) => {
    if (!d) return "-";
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    return dd + "/" + mm + "/" + dt.getFullYear();
  };
  const _uWords = (num) => {
    const n = Math.round(Math.abs(_uNum(num)));
    if (n === 0) return "Zero Rupees Only";
    const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    const two = (x) => x < 20 ? a[x] : (b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : ""));
    const three = (x) => {
      const h = Math.floor(x / 100), r = x % 100;
      return (h ? a[h] + " Hundred" + (r ? " " : "") : "") + (r ? two(r) : "");
    };
    let rem = n;
    const parts = [];
    const cr = Math.floor(rem / 10000000); rem %= 10000000;
    const lk = Math.floor(rem / 100000); rem %= 100000;
    const th = Math.floor(rem / 1000); rem %= 1000;
    if (cr) parts.push(two(cr) + " Crore");
    if (lk) parts.push(two(lk) + " Lakh");
    if (th) parts.push(two(th) + " Thousand");
    if (rem) parts.push(three(rem));
    return parts.join(" ") + " Rupees Only";
  };

  function buildUbitManufactureReceiptHtml(entry, company) {
    const e = entry || {};
    const c = company || {};
    const meta = c.meta || c || {};
    const logo = meta.logoUrl || c.logo || "./assets/ubit-logo.png";
    const compName = meta.name || c.name || "Company Name";
    const compAddr = meta.address || c.address || "";
    const compGstin = meta.gstin || c.gstin || "";
    const compPhone = meta.phone || c.phone || "";
    const compEmail = meta.email || c.email || "";

    const itemsCatalog = Array.isArray(c.items) ? c.items : [];
    const bulkQty = _uNum(e.bulkQty || e.consumedQty || 0);
    const retailQty = _uNum(e.retailQty || e.qty || e.quantity || 0);
    const retailUnit = e.retailUnit || e.unit || "PCS";
    const bulkUnit = e.bulkUnit || "Units";

    const rawLines = Array.isArray(e.rawMaterials) && e.rawMaterials.length > 0
      ? e.rawMaterials.map(rm => {
          const cat = itemsCatalog.find(it => it && (it.id === rm.itemId || it.name === rm.name));
          const q = _uNum(rm.qty || rm.quantity || 0);
          const rate = _uNum(rm.rate || rm.price || (cat && (cat.purchasePrice || cat.salePrice)) || 0);
          const amt = _uNum(rm.amount || rm.total || q * rate);
          return { name: rm.name || rm.itemName || (cat && cat.name) || "Raw Material", code: rm.code || (cat && cat.code) || "-", qty: q, unit: rm.unit || (cat && cat.unit) || "PCS", rate, amt };
        })
      : (e.bulkItemName || bulkQty > 0 ? (() => {
          const cat = itemsCatalog.find(it => it && (it.id === e.bulkItemId || it.name === e.bulkItemName));
          const rate = bulkQty > 0 ? _uNum(e.rawMaterialCost || 0) / bulkQty : _uNum((cat && cat.purchasePrice) || 0);
          const amt = _uNum(e.rawMaterialCost || bulkQty * rate);
          return [{ name: e.bulkItemName || (cat && cat.name) || "Stock Consumed", code: e.bulkItemCode || (cat && cat.code) || "-", qty: bulkQty, unit: bulkUnit, rate, amt }];
        })() : []);

    const totalStockUsedQty = rawLines.reduce((s, r) => s + r.qty, 0);
    const totalStockUsedAmt = rawLines.reduce((s, r) => s + r.amt, 0);

    const expLines = [
      { label: "Operation / Machine Cost", amt: _uNum(e.operationCost) },
      { label: "Wastage / Scrap Cost", amt: _uNum(e.wastageCost) },
      { label: "Labour / Wages Cost", amt: _uNum(e.labourCost) },
      { label: "Packing Material Cost", amt: _uNum(e.packingCost) }
    ];
    if (Array.isArray(e.expenses)) {
      e.expenses.forEach(x => {
        if (x && _uNum(x.amount || x.cost) > 0) {
          expLines.push({ label: x.name || x.label || "Other Expense", amt: _uNum(x.amount || x.cost) });
        }
      });
    }
    const visibleExp = expLines.filter(x => x.amt > 0);
    const totalExp = _uNum(e.totalExpenses || visibleExp.reduce((s, x) => s + x.amt, 0));
    const overallTotal = _uNum(e.totalCost || (totalStockUsedAmt + totalExp));
    const perPc = _uNum(e.avgCostPerPcs || (retailQty > 0 ? overallTotal / retailQty : 0));

    return `
      <div style="width:100%;max-width:794px;margin:0 auto;background:#ffffff;color:#0f172a;font-family:'Barlow','Inter',Arial,sans-serif;border:1.5px solid #10263c;box-sizing:border-box;padding:18px;font-size:12px;line-height:1.4;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #10263c;padding-bottom:10px;margin-bottom:12px;">
          <div style="font-size:18px;font-weight:900;letter-spacing:0.04em;color:#10263c;">MANUFACTURE RECEIPT</div>
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#475569;letter-spacing:0.06em;">Production / Conversion Voucher</div>
        </div>

        <div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid #cbd5e1;">
          <div style="display:flex;gap:10px;align-items:flex-start;min-width:0;flex:1;">
            <img src="${_uEsc(logo)}" alt="Logo" style="width:52px;height:52px;object-fit:contain;border:1px solid #e2e8f0;border-radius:6px;flex-shrink:0;" onerror="this.style.display='none'" />
            <div>
              <div style="font-size:15px;font-weight:800;color:#10263c;text-transform:uppercase;">${_uEsc(compName)}</div>
              ${compAddr ? `<div style="font-size:11px;color:#475569;max-width:340px;">${_uEsc(compAddr)}</div>` : ""}
              <div style="font-size:11px;color:#334155;margin-top:2px;">
                ${compGstin ? `<b>GSTIN:</b> ${_uEsc(compGstin)}` : ""}
                ${compPhone ? `${compGstin ? " | " : ""}<b>Ph:</b> ${_uEsc(compPhone)}` : ""}
                ${compEmail ? ` | <b>Email:</b> ${_uEsc(compEmail)}` : ""}
              </div>
            </div>
          </div>
          <table style="border-collapse:collapse;font-size:11px;min-width:230px;flex-shrink:0;">
            <tr><td style="border:1px solid #cbd5e1;padding:4px 8px;color:#64748b;font-weight:700;">RECEIPT NO</td><td style="border:1px solid #cbd5e1;padding:4px 8px;font-family:monospace;font-weight:800;color:#10263c;">${_uEsc(e.entryNo || e.id || "-")}</td></tr>
            <tr><td style="border:1px solid #cbd5e1;padding:4px 8px;color:#64748b;font-weight:700;">DATE</td><td style="border:1px solid #cbd5e1;padding:4px 8px;font-family:monospace;">${_uEsc(_uDate(e.date))}</td></tr>
            <tr><td style="border:1px solid #cbd5e1;padding:4px 8px;color:#64748b;font-weight:700;">GODOWN / UNIT</td><td style="border:1px solid #cbd5e1;padding:4px 8px;font-weight:700;">${_uEsc(e.godown || "Main Godown")}</td></tr>
            <tr><td style="border:1px solid #cbd5e1;padding:4px 8px;color:#64748b;font-weight:700;">BATCH NO</td><td style="border:1px solid #cbd5e1;padding:4px 8px;font-family:monospace;">${_uEsc(e.batchNo || "-")}</td></tr>
          </table>
        </div>

        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">Finished Product Produced</div>
            <div style="font-size:14px;font-weight:800;color:#10263c;margin-top:2px;">${_uEsc(e.retailItemName || e.productName || e.itemName || "-")}</div>
            ${e.retailItemCode ? `<div style="font-size:11px;color:#475569;font-family:monospace;">Code: ${_uEsc(e.retailItemCode)}</div>` : ""}
          </div>
          <div style="text-align:right;">
            <div style="font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">Overall Volume Produced</div>
            <div style="font-size:16px;font-weight:900;color:#10263c;font-family:monospace;margin-top:2px;">${retailQty} ${_uEsc(retailUnit)}</div>
          </div>
        </div>

        <div style="font-size:11px;font-weight:800;color:#10263c;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:4px;">1. Stock / Raw Materials Used</div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:11px;">
          <thead>
            <tr style="background:#10263c;color:#ffffff;">
              <th style="border:1px solid #10263c;padding:6px 8px;text-align:center;width:32px;">#</th>
              <th style="border:1px solid #10263c;padding:6px 8px;text-align:left;">Item / Raw Material</th>
              <th style="border:1px solid #10263c;padding:6px 8px;text-align:left;width:90px;">Code</th>
              <th style="border:1px solid #10263c;padding:6px 8px;text-align:right;width:90px;">Qty Used</th>
              <th style="border:1px solid #10263c;padding:6px 8px;text-align:right;width:95px;">Rate / Unit</th>
              <th style="border:1px solid #10263c;padding:6px 8px;text-align:right;width:110px;">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${rawLines.length ? rawLines.map((r, i) => `
              <tr>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;">${i + 1}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:600;">${_uEsc(r.name)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-family:monospace;color:#475569;">${_uEsc(r.code)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:monospace;">${r.qty} ${_uEsc(r.unit)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:monospace;">${_uFmt(r.rate)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:monospace;font-weight:700;">${_uFmt(r.amt)}</td>
              </tr>
            `).join("") : `<tr><td colspan="6" style="border:1px solid #cbd5e1;padding:8px;text-align:center;color:#64748b;">No raw material rows recorded.</td></tr>`}
            <tr style="background:#f1f5f9;font-weight:800;">
              <td colspan="3" style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">Total Stock Used</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:monospace;">${totalStockUsedQty}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;color:#64748b;">—</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:monospace;">${_uFmt(totalStockUsedAmt)}</td>
            </tr>
          </tbody>
        </table>

        <div style="font-size:11px;font-weight:800;color:#10263c;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:4px;">2. Manufacturing &amp; Packing Expenses</div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:11px;">
          <thead>
            <tr style="background:#10263c;color:#ffffff;">
              <th style="border:1px solid #10263c;padding:6px 8px;text-align:center;width:32px;">#</th>
              <th style="border:1px solid #10263c;padding:6px 8px;text-align:left;">Expense Head</th>
              <th style="border:1px solid #10263c;padding:6px 8px;text-align:right;width:130px;">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${(visibleExp.length ? visibleExp : expLines).map((x, i) => `
              <tr>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;">${i + 1}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:600;">${_uEsc(x.label)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:monospace;">${_uFmt(x.amt)}</td>
              </tr>
            `).join("")}
            <tr style="background:#f1f5f9;font-weight:800;">
              <td colspan="2" style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">Total Expenses</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:monospace;">${_uFmt(totalExp)}</td>
            </tr>
          </tbody>
        </table>

        <div style="display:flex;gap:12px;align-items:stretch;margin-bottom:12px;flex-wrap:wrap;">
          <div style="flex:1;min-width:240px;border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;background:#f8fafc;">
            <div style="font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;margin-bottom:4px;">Total Cost In Words</div>
            <div style="font-size:12px;font-weight:700;color:#0f172a;">${_uEsc(_uWords(overallTotal))}</div>
            ${e.notes ? `<div style="margin-top:8px;padding-top:6px;border-top:1px dashed #cbd5e1;font-size:11px;color:#475569;"><b>Notes:</b> ${_uEsc(e.notes)}</div>` : ""}
          </div>
          <div style="width:270px;border:1.5px solid #10263c;border-radius:6px;overflow:hidden;flex-shrink:0;">
            <div style="display:flex;justify-content:space-between;padding:6px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;"><span>Total Stock Used</span><b style="font-family:monospace;">${_uFmt(totalStockUsedAmt)}</b></div>
            <div style="display:flex;justify-content:space-between;padding:6px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;"><span>Total Expenses</span><b style="font-family:monospace;">${_uFmt(totalExp)}</b></div>
            <div style="display:flex;justify-content:space-between;padding:7px 10px;background:#10263c;color:#ffffff;font-size:12px;font-weight:800;"><span>Overall Total (${retailQty} ${_uEsc(retailUnit)})</span><span style="font-family:monospace;">${_uFmt(overallTotal)}</span></div>
            <div style="display:flex;justify-content:space-between;padding:7px 10px;background:#f1f5f9;font-size:12px;font-weight:900;color:#10263c;"><span>Per ${_uEsc(retailUnit)} Value</span><span style="font-family:monospace;">${_uFmt(perPc)}</span></div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:26px;padding-top:10px;border-top:1px solid #cbd5e1;">
          <div style="font-size:11px;color:#475569;border-top:1px solid #64748b;padding-top:4px;min-width:160px;text-align:center;">Prepared By</div>
          <div style="text-align:center;min-width:190px;">
            <div style="font-size:11px;font-weight:700;color:#10263c;margin-bottom:26px;">For ${_uEsc(compName)}</div>
            <div style="font-size:11px;color:#475569;border-top:1px solid #64748b;padding-top:4px;">Authorized Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  function buildUbitGodownTransferHtml(transfer, company) {
    const t = transfer || {};
    const c = company || {};
    const meta = c.meta || c || {};
    const logo = meta.logoUrl || c.logo || "./assets/ubit-logo.png";
    const compName = meta.name || c.name || "Company Name";
    const compAddr = meta.address || c.address || "";
    const compGstin = meta.gstin || c.gstin || "";
    const compPhone = meta.phone || c.phone || "";
    const compEmail = meta.email || c.email || "";

    const godowns = Array.isArray(c.godowns) ? c.godowns : [];
    const itemsCatalog = Array.isArray(c.items) ? c.items : [];
    const findGd = (nm) => godowns.find(g => g && String(g.name || "").trim().toLowerCase() === String(nm || "").trim().toLowerCase()) || null;
    const fromGd = findGd(t.fromGodown) || {};
    const toGd = findGd(t.toGodown) || {};

    const fromGstin = t.fromGstin || fromGd.gstin || compGstin || "";
    const toGstin = t.toGstin || toGd.gstin || compGstin || "";
    const isInterState = fromGstin && toGstin && fromGstin.slice(0, 2) !== toGstin.slice(0, 2);

    const rawItems = Array.isArray(t.items) && t.items.length > 0
      ? t.items
      : [{ name: t.itemName || "Item", code: t.itemCode || "", hsn: t.hsn || "", qty: t.qty || 0, unit: t.unit || "PCS", rate: t.rate || t.price || 0, gstRate: t.gstRate }];

    let totalQty = 0, taxableTotal = 0, gstTotal = 0;
    const lines = rawItems.map(it => {
      const cat = itemsCatalog.find(x => x && ((it.itemId && x.id === it.itemId) || (it.name && x.name === it.name))) || {};
      const qty = _uNum(it.qty || it.quantity || 0);
      const rate = _uNum(it.rate || it.price || cat.purchasePrice || cat.salePrice || 0);
      const gstRate = _uNum(it.gstRate !== undefined ? it.gstRate : (cat.gstRate !== undefined ? cat.gstRate : (cat.taxRate || 0)));
      const taxable = qty * rate;
      const gstAmt = (taxable * gstRate) / 100;
      const lineTotal = taxable + gstAmt;
      totalQty += qty;
      taxableTotal += taxable;
      gstTotal += gstAmt;
      return {
        name: it.name || it.itemName || cat.name || "Item",
        code: it.code || it.itemCode || cat.code || "-",
        hsn: it.hsn || it.hsnCode || cat.hsn || cat.hsnCode || "-",
        qty,
        unit: it.unit || cat.unit || "PCS",
        rate,
        taxable,
        gstRate,
        gstAmt,
        total: lineTotal
      };
    });
    const grandTotal = taxableTotal + gstTotal;
    const cgst = isInterState ? 0 : gstTotal / 2;
    const sgst = isInterState ? 0 : gstTotal / 2;
    const igst = isInterState ? gstTotal : 0;

    return `
      <div style="width:100%;max-width:794px;margin:0 auto;background:#ffffff;color:#0f172a;font-family:'Barlow','Inter',Arial,sans-serif;border:1.5px solid #10263c;box-sizing:border-box;padding:18px;font-size:12px;line-height:1.4;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #10263c;padding-bottom:10px;margin-bottom:12px;">
          <div style="font-size:18px;font-weight:900;letter-spacing:0.04em;color:#10263c;">GODOWN TRANSFER CHALLAN</div>
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#475569;letter-spacing:0.06em;">Rule 55 — Stock Transfer Bill</div>
        </div>

        <div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid #cbd5e1;">
          <div style="display:flex;gap:10px;align-items:flex-start;min-width:0;flex:1;">
            <img src="${_uEsc(logo)}" alt="Logo" style="width:52px;height:52px;object-fit:contain;border:1px solid #e2e8f0;border-radius:6px;flex-shrink:0;" onerror="this.style.display='none'" />
            <div>
              <div style="font-size:15px;font-weight:800;color:#10263c;text-transform:uppercase;">${_uEsc(compName)}</div>
              ${compAddr ? `<div style="font-size:11px;color:#475569;max-width:340px;">${_uEsc(compAddr)}</div>` : ""}
              <div style="font-size:11px;color:#334155;margin-top:2px;">
                ${compGstin ? `<b>GSTIN:</b> ${_uEsc(compGstin)}` : ""}
                ${compPhone ? `${compGstin ? " | " : ""}<b>Ph:</b> ${_uEsc(compPhone)}` : ""}
                ${compEmail ? ` | <b>Email:</b> ${_uEsc(compEmail)}` : ""}
              </div>
            </div>
          </div>
          <table style="border-collapse:collapse;font-size:11px;min-width:240px;flex-shrink:0;">
            <tr><td style="border:1px solid #cbd5e1;padding:4px 8px;color:#64748b;font-weight:700;">CHALLAN NO</td><td style="border:1px solid #cbd5e1;padding:4px 8px;font-family:monospace;font-weight:800;color:#10263c;">${_uEsc(t.challanNo || t.transferNo || t.id || "-")}</td></tr>
            <tr><td style="border:1px solid #cbd5e1;padding:4px 8px;color:#64748b;font-weight:700;">DATE</td><td style="border:1px solid #cbd5e1;padding:4px 8px;font-family:monospace;">${_uEsc(_uDate(t.date))}</td></tr>
            <tr><td style="border:1px solid #cbd5e1;padding:4px 8px;color:#64748b;font-weight:700;">VEHICLE NO</td><td style="border:1px solid #cbd5e1;padding:4px 8px;font-family:monospace;font-weight:700;">${_uEsc(t.vehicleNo || "-")}</td></tr>
            <tr><td style="border:1px solid #cbd5e1;padding:4px 8px;color:#64748b;font-weight:700;">E-WAY BILL NO</td><td style="border:1px solid #cbd5e1;padding:4px 8px;font-family:monospace;font-weight:700;">${_uEsc(t.ewayBillNo || "-")}</td></tr>
          </table>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
          <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;background:#f8fafc;">
            <div style="font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:3px;">From Godown (Dispatch Source)</div>
            <div style="font-size:13.5px;font-weight:800;color:#10263c;">${_uEsc(t.fromGodown || "-")}</div>
            ${fromGd.type ? `<div style="font-size:10.5px;color:#64748b;font-weight:600;">Type: ${_uEsc(fromGd.type)}</div>` : ""}
            ${fromGd.location ? `<div style="font-size:11px;color:#334155;margin-top:2px;">${_uEsc(fromGd.location)}</div>` : ""}
            ${fromGd.contactPerson || fromGd.phone ? `<div style="font-size:11px;color:#334155;">${_uEsc([fromGd.contactPerson, fromGd.phone].filter(Boolean).join(" • "))}</div>` : ""}
            ${fromGstin ? `<div style="font-size:11px;font-family:monospace;font-weight:700;color:#10263c;margin-top:2px;">GSTIN: ${_uEsc(fromGstin)}</div>` : ""}
          </div>
          <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;background:#f8fafc;">
            <div style="font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:3px;">To Godown (Destination)</div>
            <div style="font-size:13.5px;font-weight:800;color:#10263c;">${_uEsc(t.toGodown || "-")}</div>
            ${toGd.type ? `<div style="font-size:10.5px;color:#64748b;font-weight:600;">Type: ${_uEsc(toGd.type)}</div>` : ""}
            ${toGd.location ? `<div style="font-size:11px;color:#334155;margin-top:2px;">${_uEsc(toGd.location)}</div>` : ""}
            ${toGd.contactPerson || toGd.phone ? `<div style="font-size:11px;color:#334155;">${_uEsc([toGd.contactPerson, toGd.phone].filter(Boolean).join(" • "))}</div>` : ""}
            ${toGstin ? `<div style="font-size:11px;font-family:monospace;font-weight:700;color:#10263c;margin-top:2px;">GSTIN: ${_uEsc(toGstin)}</div>` : ""}
          </div>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:10.5px;">
          <thead>
            <tr style="background:#10263c;color:#ffffff;">
              <th style="border:1px solid #10263c;padding:6px 5px;text-align:center;width:26px;">#</th>
              <th style="border:1px solid #10263c;padding:6px 6px;text-align:left;">Item &amp; Description</th>
              <th style="border:1px solid #10263c;padding:6px 5px;text-align:center;width:68px;">HSN/SAC</th>
              <th style="border:1px solid #10263c;padding:6px 5px;text-align:right;width:62px;">Qty</th>
              <th style="border:1px solid #10263c;padding:6px 5px;text-align:right;width:74px;">Rate (₹)</th>
              <th style="border:1px solid #10263c;padding:6px 5px;text-align:right;width:82px;">Taxable (₹)</th>
              <th style="border:1px solid #10263c;padding:6px 5px;text-align:right;width:46px;">GST%</th>
              <th style="border:1px solid #10263c;padding:6px 5px;text-align:right;width:74px;">GST (₹)</th>
              <th style="border:1px solid #10263c;padding:6px 6px;text-align:right;width:88px;">Total (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${lines.map((l, i) => `
              <tr>
                <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:center;">${i + 1}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 6px;font-weight:600;">${_uEsc(l.name)}${l.code && l.code !== "-" ? `<div style="font-size:9.5px;color:#64748b;font-family:monospace;">Code: ${_uEsc(l.code)}</div>` : ""}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:center;font-family:monospace;">${_uEsc(l.hsn)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;font-family:monospace;">${l.qty} ${_uEsc(l.unit)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;font-family:monospace;">${_uNum(l.rate).toFixed(2)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;font-family:monospace;">${_uNum(l.taxable).toFixed(2)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;font-family:monospace;">${l.gstRate}%</td>
                <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;font-family:monospace;">${_uNum(l.gstAmt).toFixed(2)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 6px;text-align:right;font-family:monospace;font-weight:700;">${_uNum(l.total).toFixed(2)}</td>
              </tr>
            `).join("")}
            <tr style="background:#f1f5f9;font-weight:800;">
              <td colspan="3" style="border:1px solid #cbd5e1;padding:6px 6px;text-align:right;">TOTAL</td>
              <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;font-family:monospace;">${totalQty}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;">—</td>
              <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;font-family:monospace;">${taxableTotal.toFixed(2)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;">—</td>
              <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:right;font-family:monospace;">${gstTotal.toFixed(2)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 6px;text-align:right;font-family:monospace;">${grandTotal.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>

        <div style="display:flex;gap:12px;align-items:stretch;margin-bottom:12px;flex-wrap:wrap;">
          <div style="flex:1;min-width:240px;border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;background:#f8fafc;">
            <div style="font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;margin-bottom:4px;">Transfer Value In Words</div>
            <div style="font-size:12px;font-weight:700;color:#0f172a;">${_uEsc(_uWords(grandTotal))}</div>
            ${t.notes ? `<div style="margin-top:8px;padding-top:6px;border-top:1px dashed #cbd5e1;font-size:11px;color:#475569;"><b>Remarks:</b> ${_uEsc(t.notes)}</div>` : ""}
          </div>
          <div style="width:260px;border:1.5px solid #10263c;border-radius:6px;overflow:hidden;flex-shrink:0;">
            <div style="display:flex;justify-content:space-between;padding:5px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;"><span>Taxable Value</span><b style="font-family:monospace;">${_uFmt(taxableTotal)}</b></div>
            ${isInterState
              ? `<div style="display:flex;justify-content:space-between;padding:5px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;"><span>IGST</span><b style="font-family:monospace;">${_uFmt(igst)}</b></div>`
              : `<div style="display:flex;justify-content:space-between;padding:5px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;"><span>CGST</span><b style="font-family:monospace;">${_uFmt(cgst)}</b></div>
                 <div style="display:flex;justify-content:space-between;padding:5px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;"><span>SGST</span><b style="font-family:monospace;">${_uFmt(sgst)}</b></div>`}
            <div style="display:flex;justify-content:space-between;padding:7px 10px;background:#10263c;color:#ffffff;font-size:12px;font-weight:800;"><span>Grand Total</span><span style="font-family:monospace;">${_uFmt(grandTotal)}</span></div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:18px;margin-top:26px;padding-top:10px;border-top:1px solid #cbd5e1;text-align:center;font-size:11px;color:#475569;">
          <div style="border-top:1px solid #64748b;padding-top:4px;">Dispatched By</div>
          <div style="border-top:1px solid #64748b;padding-top:4px;">Received By (Store)</div>
          <div style="border-top:1px solid #64748b;padding-top:4px;">Authorized Signatory</div>
        </div>
      </div>
    `;
  }

  function openUbitCustomPrintModal(title, html, docNo) {
    const existing = document.getElementById("ubit-custom-doc-print-modal");
    if (existing) existing.remove();
    const wrap = document.createElement("div");
    wrap.id = "ubit-custom-doc-print-modal";
    wrap.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.72);display:flex;flex-direction:column;font-family:'Barlow','Inter',Arial,sans-serif;";
    wrap.innerHTML = `
      <div class="no-print" style="background:#10263c;color:#ffffff;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-shrink:0;">
        <div style="font-size:13px;font-weight:800;letter-spacing:0.02em;min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${_uEsc(title || "Document Preview")}${docNo ? ` <span style="opacity:0.8;font-family:monospace;font-size:11.5px;">#${_uEsc(docNo)}</span>` : ""}</div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <button type="button" id="ubit-cdp-print-btn" style="background:#ffffff;color:#10263c;border:none;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;flex-shrink:0;">Print / Save PDF</button>
          <button type="button" id="ubit-cdp-close-btn" style="background:transparent;color:#ffffff;border:1px solid rgba(255,255,255,0.35);border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;">Close ✕</button>
        </div>
      </div>
      <div id="ubit-cdp-viewport" style="flex:1;overflow:auto;background:#e2e8f0;padding:12px;display:flex;justify-content:center;align-items:flex-start;">
        <div id="ubit-cdp-sizer" style="position:relative;flex-shrink:0;">
          <div id="ubit-cdp-content" style="width:794px;transform-origin:top left;box-shadow:0 12px 32px rgba(15,23,42,0.18);background:#ffffff;">${html}</div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    const applyScale = () => {
      const vp = wrap.querySelector("#ubit-cdp-viewport");
      const sz = wrap.querySelector("#ubit-cdp-sizer");
      const ct = wrap.querySelector("#ubit-cdp-content");
      if (!vp || !sz || !ct) return;
      const availW = Math.max(280, vp.clientWidth - 24);
      const scale = Math.min(1, availW / 794);
      ct.style.transform = `scale(${scale})`;
      sz.style.width = Math.ceil(794 * scale) + "px";
      sz.style.height = Math.ceil(ct.scrollHeight * scale) + "px";
    };
    requestAnimationFrame(() => { applyScale(); setTimeout(applyScale, 120); });
    const onResize = () => { if (!document.body.contains(wrap)) { window.removeEventListener("resize", onResize); return; } applyScale(); };
    window.addEventListener("resize", onResize);
    const closeBtn = wrap.querySelector("#ubit-cdp-close-btn");
    if (closeBtn) closeBtn.onclick = () => { window.removeEventListener("resize", onResize); wrap.remove(); };
    const printBtn = wrap.querySelector("#ubit-cdp-print-btn");
    if (printBtn) printBtn.onclick = () => {
      const w = window.open("", "_blank", "width=900,height=700");
      if (!w) { window.print(); return; }
      w.document.write(`<!doctype html><html><head><title>${_uEsc(title || "Print")}</title><style>@page{margin:10mm;}body{margin:0;padding:0;background:#fff;font-family:'Barlow','Inter',Arial,sans-serif;}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}</style></head><body>${html}</body></html>`);
      w.document.close();
      setTimeout(() => { w.focus(); w.print(); }, 250);
    };
  }

  window.__ubitBuildManufactureReceiptHtml = buildUbitManufactureReceiptHtml;
  window.__ubitBuildGodownTransferHtml = buildUbitGodownTransferHtml;
  window.__ubitOpenCustomPrintModal = openUbitCustomPrintModal;
}

export {
  renderUbitUnifiedDesign,
  renderUbitUnifiedDesign as renderInvoiceDocument,
  renderUbitThermalDesign,
  renderUbitDocTopBar,
  renderUbitHeaderBillDetailsTable,
  renderUbitEInvoiceQR,
  renderUbitTerms,
  renderUbitAckSlip,
  renderUbitTopActionBar,
  getUbitPaperSpec,
  resolveUbitThemePalette
};
