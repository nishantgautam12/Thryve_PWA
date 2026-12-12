export const SALON_HERO_IMAGE =
  "https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1200&q=80";

const CATEGORY_IMAGES: Record<string, string> = {
  hair: "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=640&q=80",
  beard: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=640&q=80",
  skin: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=640&q=80",
  facial: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=640&q=80",
  combo: "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=640&q=80",
};

export function getCategoryImage(category: string): string {
  const normalized = category.toLowerCase();
  if (normalized.includes("beard") || normalized.includes("shave")) return CATEGORY_IMAGES.beard;
  if (normalized.includes("skin") || normalized.includes("facial") || normalized.includes("spa")) return CATEGORY_IMAGES.skin;
  if (normalized.includes("combo") || normalized.includes("package")) return CATEGORY_IMAGES.combo;
  return CATEGORY_IMAGES.hair;
}

export function getInitials(name?: string, fallback = "T"): string {
  if (!name?.trim()) return fallback;
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

