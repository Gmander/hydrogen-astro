import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateRoi,
  normalizeRoiInputs,
  ROI_DEFAULTS,
  formatPayback,
  formatPercent,
} from "../src/lib/roi.mjs";
test("default scenario matches the agreed business formulas", () => {
  const r = calculateRoi();
  assert.equal(r.annualRecoveredHours, 624);
  assert.equal(r.annualLaborValue, 21840);
  assert.equal(r.annualRecurringCost, 3588);
  assert.equal(r.firstYearInvestment, 7588);
  assert.equal(r.firstYearNetBenefit, 14252);
  assert.equal(r.monthlyNetBenefit, 1521);
  assert.equal(formatPayback(r.paybackMonths), "2.6 months");
  assert.equal(formatPercent(r.firstYearRoi), "188%");
});
test("negative benefit is retained and nonpositive monthly benefit has no payback", () => {
  const r = calculateRoi({
    ...ROI_DEFAULTS,
    weeklyHours: 1,
    hourlyCost: 10,
    automationPercentage: 50,
  });
  assert.equal(r.annualLaborValue, 260);
  assert.equal(r.firstYearNetBenefit, -7328);
  assert.ok(r.firstYearRoi < 0);
  assert.equal(r.paybackMonths, null);
  assert.equal(formatPayback(r.paybackMonths), "Not reached");
});
test("zero investment has no infinite ROI", () => {
  const r = calculateRoi({
    ...ROI_DEFAULTS,
    implementationCost: 0,
    monthlyServiceCost: 0,
  });
  assert.equal(r.firstYearRoi, null);
  assert.equal(formatPercent(r.firstYearRoi), "Not applicable");
  assert.equal(r.paybackMonths, 0);
  assert.equal(formatPayback(r.paybackMonths), "Immediate");
});
test("break-even monthly benefit and all-zero input avoid division by zero", () => {
  const r = calculateRoi({
    weeklyHours: 12,
    hourlyCost: 1,
    automationPercentage: 100,
    operatingWeeks: 1,
    implementationCost: 100,
    monthlyServiceCost: 1,
  });
  assert.equal(r.monthlyNetBenefit, 0);
  assert.equal(r.paybackMonths, null);
  const z = calculateRoi(
    Object.fromEntries(Object.keys(ROI_DEFAULTS).map((key) => [key, 0])),
  );
  assert.equal(z.firstYearNetBenefit, 0);
  assert.equal(z.paybackMonths, null);
  assert.equal(z.firstYearRoi, null);
});
test("partial recovery and shorter operating years calculate independently", () => {
  const r = calculateRoi({
    weeklyHours: 10,
    hourlyCost: 50,
    automationPercentage: 25,
    operatingWeeks: 40,
    implementationCost: 1000,
    monthlyServiceCost: 100,
  });
  assert.equal(r.annualRecoveredHours, 100);
  assert.equal(r.annualLaborValue, 5000);
  assert.equal(r.firstYearInvestment, 2200);
  assert.equal(r.firstYearNetBenefit, 2800);
});
test("invalid, negative, blank and extreme input remains finite and bounded", () => {
  for (const value of [-100, "", "nonsense", NaN, Infinity, -Infinity, 1e308]) {
    const inputs = Object.fromEntries(
      Object.keys(ROI_DEFAULTS).map((key) => [key, value]),
    );
    const n = normalizeRoiInputs(inputs);
    assert.ok(n.automationPercentage >= 0 && n.automationPercentage <= 100);
    assert.ok(n.operatingWeeks >= 0 && n.operatingWeeks <= 52);
    for (const result of Object.values(calculateRoi(inputs)))
      assert.ok(result === null || Number.isFinite(result));
  }
  assert.deepEqual(calculateRoi(), calculateRoi(ROI_DEFAULTS));
});
test("near-zero positive denominators do not leak infinite ratios", () => {
  for (const inputs of [
    {
      ...ROI_DEFAULTS,
      implementationCost: Number.MIN_VALUE,
      monthlyServiceCost: 0,
    },
    { ...ROI_DEFAULTS, hourlyCost: Number.MIN_VALUE, monthlyServiceCost: 0 },
  ]) {
    for (const result of Object.values(calculateRoi(inputs)))
      assert.ok(result === null || Number.isFinite(result));
  }
});
