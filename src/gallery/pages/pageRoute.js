// The route through the pages of a Profile page. Every group is a row: it opens
// with the page that explains it, and its loose works lie beside that. The
// next page is always the one after this, so a visitor who keeps going sees
// everything; Down and Up go straight to the opening page of another group.
export function pageRoute(groups, index) {
  const group = groups.findIndex(item => item.pages.includes(index));
  const row = groups[group].pages, column = row.indexOf(index);
  const last = groups.at(-1).pages.at(-1);
  return {
    group,
    column,
    next: index < last ? index + 1 : null,
    previous: index > 0 ? index - 1 : null,
    down: groups[group + 1]?.pages[0] ?? null,
    up: column > 0 ? row[0] : groups[group - 1]?.pages[0] ?? null,
  };
}

// The pages one step away, and the ones that show their edge above and below.
// `shown` holds, per group, the page that lies in line with the current one.
export function pagesAround(groups, shown, index) {
  const { group, next, previous, down, up } = pageRoute(groups, index);
  const near = [index, next, previous, down, up, shown[group - 1], shown[group + 1]];
  return [...new Set(near.filter(page => page !== null && page !== undefined))].sort((a, b) => a - b);
}

// Where a page lies from the current one, in whole pages. Pages that are not
// mounted take no room, so a long jump does not cross empty places.
export function pagePlace(groups, shown, mounted, index, page) {
  const groupOf = item => groups.findIndex(group => group.pages.includes(item));
  const group = groupOf(page), current = groupOf(index);
  const row = mounted.filter(item => groupOf(item) === group);
  const line = group === current ? index : shown[group];
  return { x: row.indexOf(page) - row.indexOf(line), y: group - current };
}
