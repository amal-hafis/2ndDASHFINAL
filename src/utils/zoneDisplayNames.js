/** Map backend grid ids (cell_N) to readable labels for UI tables and tooltips. */

const OVERRIDES = {
  36: 'Dwarka Sector 14',
  27: 'South Extension · East',
  14: 'ITO · Ring corridor',
  41: 'Rohini Sector 18',
  8: 'Vasant Kunj · Poorvi',
  52: 'Dwarka Sector 21',
  19: 'Karol Bagh · grid',
  63: 'Mayur Vihar Phase-I',
};

const AREA_POOL = [
  'Dwarka',
  'Rohini',
  'ITO corridor',
  'Karol Bagh',
  'Mayur Vihar',
  'Lajpat Nagar',
  'Pitampura',
  'Saket',
  'Nehru Place',
  'Rajouri Garden',
  'Paschim Vihar',
  'GK-I',
];

export function displayZoneName(cellId) {
  if (cellId == null || cellId === '') return '—';
  const raw = String(cellId).trim();
  const m = /^cell_(\d+)$/i.exec(raw);
  if (!m) return raw;
  const i = parseInt(m[1], 10);
  if (OVERRIDES[i] != null) return OVERRIDES[i];
  const area = AREA_POOL[i % AREA_POOL.length];
  const sector = 1 + ((i * 7) % 22);
  return `${area} · Sector ~${sector}`;
}
