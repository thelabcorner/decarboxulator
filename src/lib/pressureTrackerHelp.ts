import {MEASUREMENT_TERMS as T} from './measurementTerms';

/** Concise explanations shared by the contextual UI and reference material. */
export const PRESSURE_HELP={
 material:T.sampleMass.definition,
 fraction:'Mass percentage of the selected acidic compound in the material. A total-cannabinoid percentage is not equivalent to this value.',
 compound:'Select the chemical identity represented by the composition measurement. The modeled product is a theoretical stoichiometric identity, not a measured product concentration.',
 headspace:T.headspace.definition+' Changes in actual gas volume invalidate a fixed-volume model.',
 basis:'Absolute pressure is measured from vacuum. Gauge pressure is relative to surrounding atmosphere; it can be negative. The gas-balance model uses absolute pressure.',
 ambient:'Local atmospheric absolute pressure. The standard-atmosphere default is a reference, not a local measurement; gauge conversions depend on the actual value.',
 initialPressure:T.initialPressure.definition+' A starting reading is not a pressure limit.',
 initialTemperature:'Gas temperature associated with the initial pressure reading. The model uses absolute temperature internally; the temperature of a heater is not necessarily the temperature of the gas.',
 currentPressure:'Measured pressure in the selected reference system. A pressure change alone does not distinguish heating, leakage, gas generation or absorption.',
 currentTemperature:'Gas temperature corresponding to the current pressure measurement. An unmatched pressure and temperature pair may produce misleading results.',
 mode:'Seal and Vent describe mathematical gas-balance boundaries. Seal assumes no intentional releases; Vent includes accounted inventory changes. Neither is a recommendation about operating equipment.',
 dissolution:'Optional equilibrium approximation for CO2 dissolved in a liquid. It requires independently supported physical-property data and does not resolve real-world transport or gas composition.',
 liquid:'Volume of the absorbing liquid phase, not total material volume or headspace. A changing liquid volume violates this approximation.',
 henry:'Source-specific Henry solubility coefficient in mol/(L atm). It is dependent on liquid composition and temperature; alternative Henry conventions are not interchangeable.',
 ventAccounting:'Recorded stores separate measured inventory changes. Counted assumes repeated identical changes. These are model choices, not valve calibration or safety guidance.',
 ventPressure:'Pressure endpoint associated with an observed gas inventory change. Pressure alone is insufficient when temperature or gas volume changes.',
 ventTemperature:'Gas temperature paired with the corresponding recorded pressure endpoint.',
 count:'Number of identical inventory-change events assumed by the counted model. Different events are not generally interchangeable.',
 target:'Optional mathematical reference percentage used by the analysis. It is not verified conversion, a recommended endpoint, or a pressure rating.',
 progress:'Conditional gas-inventory estimate expressed as a fraction of theoretical gas capacity. It does not directly measure chemical conversion. Negative or above-range values indicate model or measurement inconsistencies.',
 readings:'Saved entries retain their original recorded values and the estimate calculated at the time. A later model change does not retroactively validate those entries.'
} as const;
