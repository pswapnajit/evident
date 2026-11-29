// A fictional regulated release used for "Load sample release" and for the tests.
// Dosewise is an invented insulin bolus calculator app; every name here is made up.
// It contains deliberate gaps so a judge sees every check fire on first load.

export const SAMPLE_VERSION = 'Dosewise 2.4';

// ref: local id used to wire links. kind decides the label. pass: test is moved to Done.
export const SAMPLE = [
  // Requirements
  { ref: 'R1', kind: 'requirement', summary: 'Bolus calculation uses the carb ratio and correction factor set by the clinician', description: 'Dose = carbs / ICR + (BG − target) / ISF, rounded down to 0.05 U.' },
  { ref: 'R2', kind: 'requirement', summary: 'Never suggest a bolus above the max-bolus limit (default 10 U)', description: 'Hard cap; the user cannot override it in-app.' },
  { ref: 'R3', kind: 'requirement', summary: 'Subtract active insulin on board from every suggestion', description: 'Insulin on board uses a 4-hour linear decay.' },
  { ref: 'R4', kind: 'requirement', summary: 'Warn and block dosing when glucose is below 70 mg/dL', description: 'Shows a hypoglycaemia warning and treatment advice instead of a dose.' },
  { ref: 'R5', kind: 'requirement', summary: 'Reject glucose readings older than 15 minutes', description: 'Stale CGM data must not drive a dose.', editAfterPass: 'Stale CGM data must not drive a dose. Threshold changed from 15 to 10 minutes after clinical review.' },
  { ref: 'R6', kind: 'requirement', summary: 'Show every unit and rounding step on the confirmation screen', description: 'The user sees carbs, correction, IOB and the final rounded dose before confirming.' },
  { ref: 'R7', kind: 'requirement', summary: 'Log each confirmed dose with time, inputs and app version', description: 'Audit log kept on device for 90 days and exportable as CSV.' },
  { ref: 'R8', kind: 'requirement', summary: 'Units are shown as mmol/L or mg/dL from the user profile, never mixed', description: 'Unit mix-ups are a known source of dosing errors.' },
  // Tests (verification)
  { ref: 'T1', kind: 'test', summary: 'TC-101 Bolus formula matches 40 reference cases', links: ['R1'], pass: true },
  { ref: 'T2', kind: 'test', summary: 'TC-102 Suggestions are capped at the max-bolus limit', links: ['R2'], pass: true },
  { ref: 'T3', kind: 'test', summary: 'TC-103 Insulin on board decays linearly over 4 hours', links: ['R3'], pass: true },
  { ref: 'T4', kind: 'test', summary: 'TC-104 Low-glucose reading blocks the dose screen', links: ['R4'], pass: false },
  { ref: 'T5', kind: 'test', summary: 'TC-105 Readings older than the threshold are rejected', links: ['R5'], pass: true },
  { ref: 'T6', kind: 'test', summary: 'TC-106 Confirmation screen shows every term of the calculation', links: ['R6'], pass: true },
  { ref: 'T8', kind: 'test', summary: 'TC-108 Unit setting is applied on every screen', links: ['R8'], pass: true },
  // Risks (hazards) and their controls
  { ref: 'K1', kind: 'risk', summary: 'HAZ-01 Overdose from a wrong carb ratio or a typo', links: ['R1', 'R2', 'R6'] },
  { ref: 'K2', kind: 'risk', summary: 'HAZ-02 Insulin stacking from repeated boluses', links: ['R3'] },
  { ref: 'K3', kind: 'risk', summary: 'HAZ-03 Dosing during hypoglycaemia', links: ['R4'] },
  { ref: 'K4', kind: 'risk', summary: 'HAZ-04 Loss of dose history after the app is reinstalled', links: [] },
  // Defects
  { ref: 'D1', kind: 'defect', summary: 'mmol/L value shown with mg/dL label on the history chart', links: ['R8'], open: true },
];

export const LABEL = { requirement: 'requirement', test: 'test', risk: 'risk', defect: 'defect' };
