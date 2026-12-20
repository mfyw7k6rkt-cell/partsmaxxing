// partsmaxxing – pricing engine
// Pure functions: geometry + options + config -> full cost breakdown and customer price.
// No DOM access, so the same file can later run on a server or inside an AI ordering agent.

window.PM_ENGINE = (() => {

  // Parse binary or ASCII STL into triangles, volume (ml), surface area (cm²) and bounding box (mm).
  function parseSTL(buf) {
    const dv = new DataView(buf);
    const n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    const tris = [];
    if (n > 0 && 84 + n * 50 === buf.byteLength) {
      for (let i = 0; i < n; i++) {
        const o = 84 + i * 50 + 12, t = [];
        for (let v = 0; v < 9; v++) t.push(dv.getFloat32(o + v * 4, true));
        tris.push(t);
      }
    } else {
      const txt = new TextDecoder().decode(buf), re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
      let m, cur = [];
      while ((m = re.exec(txt))) { cur.push(+m[1], +m[2], +m[3]); if (cur.length === 9) { tris.push(cur); cur = []; } }
    }
    if (!tris.length) throw new Error("No triangles found");
    let vol = 0, area = 0;
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const t of tris) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
      vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
      const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az;
      area += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
      for (let k = 0; k < 9; k++) { const a = k % 3; mn[a] = Math.min(mn[a], t[k]); mx[a] = Math.max(mx[a], t[k]); }
    }
    return { tris, volumeMl: Math.abs(vol) / 1000, areaCm2: area / 100, size: mx.map((v, i) => v - mn[i]) };
  }

  const sorted = a => [...a].sort((x, y) => x - y);
  const fits = (size, build) => { const s = sorted(size), b = sorted(build); return s.every((v, i) => v <= b[i]); };

  // Smallest printer of the material's technology that fits the part
  function pickPrinter(size, tech, cfg) {
    const list = Object.entries(cfg.printers).filter(([, p]) => p.tech === tech && p.enabled !== false && fits(size, p.build));
    list.sort((a, b) => a[1].build.reduce((x, y) => x * y) - b[1].build.reduce((x, y) => x * y));
    return list[0] ? list[0][0] : null;
  }

  // Main calculation
  // geom: { volumeMl, areaCm2, size:[x,y,z] }
  // opts: { material, layer, qty, speed, printer ("auto" or id) }
  function quote(geom, opts, cfg) {
    const mat = cfg.materials[opts.material];
    if (!mat) return { ok: false, reason: "Unknown material" };
    const layer = +opts.layer || +Object.keys(mat.layers)[0];
    const secPerLayer = mat.layers[layer] ?? mat.layers[Object.keys(mat.layers)[0]];
    const qty = Math.max(1, opts.qty | 0);
    const printerId = opts.printer && opts.printer !== "auto" ? opts.printer : pickPrinter(geom.size, mat.tech, cfg);
    const printer = printerId && cfg.printers[printerId];
    if (!printer || !fits(geom.size, printer.build)) return { ok: false, reason: "Part does not fit any available printer" };

    const s = sorted(geom.size);
    let heightMm, perBuild;
    if (mat.tech === "SLS") {
      // SLS: parts nest in 3D inside the powder bed, no supports.
      const bboxVol = s[0] * s[1] * s[2];
      const chamber = printer.build[0] * printer.build[1] * printer.build[2];
      perBuild = Math.max(1, Math.min(qty, Math.floor(chamber * printer.packing / bboxVol)));
      const filledHeight = perBuild * bboxVol / (printer.build[0] * printer.build[1] * printer.packing);
      heightMm = Math.min(printer.build[2], Math.max(s[0], filledHeight) + cfg.orientation.supportHeightMm);
    } else {
      // SLA: shortest side up (placeholder rule), parts share the build platform.
      heightMm = s[0] + cfg.orientation.supportHeightMm;
      const platform = printer.build[0] * printer.build[1] * printer.packing;
      perBuild = Math.max(1, Math.min(qty, Math.floor(platform / (s[1] * s[2]))));
    }

    // Print time per build
    const layers = Math.ceil(heightMm / layer);
    const buildSec = printer.startupSec + layers * secPerLayer + (printer.coolSec || 0);
    const builds = Math.ceil(qty / perBuild);
    const machineHoursPerPart = (buildSec / 3600) * builds / qty;

    // Material
    const mlPerPart = geom.volumeMl * (1 + mat.supportFactor);
    const materialCost = mlPerPart * mat.pricePerMl;
    const wearCost = mlPerPart * cfg.wearPerMl;

    // Post-processing labour and consumables
    let labourMin = 0, consumables = 0;
    const steps = cfg.postProcessing.filter(p => !p.tech || p.tech === mat.tech).map(p => {
      const min = p.minPerBuild * builds / qty + p.minPerPart + p.minPerCm2 * geom.areaCm2;
      labourMin += min; consumables += p.consumablePerMl * mlPerPart;
      return { step: p.name, minutesPerPart: +min.toFixed(2) };
    });

    const cost = {
      material: materialCost,
      machine: machineHoursPerPart * printer.ratePerHour,
      wear: wearCost,
      consumables,
      labour: labourMin / 60 * cfg.labourRatePerHour
    };
    const costPerPart = Object.values(cost).reduce((a, b) => a + b, 0);
    const pricePerPart = costPerPart / (1 - cfg.targetMargin);

    // Volume discount tier
    const tier = [...(cfg.volumeTiers || [])].sort((a, b) => b[0] - a[0]).find(([q]) => qty >= q);
    const discount = tier ? tier[1] : 0;
    const unitPrice = pricePerPart * (1 - discount);

    // Order level
    const partsListPrice = pricePerPart * qty;
    const partsTotal = unitPrice * qty;
    const express = opts.speed === "express" ? partsTotal * cfg.expressSurcharge : 0;
    const topUp = Math.max(0, cfg.minOrder - partsTotal - express);
    const packingCost = cfg.packing.minutesPerOrder / 60 * cfg.labourRatePerHour + cfg.packing.materialPerOrder;
    const shipping = cfg.shipping[opts.speed] ?? cfg.shipping.standard;
    const total = partsTotal + express + topUp + packingCost / (1 - cfg.targetMargin) + shipping;

    return {
      ok: true,
      inputs: { material: mat.name, tech: mat.tech, layerMm: layer, qty, printer: printer.name, speed: opts.speed },
      derived: { heightMm: +heightMm.toFixed(1), layers, printTimeH: +(buildSec / 3600).toFixed(2), partsPerBuild: perBuild, builds, mlPerPart: +mlPerPart.toFixed(2), labourMinPerPart: +labourMin.toFixed(1), areaCm2: +geom.areaCm2.toFixed(1) },
      steps,
      costPerPart: Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, +v.toFixed(2)])),
      costPerPartTotal: +costPerPart.toFixed(2),
      pricePerPart: +pricePerPart.toFixed(2),
      discount,
      unitPrice: +unitPrice.toFixed(2),
      lines: [
        [`${qty} × part in ${mat.name}, ${layer * 1000} µm (${pricePerPart.toFixed(2)} each)`, partsListPrice],
        ...(discount ? [[`Volume discount −${Math.round(discount * 100)}% (${qty}+ parts)`, partsTotal - partsListPrice]] : []),
        ...(express ? [["Express surcharge", express]] : []),
        ...(topUp ? [["Minimum order top-up", topUp]] : []),
        ["Handling and packing", packingCost / (1 - cfg.targetMargin)],
        [`Shipping EU (${opts.speed})`, shipping]
      ],
      total: +total.toFixed(2)
    };
  }

  // Price per part at several quantities (parts only, excl. shipping/packing/minimum order)
  function ladder(geom, opts, cfg) {
    return (cfg.ladderQuantities || [1, 10, 100]).map(q => {
      const r = quote(geom, { ...opts, qty: q }, cfg);
      return r.ok ? { qty: q, unitPrice: r.unitPrice, discount: r.discount } : { qty: q, unitPrice: null };
    });
  }

  return { parseSTL, fits, pickPrinter, quote, ladder };
})();
