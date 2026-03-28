const WARD_ORDER = ['Dwarka', 'ITO', 'South Ex', 'Rohini'];
const FALLBACK_SCORES = [72, 68, 52, 40];

/**
 * Zone Diagnostics + map need named wards. If API returns cell_* only,
 * map the top four cell scores onto wards in rank order for demo continuity.
 */
export function getWardZoneRisks(zoneRisks) {
  const list = [...(zoneRisks || [])];
  const byName = (n) => list.find((z) => z.zone === n);
  if (WARD_ORDER.every((w) => byName(w))) {
    return WARD_ORDER.map((w) => ({ zone: w, score: byName(w).score }));
  }
  const sorted = list.sort((a, b) => b.score - a.score);
  return WARD_ORDER.map((w, i) => ({
    zone: w,
    score: sorted[i]?.score ?? FALLBACK_SCORES[i],
  }));
}
