import { describe, expect, it } from "vitest";
import { buildCategoryTree, flattenTree, getDescendantIds, wouldCreateCycle, type CategoryRow } from "@/lib/category-tree";

const rows: CategoryRow[] = [
  { categoryId: 1, parentId: null, categoryName: "Exploring", sortOrder: 1, isActive: 1 },
  { categoryId: 2, parentId: 1, categoryName: "Planet A", sortOrder: 2, isActive: 1 },
  { categoryId: 3, parentId: 1, categoryName: "Planet B", sortOrder: 1, isActive: 1 },
  { categoryId: 4, parentId: 2, categoryName: "Area 1", sortOrder: 1, isActive: 1 },
  { categoryId: 5, parentId: null, categoryName: "Endgame", sortOrder: 2, isActive: 0 },
  { categoryId: 6, parentId: 5, categoryName: "MOC", sortOrder: 1, isActive: 1 },
];

describe("pohon kategori", () => {
  it("membangun pohon terurut dengan path dan kedalaman", () => {
    const flat = flattenTree(buildCategoryTree(rows));
    expect(flat.map((n) => n.path)).toEqual([
      "Exploring",
      "Exploring > Planet B",
      "Exploring > Planet A",
      "Exploring > Planet A > Area 1",
      "Endgame",
      "Endgame > MOC",
    ]);
    expect(flat.find((n) => n.categoryId === 4)?.depth).toBe(2);
  });

  it("anak dari kategori nonaktif ikut nonaktif secara efektif", () => {
    const flat = flattenTree(buildCategoryTree(rows));
    expect(flat.find((n) => n.categoryId === 6)?.effectiveActive).toBe(false);
    expect(flat.find((n) => n.categoryId === 4)?.effectiveActive).toBe(true);
  });

  it("mencari semua keturunan", () => {
    expect([...getDescendantIds(rows, 1)].sort()).toEqual([2, 3, 4]);
    expect(getDescendantIds(rows, 4).size).toBe(0);
  });

  it("mendeteksi siklus saat memindah kategori", () => {
    expect(wouldCreateCycle(rows, 1, 1)).toBe(true);
    expect(wouldCreateCycle(rows, 1, 4)).toBe(true);
    expect(wouldCreateCycle(rows, 2, 3)).toBe(false);
    expect(wouldCreateCycle(rows, 4, null)).toBe(false);
  });
});
