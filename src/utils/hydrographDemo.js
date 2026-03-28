/**
 * Severe storm curve for demos: rain peaks ~25 mm/h in the first 3 hours;
 * cumulative system stress starts at baseline (~45%) and rises past 100% by hour 3–4.
 */
export function buildCrisisStormHydrograph({ baselineStress = 45 } = {}) {
  const base = Math.min(78, Math.max(32, Number(baselineStress)));
  const hours = 13;
  /** Additive ramp so low baselines still cross ~100% by +3h … +4h */
  const stressRamp = [0, 14, 35, 68, 78, 80, 79, 77, 74, 72, 70, 68, 66];
  const rows = [];
  for (let h = 0; h < hours; h++) {
    let rainfallMm;
    if (h === 0) rainfallMm = 22;
    else if (h === 1) rainfallMm = 25;
    else if (h === 2) rainfallMm = 23;
    else rainfallMm = Math.max(0, 14 - (h - 2) * 2.5);

    const stress = Math.min(115, Math.round((base + stressRamp[h]) * 10) / 10);
    rows.push({
      hour: `+${h}h`,
      rainfallMm: Math.round(rainfallMm * 100) / 100,
      cumulativeStress: stress,
    });
  }
  return rows;
}

/** @deprecated alias — Monsoon preset uses the same crisis curve */
export function buildMonsoonStressHydrograph(opts) {
  return buildCrisisStormHydrograph(opts ?? { baselineStress: 45 });
}
