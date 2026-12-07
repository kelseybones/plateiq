// Weight and height units. Weights are always stored in lb and heights in cm;
// a profile's `units` ("metric" | "imperial") only changes how they're shown and typed.

const LB_PER_KG = 2.20462262;
const r1 = (n) => Math.round(n * 10) / 10;

const weightUnit = (units) => (units === "metric" ? "kg" : "lb");
// lb → number in the user's unit (1 decimal)
const lbTo = (lb, units) => r1(units === "metric" ? +lb / LB_PER_KG : +lb);
// typed value in the user's unit → lb
const toLb = (v, units) => r1(units === "metric" ? +v * LB_PER_KG : +v);
const toDisplayWeight = (lb, units) => (lb == null || lb === "" ? "" : String(lbTo(lb, units)));
const fromDisplayWeight = toLb;
const fmtWeight = (lb, units) => (lb == null || lb === "" ? "—" : `${lbTo(lb, units)} ${weightUnit(units)}`);

const cmToFtIn = (cm) => { const total = Math.round(+cm / 2.54); return [Math.floor(total / 12), total % 12]; };
const ftInToCm = (ft, inch) => Math.round(((+ft || 0) * 12 + (+inch || 0)) * 2.54);
const fmtHeight = (cm, units) => {
  if (!cm) return "—";
  if (units === "metric") return `${Math.round(cm)} cm`;
  const [ft, inch] = cmToFtIn(cm);
  return `${ft}′ ${inch}″`;
};

// The healthy fat-loss pace, in words
const healthyPace = (units) => (units === "metric" ? "about 0.5 kg a week" : "about 1 lb a week");
const shortPace = (units) => (units === "metric" ? "~0.5 KG/WEEK" : "~1 LB/WEEK");

export { LB_PER_KG, weightUnit, lbTo, toLb, toDisplayWeight, fromDisplayWeight, fmtWeight, cmToFtIn, ftInToCm, fmtHeight, healthyPace, shortPace };
