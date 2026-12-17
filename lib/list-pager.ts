export const LIST_PAGE_SIZE = 20;

/** Pure paging maths, kept separate from the component so it can be tested without a browser. */
export function pageWindow(total: number, page: number, size = LIST_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(Math.max(0, total) / size)), current = Math.min(Math.max(0, Math.trunc(page) || 0), pages - 1);
  const start = current * size, end = Math.min(total, start + size);
  return { pages, page: current, start, end, from: total ? start + 1 : 0, to: Math.max(0, end) };
}