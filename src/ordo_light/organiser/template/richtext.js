/* Formatted descriptions. Stored as plain text: **bold**, ~~struck through~~, "• " and "1. " at the start of a line,
   [[tasks:ID]] for a reference to a task (or projects, packages, milestones, people), so that it always shows the current name.
   HTML is never stored, so nothing foreign can get into the page through a data file. Also loaded by the tests. */
"use strict";
const RichText = (() => {
  const BOLD = /\*\*(\S(?:.*?\S)??)\*\*/g, STRIKE = /~~(\S(?:.*?\S)??)~~/g, REFERENCE = /\[\[((projects|packages|milestones|tasks|people):([^\]\n]+))\]\]/g;
  const BLOCKS = ["DIV", "P", "UL", "OL", "LI", "H1", "H2", "H3", "BLOCKQUOTE", "PRE"];
  const safe = text => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  /** One reference as HTML. "describe" returns { name, hint } for a list and an ID, or null if the entry is gone. */
  function reference(list, id, describe) {
    const found = describe(list, id);
    return `<a class="reference${found ? "" : " gone"}" contenteditable="false" data-do="reference" data-reference="${safe(`${list}:${id}`)}" title="${safe(found?.hint || "")}">${safe(found ? found.name : t("reference.gone"))}</a>`;
  }
  function inline(text, describe) {
    const references = [];                        // set aside, so that names and IDs are not taken for marks
    const rest = text.replace(REFERENCE, (_, whole, list, id) => `\u0001${references.push(reference(list, id, describe)) - 1}\u0001`);
    return safe(rest).replace(BOLD, "<b>$1</b>").replace(STRIKE, "<s>$1</s>").replace(/\u0001(\d+)\u0001/g, (_, n) => references[n] ?? "") || "<br>";
  }
  /** Without marks, references as names. */
  const plain = (text, describe) => String(text ?? "").replace(BOLD, "$1").replace(STRIKE, "$1")
    .replace(REFERENCE, (_, whole, list, id) => describe(list, id)?.name ?? t("reference.gone"));

  /** Does the text refer to this entry? */
  const refersTo = (text, list, id) => String(text ?? "").includes(`[[${list}:${id}]]`);

  function toHtml(text, describe) {
    let html = "", list = "", next = 0;
    const change = (kind, start) => {
      if (list) html += `</${list}>`;
      if (kind) html += kind === "ol" ? `<ol start="${start}">` : "<ul>";
      list = kind;
    };
    for (const line of text ? text.split("\n") : []) {
      const bullet = line.match(/^[•*-] (.*)$/), item = line.match(/^(\d{1,4})\. (.*)$/);
      if (bullet) {
        if (list !== "ul") change("ul");
        html += `<li>${inline(bullet[1], describe)}</li>`;
      } else if (item) {
        if (list !== "ol" || Number(item[1]) !== next) change("ol", Number(item[1]));
        next = Number(item[1]) + 1;
        html += `<li>${inline(item[2], describe)}</li>`;
      } else {
        if (list) change("");
        html += `<div>${inline(line, describe)}</div>`;
      }
    }
    if (list) change("");
    return html;
  }

  /** Reads the content of the editor. Every browser builds it a little differently, everything unknown becomes plain text. */
  function toText(root) {
    const lines = [];
    let line = null;
    const begin = (prefix = "") => { line = { prefix, runs: [] }; lines.push(line); };
    const end = () => { if (!line) begin(); line = null; };
    function read(node, bold, strike) {
      const target = node.nodeType === 1 && node.dataset?.reference;
      if (node.nodeType === 3 || target) {
        (target ? `[[${target}]]` : node.textContent).replace(/\u00a0/g, " ").replace(/\u200b/g, "").split("\n").forEach((part, i) => {
          if (i) end();
          if (!part) return;
          if (!line) begin();
          const last = line.runs.at(-1);
          if (last && last.bold === bold && last.strike === strike) last.text += part; else line.runs.push({ text: part, bold, strike });
        });
        return;
      }
      if (node.nodeType !== 1) return;
      const name = node.nodeName, weight = node.style?.fontWeight, decoration = node.style?.textDecorationLine || node.style?.textDecoration || "";
      if (name === "BR") return end();
      bold = weight ? weight === "bold" || Number(weight) >= 600 : bold || name === "B" || name === "STRONG";
      strike = strike || ["S", "STRIKE", "DEL"].includes(name) || decoration.includes("line-through");
      const block = BLOCKS.includes(name), before = lines.length;
      if (block && line && line.runs.length) line = null;
      const begun = line;                         // empty line of the list item around it
      if (name === "LI") {
        const list = node.parentNode, place = [...list.childNodes].filter(x => x.nodeName === "LI").indexOf(node);
        begin(list.nodeName === "OL" ? `${(list.start || 1) + place}. ` : "• ");
      }
      for (const child of node.childNodes) read(child, bold, strike);
      if (!block) return;
      if (lines.length === before && !begun && name !== "UL" && name !== "OL") begin();
      line = null;
    }
    for (const child of root.childNodes) read(child, false, false);
    const marked = ({ text, bold, strike }) => {
      const [, left, core, right] = text.match(/^(\s*)(.*?)(\s*)$/);
      if (!core) return text;
      return left + (strike ? "~~" : "") + (bold ? "**" : "") + core + (bold ? "**" : "") + (strike ? "~~" : "") + right;
    };
    while (lines.length && !lines.at(-1).runs.some(r => r.text.trim())) lines.pop();
    return lines.map(l => (l.prefix + l.runs.map(marked).join("")).trimEnd()).join("\n").replace(/^\n+/, "");
  }
  return { toHtml, toText, plain, reference, refersTo };
})();
