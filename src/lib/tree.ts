import type { Collection } from './types';

/** Index of live (non-deleted) collections for fast tree queries. */
export class CollectionTree {
  readonly byId = new Map<string, Collection>();
  readonly children = new Map<string | null, Collection[]>();

  constructor(all: Iterable<Collection>) {
    for (const c of all) if (!c.deleted) this.byId.set(c.id, c);
    for (const c of this.byId.values()) {
      // Orphans (parent deleted or missing) are shown at the root so nothing is ever lost.
      const parent = c.parentId && this.byId.has(c.parentId) ? c.parentId : null;
      const list = this.children.get(parent) ?? [];
      list.push(c);
      this.children.set(parent, list);
    }
    for (const list of this.children.values()) {
      list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    }
  }

  childrenOf(id: string | null): Collection[] {
    return this.children.get(id) ?? [];
  }

  /** The collection id plus every descendant id. */
  subtreeIds(id: string): Set<string> {
    const out = new Set<string>();
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop()!;
      if (out.has(cur)) continue;
      out.add(cur);
      for (const ch of this.childrenOf(cur)) stack.push(ch.id);
    }
    return out;
  }

  /** Ancestors from root to the collection itself (inclusive). */
  path(id: string): Collection[] {
    const out: Collection[] = [];
    const seen = new Set<string>();
    let cur = this.byId.get(id);
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      out.unshift(cur);
      cur = cur.parentId ? this.byId.get(cur.parentId) : undefined;
    }
    return out;
  }

  /** Whether `id` may be moved under `newParent` (null = root). */
  canMove(id: string, newParent: string | null): boolean {
    if (newParent === null) return true;
    return !this.subtreeIds(id).has(newParent);
  }

  /** Inherited text-to-speech language. */
  ttsLang(id: string | null): string | null {
    if (!id) return null;
    const p = this.path(id);
    for (let i = p.length - 1; i >= 0; i--) if (p[i].ttsLang) return p[i].ttsLang;
    return null;
  }

  /** Depth-first flattened list, useful for <select> pickers. */
  flatten(): { c: Collection; depth: number }[] {
    const out: { c: Collection; depth: number }[] = [];
    const walk = (parent: string | null, depth: number) => {
      for (const c of this.childrenOf(parent)) {
        out.push({ c, depth });
        walk(c.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }

  nextOrder(parent: string | null): number {
    const list = this.childrenOf(parent);
    return list.length ? Math.max(...list.map((c) => c.order)) + 1 : 0;
  }
}
