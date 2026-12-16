import DOMPurify from 'dompurify';
import katex from 'katex';
import { common, createLowlight } from 'lowlight';

export const lowlight = createLowlight(common);

const PURIFY_CONFIG = {
  FORBID_TAGS: ['img', 'video', 'audio', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'style', 'link', 'svg', 'math'],
  FORBID_ATTR: ['id', 'srcset'],
  ALLOW_DATA_ATTR: true,
};

/** Sanitizes card HTML (editor output or imported content). */
export function sanitize(html: string): string {
  return DOMPurify.sanitize(html, PURIFY_CONFIG) as string;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/**
 * Converts plain text (CSV / Anki) to card HTML. Turns MathJax/LaTeX delimiters
 * \( \), \[ \], $$ $$ into math nodes and newlines into paragraphs.
 */
export function textToHtml(text: string): string {
  const paras = text.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  return paras
    .map((p) => `<p>${mathify(escapeHtml(p)).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Replaces LaTeX delimiters inside an HTML string with editor math nodes. */
export function mathify(html: string): string {
  const attr = (s: string) => s.replace(/"/g, '&quot;');
  return html
    .replace(/\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$/g, (_, a, b) => `<span data-type="inline-math" data-latex="${attr('\\displaystyle ' + (a ?? b).trim())}"></span>`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, a) => `<span data-type="inline-math" data-latex="${attr(a.trim())}"></span>`);
}

type HastNode = { type: string; value?: string; tagName?: string; properties?: { className?: string[] }; children?: HastNode[] };

function hastToDom(node: HastNode, parent: Node) {
  if (node.type === 'text') parent.appendChild(document.createTextNode(node.value ?? ''));
  else if (node.type === 'element') {
    const el = document.createElement(node.tagName ?? 'span');
    if (node.properties?.className) el.className = node.properties.className.join(' ');
    node.children?.forEach((c) => hastToDom(c, el));
    parent.appendChild(el);
  } else node.children?.forEach((c) => hastToDom(c, parent));
}

/** Renders sanitized card HTML into a container, typesetting math and highlighting code. */
export function renderInto(container: HTMLElement, html: string) {
  container.innerHTML = sanitize(html);
  container.querySelectorAll<HTMLElement>('[data-latex]').forEach((el) => {
    const latex = el.getAttribute('data-latex') ?? '';
    const display = el.getAttribute('data-type') === 'block-math';
    try {
      katex.render(latex, el, { throwOnError: false, displayMode: display });
    } catch {
      el.textContent = latex;
    }
  });
  container.querySelectorAll<HTMLElement>('pre code').forEach((code) => {
    const lang = [...code.classList].find((c) => c.startsWith('language-'))?.slice(9);
    const text = code.textContent ?? '';
    try {
      const tree = lang && lowlight.registered(lang) ? lowlight.highlight(lang, text) : lowlight.highlightAuto(text);
      code.textContent = '';
      hastToDom(tree as HastNode, code);
      code.classList.add('hljs');
    } catch {
      /* leave as plain text */
    }
  });
}

/** Plain-text version of card HTML (for previews, TTS and typed-answer checks). */
export function plainText(html: string): string {
  const doc = new DOMParser().parseFromString(sanitize(html), 'text/html');
  doc.querySelectorAll('[data-latex]').forEach((el) => (el.textContent = el.getAttribute('data-latex') ?? ''));
  doc.querySelectorAll('p, div, li, br, pre, h1, h2, h3').forEach((el) => el.after(doc.createTextNode('\n')));
  return (doc.body.textContent ?? '').replace(/\n{2,}/g, '\n').trim();
}

/** True when the HTML has no visible content. */
export function isEmptyHtml(html: string): boolean {
  return plainText(html).trim() === '' && !/data-latex/.test(html);
}
