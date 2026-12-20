// partsmaxxing – pricing configuration
// ALL NUMBERS ARE PLACEHOLDERS. Replace with calibrated values from the parts cost calculator.
// Units: mm, ml, minutes, seconds, EUR.

window.PM_CONFIG = {
  currency: "EUR",

  // --- Commercial ---
  targetMargin: 0.55,          // gross margin on cost (price = cost / (1 - margin))
  labourRatePerHour: 35,       // € per hour of hands-on work
  minOrder: 39,                // € minimum order value (excl. shipping)
  expressSurcharge: 0.4,       // +40 % on parts for express
  // Volume discounts for low-medium production runs, on top of the automatic saving from
  // sharing builds (nesting). [minimum quantity, discount on parts]. Highest matching tier applies.
  volumeTiers: [[10, 0.05], [50, 0.10], [100, 0.15], [250, 0.20], [500, 0.25], [1000, 0.30]],
  ladderQuantities: [1, 10, 50, 100, 500, 1000], // shown to customers as price-per-part table
  shipping: { standard: 9.9, express: 19.9 }, // € EU flat
  packing: { minutesPerOrder: 10, materialPerOrder: 1.5 }, // labour + box/filler

  // --- Printers (technology, build volume, running cost) ---
  printers: {
    form4:  { name: "Form 4",  tech: "SLA", build: [200, 125, 210], ratePerHour: 2.0, startupSec: 300, packing: 0.6 },
    form4l: { name: "Form 4L", tech: "SLA", build: [353, 196, 350], ratePerHour: 4.0, startupSec: 420, packing: 0.6 },
    // SLS: packing = share of the chamber volume filled with parts (3D nesting); coolSec = cooling before unpacking
    fuse1:  { name: "Fuse 1+ 30W", tech: "SLS", build: [165, 165, 300], ratePerHour: 6.0, startupSec: 3600, coolSec: 0, packing: 0.10, enabled: false }
  },

  // --- Technologies shown to customers ---
  technologies: {
    SLA: { name: "SLA resin", enabled: true },
    SLS: { name: "SLS nylon powder", enabled: false, note: "coming soon" } // set true once SLS materials are filled in
  },

  // --- Materials ---
  // pricePerMl: purchase cost per ml; supportFactor: extra resin for supports/waste;
  // layers: available layer thicknesses (mm) with calibrated seconds per layer.
  materials: {
    draft:     { name: "Draft",       tech: "SLA", use: "Fast prototypes, form and fit checks",          pricePerMl: 0.20, supportFactor: 0.15, layers: { 0.2: 4, 0.1: 6 } },
    grey:      { name: "Grey",        tech: "SLA", use: "Visual prototypes, fine detail",                pricePerMl: 0.18, supportFactor: 0.15, layers: { 0.1: 7, 0.05: 9, 0.025: 12 } },
    white:     { name: "White",       tech: "SLA", use: "Presentation models, housings",                 pricePerMl: 0.18, supportFactor: 0.15, layers: { 0.1: 7, 0.05: 9 } },
    black:     { name: "Black",       tech: "SLA", use: "Housings, end-use covers",                      pricePerMl: 0.18, supportFactor: 0.15, layers: { 0.1: 7, 0.05: 9 } },
    clear:     { name: "Clear",       tech: "SLA", use: "See-through parts, fluid flow, light pipes",    pricePerMl: 0.20, supportFactor: 0.15, layers: { 0.1: 8, 0.05: 10 } },
    tough1500: { name: "Tough 1500",  tech: "SLA", use: "Snap fits, flexing parts, jigs",                pricePerMl: 0.25, supportFactor: 0.20, layers: { 0.1: 9 } },
    tough2000: { name: "Tough 2000",  tech: "SLA", use: "Stiff functional parts, fixtures",              pricePerMl: 0.25, supportFactor: 0.20, layers: { 0.1: 9 } },
    rigid10k:  { name: "Rigid 10K",   tech: "SLA", use: "Very stiff, heat-resistant tooling and moulds", pricePerMl: 0.40, supportFactor: 0.20, layers: { 0.1: 10, 0.05: 13 } },
    // SLS materials: TBD. For SLS, supportFactor = powder lost to refresh/waste per ml of part.
    sls_tbd:   { name: "SLS nylon (TBD)", tech: "SLS", use: "Durable end-use parts, no supports, batches", pricePerMl: 0.10, supportFactor: 0.50, layers: { 0.11: 12 }, enabled: false }
  },

  // --- Orientation and supports ---
  orientation: { heightFrom: "shortest", supportHeightMm: 5 }, // part printed with shortest side up, plus support/raft height

  // --- Post-processing steps (labour) ---
  // minPerBuild is shared across all parts in one build; minPerPart per part; minPerCm2 scales with surface area.
  // tech: which technology the step applies to.
  postProcessing: [
    { id: "wash", tech: "SLA",    name: "Wash (IPA)",        minPerBuild: 5,  minPerPart: 0.5, minPerCm2: 0,     consumablePerMl: 0.02 },
    { id: "cure", tech: "SLA",    name: "UV cure",           minPerBuild: 3,  minPerPart: 0.5, minPerCm2: 0,     consumablePerMl: 0 },
    { id: "support", tech: "SLA", name: "Support removal",   minPerBuild: 0,  minPerPart: 2,   minPerCm2: 0.02,  consumablePerMl: 0 },
    { id: "depowder", tech: "SLS", name: "Unpack and depowder (Fuse Sift)", minPerBuild: 20, minPerPart: 0.5, minPerCm2: 0, consumablePerMl: 0 },
    { id: "blast",    tech: "SLS", name: "Media blasting (Fuse Blast)",      minPerBuild: 10, minPerPart: 0.3, minPerCm2: 0, consumablePerMl: 0 },
    { id: "qc",      name: "Quality check",     minPerBuild: 0,  minPerPart: 1,   minPerCm2: 0,     consumablePerMl: 0 }
  ],
  // Optional finishes the customer can pick later (not shown yet)
  finishes: {
    standard: { name: "Standard (support marks lightly sanded)", minPerCm2: 0 },
    sanded:   { name: "Sanded smooth",                           minPerCm2: 0.1 }
  },

  // Wear of resin tank and build platform, per ml printed
  wearPerMl: 0.03
};
