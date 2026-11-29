export function slugify(value: string) {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "item";
}

export function uniqueSlug(base: string, exists: (slug: string) => boolean) {
  const root = slugify(base);
  if (!exists(root)) return root;
  for (let index = 2; index < 500; index += 1) {
    const next = `${root}-${index}`;
    if (!exists(next)) return next;
  }
  return `${root}-${crypto.randomUUID().slice(0, 8)}`;
}

export function newId(prefix: string) {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function nowIso() {
  return new Date().toISOString();
}
