# ConvertKu — Convert File di HP

Website/PWA convert file untuk Muhammad. Semua proses berjalan di browser perangkat pengguna; file tidak di-upload ke server. Bisa dipasang sebagai pintasan layar utama setelah deploy HTTPS (misalnya Vercel).

## Konversi yang didukung

- Dokumen: DOCX → PDF/HTML/TXT/MD; PDF → DOCX/TXT/PNG/JPG; TXT/MD/HTML → PDF/DOCX.
- Spreadsheet/data: XLSX/XLS → CSV/JSON/HTML; CSV → XLSX/JSON/HTML; JSON → CSV/XLSX.
- Gambar: PNG/JPG/WEBP/GIF/BMP/SVG → PNG/JPG/WEBP/PDF.
- Audio/video: MP3/WAV/OGG/M4A → MP3/WAV; MP4/WEBM/MOV → MP3/WAV (ekstrak audio dari file video milik pengguna).

Pustaka convert (mammoth, jsPDF, html2canvas, PDF.js, SheetJS, docx, lamejs) dimuat dari CDN jsDelivr saat pertama kali dibutuhkan, lalu tersimpan di cache browser.

## Batasan jujur

- Word ⇄ PDF di browser hasilnya mendekati, bukan identik dengan Microsoft Word; tata letak rumit bisa bergeser dan PDF hasil convert dari Word teksnya menjadi gambar per halaman.
- PDF hasil scan tidak memiliki teks sehingga PDF → DOCX/TXT akan kosong.
- Tidak ada fitur download video/audio dari YouTube, TikTok, Instagram, atau WhatsApp. Platform tersebut melarangnya dan status WA bersifat pribadi. ConvertKu hanya mengolah file yang sudah ada di perangkat pengguna.
