/* Reading and writing the data. Always reads the whole data folder, because only then can parallel versions be merged.
   A new version is written as a download. A web page cannot decide where the browser puts it. */
"use strict";
const Files = (() => {
  const isData = path => /(^|\/)Organiser-Data[^/]*\.json$/i.test(path) && !/(^|\/)__MACOSX\//.test(path);

  /** Reads the data files from a ZIP archive. Returns [{ name, text }]. */
  async function unzip(file) {
    const buffer = await file.arrayBuffer(), v = new DataView(buffer), decoder = new TextDecoder();
    const broken = () => new Error(t("error.zip", { name: file.name }));
    let end = buffer.byteLength - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw broken();
    const result = [];
    let count = v.getUint16(end + 10, true), p = v.getUint32(end + 16, true);
    if (p === 0xffffffff || count === 0xffff) {                   // ZIP64
      const e64 = Number(v.getBigUint64(end - 20 + 8, true));
      count = Number(v.getBigUint64(e64 + 32, true)); p = Number(v.getBigUint64(e64 + 48, true));
    }
    for (; count > 0; count--) {
      if (v.getUint32(p, true) !== 0x02014b50) throw broken();
      const method = v.getUint16(p + 10, true), nameLength = v.getUint16(p + 28, true), extraLength = v.getUint16(p + 30, true);
      const name = decoder.decode(new Uint8Array(buffer, p + 46, nameLength));
      let packed = v.getUint32(p + 20, true), offset = v.getUint32(p + 42, true);
      const size = v.getUint32(p + 24, true);
      for (let x = p + 46 + nameLength, until = x + extraLength; x + 4 <= until; x += 4 + v.getUint16(x + 2, true)) {
        if (v.getUint16(x, true) !== 1) continue;                 // ZIP64 details: only the values missing above
        let y = x + 4;
        if (size === 0xffffffff) y += 8;
        if (packed === 0xffffffff) { packed = Number(v.getBigUint64(y, true)); y += 8; }
        if (offset === 0xffffffff) offset = Number(v.getBigUint64(y, true));
      }
      p += 46 + nameLength + extraLength + v.getUint16(p + 32, true);
      if (!isData(name)) continue;
      let content = new Blob([new Uint8Array(buffer, offset + 30 + v.getUint16(offset + 26, true) + v.getUint16(offset + 28, true), packed)]);
      if (method === 8) content = new Response(content.stream().pipeThrough(new DecompressionStream("deflate-raw")));
      result.push({ name: name.split("/").pop(), text: await content.text() });
    }
    return result;
  }

  /** Reads all data files of a folder, also packed as ZIP. Damaged and foreign files are skipped and reported. */
  async function read(files) {
    const versions = [], skipped = [];
    for (const f of files) {
      const texts = /\.zip$/i.test(f.name) ? await unzip(f) : isData(f.name) ? [{ name: f.name, text: await f.text() }] : [];
      for (const { name, text } of texts) {
        try { versions.push(Core.check(JSON.parse(text))); } catch (e) { if (e.newerProgram) throw e; skipped.push(name); }
      }
    }
    if (!versions.length) throw new Error(skipped.length ? t("error.unreadable", { names: skipped.join(", ") }) : t("error.noFiles"));
    return { versions, skipped };
  }

  /** Files from a dropped folder or ZIP file. Single files are refused. */
  async function dropped(transfer) {
    const files = [...transfer.files].filter(f => /\.zip$/i.test(f.name)), folders = [...transfer.items].map(i => i.webkitGetAsEntry?.()).filter(e => e?.isDirectory);
    if (!folders.length && !files.length) throw new Error(t("error.wholeFolder"));
    const collect = async folder => {
      const reader = folder.createReader();
      for (let part; (part = await new Promise((ok, no) => reader.readEntries(ok, no))).length;)
        for (const e of part) if (e.isDirectory) await collect(e); else if (isData(e.name)) files.push(await new Promise((ok, no) => e.file(ok, no)));
    };
    try { for (const f of folders) await collect(f); } catch { throw new Error(t("error.dropFolder")); }
    return files;
  }

  function download(data, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    a.download = name;
    document.body.append(a);                    // Firefox needs the element in the document
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  return { read, dropped, download };
})();
