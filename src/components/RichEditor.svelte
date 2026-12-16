<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { Editor } from '@tiptap/core';
  import StarterKit from '@tiptap/starter-kit';
  import { Color, TextStyle } from '@tiptap/extension-text-style';
  import Highlight from '@tiptap/extension-highlight';
  import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
  import Mathematics from '@tiptap/extension-mathematics';
  import katex from 'katex';
  import { app } from '../lib/app.svelte';
  import { lowlight } from '../lib/content';
  import Modal from './Modal.svelte';

  let { value = $bindable(''), label }: { value: string; label: string } = $props();

  let host: HTMLDivElement | undefined = $state();
  let editor: Editor | undefined = $state();
  let tick = $state(0); // bumps on every transaction so toolbar state refreshes
  let palette = $state<'color' | 'highlight' | null>(null);

  // Math dialog state
  let mathOpen = $state(false);
  let mathLatex = $state('');
  let mathMode = $state<'inline' | 'block'>('inline');
  let mathPos = $state<number | null>(null);
  let mathPreview: HTMLDivElement | undefined = $state();

  const COLORS = ['#e03131', '#f08c00', '#2f9e44', '#1c7ed6', '#7048e8', '#c2255c', '#495057'];
  const HIGHLIGHTS = ['#fff3bf', '#d3f9d8', '#d0ebff', '#ffdeeb', '#e5dbff'];
  const LANGS = ['plaintext', 'python', 'javascript', 'typescript', 'java', 'c', 'cpp', 'csharp', 'go', 'rust', 'sql', 'bash', 'html', 'css', 'json', 'r', 'php', 'ruby', 'kotlin', 'swift'];

  function openMath(mode: 'inline' | 'block', latex = '', pos: number | null = null) {
    mathMode = mode;
    mathLatex = latex;
    mathPos = pos;
    mathOpen = true;
  }

  function applyMath() {
    if (!editor) return;
    const latex = mathLatex.trim();
    const chain = editor.chain().focus();
    if (mathPos !== null) {
      if (!latex) chain.setNodeSelection(mathPos).deleteSelection().run();
      else if (mathMode === 'inline') chain.setNodeSelection(mathPos).updateInlineMath({ latex }).run();
      else chain.setNodeSelection(mathPos).updateBlockMath({ latex }).run();
    } else if (latex) {
      if (mathMode === 'inline') chain.insertInlineMath({ latex }).run();
      else chain.insertBlockMath({ latex }).run();
    }
    mathOpen = false;
  }

  $effect(() => {
    if (mathPreview) katex.render(mathLatex || '\\;', mathPreview, { throwOnError: false, displayMode: mathMode === 'block' });
  });

  onMount(() => {
    editor = new Editor({
      element: host!,
      content: value,
      extensions: [
        StarterKit.configure({ codeBlock: false, link: false, heading: { levels: [2, 3] } }),
        TextStyle,
        Color,
        Highlight.configure({ multicolor: true }),
        CodeBlockLowlight.configure({ lowlight, defaultLanguage: 'plaintext' }),
        Mathematics.configure({
          katexOptions: { throwOnError: false },
          inlineOptions: { onClick: (node, pos) => openMath('inline', node.attrs.latex, pos) },
          blockOptions: { onClick: (node, pos) => openMath('block', node.attrs.latex, pos) },
        }),
      ],
      editorProps: { attributes: { class: 'card-content editor-area', 'aria-label': label } },
      onTransaction: () => tick++,
      onUpdate: ({ editor }) => {
        value = editor.isEmpty ? '' : editor.getHTML();
      },
    });
  });

  // External value changes (e.g. form reset).
  $effect(() => {
    const v = value;
    if (editor && v !== (editor.isEmpty ? '' : editor.getHTML())) editor.commands.setContent(v || '', { emitUpdate: false });
  });

  onDestroy(() => editor?.destroy());

  const is = (name: string, attrs?: Record<string, unknown>) => {
    void tick;
    return editor?.isActive(name, attrs) ?? false;
  };
  const codeLang = $derived.by(() => {
    void tick;
    return (editor?.getAttributes('codeBlock').language as string) || 'plaintext';
  });

  type Btn = { key: string; label: string; text: string; run: () => void; active?: () => boolean; style?: string };
  const buttons: Btn[] = [
    { key: 'bold', label: 'ed_bold', text: 'B', style: 'font-weight:800', run: () => editor?.chain().focus().toggleBold().run(), active: () => is('bold') },
    { key: 'italic', label: 'ed_italic', text: 'I', style: 'font-style:italic;font-family:serif', run: () => editor?.chain().focus().toggleItalic().run(), active: () => is('italic') },
    { key: 'underline', label: 'ed_underline', text: 'U', style: 'text-decoration:underline', run: () => editor?.chain().focus().toggleUnderline().run(), active: () => is('underline') },
    { key: 'strike', label: 'ed_strike', text: 'S', style: 'text-decoration:line-through', run: () => editor?.chain().focus().toggleStrike().run(), active: () => is('strike') },
  ];
  const buttons2: Btn[] = [
    { key: 'bullets', label: 'ed_bullets', text: '•≡', run: () => editor?.chain().focus().toggleBulletList().run(), active: () => is('bulletList') },
    { key: 'numbers', label: 'ed_numbers', text: '1.', run: () => editor?.chain().focus().toggleOrderedList().run(), active: () => is('orderedList') },
    { key: 'icode', label: 'ed_inlineCode', text: '`x`', style: 'font-family:monospace', run: () => editor?.chain().focus().toggleCode().run(), active: () => is('code') },
    { key: 'code', label: 'ed_code', text: '{ }', style: 'font-family:monospace', run: () => editor?.chain().focus().toggleCodeBlock().run(), active: () => is('codeBlock') },
    { key: 'math', label: 'ed_math', text: '∑', run: () => openMath('inline') },
    { key: 'bmath', label: 'ed_blockMath', text: '∫', run: () => openMath('block') },
    { key: 'clear', label: 'ed_clear', text: '⌫', run: () => editor?.chain().focus().unsetAllMarks().clearNodes().run() },
  ];
</script>

<div class="editor">
  <div class="toolbar" role="toolbar" aria-label={label}>
    {#each buttons as b (b.key)}
      <button type="button" class="tb" class:on={b.active?.()} title={app.t(b.label as never)} aria-label={app.t(b.label as never)} style={b.style} onmousedown={(e) => e.preventDefault()} onclick={b.run}>{b.text}</button>
    {/each}
    <span class="pal-wrap">
      <button type="button" class="tb" title={app.t('ed_color')} aria-label={app.t('ed_color')} onmousedown={(e) => e.preventDefault()} onclick={() => (palette = palette === 'color' ? null : 'color')}>
        <span style="border-bottom:3px solid #e03131;font-weight:700">A</span>
      </button>
      <button type="button" class="tb" title={app.t('ed_highlight')} aria-label={app.t('ed_highlight')} onmousedown={(e) => e.preventDefault()} onclick={() => (palette = palette === 'highlight' ? null : 'highlight')}>
        <span style="background:#fff3bf;padding:0 3px;font-weight:700">H</span>
      </button>
      {#if palette}
        <div class="palette">
          {#each palette === 'color' ? COLORS : HIGHLIGHTS as c}
            <button
              type="button"
              class="swatch"
              style="background:{c}"
              aria-label={c}
              onmousedown={(e) => e.preventDefault()}
              onclick={() => {
                if (palette === 'color') editor?.chain().focus().setColor(c).run();
                else editor?.chain().focus().toggleHighlight({ color: c }).run();
                palette = null;
              }}
            ></button>
          {/each}
          <button
            type="button"
            class="swatch none"
            aria-label="none"
            onmousedown={(e) => e.preventDefault()}
            onclick={() => {
              if (palette === 'color') editor?.chain().focus().unsetColor().run();
              else editor?.chain().focus().unsetHighlight().run();
              palette = null;
            }}>✕</button
          >
        </div>
      {/if}
    </span>
    {#each buttons2 as b (b.key)}
      <button type="button" class="tb" class:on={b.active?.()} title={app.t(b.label as never)} aria-label={app.t(b.label as never)} style={b.style} onmousedown={(e) => e.preventDefault()} onclick={b.run}>{b.text}</button>
    {/each}
    {#if is('codeBlock')}
      <select
        class="lang"
        aria-label={app.t('ed_codeLang')}
        value={codeLang}
        onchange={(e) => editor?.chain().focus().updateAttributes('codeBlock', { language: (e.currentTarget as HTMLSelectElement).value }).run()}
      >
        {#each LANGS as l}<option value={l}>{l}</option>{/each}
      </select>
    {/if}
  </div>
  <div bind:this={host}></div>
</div>

<Modal bind:open={mathOpen} title={app.t(mathMode === 'inline' ? 'ed_math' : 'ed_blockMath')}>
  <form id="math-form" onsubmit={(e) => (e.preventDefault(), applyMath())}>
    <textarea class="input mono" rows="3" bind:value={mathLatex} placeholder={app.t('ed_mathPrompt')}></textarea>
  </form>
  <div class="math-preview" bind:this={mathPreview}></div>
  {#snippet actions()}
    <button class="btn" type="button" onclick={() => (mathOpen = false)}>{app.t('cancel')}</button>
    <button class="btn primary" type="submit" form="math-form">{app.t('save')}</button>
  {/snippet}
</Modal>

<style>
  .editor {
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
  }
  .editor:focus-within {
    border-color: var(--accent);
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    padding: 4px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-2);
    border-radius: 12px 12px 0 0;
    position: relative;
  }
  .tb {
    min-width: 36px;
    height: 36px;
    border: none;
    background: transparent;
    border-radius: 7px;
    cursor: pointer;
    font-size: 0.95rem;
    padding: 0 6px;
  }
  .tb:hover {
    background: var(--border);
  }
  .tb.on {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .pal-wrap {
    position: relative;
    display: inline-flex;
  }
  .palette {
    position: absolute;
    top: 40px;
    left: 0;
    z-index: 5;
    display: flex;
    gap: 6px;
    padding: 8px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: var(--shadow);
  }
  .swatch {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 1px solid rgba(0, 0, 0, 0.15);
    cursor: pointer;
  }
  .swatch.none {
    background: var(--surface);
    font-size: 0.8rem;
  }
  .lang {
    height: 36px;
    border-radius: 7px;
    border: 1px solid var(--border);
    background: var(--surface);
  }
  :global(.editor-area) {
    min-height: 90px;
    padding: 0.75rem 0.9rem;
    outline: none;
  }
  :global(.editor-area [data-type='inline-math']),
  :global(.editor-area [data-type='block-math']) {
    cursor: pointer;
    border-radius: 4px;
  }
  :global(.editor-area [data-type='inline-math']:hover),
  :global(.editor-area [data-type='block-math']:hover) {
    background: var(--accent-soft);
  }
  .mono {
    font-family: ui-monospace, Menlo, Consolas, monospace;
  }
  .math-preview {
    min-height: 2.5em;
    padding: 0.75rem;
    margin-top: 0.5rem;
    background: var(--surface-2);
    border-radius: 10px;
    text-align: center;
    overflow-x: auto;
  }
</style>
