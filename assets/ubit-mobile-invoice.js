/* UBIT Pro ERP — Mobile Invoice Engine Adapter
 * Renders the EXACT same invoice engine (assets/ubit-invoice-engine.js)
 * used by the Website & Desktop app, including all 6 GST designs,
 * E-Invoice QR, UPI Scan-to-Pay QR, bank details, signature, and acknowledgement.
 */
(function (window) {
  "use strict";

  const FRAGMENT = Symbol("Fragment");
  const SVG_TAGS = new Set(["svg", "path", "rect", "circle", "line", "polyline", "polygon", "g", "defs", "clipPath", "text"]);
  const VOID_TAGS = new Set(["br", "hr", "img", "input", "meta", "link", "area", "base", "col", "embed", "param", "source", "track", "wbr"]);
  const UNITLESS_CSS = new Set([
    "opacity", "zIndex", "fontWeight", "lineHeight", "flex", "flexGrow", "flexShrink",
    "order", "zoom", "gridColumn", "gridRow", "fillOpacity", "strokeOpacity", "strokeWidth"
  ]);

  const TEMPLATES = [
    { id: "gst_template_1", name: "Invoice Design 1", sub: "Classic Standard" },
    { id: "gst_template_2", name: "Invoice Design 2", sub: "Modern Top Banner" },
    { id: "gst_template_3", name: "Invoice Design 3", sub: "Executive Double Frame" },
    { id: "gst_template_4", name: "Invoice Design 4", sub: "Clean Split Header" },
    { id: "gst_template_5", name: "Invoice Design 5", sub: "Compact Retail Slip" },
    { id: "gst_template_6", name: "Invoice Design 6", sub: "Executive Boxed Grid" }
  ];

  function escHtml(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function styleObjToString(style) {
    if (!style) return "";
    if (typeof style === "string") return style;
    const parts = [];
    for (const [k, v] of Object.entries(style)) {
      if (v === undefined || v === null || v === "" || v === false) continue;
      const cssKey = k.startsWith("--") ? k : k.replace(/([A-Z])/g, "-$1").toLowerCase();
      let cssVal = v;
      if (typeof v === "number" && !UNITLESS_CSS.has(k) && v !== 0) {
        cssVal = v + "px";
      }
      parts.push(cssKey + ":" + cssVal);
    }
    return parts.join(";");
  }

  function jsx(type, props, key) {
    return { type, props: props || {}, key };
  }

  const jsxRuntime = { jsx, jsxs: jsx, Fragment: FRAGMENT };

  function attrName(k, isSvg) {
    if (k === "className") return "class";
    if (k === "htmlFor") return "for";
    if (isSvg) {
      if (k === "viewBox" || k === "preserveAspectRatio" || k === "clipPath") return k;
      if (k === "shapeRendering") return "shape-rendering";
      if (k === "strokeWidth") return "stroke-width";
      if (k === "strokeLinecap") return "stroke-linecap";
      if (k === "strokeLinejoin") return "stroke-linejoin";
      if (k === "textAnchor") return "text-anchor";
      if (k === "fillRule") return "fill-rule";
      if (k === "clipRule") return "clip-rule";
    }
    return k.toLowerCase();
  }

  function vnodeToHtml(node, inSvg) {
    if (node === null || node === undefined || node === false || node === true) return "";
    if (typeof node === "string" || typeof node === "number") return escHtml(node);
    if (Array.isArray(node)) {
      let out = "";
      for (let i = 0; i < node.length; i++) out += vnodeToHtml(node[i], inSvg);
      return out;
    }
    if (typeof node !== "object") return "";
    const { type, props } = node;
    if (type === FRAGMENT) {
      return vnodeToHtml(props ? props.children : null, inSvg);
    }
    if (typeof type === "function") {
      try {
        return vnodeToHtml(type(props || {}), inSvg);
      } catch (err) {
        return "";
      }
    }
    if (typeof type !== "string") return "";

    const isSvg = inSvg || SVG_TAGS.has(type);
    const p = props || {};
    let attrs = "";
    for (const [k, v] of Object.entries(p)) {
      if (k === "children" || k === "key" || k === "ref" || k === "dangerouslySetInnerHTML") continue;
      if (k.startsWith("on") && typeof v === "function") continue;
      if (v === undefined || v === null || v === false) continue;
      if (k === "style") {
        const s = styleObjToString(v);
        if (s) attrs += ` style="${escHtml(s)}"`;
        continue;
      }
      const name = attrName(k, isSvg);
      if (v === true) {
        attrs += ` ${name}`;
      } else {
        attrs += ` ${name}="${escHtml(v)}"`;
      }
    }

    if (VOID_TAGS.has(type)) {
      return `<${type}${attrs} />`;
    }

    let inner = "";
    if (p.dangerouslySetInnerHTML && typeof p.dangerouslySetInnerHTML.__html === "string") {
      inner = p.dangerouslySetInnerHTML.__html;
    } else if (p.children !== undefined) {
      inner = vnodeToHtml(p.children, isSvg);
    }
    return `<${type}${attrs}>${inner}</${type}>`;
  }

  function amountToWordsIndian(num) {
    const n = Math.round(Math.abs(Number(num) || 0));
    if (n === 0) return "Zero Rupees Only";
    const a = [
      "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
      "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"
    ];
    const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    function inWords(x) {
      if (x < 20) return a[x];
      if (x < 100) return b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : "");
      if (x < 1000) return a[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " + inWords(x % 100) : "");
      if (x < 100000) return inWords(Math.floor(x / 1000)) + " Thousand" + (x % 1000 ? " " + inWords(x % 1000) : "");
      if (x < 10000000) return inWords(Math.floor(x / 100000)) + " Lakh" + (x % 100000 ? " " + inWords(x % 100000) : "");
      return inWords(Math.floor(x / 10000000)) + " Crore" + (x % 10000000 ? " " + inWords(x % 10000000) : "");
    }
    const paise = Math.round((Math.abs(Number(num) || 0) - n) * 100);
    return (Number(num) < 0 ? "Minus " : "") + inWords(n) + " Rupees" + (paise > 0 ? " and " + inWords(paise) + " Paise" : "") + " Only";
  }

  if (typeof window.__ubitToWords !== "function") {
    window.__ubitToWords = amountToWordsIndian;
  }

  function formatDateDDMMYYYY(val) {
    if (!val) return "-";
    const raw = String(val).trim();
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    const dmy = raw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (dmy) return `${dmy[1]}/${dmy[2]}/${dmy[3]}`;
    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
    }
    return raw;
  }

  function getDocMeta(type) {
    const t = String(type || "Sale").toLowerCase();
    if (t.includes("purchase order")) return { title: "PURCHASE ORDER", isSaleDoc: false, isSaleOrderDoc: false, isPurchaseDoc: true };
    if (t.includes("debit note") || t.includes("purchase return")) return { title: "DEBIT NOTE (PURCHASE RETURN)", isSaleDoc: false, isSaleOrderDoc: false, isPurchaseDoc: true };
    if (t.includes("purchase")) return { title: "PURCHASE BILL", isSaleDoc: false, isSaleOrderDoc: false, isPurchaseDoc: true };
    if (t.includes("credit note") || t.includes("sale return")) return { title: "CREDIT NOTE (SALE RETURN)", isSaleDoc: true, isSaleOrderDoc: false, isPurchaseDoc: false };
    if (t.includes("delivery challan") || t.includes("challan")) return { title: "DELIVERY CHALLAN", isSaleDoc: true, isSaleOrderDoc: false, isPurchaseDoc: false, isDeliveryChallanDoc: true };
    if (t.includes("sale order")) return { title: "SALE ORDER", isSaleDoc: false, isSaleOrderDoc: true, isPurchaseDoc: false };
    if (t.includes("proforma")) return { title: "PROFORMA INVOICE", isSaleDoc: true, isSaleOrderDoc: false, isPurchaseDoc: false };
    if (t.includes("estimate") || t.includes("quotation")) return { title: "ESTIMATE / QUOTATION", isSaleDoc: true, isSaleOrderDoc: false, isPurchaseDoc: false };
    if (t.includes("payment-in") || t.includes("payment in")) return { title: "PAYMENT RECEIPT", isSaleDoc: true, isSaleOrderDoc: false, isPurchaseDoc: false };
    if (t.includes("payment-out") || t.includes("payment out")) return { title: "PAYMENT VOUCHER", isSaleDoc: false, isSaleOrderDoc: false, isPurchaseDoc: true };
    if (t.includes("expense")) return { title: "EXPENSE VOUCHER", isSaleDoc: false, isSaleOrderDoc: false, isPurchaseDoc: true };
    return { title: "TAX INVOICE", isSaleDoc: true, isSaleOrderDoc: false, isPurchaseDoc: false };
  }

  function buildInvoiceObject(txn, type, company) {
    const t = txn || {};
    const c = company || {};
    const docMeta = getDocMeta(type);
    const itemPool = Array.isArray(c.items) ? c.items : [];
    const items = Array.isArray(t.items) && t.items.length > 0 ? t.items.map(it => {
      const qty = Number(it.qty ?? it.quantity ?? 1) || 0;
      const price = Number(it.price ?? it.rate ?? it.salePrice ?? 0) || 0;
      const gstRate = Number(it.gstRate ?? it.taxRate ?? it.gst ?? 0) || 0;
      const lineTotal = Number(it.total ?? it.amount ?? (qty * price * (1 + gstRate / 100))) || 0;
      const matchedItem = itemPool.find(x => x && ((it.itemId && x.id === it.itemId) || (it.name && String(x.name || "").trim().toLowerCase() === String(it.name || "").trim().toLowerCase())));
      return Object.assign({}, it, {
        name: it.name || it.itemName || "Item",
        hsn: it.hsn || it.hsnCode || it.hsnSac || (matchedItem && (matchedItem.hsn || matchedItem.hsnCode || matchedItem.hsnSac)) || "",
        batch: it.batchNo || it.batch || "",
        qty,
        unit: it.unit || "PCS",
        price,
        gstRate,
        finalRate: Number(it.finalRate || (qty > 0 ? lineTotal / qty : price)),
        total: lineTotal
      });
    }) : [
      {
        name: (t.category || docMeta.title + " Entry") + ((t.description || t.notes || t.reason) && !String(t.category || "").includes(String(t.description || t.notes || t.reason)) ? " — " + String(t.description || t.notes || t.reason) : ""),
        hsn: "-",
        qty: 1,
        unit: "",
        price: Number(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0) || 0,
        gstRate: 0,
        total: Number(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0) || 0
      }
    ];

    const grandTotal = Number(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0) || 0;
    const paidAmount = Number(t.paidAmount ?? t.receivedAmount ?? 0) || 0;
    const balanceDue = t.balanceDue !== undefined ? Math.max(0, Number(t.balanceDue) || 0) : Math.max(0, grandTotal - paidAmount);
    const partyPool = Array.isArray(c.parties) ? c.parties : [];
    const matchedParty = partyPool.find(p => p && ((t.partyId && p.id === t.partyId) || (t.partyName && String(p.name || "").trim().toLowerCase() === String(t.partyName || "").trim().toLowerCase())));
    const docNo = t.invoiceNo || t.billNo || t.orderNo || t.quotationNo || t.challanNo || t.receiptNo || t.voucherNo || t.noteNo || t.invoiceNumber || t.number || t.id || "-";

    return Object.assign({}, t, {
      invoiceNo: docNo,
      date: t.date || t.createdAt || new Date().toISOString().slice(0, 10),
      dueDate: t.dueDate || t.validUntil || "",
      partyName: t.partyName || t.payee || (matchedParty && matchedParty.name) || t.category || "Walk-in Customer",
      partyAddress: t.partyAddress || (matchedParty && (matchedParty.billingAddress || matchedParty.address)) || "",
      partyPhone: t.partyPhone || (matchedParty && matchedParty.phone) || "",
      partyGstin: t.partyGstin || t.gstin || (matchedParty && matchedParty.gstin) || "",
      partyState: t.partyState || (matchedParty && matchedParty.state) || c.state || "Tamil Nadu",
      placeOfSupply: t.placeOfSupply || (matchedParty && matchedParty.state) || c.state || "Tamil Nadu",
      marketingStaff: t.marketingStaff || t.marketingPerson || t.salesman || "",
      ewayBillNo: t.ewayBillNo || t.ewayBillNumber || "",
      vehicleNo: t.vehicleNo || t.vehicleNumber || "",
      einvoiceNumber: t.einvoiceNumber || t.irn || t.eInvoiceNo || "",
      items,
      grandTotal,
      paidAmount,
      balanceDue,
      subTotal: Number(t.subTotal ?? t.subtotal ?? grandTotal) || 0,
      cgstTotal: Number(t.cgstTotal ?? 0) || 0,
      sgstTotal: Number(t.sgstTotal ?? 0) || 0,
      igstTotal: Number(t.igstTotal ?? 0) || 0,
      paymentMode: t.paymentMode || t.mode || "Cash",
      isPurchaseDoc: docMeta.isPurchaseDoc
    });
  }

  function renderPaymentReceiptHtml(txn, type, company) {
    const t = txn || {};
    const c = company || {};
    const compMeta = c.meta || c;
    const isPayIn = String(type || "").toLowerCase().includes("in") || !!t.receiptNo;
    const docTitle = isPayIn ? "PAYMENT-IN RECEIPT" : "PAYMENT-OUT VOUCHER";
    const partyLabel = isPayIn ? "RECEIVED FROM (CUSTOMER):" : "PAID TO (SUPPLIER / VENDOR):";
    const docNoLabel = isPayIn ? "Receipt No:" : "Voucher No:";
    const docNo = String(t.receiptNo || t.voucherNo || t.invoiceNo || t.number || t.id || "-");
    const docDate = formatDateDDMMYYYY(t.date || t.createdAt || new Date().toISOString().slice(0, 10));
    const compName = c.name || c.businessName || compMeta.name || "Company Name";
    const compAddr = c.address || compMeta.address || "";
    const compGstin = c.gstin || compMeta.gstin || "";
    const payMode = String(t.paymentType || t.paymentMode || t.mode || "Cash");
    const partyName = String(t.partyName || t.customerName || t.supplierName || "-");
    const amt = Number(t.amount ?? t.grandTotal ?? t.totalAmount ?? t.receivedAmount ?? t.paidAmount ?? 0) || 0;
    const fmtInr = (v) => "₹\u00A0" + Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    // Compute current balance
    let curBal = 0;
    if (t.currentBalance !== undefined) curBal = Number(t.currentBalance) || 0;
    else if (t.partyBalanceAfter !== undefined) curBal = Number(t.partyBalanceAfter) || 0;
    else {
      const partyPool = Array.isArray(c.parties) ? c.parties : [];
      const pm = partyPool.find(p => p && !p.isDeleted && ((t.partyId && p.id === t.partyId) || (t.partyName && String(p.name || "").trim().toLowerCase() === String(t.partyName || "").trim().toLowerCase())));
      if (pm) curBal = Math.abs(Number(pm.currentBalance ?? pm.balance ?? pm.openingBalance ?? 0) || 0);
    }

    const bankAccounts = Array.isArray(c.bankAccounts) ? c.bankAccounts.filter(b => b && !b.isDeleted) : [];
    const defBank = bankAccounts.find(b => b.isDefault) || bankAccounts[0] || null;
    const bank = (t.bankAccountId ? bankAccounts.find(b => b.id === t.bankAccountId) : null) || defBank;
    const showBank = Boolean(
      payMode.toLowerCase() !== "cash" &&
      (payMode.toLowerCase().includes("bank") || payMode.toLowerCase().includes("cheque") || payMode.toLowerCase().includes("upi") || t.bankAccountId || bank)
    );
    const refNo = String(t.paymentRefNo || t.utrNo || t.utr || t.chequeNo || t.transactionNo || t.referenceNo || "");
    const showRef = Boolean(refNo || payMode.toLowerCase().includes("bank") || t.bankAccountId);

    const linkedList = isPayIn
      ? (Array.isArray(t.linkedInvoices) ? t.linkedInvoices : [])
      : (Array.isArray(t.linkedPurchases) ? t.linkedPurchases : (Array.isArray(t.linkedInvoices) ? t.linkedInvoices : []));
    const linkedTitle = isPayIn ? "ADJUSTED AGAINST INVOICES:" : "ADJUSTED AGAINST BILLS:";
    const linkedColLabel = isPayIn ? "Invoice No" : "Bill No";
    const linkedHtml = linkedList.length > 0 ? `
      <div>
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#10263c;margin-bottom:5px;letter-spacing:0.03em;">${linkedTitle}</div>
        <table style="width:100%;border-collapse:collapse;border:1px solid #10263c;font-size:12px;">
          <thead>
            <tr style="background:#10263c;color:#ffffff;">
              <th style="padding:8px 10px;text-align:left;font-weight:700;">${linkedColLabel}</th>
              <th style="padding:8px 10px;text-align:right;font-weight:700;">Settled Amount</th>
            </tr>
          </thead>
          <tbody>
            ${linkedList.map(li => `
              <tr style="border-top:1px solid #e2e8f0;">
                <td style="padding:8px 10px;color:#0f172a;font-variant-numeric:tabular-nums;">${escHtml(li.invoiceNo || li.billNo || li.invoiceId || li.purchaseId || "-")}</td>
                <td style="padding:8px 10px;text-align:right;color:#10263c;font-variant-numeric:tabular-nums;white-space:nowrap;">${fmtInr(li.amount || 0)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    ` : "";

    const notes = String(t.description || t.notes || "").trim();
    const notesHtml = notes ? `
      <div style="font-size:12px;color:#475569;background:#f8fafc;padding:10px 12px;border-radius:8px;border:1px solid #e2e8f0;">
        <span style="font-weight:700;color:#10263c;">Notes / Remarks: </span>${escHtml(notes)}
      </div>
    ` : "";

    const copyLabel = compMeta.enablePrintCopies
      ? (compMeta.copyOriginal !== false ? "ORIGINAL FOR RECIPIENT" : (compMeta.copyDuplicate ? "DUPLICATE FOR TRANSPORTER" : "TRIPLICATE FOR SUPPLIER"))
      : "ORIGINAL FOR RECIPIENT";

    const sigUrl = compMeta.signatureUrl || c.signatureUrl || "";
    const sigHtml = sigUrl
      ? `<img src="${escHtml(sigUrl)}" alt="Authorised Signature" style="max-height:44px;max-width:140px;object-fit:contain;" />`
      : `<div style="height:28px;border-bottom:1px dashed #cbd5e1;width:150px;"></div>`;

    const html = `
      <div style="width:100%;box-sizing:border-box;background:#ffffff;padding:24px;font-family:'Segoe UI',system-ui,-apple-system,BlinkMacSystemFont,Roboto,sans-serif;color:#1e293b;">
        <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;margin-bottom:8px;">
          <div></div>
          <div style="font-weight:900;font-size:16px;text-transform:uppercase;letter-spacing:0.05em;color:#10263c;text-align:center;">${docTitle}</div>
          <div style="font-weight:700;font-size:10px;letter-spacing:0.06em;text-transform:uppercase;color:#10263c;text-align:right;white-space:nowrap;">${copyLabel}</div>
        </div>
        <div style="border:1.5px solid #10263c;padding:20px;display:flex;flex-direction:column;gap:16px;box-sizing:border-box;background:#ffffff;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1.5px solid #10263c;padding-bottom:14px;gap:16px;">
            <div>
              <div style="font-size:20px;font-weight:900;color:#10263c;line-height:1.2;">${escHtml(compName)}</div>
              ${compAddr ? `<div style="font-size:12px;color:#475569;margin-top:3px;max-width:340px;">${escHtml(compAddr)}</div>` : ""}
              ${compGstin ? `<div style="font-size:12px;font-weight:700;color:#334155;margin-top:4px;font-variant-numeric:tabular-nums;">GSTIN: ${escHtml(compGstin)}</div>` : ""}
            </div>
            <div style="text-align:right;min-width:160px;">
              <div style="font-size:12px;color:#64748b;">${docNoLabel}</div>
              <div style="font-size:15px;font-weight:800;color:#10263c;font-variant-numeric:tabular-nums;margin-top:1px;">${escHtml(docNo)}</div>
              <div style="font-size:12px;color:#64748b;margin-top:4px;">Date: <span style="font-weight:700;color:#10263c;font-variant-numeric:tabular-nums;">${escHtml(docDate)}</span></div>
            </div>
          </div>

          <div style="background:#f8fafc;padding:14px 16px;border-radius:12px;border:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <div>
              <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">${partyLabel}</div>
              <div style="font-size:14px;font-weight:800;color:#10263c;margin-top:3px;">${escHtml(partyName)}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">PAYMENT MODE:</div>
              <div style="font-size:13px;font-weight:700;color:#10263c;margin-top:3px;">${escHtml(payMode)}</div>
            </div>
          </div>

          ${linkedHtml}
          ${notesHtml}

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:stretch;padding-top:4px;">
            <div style="background:#f8fafc;padding:14px 16px;border-radius:12px;border:1px solid #e2e8f0;display:flex;flex-direction:column;justify-content:space-between;min-height:110px;font-size:12px;">
              ${showBank ? `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid #e2e8f0;"><span style="font-weight:600;color:#475569;">Bank:</span><strong style="color:#10263c;">${escHtml((bank && (bank.bankName || bank.accountName)) || "Bank")}</strong></div>` : ""}
              ${showRef ? `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid #e2e8f0;"><span style="font-weight:600;color:#475569;">Payment Ref. No:</span><strong style="color:#10263c;font-variant-numeric:tabular-nums;">${escHtml(refNo || "-")}</strong></div>` : ""}
              <div style="display:flex;justify-content:space-between;align-items:baseline;padding:6px 0;border-bottom:1px solid #e2e8f0;color:#10263c;">
                <span style="font-weight:700;font-size:12px;">Grand Total:</span>
                <span style="font-weight:900;font-size:16px;font-variant-numeric:tabular-nums;white-space:nowrap;">${fmtInr(amt)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:baseline;padding-top:5px;color:#10263c;">
                <span style="font-weight:700;font-size:12px;">Current Balance:</span>
                <span style="font-weight:700;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap;">${fmtInr(curBal)}</span>
              </div>
            </div>

            <div style="background:#f8fafc;padding:14px 16px;border-radius:12px;border:1px solid #e2e8f0;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-end;text-align:right;min-height:110px;">
              <div style="font-size:12px;font-weight:800;color:#10263c;white-space:nowrap;">For ${escHtml(compName)}</div>
              <div style="flex:1;display:flex;align-items:center;justify-content:flex-end;padding:8px 0;">${sigHtml}</div>
              <div style="font-size:9.5px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.06em;">AUTHORISED SIGNATORY</div>
            </div>
          </div>
        </div>
      </div>
    `;

    return {
      html,
      templateId: "payment_receipt",
      paperSize: "A4",
      orientation: "portrait",
      paperWidthPx: 620,
      paperHeightPx: 540,
      docTitle,
      docNo
    };
  }

  function renderInvoiceHtml(txn, type, company, options) {
    const _tl = String(type || "").toLowerCase();
    if (_tl === "payment-in" || _tl === "payment in" || _tl === "payment-out" || _tl === "payment out" || _tl === "payment_in" || _tl === "payment_out") {
      return renderPaymentReceiptHtml(txn, type, company);
    }
    if (typeof window.__ubitRenderInvoiceDesign !== "function") {
      return { html: '<div style="padding:20px;text-align:center;color:#475569;">Invoice engine is still loading… Please retry.</div>', paperWidthPx: 794, paperHeightPx: 1123, docTitle: "INVOICE" };
    }
    const opts = options || {};
    const c = company || {};
    const compMeta = c.meta || c;
    const docMeta = getDocMeta(type);
    const isDesignerPreview = Boolean(opts.isDesignerPreview);
    const fixed = (!isDesignerPreview && typeof window.__ubitGetFixedInvoiceDesign === "function")
      ? window.__ubitGetFixedInvoiceDesign(c)
      : null;
    let _hardFixed = fixed;
    if (!_hardFixed && !isDesignerPreview) {
      try {
        const _cid = c.id || (compMeta && compMeta.id) || "";
        if (_cid) {
          const _raw = localStorage.getItem("ubit_company_invoice_design_" + _cid);
          if (_raw) _hardFixed = JSON.parse(_raw);
        }
      } catch (_e) {}
    }
    const tplId = isDesignerPreview
      ? (opts.templateId || compMeta.templateId || "gst_template_1")
      : ((_hardFixed && _hardFixed.templateId) || compMeta.templateId || compMeta.invoiceTemplate || c.templateId || c.invoiceTemplate || "gst_template_1");
    const paperSize = isDesignerPreview
      ? (opts.paperSize || compMeta.paperSize || c.paperSize || "A4")
      : ((_hardFixed && _hardFixed.paperSize) || compMeta.paperSize || c.paperSize || "A4");
    const orientation = isDesignerPreview
      ? (opts.orientation || compMeta.orientation || c.orientation || "portrait")
      : ((_hardFixed && _hardFixed.orientation) || compMeta.orientation || c.orientation || "portrait");
    const isDemo = c.id === "comp_demo" || c.id === "comp_demo_workspace" || String(c.name || "").toLowerCase().includes("ubit demo");
    const demoRemoved = Boolean(c._logoRemoved || (c.meta && c.meta._logoRemoved));
    const logoUrl = c.logoUrl || compMeta.logoUrl || ((!demoRemoved && isDemo) ? "./assets/ubit-logo.png" : "");

    const bankAccounts = Array.isArray(c.bankAccounts) ? c.bankAccounts.filter(b => b && !b.isDeleted) : [];
    const defBank = bankAccounts.find(b => b.isDefault) || bankAccounts[0] || null;

    const inv = buildInvoiceObject(txn, type, c);
    // Preserve desktop rule: Sale Invoice / Debit Note / Purchase / etc. show ack based on company setting
    const effMeta = _hardFixed ? Object.assign({}, compMeta, _hardFixed) : compMeta;
    let showAck = (effMeta.showAcknowledgement !== false && effMeta.showAckSlip !== false);
    if (docMeta.title === "PURCHASE BILL") showAck = false;
    if (docMeta.title === "TAX INVOICE" && effMeta.hideAckSales) showAck = false;
    if (docMeta.title === "SALE ORDER" && effMeta.hideAckSaleOrder) showAck = false;
    if (docMeta.title.includes("CREDIT NOTE") && effMeta.hideAckCreditNote) showAck = false;
    if (docMeta.title.includes("CHALLAN") && effMeta.hideAckDeliveryChallan) showAck = false;
    if (docMeta.title.includes("DEBIT NOTE") && effMeta.hideAckDebitNote) showAck = false;

    const compPayload = Object.assign({}, compMeta, c, _hardFixed || {}, {
      name: c.name || c.businessName || compMeta.name || "UBIT Pro ERP",
      address: c.address || compMeta.address || "",
      phone: c.phone || compMeta.phone || "",
      email: c.email || compMeta.email || "",
      gstin: c.gstin || compMeta.gstin || "",
      state: c.state || compMeta.state || "Tamil Nadu",
      logoUrl,
      templateId: tplId,
      paperSize,
      orientation,
      _isDesignerPreview: isDesignerPreview,
      customTitle: docMeta.title,
      isPurchaseDoc: docMeta.isPurchaseDoc,
      isDeliveryChallanDoc: Boolean(docMeta.isDeliveryChallanDoc),
      qrComponent: window.__ubitQRComponent || null,
      bankAccounts
    });

    const spec = (typeof window.__ubitGetPaperSpec === "function")
      ? window.__ubitGetPaperSpec(paperSize, orientation, (compPayload.customThermalWidth || 80))
      : { contentWidthPx: 760, widthPx: 760, heightPx: 1075 };

    const qrUrl = defBank && (defBank.upiId || defBank.upi) ? "" : "";
    const vnode = window.__ubitRenderInvoiceDesign(
      tplId,
      inv,
      compPayload,
      defBank,
      qrUrl,
      jsxRuntime,
      formatDateDDMMYYYY,
      docMeta.isSaleDoc,
      docMeta.isSaleOrderDoc,
      showAck
    );

    let html = vnodeToHtml(vnode, false);
    const _chgList = Array.isArray(txn && txn.additionalChargesList)
      ? txn.additionalChargesList.filter(x => x && String(x.title || "").trim() && Number(x.amount || 0) > 0)
      : [];
    if (_chgList.length > 0) {
      const _chgRows = _chgList.map(x => `<div style="display:flex;justify-content:space-between;gap:12px;font-size:11px;color:#0f172a;padding:2px 0;"><span>${escHtml(x.title)}</span><strong style="font-variant-numeric:tabular-nums;">₹ ${Number(x.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>`).join("");
      html += `<div style="margin-top:6px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">${_chgRows}</div>`;
    } else if (Number((txn && (txn.charges ?? txn.additionalCharges)) || 0) > 0 && !_tl.includes("expense")) {
      const _cTitle = String((txn && txn.chargeType) || "Additional Charges").trim();
      const _cAmt = Number((txn && (txn.charges ?? txn.additionalCharges)) || 0);
      html += `<div style="margin-top:6px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;display:flex;justify-content:space-between;font-size:11px;color:#0f172a;"><span>${escHtml(_cTitle)}</span><strong style="font-variant-numeric:tabular-nums;">₹ ${_cAmt.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>`;
    }
    if (_tl.includes("expense")) {
      const _expDesc = String((txn && (txn.description || txn.notes || txn.reason)) || "").trim();
      if (_expDesc) {
        html += `<div style="margin-top:8px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:11px;color:#1e293b;text-align:right;"><span style="font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.4px;margin-right:6px;">Description:</span><span>${escHtml(_expDesc)}</span></div>`;
      }
    }
    return {
      html,
      templateId: tplId,
      paperSize,
      orientation,
      paperWidthPx: Math.max(240, Number(spec.contentWidthPx || spec.sheetWidthPx || spec.widthPx || 760)),
      paperHeightPx: Math.max(320, Number(spec.sheetHeightPx || spec.heightPx || 1075)),
      docTitle: docMeta.title,
      docNo: inv.invoiceNo
    };
  }

  function getSharedInvoicePrintCss(paperSize, orientation, paperWidthPx) {
    const pageSpec = (paperSize || "A4") + " " + (orientation || "portrait");
    const engineStyles = (document.getElementById("ubit-invoice-engine-styles") || {}).textContent || "";
    const wPx = Math.max(240, Number(paperWidthPx || 760));
    return `
      @page { size: ${pageSpec}; margin: 0mm !important; }
      html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; font-family: 'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif; color: #0f172a; }
      .print-root { display: flex; justify-content: center; align-items: flex-start; padding: 6mm; box-sizing: border-box; width: 100%; }
      .print-sheet { width: ${wPx}px; max-width: 100%; margin: 0 auto; box-sizing: border-box; background: #fff; }
      ${engineStyles}
      .flex { display: flex; } .inline-flex { display: inline-flex; } .flex-col { flex-direction: column; } .flex-1 { flex: 1 1 0%; }
      .items-center { align-items: center; } .justify-between { justify-content: space-between; } .shrink-0 { flex-shrink: 0; }
      .w-full { width: 100%; } .mx-auto { margin-left: auto; margin-right: auto; } .box-border { box-sizing: border-box; }
      .bg-white { background-color: #ffffff; } .bg-transparent { background-color: transparent; }
      .border { border: 1px solid #cbd5e1; } .border-b { border-bottom: 1px solid #cbd5e1; }
      .border-slate-300 { border-color: #cbd5e1; } .border-collapse { border-collapse: collapse; }
      .rounded { border-radius: 4px; } .rounded-md { border-radius: 6px; } .rounded-lg { border-radius: 8px; }
      .text-left { text-align: left; } .text-center { text-align: center; } .text-right { text-align: right; }
      .text-white { color: #ffffff; } .text-slate-800 { color: #1e293b; } .text-slate-900 { color: #0f172a; }
      .font-bold { font-weight: 700; } .font-black { font-weight: 900; } .uppercase { text-transform: uppercase; }
      .whitespace-nowrap { white-space: nowrap; } .truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tabular-nums { font-variant-numeric: tabular-nums; } .leading-none { line-height: 1; } .leading-normal { line-height: 1.5; }
      .p-1\\.5 { padding: 6px; } .px-0\\.5 { padding-left: 2px; padding-right: 2px; } .px-2 { padding-left: 8px; padding-right: 8px; }
      .px-2\\.5 { padding-left: 10px; padding-right: 10px; } .px-3 { padding-left: 12px; padding-right: 12px; } .py-1 { padding-top: 4px; padding-bottom: 4px; }
      .mb-1 { margin-bottom: 4px; } .ml-1 { margin-left: 4px; } .gap-1\\.5 { gap: 6px; } .gap-2 { gap: 8px; } .gap-4 { gap: 16px; }
      .text-xs { font-size: 12px; } .text-sm { font-size: 14px; } .text-base { font-size: 16px; }
      .tracking-wide { letter-spacing: 0.025em; } .tracking-wider { letter-spacing: 0.05em; }
    `;
  }

  function cleanupSoloPrintHost() {
    document.body.classList.remove("ubit-solo-printing");
    const host = document.getElementById("ubitSoloPrintHost");
    if (host) host.remove();
    const st = document.getElementById("ubitSoloPrintStyle");
    if (st) st.remove();
  }

  function printInvoiceHtml(invoiceHtml, docTitle, paperSize, orientation, paperWidthPx) {
    try { if (document.activeElement && typeof document.activeElement.blur === "function") document.activeElement.blur(); } catch (e) {}
    try { window.scrollTo(0, 0); } catch (e) {}
    const wPx = Math.max(240, Number(paperWidthPx || 760));
    const printCss = getSharedInvoicePrintCss(paperSize, orientation, wPx);
    const fullDoc = `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(docTitle || "Invoice")}</title><style>${printCss}</style></head><body><div class="print-root"><div class="print-sheet">${invoiceHtml}</div></div></body></html>`;

    // 1. Dedicated offscreen WebView print (updated Android APK) — never touches or zooms the visible screen
    if (window.AndroidBridge && typeof window.AndroidBridge.printHtml === "function") {
      try {
        window.AndroidBridge.printHtml(fullDoc, docTitle || "UBIT_Document");
        return;
      } catch (e) {}
    }

    // 2. Existing Android APK fallback: isolate ONLY this transaction scaled cleanly to viewport (no pre-print zoom jump)
    if (window.AndroidBridge && typeof window.AndroidBridge.printPage === "function") {
      cleanupSoloPrintHost();
      const vw = Math.max(300, window.innerWidth || document.documentElement.clientWidth || 390);
      const fitScale = Math.min(1, (vw - 12) / wPx);
      const screenScaleCss = `
        @media screen {
          #ubitSoloPrintHost { position: fixed; inset: 0; overflow: hidden; background: #f8fafc; z-index: 9999; }
          #ubitSoloPrintHost .print-root { display: flex; justify-content: center; align-items: flex-start; padding: 6px; width: 100%; box-sizing: border-box; overflow: hidden; }
          #ubitSoloPrintHost .print-sheet { width: ${wPx}px !important; max-width: none !important; transform: scale(${fitScale.toFixed(4)}); transform-origin: top center; }
        }
        @media print {
          #ubitSoloPrintHost { position: static !important; overflow: visible !important; background: #fff !important; }
          #ubitSoloPrintHost .print-root { padding: 0 !important; display: flex !important; justify-content: center !important; }
          #ubitSoloPrintHost .print-sheet { transform: none !important; width: ${wPx}px !important; max-width: 100% !important; }
        }
      `;
      const styleEl = document.createElement("style");
      styleEl.id = "ubitSoloPrintStyle";
      styleEl.textContent = printCss + screenScaleCss;
      document.head.appendChild(styleEl);

      const host = document.createElement("div");
      host.id = "ubitSoloPrintHost";
      host.innerHTML = `<div class="ubit-solo-print-bar no-print"><button type="button" id="ubitSoloPrintCloseBtn">← Back</button><span>${escHtml(docTitle || "Print Preview")}</span></div><div class="print-root"><div class="print-sheet">${invoiceHtml}</div></div>`;
      document.body.appendChild(host);
      document.body.classList.add("ubit-solo-printing");

      let cleaned = false;
      const onDone = () => {
        if (cleaned) return;
        cleaned = true;
        window.removeEventListener("afterprint", onDone);
        window.removeEventListener("focus", onFocusDone);
        document.removeEventListener("visibilitychange", onVisDone);
        cleanupSoloPrintHost();
      };
      const onFocusDone = () => setTimeout(onDone, 350);
      const onVisDone = () => { if (!document.hidden) setTimeout(onDone, 350); };

      const closeBtn = document.getElementById("ubitSoloPrintCloseBtn");
      if (closeBtn) closeBtn.onclick = onDone;
      window.addEventListener("afterprint", onDone);

      requestAnimationFrame(() => {
        setTimeout(() => {
          try {
            window.AndroidBridge.printPage();
            setTimeout(() => {
              window.addEventListener("focus", onFocusDone);
              document.addEventListener("visibilitychange", onVisDone);
            }, 600);
          } catch (e) {
            onDone();
          }
        }, 80);
      });
      return;
    }

    // 3. Mobile / Desktop browsers: print via isolated hidden iframe (never whole app DOM)
    let iframe = document.getElementById("ubitMobilePrintFrame");
    if (iframe) iframe.remove();
    iframe = document.createElement("iframe");
    iframe.id = "ubitMobilePrintFrame";
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;";
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(fullDoc);
    doc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (e) {
        window.print();
      }
    }, 220);
  }

  async function generateInvoicePdf(rendered, docTypeLabel) {
    const PDFClass = window.Ur || (window.jspdf && window.jspdf.jsPDF);
    if (!rendered || !rendered.html || typeof window.html2canvas !== "function" || !PDFClass) {
      return null;
    }
    const targetW = Math.max(240, Number(rendered.paperWidthPx || 760));
    const paperSize = String(rendered.paperSize || "A4");
    const isLandscape = String(rendered.orientation || "").toLowerCase() === "landscape";
    const isThermal = /thermal|58mm|80mm|110mm|inch|custom/i.test(paperSize) || String(rendered.templateId || "").startsWith("thermal_");
    const spec = (typeof window.__ubitGetPaperSpec === "function")
      ? window.__ubitGetPaperSpec(paperSize, isLandscape ? "landscape" : "portrait", 80)
      : null;

    const host = document.createElement("div");
    host.className = "m-inv-engine-host";
    host.style.cssText = `position:fixed;left:-10000px;top:0;width:${targetW}px;background:#ffffff;color:#0f172a;box-sizing:border-box;padding:0;margin:0;overflow:visible;z-index:-99999;font-family:'Segoe UI',system-ui,-apple-system,BlinkMacSystemFont,Roboto,sans-serif;font-variant-numeric:tabular-nums lining-nums;`;
    host.innerHTML = rendered.html;
    document.body.appendChild(host);

    try {
      // Wait for logo/QR images to decode before capture
      const imgs = Array.from(host.querySelectorAll("img"));
      await Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(res => {
        const done = () => res();
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
        setTimeout(done, 1500);
      })));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      const canvas = await window.html2canvas(host, {
        scale: 2.5,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: "#ffffff",
        width: targetW,
        windowWidth: targetW
      });

      const imgData = canvas.toDataURL("image/png");
      let pdf, pdfW, pdfH, marginMm = 6;

      if (isThermal || (spec && spec.isThermal)) {
        pdfW = (spec && spec.pageWidthMm) || 80;
        const imgH = (canvas.height * pdfW) / canvas.width;
        pdfH = Math.max(80, Math.ceil(imgH) + 6);
        pdf = new PDFClass("p", "mm", [pdfW, pdfH]);
        pdf.addImage(imgData, "PNG", 0, 2, pdfW, imgH);
      } else {
        const upper = paperSize.toUpperCase();
        let fmt = "a4";
        if (upper.includes("A3")) { fmt = "a3"; pdfW = isLandscape ? 420 : 297; pdfH = isLandscape ? 297 : 420; marginMm = 8; }
        else if (upper.includes("LEGAL")) { fmt = "legal"; pdfW = isLandscape ? 355.6 : 215.9; pdfH = isLandscape ? 215.9 : 355.6; marginMm = 6; }
        else if (upper.includes("LETTER")) { fmt = "letter"; pdfW = isLandscape ? 279.4 : 215.9; pdfH = isLandscape ? 215.9 : 279.4; marginMm = 6; }
        else if (upper.includes("A6")) { fmt = "a6"; pdfW = isLandscape ? 148 : 105; pdfH = isLandscape ? 105 : 148; marginMm = 4; }
        else if (upper.includes("A5")) { fmt = "a5"; pdfW = isLandscape ? 210 : 148; pdfH = isLandscape ? 148 : 210; marginMm = 5; }
        else { fmt = "a4"; pdfW = isLandscape ? 297 : 210; pdfH = isLandscape ? 210 : 297; marginMm = 6; }

        pdf = new PDFClass(isLandscape ? "l" : "p", "mm", fmt);
        const availW = Math.max(20, pdfW - marginMm * 2);
        const availH = Math.max(20, pdfH - marginMm * 2);
        const naturalH = (canvas.height * availW) / canvas.width;
        let drawW = availW;
        let drawH = naturalH;
        if (drawH > availH) {
          const fit = availH / drawH;
          drawW = availW * fit;
          drawH = availH;
        }
        const xOff = (pdfW - drawW) / 2;
        const yOff = marginMm;
        pdf.addImage(imgData, "PNG", xOff, yOff, drawW, drawH);
      }

      const safeDocNo = String(rendered.docNo || "DOC").replace(/[^a-zA-Z0-9_-]+/g, "_");
      const safeType = String(docTypeLabel || rendered.docTitle || "Invoice").replace(/[^a-zA-Z0-9]+/g, "_");
      const filename = `${safeType}_${safeDocNo}.pdf`;
      const blob = pdf.output("blob");
      const ab = await blob.arrayBuffer();
      const bytes = new Uint8Array(ab);
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const base64 = btoa(bin);
      const file = typeof File === "function" ? new File([blob], filename, { type: "application/pdf" }) : null;
      return { bytes, blob, file, base64, filename, docNo: rendered.docNo, docTitle: rendered.docTitle };
    } finally {
      if (host.parentNode) host.parentNode.removeChild(host);
    }
  }

  window.UbitMobileInvoice = {
    getTemplates: () => TEMPLATES.slice(),
    renderInvoiceHtml,
    printInvoiceHtml,
    generateInvoicePdf,
    amountToWordsIndian,
    vnodeToHtml
  };
})(window);
