/** Shared user-facing vocabulary. Stored field names and mathematical models are unchanged. */
export const MEASUREMENT_TERMS = {
 tare: {label:'Tare', definition:'Empty vessel weight, including the lid and any hardware included in every scale reading.'},
 startingWeight: {label:'Starting scale weight', definition:'The first scale reading: empty vessel plus sample. This is not tare.'},
 currentWeight: {label:'Current scale weight', definition:'The current reading of the same complete setup, including the vessel and sample.'},
 sampleMass: {label:'Sample mass', definition:'Mass of the sample alone, excluding tare.'},
 startingSampleMass: {label:'Starting sample mass', definition:'Mass of the sample before the first observation, excluding tare.'},
 fraction: {label:'Mass fraction', definition:'The part of the sample represented by a compound, expressed as a percentage of sample mass.'},
 readability: {label:'Scale readability', definition:'Smallest increment shown on the scale display. Readability is not accuracy.'},
 initialPressure: {label:'Initial pressure', definition:'Gas pressure at the start of the measurement record. This is not a mass or tare.'},
 headspace: {label:'Free gas volume', definition:'Space occupied by gas, excluding the volume occupied by the sample and other objects.'},
} as const;
