// Writes a PDF with one JPEG per page. The images go in as they are, so this
// needs no library and loses no quality.
const WIDTH = 595.28; // A4, in points

// pages: [{ bytes: Uint8Array (JPEG in color), width, height }], in pixels.
export function jpegsToPdf(pages) {
  const text = new TextEncoder(), parts = [], offsets = [];
  let size = 0;
  const add = part => { const bytes = typeof part === "string" ? text.encode(part) : part; parts.push(bytes); size += bytes.length; };
  const object = (id, body) => { offsets[id] = size; add(`${id} 0 obj\n`); body(); add("\nendobj\n"); };
  const count = pages.length;
  add("%PDF-1.4\n"); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
  object(1, () => add("<< /Type /Catalog /Pages 2 0 R >>"));
  object(2, () => add(`<< /Type /Pages /Count ${count} /Kids [${pages.map((_, index) => `${3 + index * 3} 0 R`).join(" ")}] >>`));
  pages.forEach((page, index) => {
    const id = 3 + index * 3;
    // A sheet on its side becomes a landscape page of the same paper.
    const wide = page.width > page.height, w = wide ? WIDTH * page.width / page.height : WIDTH, h = wide ? WIDTH : WIDTH * page.height / page.width;
    const content = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} 0 0 cm /Im0 Do Q`;
    object(id, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w.toFixed(2)} ${h.toFixed(2)}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`));
    object(id + 1, () => add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    object(id + 2, () => { add(`<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`); add(page.bytes); add("\nendstream"); });
  });
  const table = size, total = 3 + count * 3;
  add(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, index) => `${String(offsets[index + 1]).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  const out = new Uint8Array(size); let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}
