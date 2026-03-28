/** Alerts that contradict a high-risk / crisis narrative */
export function isStableHydrologyContradiction(alert) {
  const title = (alert.title || '').toLowerCase();
  const desc = (alert.desc || '').toLowerCase();
  if (title.includes('hydrology stable')) return true;
  if (desc.includes('no immediate hydrology escalation')) return true;
  if (desc.includes('hydrology stable')) return true;
  if (title.includes('hydrology stable') && desc.includes('nominal')) return true;
  return false;
}
