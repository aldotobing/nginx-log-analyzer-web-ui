import type { FilterKey, Filters } from "./types";

const FILTER_QUERY_KEYS: Array<[FilterKey, string]> = [
  ["status", "status"],
  ["ipAddress", "ip"],
  ["method", "method"],
  ["attackType", "attack"],
  ["path", "path"],
  ["referer", "referer"],
  ["from", "from"],
  ["to", "to"],
];

function getParams(search?: string): URLSearchParams | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(search ?? window.location.search);
}

export function readFiltersFromUrl(search?: string): Filters {
  const params = getParams(search);
  if (!params) return {};
  const filters: Filters = {};
  for (const [key, queryKey] of FILTER_QUERY_KEYS) {
    const value = params.get(queryKey);
    if (value) filters[key] = value;
  }
  return filters;
}

function replaceParams(params: URLSearchParams): void {
  if (typeof window === "undefined") return;
  const query = params.toString();
  const hash = window.location.hash;
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${query ? `?${query}` : ""}${hash}`
  );
}

export function writeFiltersToUrl(filters: Filters): void {
  const params = getParams();
  if (!params) return;
  for (const [, queryKey] of FILTER_QUERY_KEYS) params.delete(queryKey);
  for (const [key, queryKey] of FILTER_QUERY_KEYS) {
    const value = filters[key]?.trim();
    if (value) params.set(queryKey, value);
  }
  replaceParams(params);
}

export function clearFiltersFromUrl(): void {
  const params = getParams();
  if (!params) return;
  for (const [, queryKey] of FILTER_QUERY_KEYS) params.delete(queryKey);
  replaceParams(params);
}
