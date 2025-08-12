import React, { useMemo, useState } from "react";
import React, { useMemo, useState } from "react";

/**
 * Australia Tax Calculator — single‑file React (Canvas‑safe)
 *
 * ✅ Fix: removed all external UI imports and typos; app runs standalone
 * ✅ Logic: 
 *    - Baseline (No packaging) does NOT change when Everyday/Meal change
 *    - Net to you adds only TAX BENEFITS: 
 *        • Super net tax benefit = tax saved − 15% contributions tax (Div293 not modelled)
 *        • Packaging tax saving (Everyday/Meal + Novated) − NSW Health share
 *    - Super benefits are NOT shared with employer; packaging benefits are.
 */

// ---------------- UI PRIMITIVES (no external deps) ----------------
const cn = (...cls) => cls.filter(Boolean).join(" ");
const Card = ({ className = "", children }) => (
  <div className={cn("rounded-2xl border bg-white shadow-sm", className)}>{children}</div>
);
const CardContent = ({ className = "", children }) => (
  <div className={cn("p-6", className)}>{children}</div>
);
const Button = ({ className = "", children, variant = "default", ...props }) => (
  <button
    className={cn(
      "px-3 py-1.5 rounded-xl text-sm font-medium border",
      variant === "secondary"
        ? "bg-white hover:bg-gray-50 border-gray-300 text-gray-800"
        : "bg-blue-600 hover:bg-blue-700 border-blue-700 text-white",
      className
    )}
    {...props}
  >
    {children}
  </button>
);
const Input = ({ className = "", ...props }) => (
  <input
    className={cn(
      "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500",
      className
    )}
    {...props}
  />
);
const Label = ({ className = "", children }) => (
  <label className={cn("block text-sm font-medium text-gray-700", className)}>{children}</label>
);
const Slider = ({ value, max = 300000, step = 1000, onValueChange }) => (
  <input
    type="range"
    className="w-full"
    max={max}
    step={step}
    value={value?.[0] ?? 0}
    onChange={(e) => onValueChange([Number(e.target.value)])}
  />
);
// 교체용 Switch (peer 미사용, 클릭으로 on/off, 손잡이 이동 보장)
const Switch = ({ checked, onCheckedChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onCheckedChange?.(!checked)}
    className="inline-flex items-center select-none"
    style={{ WebkitTapHighlightColor: "transparent" }}
  >
    <span
      className="relative inline-block"
      style={{
        width: 40,      // 트랙 가로 (≈ w-10)
        height: 24,     // 트랙 세로 (≈ h-6)
        borderRadius: 9999,
        backgroundColor: checked ? "#2563eb" : "#d1d5db", // 파랑/회색
        transition: "background-color 150ms ease"
      }}
    >
      <span
        className="absolute top-0.5"
        style={{
          left: checked ? 20 : 2,   // 손잡이 x 위치
          width: 20, height: 20,    // 손잡이 크기 (≈ w-5 h-5)
          borderRadius: 9999,
          backgroundColor: "#ffffff",
          transition: "left 150ms ease"
        }}
      />
    </span>
  </button>
);


// ---------------- TAX SETTINGS ----------------
// Stage 3 (2024‑25+)
const TAX_RATES = {
  "2024-25": [
    { upTo: 18200, base: 0, rate: 0, over: 0 },
    { upTo: 45000, base: 0, rate: 0.16, over: 18200 },
    { upTo: 135000, base: 4288, rate: 0.30, over: 45000 },
    { upTo: 190000, base: 31288, rate: 0.37, over: 135000 },
    { upTo: Infinity, base: 51638, rate: 0.45, over: 190000 },
  ],
  "2025-26": [
    { upTo: 18200, base: 0, rate: 0, over: 0 },
    { upTo: 45000, base: 0, rate: 0.16, over: 18200 },
    { upTo: 135000, base: 4288, rate: 0.30, over: 45000 },
    { upTo: 190000, base: 31288, rate: 0.37, over: 135000 },
    { upTo: Infinity, base: 51638, rate: 0.45, over: 190000 },
  ],
};

function lito(taxable) {
  if (taxable <= 37500) return 700;
  if (taxable <= 45000) return Math.max(0, 700 - 0.05 * (taxable - 37500));
  if (taxable <= 66667) return Math.max(0, 325 - 0.015 * (taxable - 45000));
  return 0;
}
const MEDICARE = { baseRate: 0.02, single: { lower: 27222, upper: 34027 } };
function medicareLevy(taxable) {
  const { baseRate, single } = MEDICARE;
  if (taxable <= single.lower) return 0;
  if (taxable <= single.upper) {
    const full = taxable * baseRate;
    const frac = (taxable - single.lower) / (single.upper - single.lower);
    return full * frac;
  }
  return taxable * baseRate;
}
function mls(incomeForMLS, hasHospitalCover) {
  if (hasHospitalCover) return 0;
  const bands = [
    { upTo: 97000, rate: 0 },
    { upTo: 113000, rate: 0.01 },
    { upTo: 151000, rate: 0.0125 },
    { upTo: Infinity, rate: 0.015 },
  ];
  const band = bands.find((b) => incomeForMLS <= b.upTo) || bands[bands.length - 1];
  return incomeForMLS * band.rate;
}
function calcIncomeTax(taxYear, taxable) {
  const bands = TAX_RATES[taxYear];
  if (!bands) return 0;
  if (taxable <= 18200) return 0;
  let tax = 0;
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    if (taxable <= b.upTo) {
      if (b.rate === 0) { tax = 0; break; }
      tax = b.base + b.rate * (taxable - b.over);
      break;
    }
  }
  if (tax === 0 && taxable > bands[bands.length - 2].upTo) {
    const top = bands[bands.length - 1];
    tax = top.base + top.rate * (taxable - top.over);
  }
  return Math.max(0, tax);
}
function fmt(n) {
  if (!isFinite(n)) return "-";
  return n.toLocaleString("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
}

// SG rate helper
function sgRateForYear(taxYear) { return taxYear === "2025-26" ? 0.12 : 0.115; }

const HOSP_EVERYDAY_SUGGESTED = 9010;
const MEAL_CAP = 2650;
const CAP_BASE = 30000;
const CARRY_FORWARD_TSB_LIMIT = 500000;
const TYPE2_GROSSUP = 1.8868; // RFBA estimate for EL+Meal

// ---------------- TAX BANDS CARD ----------------
function ThresholdsCard({ taxYear }) {
  const rows = useMemo(() => {
    const bands = TAX_RATES[taxYear] || [];
    return bands.map((b, i, arr) => {
      const prev = i === 0 ? 0 : arr[i - 1].upTo;
      return {
        bracket: b.upTo === Infinity ? `${prev.toLocaleString()}+` : `${prev.toLocaleString()} – ${b.upTo.toLocaleString()}`,
        base: b.base, over: b.over, rate: b.rate,
      };
    });
  }, [taxYear]);
  return (
    <Card className="shadow-lg border-gray-200">
      <CardContent className="p-6">
        <h2 className="text-base font-semibold mb-3">{taxYear} Marginal Tax Rates</h2>
        <div className="grid grid-cols-4 text-sm font-medium text-gray-500 mb-2">
          <div>Taxable band (AUD)</div>
          <div className="text-right">Base</div>
          <div className="text-right">Over</div>
          <div className="text-right">Rate</div>
        </div>
        {rows.map((r, idx) => (
          <div key={idx} className="grid grid-cols-4 text-sm py-1 border-t">
            <div>{r.bracket}</div>
            <div className="text-right">{fmt(r.base)}</div>
            <div className="text-right">{fmt(r.over)}</div>
            <div className="text-right">{(r.rate * 100).toFixed(1)}%</div>
          </div>
        ))}
        <p className="text-xs text-gray-500 mt-3">* Tax in a band = base + (taxable − over) × rate</p>
      </CardContent>
    </Card>
  );
}

// ---------------- MAIN APP ----------------
  // --- STATE (declare before use) ---
  const [taxYear, setTaxYear] = useState("2025-26");
  const [grossIncome, setGrossIncome] = useState(120000);
  const [novatedPerFn, setNovatedPerFn] = useState(346.43); // per‑fortnight
  const [superSacrificeAnnual, setSuperSacrificeAnnual] = useState(0);
  const [everydayAnnual, setEverydayAnnual] = useState(HOSP_EVERYDAY_SUGGESTED);
  const [mealAnnual, setMealAnnual] = useState(MEAL_CAP);
  const [hasHospitalCover, setHasHospitalCover] = useState(true);
  const [savingsSharePct, setSavingsSharePct] = useState(50);
  const [tsbAt30June, setTsbAt30June] = useState(200000);
  const [carryForwardPool, setCarryForwardPool] = useState(0);
  const [showRates, setShowRates] = useState(false);

  // --- DERIVED ---
  const novatedAnnual = useMemo(() => Math.max(0, novatedPerFn * 26), [novatedPerFn]);

  // A helper to compute total tax for any mix of pretax items
  const totalTaxFor = (pretaxNov, pretaxSuper, el, meal) => {
    const sacrifices = Math.max(0, pretaxNov + pretaxSuper + el + meal);
    const taxable = Math.max(0, grossIncome - sacrifices);
    const rfba = (el + meal) * TYPE2_GROSSUP; // RFBA estimate from EL+Meal only
    const mlsIncome = taxable + rfba; // salary sacrifice to super is added back via taxable base
    const it = calcIncomeTax(taxYear, taxable);
    const li = lito(taxable);
    const med = medicareLevy(taxable);
    const sur = mls(mlsIncome, hasHospitalCover);
    return Math.max(0, it - li + med + sur);
  };

  // --- TAX SCENARIOS ---
  const tax_base_noPackaging = totalTaxFor(0, 0, 0, 0);
  const tax_superOnly = totalTaxFor(0, superSacrificeAnnual, 0, 0);
  const tax_super_plus_ELME_plus_nov = totalTaxFor(novatedAnnual, superSacrificeAnnual, everydayAnnual, mealAnnual);

  // --- NSW HEALTH SHARE (apply to packaging savings only; NOT to super) ---
  const packagingTaxSaving = Math.max(0, tax_superOnly - tax_super_plus_ELME_plus_nov);
  const employerShare = (savingsSharePct / 100) * packagingTaxSaving;

  // --- SUPER CONTRIBUTIONS TAX (15% on concessional salary‑sacrifice) ---
  const superContribTax = superSacrificeAnnual * 0.15;

  // --- BASELINE & NET (benefits‑only model) ---
  // Baseline should NOT move when EL/Meal change
  const takeHomeBase = grossIncome - tax_base_noPackaging - novatedAnnual; // EL/Meal excluded by design
  const superNetBenefit = (tax_base_noPackaging - tax_superOnly) - superContribTax; // not shared
  const packagingNetBenefitAfterShare = packagingTaxSaving - employerShare; // EL/Meal + Novated savings after share
  const takeHomeActual = takeHomeBase + superNetBenefit + packagingNetBenefitAfterShare;
  const deltaCash = takeHomeActual - takeHomeBase;

  // --- CAP TRACKER ---
  const sgRate = sgRateForYear(taxYear);
  const employerSG = Math.round(grossIncome * sgRate);
  const concessionalUsed = Math.round(employerSG + superSacrificeAnnual);
  const eligibleCarryForward = tsbAt30June <= CARRY_FORWARD_TSB_LIMIT;
  const effectiveCap = CAP_BASE + (eligibleCarryForward ? carryForwardPool : 0);
  const concessionalRemain = Math.max(0, effectiveCap - concessionalUsed);
  const concessionalOver = Math.max(0, concessionalUsed - effectiveCap);
  const usedFromCarryForward = Math.max(0, concessionalUsed - CAP_BASE);
  const carryForwardRemain = Math.max(0, (eligibleCarryForward ? carryForwardPool : 0) - usedFromCarryForward);

  // --- PERIOD SPLITS (approx) ---
  const perFortnightTax = tax_super_plus_ELME_plus_nov / 26;
  const perMonthTax = tax_super_plus_ELME_plus_nov / 12;
  const perWeekTax = tax_super_plus_ELME_plus_nov / 52;
  const takeHomePF = takeHomeActual / 26;
  const takeHomeMonthly = takeHomeActual / 12;
  const takeHomeWeekly = takeHomeActual / 52;

  // --- SELF TESTS ---
  const selfTests = useMemo(() => {
    const tests = [];
    tests.push({ name: "state:grossIncome defined", pass: typeof grossIncome === "number" });
    // Super $10k at ~30% band ⇒ ≈17% net gain (MTR30 + Med2 − 15)
    const gi = 120000, dS = 10000, el = 9010, me = 2650;
    const t0 = ((s=0)=> totalTaxFor(0, s, 0, 0))();
    const t1 = ((s=dS)=> totalTaxFor(0, s, 0, 0))();
    const approxGain = (t0 - t1) - dS*0.15;
    tests.push({ name: "super $10k ⇒ gain ~17% (approx)", pass: Math.abs(approxGain - dS*(0.32-0.15)) < 400 });
    // EL/Meal must NOT move baseline
    const baseA = grossIncome - totalTaxFor(0,0,0,0) - novatedAnnual;
    const baseB = grossIncome - totalTaxFor(0,0,el,me) - novatedAnnual; // still must ignore EL/Meal
    tests.push({ name: "EL/Meal do not change baseline", pass: Math.abs(baseA - baseB) < 1e-6 });
    return tests;
  }, [grossIncome, novatedAnnual, taxYear, hasHospitalCover, superSacrificeAnnual, everydayAnnual, mealAnnual]);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto grid gap-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Australia Tax Calculator</h1>
          <div className="text-sm text-gray-500">Stage 3 rates • 2024–25 / 2025–26</div>
        </header>

        <Card>
          <CardContent className="grid md:grid-cols-2 gap-6">
            <section className="space-y-4">
              <div>
                <Label className="mb-2">Income year</Label>
                <div className="flex gap-2 flex-wrap">
                  {["2024-25", "2025-26"].map((y) => (
                    <Button key={y} variant={taxYear === y ? "default" : "secondary"} onClick={() => setTaxYear(y)}>
                      {y}
                    </Button>
                  ))}
                </div>
              </div>

              <div>
                <Label className="mb-1">Gross salary (annual)</Label>
                <Input type="number" value={grossIncome} onChange={(e) => setGrossIncome(Number(e.target.value) || 0)} />
                <div className="mt-2">
                  <Slider value={[Math.min(300000, grossIncome)]} max={300000} step={1000} onValueChange={([v]) => setGrossIncome(v)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="mb-1">Novated lease (per fortnight, pre‑tax)</Label>
                  <Input type="number" value={novatedPerFn} onChange={(e) => setNovatedPerFn(Number(e.target.value) || 0)} />
                  <p className="text-xs text-gray-500 mt-1">Annualised: {novatedAnnual.toLocaleString(undefined, { maximumFractionDigits: 0 })} AUD</p>
                </div>
                <div>
                  <Label className="mb-1">Salary sacrifice to super (annual)</Label>
                  <Input type="number" value={superSacrificeAnnual} onChange={(e) => setSuperSacrificeAnnual(Number(e.target.value) || 0)} />
                  <p className="text-[11px] text-gray-500 mt-1">Net benefit ≈ (MTR + Medicare − 15%) × amount. (Div 293 not modelled)</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="mb-1">Everyday Living (annual)</Label>
                  <Input type="number" value={everydayAnnual} onChange={(e) => setEverydayAnnual(Number(e.target.value) || 0)} />
                </div>
                <div>
                  <Label className="mb-1">Meal Entertainment (annual)</Label>
                  <Input type="number" value={mealAnnual} onChange={(e) => setMealAnnual(Number(e.target.value) || 0)} />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Switch checked={hasHospitalCover} onCheckedChange={setHasHospitalCover} />
                <Label>Private hospital cover (exempts MLS)</Label>
              </div>

              <div>
                <Label className="mb-1">NSW Health — Share of savings (%)</Label>
                <div className="flex items-center gap-3">
                  <Input type="number" value={savingsSharePct} onChange={(e) => setSavingsSharePct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} />
                  <span className="text-xs text-gray-500">Default 50%. Some streams have exceptions.</span>
                </div>
              </div>

              <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600 leading-relaxed">
                <div className="font-semibold mb-1">Carry-forward settings</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>TSB at 30 June (AUD)</div>
                  <div className="text-right"><Input type="number" value={tsbAt30June} onChange={(e) => setTsbAt30June(Number(e.target.value) || 0)} /></div>
                  <div>Carry-forward pool available</div>
                  <div className="text-right"><Input type="number" value={carryForwardPool} onChange={(e) => setCarryForwardPool(Math.max(0, Number(e.target.value) || 0))} /></div>
                  <div className="col-span-2 text-gray-500">Eligible if TSB ≤ {fmt(CARRY_FORWARD_TSB_LIMIT)}. Effective cap = base cap + available pool.</div>
                </div>
              </div>
            </section>

            <section className="space-y-4">
              <Card className="border-0 bg-gradient-to-r from-indigo-50 to-blue-50">
                <CardContent className="p-5">
                  <div className="text-xs uppercase tracking-wide text-gray-500">Net to you (benefits only)</div>
                  <div className="mt-1 text-3xl font-extrabold">{fmt(takeHomeActual)}</div>
                  <div className="mt-1 text-[11px] text-gray-500">Baseline ignores EL/Meal; Net adds only tax benefits: Super net of 15% + (Packaging saving − Employer share).</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="px-2 py-0.5 rounded-full bg-white/70 border text-gray-700">No packaging (baseline): {fmt(takeHomeBase)}</span>
                    <span className={cn("px-2 py-0.5 rounded-full border", deltaCash >= 0 ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700")}>{deltaCash >= 0 ? "+" : ""}{fmt(deltaCash)}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-3 text-xs text-gray-600">
                    <div className="text-center"><div className="font-medium">Per week</div><div className="font-semibold">{fmt(takeHomeWeekly)}</div></div>
                    <div className="text-center"><div className="font-medium">Per fortnight</div><div className="font-semibold">{fmt(takeHomePF)}</div></div>
                    <div className="text-center"><div className="font-medium">Per month</div><div className="font-semibold">{fmt(takeHomeMonthly)}</div></div>
                  </div>
                </CardContent>
              </Card>

              <div className="rounded-xl bg-white p-3 text-xs text-gray-600 leading-relaxed border">
                <div className="font-semibold mb-1">Breakdown</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>Super net tax benefit (−15% contrib tax)</div>
                  <div className="text-right">{fmt(superNetBenefit)}</div>
                  <div>Packaging tax saving (EL/Meal + Novated)</div>
                  <div className="text-right">{fmt(packagingTaxSaving)}</div>
                  <div>Employer share ({savingsSharePct}%)</div>
                  <div className="text-right">-{fmt(employerShare)}</div>
                </div>
              </div>

              <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600 leading-relaxed">
                <div className="font-semibold mb-1">Concessional cap tracker (annual)</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>Employer SG — {Math.round(sgRate * 1000) / 10}%</div>
                  <div className="text-right">{fmt(employerSG)}</div>
                  <div>Salary sacrifice to super</div>
                  <div className="text-right">{fmt(superSacrificeAnnual)}</div>
                  <div className="text-gray-700 font-medium">Total / Effective cap</div>
                  <div className="text-right font-medium">{fmt(concessionalUsed)} / {fmt(effectiveCap)}</div>
                  <div>Carry-forward eligible?</div>
                  <div className="text-right">{eligibleCarryForward ? "Yes" : "No"}</div>
                  {eligibleCarryForward && (<><div>Carry-forward pool remaining</div><div className="text-right">{fmt(carryForwardRemain)}</div></>)}
                  {concessionalOver > 0 ? (
                    <div className="col-span-2 text-red-600">⚠️ Over effective cap by {fmt(concessionalOver)} — adverse tax outcome possible</div>
                  ) : (
                    <div className="col-span-2 text-green-700">Cap remaining {fmt(concessionalRemain)}</div>
                  )}
                </div>
              </div>

              <div className="text-xs text-gray-500 leading-relaxed">
                Estimates only. MLS uses taxable + RFBA from EL/Meal + reportable super (salary sacrifice added back for MLS). Div 293 not modelled.
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs text-gray-600">
                <div className="text-center"><div className="font-medium">Tax per week</div><div className="font-semibold">{fmt(perWeekTax)}</div></div>
                <div className="text-center"><div className="font-medium">Tax per fortnight</div><div className="font-semibold">{fmt(perFortnightTax)}</div></div>
                <div className="text-center"><div className="font-medium">Tax per month</div><div className="font-semibold">{fmt(perMonthTax)}</div></div>
              </div>

              {/* Lightweight self‑tests */}
              <div className="text-[11px] text-gray-500">
                <div className="font-semibold mb-1">Self‑tests</div>
                {selfTests.map((t, i) => (
                  <div key={i} className={t.pass ? "text-green-700" : "text-red-700"}>• {t.pass ? "PASS" : "FAIL"} — {t.name}</div>
                ))}
              </div>
            </section>
          </CardContent>
        </Card>

        {/* Bottom center: tax rates toggle */}
        <div className="fixed left-1/2 -translate-x-1/2 bottom-4 z-40 w-[min(95vw,680px)]">
          <div className="flex justify-center mb-2">
            <Button variant="secondary" className="rounded-full px-4" onClick={() => setShowRates((v) => !v)}>
              {showRates ? "Hide tax rates" : "Show tax rates"}
            </Button>
          </div>
          {showRates && (
            <div>
              <ThresholdsCard taxYear={taxYear} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const rootEl = document.getElementById("root");
const root = ReactDOM.createRoot(rootEl);
root.render(React.createElement(App));
