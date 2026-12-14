/** Fungsi murni untuk pohon kategori (tanpa akses DB, mudah dites). */

export type CategoryRow = {
  categoryId: number;
  parentId: number | null;
  categoryName: string;
  sortOrder: number;
  isActive: number;
};

export type CategoryNode<T extends CategoryRow = CategoryRow> = T & {
  depth: number;
  path: string;
  /** Aktif secara efektif: dirinya dan semua leluhurnya aktif. */
  effectiveActive: boolean;
  children: CategoryNode<T>[];
};

const bySort = (a: CategoryRow, b: CategoryRow) =>
  a.sortOrder - b.sortOrder || a.categoryName.localeCompare(b.categoryName);

export function buildCategoryTree<T extends CategoryRow>(rows: T[]): CategoryNode<T>[] {
  const childrenOf = new Map<number | null, T[]>();
  for (const row of rows) {
    const list = childrenOf.get(row.parentId) ?? [];
    list.push(row);
    childrenOf.set(row.parentId, list);
  }
  const build = (parentId: number | null, depth: number, parentPath: string, parentActive: boolean, seen: Set<number>): CategoryNode<T>[] =>
    (childrenOf.get(parentId) ?? [])
      .slice()
      .sort(bySort)
      .filter((row) => !seen.has(row.categoryId))
      .map((row) => {
        const path = parentPath ? `${parentPath} > ${row.categoryName}` : row.categoryName;
        const effectiveActive = parentActive && row.isActive === 1;
        const nextSeen = new Set(seen).add(row.categoryId);
        return {
          ...row,
          depth,
          path,
          effectiveActive,
          children: build(row.categoryId, depth + 1, path, effectiveActive, nextSeen),
        };
      });
  return build(null, 0, "", true, new Set());
}

/** Pohon diratakan dalam urutan tampil (pre-order). */
export function flattenTree<T extends CategoryRow>(nodes: CategoryNode<T>[]): CategoryNode<T>[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children)]);
}

/** Semua id keturunan (tidak termasuk dirinya). */
export function getDescendantIds(rows: CategoryRow[], categoryId: number): Set<number> {
  const result = new Set<number>();
  const stack = [categoryId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const row of rows) {
      if (row.parentId === current && !result.has(row.categoryId)) {
        result.add(row.categoryId);
        stack.push(row.categoryId);
      }
    }
  }
  return result;
}

/** True jika memindah `categoryId` ke bawah `newParentId` membuat siklus. */
export function wouldCreateCycle(rows: CategoryRow[], categoryId: number, newParentId: number | null): boolean {
  if (newParentId === null) return false;
  if (newParentId === categoryId) return true;
  return getDescendantIds(rows, categoryId).has(newParentId);
}
