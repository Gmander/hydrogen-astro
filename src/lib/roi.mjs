export const ROI_DEFAULTS = Object.freeze({
  weeklyHours: 15,
  hourlyCost: 35,
  automationPercentage: 80,
  operatingWeeks: 52,
  implementationCost: 4000,
  monthlyServiceCost: 299,
});
// Bounds also prevent arithmetic overflow from pasted or malformed input.
export const ROI_LIMITS = Object.freeze({
  weeklyHours: 1000000,
  hourlyCost: 1000000,
  automationPercentage: 100,
  operatingWeeks: 52,
  implementationCost: 1000000000,
  monthlyServiceCost: 1000000000,
});
/** @param {Record<string, unknown>} [values] */
export function normalizeRoiInputs(values = {}) {
  return Object.fromEntries(
    Object.entries(ROI_DEFAULTS).map(([key, fallback]) => {
      const value = Number(values[key] ?? fallback);
      return [
        key,
        Number.isFinite(value)
          ? Math.min(ROI_LIMITS[key], Math.max(0, value))
          : 0,
      ];
    }),
  );
}
/** @param {Record<string, unknown>} [values] */
export function calculateRoi(values = ROI_DEFAULTS) {
  const inputs = normalizeRoiInputs(values);
  const annualRecoveredHours =
    inputs.weeklyHours *
    (inputs.automationPercentage / 100) *
    inputs.operatingWeeks;
  const annualLaborValue = annualRecoveredHours * inputs.hourlyCost;
  const annualRecurringCost = inputs.monthlyServiceCost * 12;
  const firstYearInvestment = inputs.implementationCost + annualRecurringCost;
  const firstYearNetBenefit = annualLaborValue - firstYearInvestment;
  const monthlyNetBenefit = annualLaborValue / 12 - inputs.monthlyServiceCost;
  // A positive denominator can still be too small for a finite JS ratio.
  const payback =
    monthlyNetBenefit > 0 ? inputs.implementationCost / monthlyNetBenefit : NaN;
  const roi =
    firstYearInvestment > 0
      ? (firstYearNetBenefit / firstYearInvestment) * 100
      : NaN;
  return {
    annualRecoveredHours,
    annualLaborValue,
    annualRecurringCost,
    firstYearInvestment,
    firstYearNetBenefit,
    monthlyNetBenefit,
    paybackMonths: Number.isFinite(payback) ? payback : null,
    firstYearRoi: Number.isFinite(roi) ? roi : null,
  };
}
export const formatMoney = (value) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
export const formatNumber = (value) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
export const formatPercent = (value) =>
  value === null
    ? "Not applicable"
    : `${Math.round(value).toLocaleString("en-US")}%`;
export const formatPayback = (months) =>
  months === null
    ? "Not reached"
    : months === 0
      ? "Immediate"
      : months < 0.1
        ? "< 0.1 months"
        : `${formatNumber(months)} months`;
