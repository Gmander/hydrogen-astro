import {
  calculateRoi,
  formatMoney,
  formatNumber,
  formatPercent,
  formatPayback,
} from "../lib/roi.mjs";
const calculator = document.querySelector<HTMLElement>("[data-roi-calculator]");
if (calculator) {
  const form = calculator.querySelector<HTMLFormElement>("form")!;
  const inputs = Array.from(form.querySelectorAll<HTMLInputElement>("input"));
  const error = form.querySelector<HTMLElement>(".input-error")!;
  const announcement = calculator.querySelector<HTMLElement>(
    "[data-roi-announcement]",
  )!;
  let announceTimer: ReturnType<typeof setTimeout>;
  const update = () => {
    let valid = true;
    for (const input of inputs) {
      const invalid = !input.validity.valid;
      input.setAttribute("aria-invalid", String(invalid));
      valid = valid && !invalid;
    }
    error.hidden = valid;
    clearTimeout(announceTimer);
    if (!valid) return;
    const values = Object.fromEntries(
      inputs.map((input) => [input.name, input.valueAsNumber]),
    );
    const result = calculateRoi(values);
    const formatted: Record<string, string> = {
      annualRecoveredHours: formatNumber(result.annualRecoveredHours),
      annualLaborValue: formatMoney(result.annualLaborValue),
      annualRecurringCost: formatMoney(result.annualRecurringCost),
      firstYearInvestment: formatMoney(result.firstYearInvestment),
      firstYearNetBenefit: formatMoney(result.firstYearNetBenefit),
      paybackMonths: formatPayback(result.paybackMonths),
      firstYearRoi: formatPercent(result.firstYearRoi),
    };
    calculator
      .querySelectorAll<HTMLElement>("[data-output]")
      .forEach((output) => {
        output.textContent = formatted[output.dataset.output!];
      });
    calculator
      .querySelector<HTMLElement>(".primary-result")!
      .classList.toggle("is-negative", result.firstYearNetBenefit < 0);
    calculator.querySelector<HTMLElement>("[data-benefit-note]")!.textContent =
      result.firstYearNetBenefit < 0
        ? "Estimated first-year costs exceed recovered labor value"
        : "Recovered labor value, less first-year investment";
    calculator.querySelector<HTMLElement>("[data-payback-note]")!.textContent =
      result.paybackMonths === null
        ? "Payback is not reached because ongoing costs equal or exceed the monthly recovered value."
        : "Payback uses monthly recovered labor value after ongoing costs.";
    const maximum = Math.max(
      result.annualLaborValue,
      result.firstYearInvestment,
      1,
    );
    calculator.querySelector<HTMLElement>(".bar-value")!.style.width =
      `${(result.annualLaborValue / maximum) * 100}%`;
    calculator.querySelector<HTMLElement>(".bar-investment")!.style.width =
      `${(result.firstYearInvestment / maximum) * 100}%`;
    announceTimer = setTimeout(() => {
      announcement.textContent = `Estimate updated. Annual recovered hours: ${formatted.annualRecoveredHours}. First-year net benefit: ${formatted.firstYearNetBenefit}. Payback: ${formatted.paybackMonths}. ROI: ${formatted.firstYearRoi}.`;
    }, 250);
  };
  form.addEventListener("input", update);
  form.addEventListener("reset", (event) => {
    event.preventDefault();
    inputs.forEach((input) => {
      input.value = input.defaultValue;
    });
    update();
  });
  form.addEventListener("submit", (event) => event.preventDefault());
}
