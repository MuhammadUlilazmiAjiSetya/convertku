"use strict";

const $ = (id) => document.getElementById(id);

const TARGETS = {
  docx: ["pdf", "html", "txt", "md"],
  pdf: ["docx", "txt", "png", "jpg"],
  xlsx: ["csv", "json", "html"],
  xls: ["csv", "json", "html"],
  csv: ["xlsx", "json", "html"],
  json: ["csv", "xlsx", "txt"],
  txt: ["pdf", "docx", "html", "md"],
  md: ["pdf", "docx", "html", "txt"],
  html: ["pdf", "docx", "txt"],
  htm: ["pdf", "docx", "txt"],
  png: ["jpg", "webp", "pdf"],
  jpg: ["png", "webp", "pdf"],
  jpeg: ["png", "webp", "pdf"],
  webp: ["png", "jpg", "pdf"],
  gif: ["png", "jpg", "webp", "pdf"],
  bmp: ["png", "jpg", "webp", "pdf"],
  svg: ["png", "jpg", "webp", "pdf"],
  mp3: ["wav"],
  wav: ["mp3"],
  ogg: ["mp3", "wav"],
  m4a: ["mp3", "wav"],
  aac: ["mp3", "wav"],
  flac: ["mp3", "wav"],
  mp4: ["mp3", "wav"],
  webm: ["mp3", "wav"],
  mov: ["mp3", "wav"],
  mkv: ["mp3", "wav"]
};

const TARGET_LABELS = {
  pdf: "PDF (.pdf)", docx: "Word (.docx)", html: "HTML (.html)", txt: "Teks (.txt)",
  md: "Markdown (.md)", csv: "CSV (.csv)", json: "JSON (.json)", xlsx: "Excel (.xlsx)",
  png: "Gambar PNG", jpg: "Gambar JPG", webp: "Gambar WEBP",
  mp3: "Audio MP3", wav: "Audio WAV"
};

let currentFile = null;
let currentExt = "";
let toastTimer = null;

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function setStatus(message, isError = false) {
  const el = $("status");
  el.textContent = message || "";
  el.classList.toggle("error", isError);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function baseName(name) {
  return name.replace(/\.[^.]+$/, "") || "hasil-convert";
}

const loadedLibs = {};
function loadLib(key, url, check) {
  if (check()) return Promise.resolve();
  if (loadedLibs[key]) return loadedLibs[key];
  loadedLibs[key] = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.onload = () => (check() ? resolve() : reject(new Error("Alat convert gagal dimuat")));
    script.onerror = () => reject(new Error("Tidak bisa mengambil alat convert. Cek internet lalu coba lagi."));
    document.head.appendChild(script);
  });
  return loadedLibs[key];
}

const libs = {
  mammoth: () => loadLib("mammoth",
    "https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js", () => window.mammoth),
  jspdf: () => loadLib("jspdf",
    "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js", () => window.jspdf),
  html2canvas: () => loadLib("html2canvas",
    "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js", () => window.html2canvas),
  pdfjs: async () => {
    await loadLib("pdfjs",
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js", () => window.pdfjsLib);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
  },
  xlsx: () => loadLib("xlsx",
    "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js", () => window.XLSX),
  docx: () => loadLib("docx",
    "https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.min.js", () => window.docx),
  lamejs: () => loadLib("lamejs",
    "https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js", () => window.lamejs),
  jszip: () => loadLib("jszip",
    "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js", () => window.JSZip)
};

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function textToHtml(text) {
  return text.split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function mdToHtml(md) {
  const lines = md.split(/\r?\n/);
  let html = "";
  let inList = false;
  const inline = (s) => escapeHtml(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  for (const line of lines) {
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    const item = line.match(/^\s*[-*]\s+(.*)$/);
    if (item) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${inline(item[1])}</li>`;
      continue;
    }
    if (inList) { html += "</ul>"; inList = false; }
    if (heading) html += `<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`;
    else if (line.trim()) html += `<p>${inline(line)}</p>`;
  }
  if (inList) html += "</ul>";
  return html;
}

function htmlToText(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  doc.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,tr").forEach((el) => el.append("\n"));
  return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
}

function htmlToMd(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walk = (node) => {
    let out = "";
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) { out += child.textContent; return; }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const tag = child.tagName.toLowerCase();
      const inner = walk(child);
      if (/^h[1-6]$/.test(tag)) out += `\n\n${"#".repeat(Number(tag[1]))} ${inner.trim()}\n`;
      else if (tag === "p") out += `\n\n${inner.trim()}\n`;
      else if (tag === "li") out += `\n- ${inner.trim()}`;
      else if (tag === "strong" || tag === "b") out += `**${inner}**`;
      else if (tag === "em" || tag === "i") out += `*${inner}*`;
      else if (tag === "br") out += "\n";
      else out += inner;
    });
    return out;
  };
  return walk(doc.body).replace(/\n{3,}/g, "\n\n").trim();
}

async function htmlToPdfBlob(html) {
  await Promise.all([libs.jspdf(), libs.html2canvas()]);
  const stage = document.createElement("div");
  stage.className = "render-stage";
  stage.innerHTML = html;
  document.body.appendChild(stage);
  try {
    await new Promise((resolve) => setTimeout(resolve, 350));
    const canvas = await window.html2canvas(stage, { scale: 2, backgroundColor: "#ffffff" });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const pageW = 210, pageH = 297;
    const imgH = (canvas.height * pageW) / canvas.width;
    let heightLeft = imgH;
    let position = 0;
    const imgData = canvas.toDataURL("image/jpeg", 0.92);
    pdf.addImage(imgData, "JPEG", 0, position, pageW, imgH);
    heightLeft -= pageH;
    while (heightLeft > 0) {
      position -= pageH;
      pdf.addPage();
      pdf.addImage(imgData, "JPEG", 0, position, pageW, imgH);
      heightLeft -= pageH;
    }
    return pdf.output("blob");
  } finally {
    stage.remove();
  }
}

async function textToDocxBlob(text) {
  await libs.docx();
  const { Document, Packer, Paragraph, TextRun } = window.docx;
  const paragraphs = text.split(/\n{2,}/).map((block) => new Paragraph({
    children: block.split("\n").flatMap((line, i, arr) =>
      i < arr.length - 1 ? [new TextRun(line), new TextRun({ break: 1 })] : [new TextRun(line)])
  }));
  const doc = new Document({ sections: [{ children: paragraphs }] });
  return Packer.toBlob(doc);
}

async function readPdfPages(file) {
  await libs.pdfjs();
  const data = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data }).promise;
  return pdf;
}

async function pdfToText(file) {
  const pdf = await readPdfPages(file);
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    let text = "";
    let lastY = null;
    for (const item of content.items) {
      const y = item.transform ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) text += "\n";
      text += item.str + (item.hasEOL ? "\n" : " ");
      lastY = y;
    }
    pages.push(text.replace(/[ \t]+\n/g, "\n").trim());
  }
  return pages.join("\n\n");
}

async function pdfToImages(file, format) {
  const pdf = await readPdfPages(file);
  const files = [];
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, format === "jpg" ? "image/jpeg" : "image/png", 0.92));
    files.push({ blob, name: `${baseName(file.name)}-halaman-${p}.${format}` });
  }
  return files;
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => reject(new Error("Gambar tidak bisa dibaca oleh browser ini."));
    img.src = url;
  });
}

async function imageConvert(file, target) {
  const { img } = await loadImage(file);
  const width = img.naturalWidth || 1080;
  const height = img.naturalHeight || 1080;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (target === "jpg" || target === "pdf") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);
  if (target === "pdf") {
    await libs.jspdf();
    const { jsPDF } = window.jspdf;
    const orientation = width > height ? "landscape" : "portrait";
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const scale = Math.min(pageW / width, pageH / height);
    const w = width * scale, h = height * scale;
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG",
      (pageW - w) / 2, (pageH - h) / 2, w, h);
    return pdf.output("blob");
  }
  const mime = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" }[target];
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Convert gambar gagal."))), mime, 0.92));
}

async function spreadsheetConvert(file, ext, target) {
  await libs.xlsx();
  const XLSX = window.XLSX;
  let workbook;
  if (ext === "json") {
    const parsed = JSON.parse(await file.text());
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    const sheet = XLSX.utils.json_to_sheet(rows);
    workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Sheet1");
  } else if (ext === "csv") {
    workbook = XLSX.read(await file.text(), { type: "string" });
  } else {
    workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (target === "csv") {
    return new Blob([XLSX.utils.sheet_to_csv(sheet)], { type: "text/csv;charset=utf-8" });
  }
  if (target === "json") {
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
    return new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" });
  }
  if (target === "html") {
    return new Blob([`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(baseName(file.name))}</title></head><body>${XLSX.utils.sheet_to_html(sheet)}</body></html>`],
      { type: "text/html;charset=utf-8" });
  }
  if (target === "xlsx") {
    const out = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    return new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  throw new Error("Target format tidak didukung.");
}

function encodeWav(audioBuffer) {
  const channels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length * channels * 2 + 44;
  const buffer = new ArrayBuffer(length);
  const view = new DataView(buffer);
  const writeString = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeString(0, "RIFF");
  view.setUint32(4, length - 8, true);
  writeString(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, length - 44, true);
  const channelData = [];
  for (let c = 0; c < channels; c += 1) channelData.push(audioBuffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < audioBuffer.length; i += 1) {
    for (let c = 0; c < channels; c += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

async function encodeMp3(audioBuffer, bitrate = 128) {
  await libs.lamejs();
  const channels = Math.min(2, audioBuffer.numberOfChannels);
  const encoder = new window.lamejs.Mp3Encoder(channels, audioBuffer.sampleRate, bitrate);
  const toInt16 = (floats) => {
    const out = new Int16Array(floats.length);
    for (let i = 0; i < floats.length; i += 1) {
      const s = Math.max(-1, Math.min(1, floats[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  };
  const left = toInt16(audioBuffer.getChannelData(0));
  const right = channels > 1 ? toInt16(audioBuffer.getChannelData(1)) : null;
  const parts = [];
  const block = 1152;
  for (let i = 0; i < left.length; i += block) {
    const chunk = right
      ? encoder.encodeBuffer(left.subarray(i, i + block), right.subarray(i, i + block))
      : encoder.encodeBuffer(left.subarray(i, i + block));
    if (chunk.length) parts.push(new Uint8Array(chunk));
  }
  const end = encoder.flush();
  if (end.length) parts.push(new Uint8Array(end));
  return new Blob(parts, { type: "audio/mpeg" });
}

async function audioConvert(file, target) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) throw new Error("Browser ini tidak mendukung pengolahan audio.");
  const ctx = new AudioCtx();
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    return target === "mp3" ? encodeMp3(buffer) : encodeWav(buffer);
  } catch {
    throw new Error("Suara dari file ini tidak bisa dibaca browser. Format video/audio ini mungkin codec-nya tidak didukung di HP ini.");
  } finally {
    ctx.close().catch(() => {});
  }
}

async function convert(file, ext, target) {
  const name = `${baseName(file.name)}.${target}`;
  const single = (blob, note) => ({ files: [{ blob, name }], note });

  if (ext === "docx") {
    await libs.mammoth();
    const arrayBuffer = await file.arrayBuffer();
    if (target === "txt") {
      const result = await window.mammoth.extractRawText({ arrayBuffer });
      return single(new Blob([result.value], { type: "text/plain;charset=utf-8" }));
    }
    const result = await window.mammoth.convertToHtml({ arrayBuffer });
    if (target === "html") {
      return single(new Blob([`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(baseName(file.name))}</title></head><body>${result.value}</body></html>`],
        { type: "text/html;charset=utf-8" }));
    }
    if (target === "md") return single(new Blob([htmlToMd(result.value)], { type: "text/markdown;charset=utf-8" }));
    if (target === "pdf") {
      return single(await htmlToPdfBlob(result.value),
        "PDF dibuat dari tampilan dokumen; tata letak rumit bisa sedikit bergeser.");
    }
  }

  if (ext === "pdf") {
    if (target === "png" || target === "jpg") {
      const files = await pdfToImages(file, target);
      return { files, note: `${files.length} halaman jadi gambar.` };
    }
    const text = await pdfToText(file);
    if (!text.trim()) {
      throw new Error("PDF ini tidak punya teks (kemungkinan hasil scan gambar), jadi tidak bisa diubah jadi Word/teks.");
    }
    if (target === "txt") return single(new Blob([text], { type: "text/plain;charset=utf-8" }));
    if (target === "docx") {
      return single(await textToDocxBlob(text),
        "Isi teksnya pindah ke Word; tata letak asli PDF tidak ikut persis.");
    }
  }

  if (["xlsx", "xls", "csv", "json"].includes(ext)) {
    if (target === "txt" && ext === "json") {
      return single(new Blob([await file.text()], { type: "text/plain;charset=utf-8" }));
    }
    return single(await spreadsheetConvert(file, ext, target),
      ext === "xlsx" || ext === "xls" ? "Yang di-convert sheet pertama." : "");
  }

  if (["txt", "md", "html", "htm"].includes(ext)) {
    const raw = await file.text();
    const html = ext === "md" ? mdToHtml(raw)
      : ext === "txt" ? textToHtml(raw) : raw;
    const text = ext === "txt" ? raw : htmlToText(html);
    if (target === "pdf") return single(await htmlToPdfBlob(html));
    if (target === "docx") return single(await textToDocxBlob(text));
    if (target === "html") {
      return single(new Blob([`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(baseName(file.name))}</title></head><body>${html}</body></html>`],
        { type: "text/html;charset=utf-8" }));
    }
    if (target === "txt") return single(new Blob([text], { type: "text/plain;charset=utf-8" }));
    if (target === "md") {
      return single(new Blob([ext === "txt" ? raw : htmlToMd(html)], { type: "text/markdown;charset=utf-8" }));
    }
  }

  if (["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg"].includes(ext)) {
    return single(await imageConvert(file, target),
      ext === "gif" ? "GIF animasi jadi gambar diam (frame pertama)." : "");
  }

  if (["mp3", "wav", "ogg", "m4a", "aac", "flac", "mp4", "webm", "mov", "mkv"].includes(ext)) {
    return single(await audioConvert(file, target),
      ["mp4", "webm", "mov", "mkv"].includes(ext) ? "Suaranya diambil dari file video milikmu." : "");
  }

  throw new Error("Kombinasi format ini belum didukung.");
}

function selectFile(file) {
  if (!file) return;
  currentFile = file;
  currentExt = (file.name.split(".").pop() || "").toLowerCase();
  $("results").innerHTML = "";
  const targets = TARGETS[currentExt];
  $("fileInfo").hidden = false;
  $("fileBadge").textContent = currentExt.toUpperCase() || "FILE";
  $("fileName").textContent = file.name;
  $("fileMeta").textContent = formatBytes(file.size);
  if (!targets) {
    $("convertRow").hidden = true;
    setStatus(`Format .${currentExt} belum bisa di-convert di sini. Yang didukung: DOCX, PDF, XLSX, CSV, JSON, TXT, MD, HTML, gambar (PNG/JPG/WEBP/GIF/BMP/SVG), audio, dan video MP4/WEBM/MOV buat diambil suaranya.`, true);
    return;
  }
  $("targetFormat").innerHTML = targets
    .map((target) => `<option value="${target}">${TARGET_LABELS[target]}</option>`)
    .join("");
  $("convertRow").hidden = false;
  setStatus("");
}

$("fileInput").addEventListener("change", (event) => selectFile(event.target.files[0]));
$("clearBtn").addEventListener("click", () => {
  currentFile = null;
  $("fileInput").value = "";
  $("fileInfo").hidden = true;
  $("convertRow").hidden = true;
  $("results").innerHTML = "";
  setStatus("");
});

const dropZone = $("dropZone");
["dragenter", "dragover"].forEach((eventName) =>
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("dragging");
  }));
["dragleave", "drop"].forEach((eventName) =>
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("dragging");
  }));
dropZone.addEventListener("drop", (event) => selectFile(event.dataTransfer.files[0]));

$("convertBtn").addEventListener("click", async () => {
  if (!currentFile) return;
  const target = $("targetFormat").value;
  const button = $("convertBtn");
  button.disabled = true;
  button.textContent = "Lagi convert…";
  $("results").innerHTML = "";
  setStatus(`Mengubah ${currentFile.name} jadi ${TARGET_LABELS[target]}. File besar bisa agak lama, jangan tutup halaman ini ya.`);
  try {
    const { files, note } = await convert(currentFile, currentExt, target);
    $("results").innerHTML = files.map((result, index) => `
      <div class="result">
        <span class="check">✅</span>
        <div>
          <strong>${escapeHtml(result.name)}</strong>
          <span>${formatBytes(result.blob.size)}</span>
        </div>
        <a href="#" data-index="${index}" download="${escapeHtml(result.name)}">Unduh</a>
      </div>`).join("");
    $("results").querySelectorAll("a[data-index]").forEach((link) => {
      const result = files[Number(link.dataset.index)];
      link.href = URL.createObjectURL(result.blob);
    });
    setStatus(note || "Selesai. Tap Unduh buat menyimpan hasilnya.");
    toast("Convert selesai ✓");
  } catch (error) {
    setStatus(error.message || "Convert gagal. Coba file lain atau format tujuan lain ya.", true);
  } finally {
    button.disabled = false;
    button.textContent = "Convert sekarang";
  }
});


/* ---------- Kompres file ---------- */
const COMPRESS_LEVELS = {
  light:    { imageMax: 2560, imageQuality: 0.85, pdfScale: 1.6, pdfQuality: 0.82, audioBitrate: 128, officeMax: 1920, officeQuality: 0.85 },
  balanced: { imageMax: 1920, imageQuality: 0.75, pdfScale: 1.25, pdfQuality: 0.72, audioBitrate: 96, officeMax: 1440, officeQuality: 0.75 },
  max:      { imageMax: 1280, imageQuality: 0.6, pdfScale: 0.95, pdfQuality: 0.55, audioBitrate: 64, officeMax: 1024, officeQuality: 0.62 }
};

let compressFile = null;

async function compressImageBlob(file, level, ext) {
  const { img } = await loadImage(file);
  const scale = Math.min(1, level.imageMax / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  const keepAlpha = ext === "png" || ext === "webp" || ext === "gif" || ext === "svg";
  if (!keepAlpha) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const mime = keepAlpha ? "image/webp" : "image/jpeg";
  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Kompres gambar gagal."))), mime, level.imageQuality));
  return { blob, name: `${baseName(file.name)}-kecil.${keepAlpha ? "webp" : "jpg"}`,
    note: `Ukuran gambar jadi ${canvas.width} × ${canvas.height} px.` };
}

async function compressPdf(file, level) {
  const pdf = await readPdfPages(file);
  await libs.jspdf();
  const { jsPDF } = window.jspdf;
  let doc = null;
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const baseViewport = page.getViewport({ scale: 1 });
    const pageWmm = (baseViewport.width / 72) * 25.4;
    const pageHmm = (baseViewport.height / 72) * 25.4;
    const viewport = page.getViewport({ scale: level.pdfScale });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const imgData = canvas.toDataURL("image/jpeg", level.pdfQuality);
    if (!doc) {
      doc = new jsPDF({ unit: "mm", format: [pageWmm, pageHmm],
        orientation: pageWmm > pageHmm ? "landscape" : "portrait" });
    } else {
      doc.addPage([pageWmm, pageHmm], pageWmm > pageHmm ? "landscape" : "portrait");
    }
    doc.addImage(imgData, "JPEG", 0, 0, pageWmm, pageHmm);
  }
  return { blob: doc.output("blob"), name: `${baseName(file.name)}-kecil.pdf`,
    note: "Halaman PDF jadi gambar terkompres; teksnya tidak bisa diseleksi lagi." };
}

async function compressOffice(file, level, ext) {
  await libs.jszip();
  const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
  const mediaPaths = Object.keys(zip.files).filter((path) =>
    /(^|\/)media\/[^/]+\.(jpe?g|png)$/i.test(path) && !zip.files[path].dir);
  let shrunk = 0;
  for (const path of mediaPaths) {
    try {
      const original = await zip.files[path].async("blob");
      const isPng = /\.png$/i.test(path);
      const { img } = await loadImage(new File([original], path.split("/").pop()));
      const scale = Math.min(1, level.officeMax / Math.max(img.naturalWidth, img.naturalHeight));
      if (scale >= 1 && original.size < 300 * 1024) continue;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!isPng) { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, isPng ? "image/png" : "image/jpeg", level.officeQuality));
      if (blob && blob.size < original.size) {
        zip.file(path, blob);
        shrunk += 1;
      }
    } catch { /* gambar yang gagal dibaca dibiarkan apa adanya */ }
  }
  const blob = await zip.generateAsync({
    type: "blob", compression: "DEFLATE", compressionOptions: { level: 9 },
    mimeType: file.type || "application/octet-stream"
  });
  return { blob, name: `${baseName(file.name)}-kecil.${ext}`,
    note: shrunk ? `${shrunk} gambar di dalam dokumen dikecilkan.` :
      "Tidak ada gambar besar di dalam dokumen; file hanya di-zip ulang." };
}

async function compressAudio(file, level) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) throw new Error("Browser ini tidak mendukung pengolahan audio.");
  const ctx = new AudioCtx();
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    const blob = await encodeMp3(buffer, level.audioBitrate);
    return { blob, name: `${baseName(file.name)}-kecil.mp3`,
      note: `Audio jadi MP3 ${level.audioBitrate} kbps.` };
  } catch {
    throw new Error("Suara dari file ini tidak bisa dibaca browser ini.");
  } finally {
    ctx.close().catch(() => {});
  }
}

async function gzipWrap(file) {
  if (!("CompressionStream" in window)) {
    throw new Error("Browser ini belum mendukung kompres .gz. Coba Chrome versi baru ya.");
  }
  const stream = file.stream().pipeThrough(new CompressionStream("gzip"));
  const blob = await new Response(stream).blob();
  return { blob, name: `${file.name}.gz`,
    note: "File dibungkus .gz. Buat membukanya, masukkan file .gz ini lagi ke Kompres." };
}

async function gzipUnwrap(file) {
  if (!("DecompressionStream" in window)) {
    throw new Error("Browser ini belum mendukung membuka .gz. Coba Chrome versi baru ya.");
  }
  const stream = file.stream().pipeThrough(new DecompressionStream("gzip"));
  const blob = await new Response(stream).blob();
  return { blob, name: file.name.replace(/\.gz$/i, "") || "file-asli",
    note: "File .gz sudah dibuka kembali." };
}

async function compressAny(file, levelName) {
  const level = COMPRESS_LEVELS[levelName];
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg"].includes(ext)) {
    return compressImageBlob(file, level, ext);
  }
  if (ext === "pdf") return compressPdf(file, level);
  if (["docx", "xlsx", "pptx"].includes(ext)) return compressOffice(file, level, ext);
  if (["mp3", "wav", "ogg", "m4a", "aac", "flac"].includes(ext)) return compressAudio(file, level);
  if (ext === "gz") return gzipUnwrap(file);
  if (["mp4", "webm", "mov", "mkv"].includes(ext)) {
    throw new Error("Kompres video belum ada di ConvertKu, prosesnya lama di HP dan hasilnya sering jelek. Video bisa kamu ambil suaranya jadi MP3 di bagian convert di atas.");
  }
  return gzipWrap(file);
}

$("compressInput").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  compressFile = file;
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  $("compressInfo").hidden = false;
  $("compressBadge").textContent = ext.toUpperCase() || "FILE";
  $("compressName").textContent = file.name;
  $("compressMeta").textContent = `Ukuran sekarang ${formatBytes(file.size)}`;
  $("compressRow").hidden = false;
  $("compressResults").innerHTML = "";
  $("compressStatus").textContent = "";
  $("compressStatus").classList.remove("error");
});

$("compressBtn").addEventListener("click", async () => {
  if (!compressFile) return;
  const button = $("compressBtn");
  const status = $("compressStatus");
  button.disabled = true;
  button.textContent = "Lagi kompres…";
  $("compressResults").innerHTML = "";
  status.classList.remove("error");
  status.textContent = `Mengecilkan ${compressFile.name} (${formatBytes(compressFile.size)}). File besar bisa agak lama, jangan tutup halaman ini ya.`;
  try {
    const result = await compressAny(compressFile, $("compressLevel").value);
    const saved = compressFile.size > result.blob.size
      ? `Hemat ${Math.round((1 - result.blob.size / compressFile.size) * 100)}% 🎉`
      : "Hasilnya tidak lebih kecil dari aslinya, file ini memang sudah padat.";
    $("compressResults").innerHTML = `
      <div class="result">
        <span class="check">✅</span>
        <div>
          <strong>${escapeHtml(result.name)}</strong>
          <span>${formatBytes(compressFile.size)} → ${formatBytes(result.blob.size)} • ${saved}</span>
        </div>
        <a href="${URL.createObjectURL(result.blob)}" download="${escapeHtml(result.name)}">Unduh</a>
      </div>`;
    status.textContent = result.note || "";
    toast("Kompres selesai ✓");
  } catch (error) {
    status.textContent = error.message || "Kompres gagal. Coba tingkat kompres lain atau file lain ya.";
    status.classList.add("error");
  } finally {
    button.disabled = false;
    button.textContent = "Kompres sekarang";
  }
});

/* ---------- Pasang pintasan ---------- */
let installPrompt = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
});
$("installBtn").addEventListener("click", async () => {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
  } else {
    toast("Di Chrome: menu ⋮ → Tambahkan ke Layar utama. Di Safari: Bagikan → Tambahkan ke Layar Utama.");
    document.querySelector(".shortcut-note").scrollIntoView({ behavior: "smooth" });
  }
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

/* Tombol Pasang disembunyikan kalau aplikasi sudah terpasang
   (dibuka dari ikon layar utama / mode standalone). */
(function hideInstallButtonWhenInstalled() {
  const btn = document.getElementById("installBtn");
  if (!btn) return;
  const isInstalled = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    window.navigator.standalone === true;
  const apply = () => { if (isInstalled()) { btn.hidden = true; document.querySelectorAll(".shortcut-note").forEach((n) => { n.hidden = true; }); } };
  apply();
  window.addEventListener("appinstalled", () => { btn.hidden = true; document.querySelectorAll(".shortcut-note").forEach((n) => { n.hidden = true; }); });
  ["standalone","fullscreen","minimal-ui"].forEach((mode) => {
    const mq = window.matchMedia(`(display-mode: ${mode})`);
    if (mq.addEventListener) mq.addEventListener("change", apply);
  });
})();
