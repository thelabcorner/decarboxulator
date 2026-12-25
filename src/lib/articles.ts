/**
 * Curated research entries. Each URL serves a different question and embeds
 * its actual calculator. No generated keyword permutations or title-only clones.
 */
/** A plain string, or text segments where one segment is an internal link. */
export type ArticleLinkSegment = { text: string; path: string };
export type ArticleSegment = string | ArticleLinkSegment;
export type ArticleParagraph = string | readonly ArticleSegment[];

export function articleParagraphText(paragraph: ArticleParagraph): string {
  return typeof paragraph === 'string' ? paragraph
    : paragraph.map(segment => typeof segment === 'string' ? segment : segment.text).join('');
}

export interface ArticleSection {
  id: string;
  heading: string;
  paragraphs: readonly ArticleParagraph[];
}
export interface ArticleEntry {
  path: string;
  title: string;
  description: string;
  dek: string;
  topic: string;
  intro: readonly string[];
  sections: readonly ArticleSection[];
  toolLabel: string;
  toolPath: string;
  references: ReadonlyArray<{ label: string; url: string }>;
  questions: ReadonlyArray<{ question: string; answer: string }>;
}

const pubchemTHCA = { label: 'PubChem: Tetrahydrocannabinolic acid', url: 'https://pubchem.ncbi.nlm.nih.gov/compound/98523' };
const pubchemTHC = { label: 'PubChem: Delta-9-tetrahydrocannabinol', url: 'https://pubchem.ncbi.nlm.nih.gov/compound/16078' };
const pubchemCO2 = { label: 'PubChem: Carbon dioxide', url: 'https://pubchem.ncbi.nlm.nih.gov/compound/280' };
const nistWeighingFaq = { label: 'NIST: Weighing and Scales FAQs', url: 'https://www.nist.gov/pml/owm/faqs/weighing-and-scales-faqs' };
const nistIr6855 = { label: 'NIST IR 6855: uncertainties for balances and scales', url: 'https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir6855.pdf' };
const nistTn1297 = { label: 'NIST TN 1297: measurement terminology', url: 'https://www.nist.gov/pml/nist-technical-note-1297/nist-tn-1297-appendix-d1-terminology' };

export const ARTICLES = [
  {
    path: '/learn/thca-mass-loss',
    title: 'THCa Mass Loss: What CO2 Can Tell You',
    description: 'Use before-and-after weights to estimate THCa from CO2 loss. See the inverse formula, a worked example, and why volatile material limits accuracy.',
    dek: 'Starting with a measured weight change, work backward to the amount of THCa that could have produced the CO2.',
    topic: 'Analytical method / Gravimetry',
    intro: [
      'I kept wanting a way to estimate how much THCa an extract contained without repeating the same mass-balance math every time I weighed a batch before and after decarboxylation. That is why I built the percent analyzer.',
      'Its input is a weight change. The output is an inferred starting THCa amount under a specific assumption: the measured loss came from CO2 released by completed THCa decarboxylation.',
    ],
    sections: [
      { id: 'inverse', heading: 'Working backward from a weight change', paragraphs: [
        'One mole of THCa (358.47 g) can release one mole of CO2 (44.01 g). The fraction of THCa mass leaving as CO2 is 44.01 / 358.47, approximately 0.12277. To invert the calculation, divide the CO2 mass loss by that fraction.',
        'Estimated starting THCa mass = CO2 mass loss / 0.12277. Estimated starting THCa percentage = 100 × estimated THCa mass / initial sample mass. The displayed calculator uses the full molar-mass ratio rather than a prematurely rounded factor.',
      ] },
      { id: 'example', heading: 'A 10 g sample that loses 1 g', paragraphs: [
        'Suppose a 10 g extract ends at 9 g. If the entire 1 g difference is CO2 from complete THCa conversion, the model estimates about 8.145 g of starting THCa, or 81.45% of the starting sample. The remaining starting mass is assigned to other material.',
        'That number is a conditional inference. The scale does not identify which chemical species left the sample. It records total mass change, regardless of whether that mass was CO2, water, solvent, terpenes, or something else.',
      ] },
      { id: 'limitations', heading: 'Where gravimetry stops being enough', paragraphs: [
        'If volatile material evaporates during heating, a CO2-only model attributes too much mass loss to THCa and can overestimate starting THCa content. If decarboxylation remains incomplete, the model may underestimate the original THCa because some of its potential CO2 has not left. Both effects can occur in the same run.',
        'A calculated THCa percentage above 100% tells you that the observed loss cannot be explained by the stipulated reaction alone. The analyzer rejects that result rather than silently clamping it. A plausible result below 100% still does not validate the assumption.',
        'This is useful for material accounting and checking expectations. It does not replace a cannabinoid-specific analytical measurement or establish final THC potency.',
      ] },
    ],
    toolLabel: 'Estimate THCa from measured mass loss',
    toolPath: '/tools/thca-percentage',
    references: [pubchemTHCA, pubchemTHC, pubchemCO2, { label: 'Wang et al.: cannabinoid decarboxylation kinetics', url: 'https://pubmed.ncbi.nlm.nih.gov/28861498/' }],
    questions: [
      { question: 'Does a mass-loss estimate measure THCa potency?', answer: 'No. It infers an initial THCa fraction only if the lost mass is CO2 from complete THCa conversion. Gravimetry cannot identify the lost molecules.' },
      { question: 'What if the sample contains terpenes or residual solvent?', answer: 'Loss of terpenes, solvent or water would be counted as CO2 by a CO2-only model and could make the THCa estimate too high.' },
    ],
  },
  {
    path: '/learn/total-thc-formula',
    title: 'Total THC Formula and Calculator',
    description: 'Calculate potential total THC from measured THC and THCa percentages using THC + 0.87723 × THCa. Includes dry-weight basis and recovery limits.',
    dek: 'A lab result reporting separate THC and THCa percentages needs a molecular-mass correction before the values can be combined.',
    topic: 'Calculation / Potency reporting',
    intro: [
      'A reported THCa percentage and a reported delta-9 THC percentage refer to different molecules. Adding the raw percentages overstates the THC-equivalent contribution from THCa because the carboxyl group leaves as CO2.',
      'For percentages reported on the same sample-mass basis, potential total THC is calculated as existing THC plus the THC-equivalent mass of THCa.',
    ],
    sections: [
      { id: 'formula', heading: 'The total THC calculation', paragraphs: [
        'Potential total THC (%) = measured delta-9 THC (%) + [measured THCa (%) × (314.46 / 358.47)]. The molar-mass ratio is approximately 0.87723. This formula converts the reported acid fraction into an equivalent neutral THC mass fraction.',
        'For a report listing 20% THCa and 1% delta-9 THC on the same basis, potential total THC is about 18.545%. It is not 21% and it is not an assurance that processing can recover 18.545% THC.',
      ] },
      { id: 'basis', heading: 'Make sure the percentages share a basis', paragraphs: [
        'Use THC and THCa values from the same sample and the same basis. A dry-weight THCa percentage combined with an as-received THC percentage does not produce a meaningful total. Check whether a laboratory report lists wet-weight, as-received or dry-weight values.',
        'The formula expresses a potential mass equivalent before process losses. If you need estimated milligrams in a specific batch, multiply the calculated percentage by the starting batch mass. If you need a formulation yield after heating, conversion completion and recovery are separate inputs.',
      ] },
      { id: 'use-cases', heading: 'Potential THC versus a finished batch', paragraphs: [
        'The total THC number is useful for comparing report values and describing the THC-equivalent content of starting material. It does not say how quickly THCa reacts, what fraction degrades, or how much THC survives handling and formulation.',
        'For a physical batch, the batch-yield model accounts for CO2 leaving the material. For edibles, the formulation tool also lets you choose completion and recovery assumptions instead of treating the report number as the delivered dose.',
      ] },
    ],
    toolLabel: 'Calculate potential total THC from lab percentages',
    toolPath: '/tools/total-thc',
    references: [pubchemTHCA, pubchemTHC, { label: 'USDA: Hemp regulatory context', url: 'https://www.ams.usda.gov/rules-regulations/hemp' }],
    questions: [
      { question: 'Can I add THCa percent directly to THC percent?', answer: 'No. THCa has a greater molecular mass. Potential total THC on a common percentage basis is THC + THCa × (314.46 / 358.47).' },
      { question: 'Does total THC predict how much THC I will recover?', answer: 'No. It is a theoretical mass-equivalence value. Reaction completion, degradation and processing losses require separate assumptions or measurements.' },
    ],
  },
  {
    path: '/learn/decarb-vessel-pressure',
    title: 'THCa Decarb Pressure in Sealed Jars',
    description: 'Explore how THCa-derived CO2 and heated trapped air affect modeled pressure in a fixed headspace. See assumptions and limits before using the calculator.',
    dek: 'The vessel model combines heated trapped air with CO2 produced by decarboxylation. It cannot establish whether a jar is safe.',
    topic: 'Physical model / Gas pressure',
    intro: [
      'I built the pressure model because heating a sealed glass jar bothered me. I wanted to know how much pressure could come from the air already trapped inside and how much additional gas THCa might produce.',
      'The calculator uses ideal-gas relationships so those contributions can be examined separately. A number from this model is not a pressure rating for a glass jar.',
    ],
    sections: [
      { id: 'terms', heading: 'Air heating and CO2 are separate contributions', paragraphs: [
        'Trapped air increases its absolute pressure as its temperature rises at constant volume. The ideal-gas relationship gives P_hot = P_sealed × T_hot / T_sealed, with temperatures in kelvin.',
        'Each mole of THCa converted produces one mole of CO2. The CO2 contribution is nRT/V, where n comes from converted THCa mass / 358.47 g/mol and V is the free gas headspace. The model adds the two partial pressures and subtracts ambient reference pressure to display gauge pressure.',
      ] },
      { id: 'headspace', heading: 'The free-gas volume is not the jar capacity', paragraphs: [
        'A nominally 500 mL jar containing 400 mL of material does not have 500 mL of headspace. The effective free-gas volume, not the printed container size, is the quantity the ideal-gas equation needs. Changes in fill level or material expansion change that volume.',
        'Because the CO2 term is inversely proportional to volume, uncertainty in the headspace can move the result substantially. Sealing temperature, ambient pressure and incomplete reaction add more uncertainty.',
      ] },
      { id: 'boundaries', heading: 'What the pressure estimate leaves out', paragraphs: [
        'The model assumes a rigid vessel with constant headspace and a dry, ideal gas mixture. It omits solvent and terpene vapor, gas dissolution, leaks, pressure-dependent vessel deformation, phase changes and gas/sample temperature differences.',
        'Those omissions do not consistently bias pressure upward or downward. The estimate is neither a conservative safety bound nor evidence that a sealed glass container can withstand heating. Vessel design, defects, thermal stress and pressure limits are outside the calculation.',
      ] },
    ],
    toolLabel: 'Explore the vessel pressure model',
    toolPath: '/tools/max-pressure',
    references: [pubchemTHCA, pubchemCO2, { label: 'NIST CODATA: Molar gas constant', url: 'https://physics.nist.gov/cgi-bin/cuu/Value?r' }],
    questions: [
      { question: 'Can this calculator tell me whether my glass jar will break?', answer: 'No. It predicts idealized gas pressure under entered assumptions. Glass strength, flaws, thermal shock, vapor phases and vessel ratings are not modeled.' },
      { question: 'Does the pressure estimate include terpene or solvent vapor?', answer: 'No. The modeled contributions are heated trapped air and CO2 released from converted THCa in a fixed headspace.' },
    ],
  },
  {
    path: '/learn/decarb-progress-by-weight',
    title: 'Track THCa Decarb Progress by Weight',
    description: 'Understand apparent THCa decarboxylation progress from observed CO2 loss. Work through the 10 g example and see why scale readings are not a chemical assay.',
    dek: 'If you know the starting THCa mass, the expected maximum CO2 loss provides a reference for each subsequent weight reading.',
    topic: 'Measurement / Gravimetric progress',
    intro: [
      'A 10 g sample of pure THCa has a theoretical CO2 loss of about 1.228 g when every THCa molecule has decarboxylated. The useful part is that you can compare a smaller observed mass loss with that same maximum.',
      'Lose about half of the expected CO2 and the mass-balance model reports about 50% apparent conversion. That is the principle behind the Decarboxulator progress tracker, not a guarantee of actual chemical completion.',
    ],
    sections: [
      { id: 'theoretical-limit', heading: 'Start with the CO2 you could lose', paragraphs: [
        'One mole of THCa (358.47 g) gives one mole of THC (314.46 g) and releases one mole of CO2 (44.01 g) in the ideal stoichiometric reaction. The maximum CO2 loss is therefore starting THCa mass × (44.01 / 358.47), or approximately 12.277% of starting THCa mass.',
        ['For 10.000 g of pure THCa, expected maximum CO2 loss is about 1.228 g. The material would retain roughly 8.772 g as THC in the ideal model. For a mixture, enter the starting THCa mass, not simply the total flower or extract weight. The mole balance behind these numbers is collected in the ', { text: 'decarboxylation math guide', path: '/learn/decarboxylation-math' }, '.'], 
      ] },
      { id: 'halfway', heading: 'Half of that mass loss is 50% of the model', paragraphs: [
        'At 0.614 g of measured mass loss, a 10 g pure-THCa sample has lost roughly half of its expected 1.228 g of CO2. Apparent conversion = 100 × observed mass loss / expected maximum CO2 loss. Using unrounded values, 0.6139 g out of about 1.2277 g is essentially 50%.',
        'The ratio is relative to the original THCa content. A scale reading of 50% of the possible CO2 loss should not be confused with a laboratory measurement showing 50% of the original THCa converted.',
      ] },
      { id: 'recordings', heading: 'Track a real mass difference against a fixed baseline', paragraphs: [
        'In the progress tracker, record a starting gross weight that includes the vessel tare, the known THCa mass, and any other material. Later readings use that same intact vessel and tare. The tracker subtracts the current gross weight from the starting gross weight, then divides the difference by the THCa-derived CO2 maximum.',
        ['This comparison only works as intended when released CO2 can actually leave the weighed system and the tare stays constant. A sealed vessel retains CO2 inside and may show little or no mass change even when reaction occurs. Removing sample, changing the lid, or weighing a different assembly also breaks the baseline. How finely the displayed difference can be read at all depends on the balance increment, which is treated in ', { text: 'scale resolution and gravimetric progress', path: '/learn/scale-resolution' }, '.'], 
      ] },
      { id: 'limitations', heading: 'What a scale cannot distinguish', paragraphs: [
        ['Moisture, terpenes, solvents and other volatile components can leave alongside CO2 and inflate apparent progress. A mass-loss plateau does not prove that no THCa remains, while a measured loss larger than the theoretical CO2 maximum cannot be explained by this simplified THCa-only model. The same CO2-only assumption, worked in the opposite direction, is examined in ', { text: 'THCa Mass Loss: What CO2 Can Tell You', path: '/learn/thca-mass-loss' }, '.'], 
        'The tracker keeps out-of-model readings as observations but does not invent a conversion percentage for them. Chemical analysis is required to establish actual remaining THCa, formed THC or reaction completion. Use the gravimetric curve as a conditional process observation, not as a potency assay.',
      ] },
    ],
    toolLabel: 'Try the 10 g mass-loss progress example',
    toolPath: '/tools/decarb-tracker',
    references: [pubchemTHCA, pubchemTHC, pubchemCO2,
      { label: 'Wang et al.: cannabinoid decarboxylation kinetics', url: 'https://pubmed.ncbi.nlm.nih.gov/28861498/' }],
    questions: [
      { question: 'Does 0.614 g lost from 10 g of pure THCa mean 50% complete?', answer: 'It means approximately 50% apparent conversion under the CO2-only mass-loss assumption. The scale cannot prove that the loss was exclusively CO2 or establish the actual chemical conversion.' },
      { question: 'What if my material is not pure THCa?', answer: 'Use the known or assumed starting THCa mass to calculate the expected CO2 maximum. For a 10 g mixture containing 70% THCa, the theoretical CO2 maximum comes from 7 g THCa, not 10 g total material.' },
      { question: 'Why is my closed jar not losing weight?', answer: 'A closed system can retain the released CO2. A mass-change model requires the gas to leave the weighed system, with stable vessel tare and no unrelated losses.' },
      { question: 'Is a stable weight reading proof that decarb has finished?', answer: 'No. A weight plateau is not a cannabinoid-specific measurement. Only suitable chemical analysis can establish remaining THCa and formed THC.' },
    ],
  },
  {
    path: '/learn/scale-resolution',
    title: 'Scale Resolution and Gravimetric Progress',
    description: 'How balance display increment, reading noise, and sample mass limit what a gravimetric decarb reading can show, in percentage points.',
    dek: 'A progress percentage is only as fine as the smallest step the balance can display, divided by the CO2 mass the sample could lose.',
    topic: 'Measurement / Balance resolution',
    intro: [
      'A gravimetric progress tracker subtracts one scale reading from another and divides the difference by the maximum CO2 mass the starting THCa could release. Both readings arrive already rounded to whatever step the display shows.',
      'That rounding sets a floor under how small a change in apparent progress the recorded numbers can represent. It does not set the accuracy of the readings, and it says nothing about which chemical species left the sample. This article separates those three ideas: display step, reading scatter, and chemical meaning.',
    ],
    sections: [
      { id: 'readability', heading: 'Readability is the smallest displayed step', paragraphs: [
        'NIST calls the difference between two consecutive displayed values the scale division, denoted d. On a digital balance it is the size of one step in the last displayed digit: 0.1 g, 0.01 g, 0.001 g, and so on. Manufacturers also call this readability or resolution.',
        'Readability describes what the display can show. It is not a statement about how close a reading is to the true mass. NIST defines that closeness, accuracy, as a qualitative concept, and the verification scale division e, not d, is the quantity tied to a scale accuracy class. A balance can show many digits and still be miscalibrated, drifting, or disturbed.',
      ] },
      { id: 'two-readings', heading: 'A progress value subtracts two readings', paragraphs: [
        'Each displayed reading is normally rounded to the nearest step, so one reading can differ from the unrounded value by up to half a step, plus or minus d/2. A progress calculation subtracts two such readings. In the worst case the rounding parts add, giving up to plus or minus one full step, plus or minus d, on the mass difference.',
        'Converted to apparent progress, that worst case is 100 times d divided by the maximum CO2 mass. Percentage points here are points on the 0 to 100 apparent conversion scale, not percent of the observed loss. A bound of 1 percentage point means a recorded 50% could correspond to roughly 49% to 51% from display rounding alone, before any other error source is counted.',
      ] },
      { id: 'sample-mass', heading: 'Sample mass sets the percentage-point scale', paragraphs: [
        'The denominator is the starting THCa mass times the CO2 fraction, about 0.12277 for THCa. For 10 g of pure THCa the maximum CO2 loss is about 1.228 g, so a 0.01 g step bounds the two-reading difference at about 0.8 percentage points. The same 0.01 g step on a 1 g pure sample bounds it at about 8 percentage points, because the whole CO2 budget is only about 0.123 g.',
        ['A larger THCa mass therefore buys finer percentage resolution from the same balance, while a finer display buys it directly. The ', { text: 'scale resolution calculator', path: '/tools/scale-resolution' }, ' works this relationship for a chosen sample and target, and the worked example below applies it to readings you may already have recorded. Targets entered there are planning conventions, not requirements from a standard.'],
      ] },
      { id: 'limits', heading: 'Resolution is not accuracy, repeatability, or chemistry', paragraphs: [
        'Repeatability is the scatter of successive readings of the same load under the same conditions. It is measured by repeating a weighing and looking at the spread, not by reading the display. Warm-up, drafts, vibration, off-center loads, temperature, and a changing vessel tare can all move readings by more than one display step. The quantization bound above therefore understates total uncertainty whenever those effects are present.',
        'Nothing in this arithmetic identifies what mass was lost. Moisture, terpenes, and solvents leaving with the CO2 inflate apparent progress, and a sealed vessel can hide real conversion by retaining the gas. Resolution analysis tells you the smallest step your recorded difference can be trusted to represent. It cannot turn a weight change into a chemical assay, and a reading that stays within one step of the previous one is not proof that nothing is happening.',
      ] },
    ],
    toolLabel: 'Interpret a recorded mass difference against the display step',
    toolPath: '/tools/scale-resolution',
    references: [nistWeighingFaq, nistIr6855, nistTn1297],
    questions: [
      { question: 'Does a 0.001 g display mean readings are accurate to 0.001 g?', answer: 'No. The display step is readability, the smallest shown change. Accuracy depends on calibration, repeatability, drift, and conditions. NIST ties accuracy class to the verification scale division e, not to d.' },
      { question: 'How much apparent-progress error does rounding alone add?', answer: 'Each reading is rounded to the nearest step, so two readings can differ by up to one full step from rounding alone. In percentage points that bound is 100 times the step divided by the maximum CO2 mass for the sample.' },
      { question: 'Why does a larger sample help percentage resolution?', answer: 'The CO2 budget grows with starting THCa mass. The same display step is a smaller fraction of a larger budget, so the rounding bound in percentage points shrinks.' },
      { question: 'Does a stable reading prove conversion has finished?', answer: 'No. A stable reading only shows that any change is below what the recordings can separate. Chemical completion requires a cannabinoid-specific measurement, and this article covers interpreting recorded data, not establishing completion.' },
    ],
  },
] as const satisfies readonly ArticleEntry[];

export function articleByPath(path: string): ArticleEntry {
  const item = ARTICLES.find(article => article.path === path);
  if (!item) throw new Error('Unknown article: ' + path);
  return item;
}
