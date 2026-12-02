/**
 * The legal pages' text (WordPress > תוכן האתר > עמודים משפטיים) is saved as lines, without paragraphs: shown as it
 * is, the browser runs it all together. Here every line on its own in bold becomes a heading and every other line
 * its own paragraph (rejects doc, section 11); lists and text that already has paragraphs are kept as they are.
 */
export function legalHtml(body: string): string {
  if (!body || /<(p|h[1-6])[\s>]/i.test(body)) return body;
  const out: string[] = [];
  let list: string[] | null = null;
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (list) {
      list.push(line);
      if (/<\/(ul|ol)>\s*$/i.test(line)) { out.push(list.join("\n")); list = null; }
      continue;
    }
    if (!line || line === "&nbsp;") continue;
    if (/^<(ul|ol)[\s>]/i.test(line)) {
      list = [line];
      if (/<\/(ul|ol)>\s*$/i.test(line)) { out.push(line); list = null; }
      continue;
    }
    const heading = line.match(/^<(b|strong)>([\s\S]*?)<\/\1>$/i);
    out.push(heading ? `<h2>${heading[2]}</h2>` : `<p>${line}</p>`);
  }
  if (list) out.push(list.join("\n"));
  return out.join("\n");
}
