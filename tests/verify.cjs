#!/usr/bin/env node
/*
 * PhysiQuest — script de vérification automatique (Definition of Done)
 * Usage : npm install --no-save jsdom && node tests/verify.cjs
 */
"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
let failures = 0;
let passes = 0;
function check(cond, label, detail) {
  if (cond) { passes++; console.log("  ✅ " + label); }
  else { failures++; console.log("  ❌ " + label + (detail ? " → " + detail : "")); }
}

const html = read("index.html");
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
const inlineScript = scriptMatch ? scriptMatch[1] : "";

// ---------------------------------------------------------------------------
console.log("\n1. Syntaxe JavaScript (node --check)");
const tmp = path.join(os.tmpdir(), "pq_inline_" + process.pid + ".js");
fs.writeFileSync(tmp, inlineScript);
for (const [label, file] of [["script inline de index.html", tmp], ["sw.js", path.join(ROOT, "sw.js")]]) {
  try { execFileSync(process.execPath, ["--check", file], { stdio: "pipe" }); check(true, label); }
  catch (e) { check(false, label, String(e.stderr || e.message)); }
}
fs.unlinkSync(tmp);

// ---------------------------------------------------------------------------
console.log("\n2. Manifeste & icônes PWA");
let manifest = null;
try { manifest = JSON.parse(read("manifest.webmanifest")); check(true, "manifest.webmanifest est un JSON valide"); }
catch (e) { check(false, "manifest.webmanifest est un JSON valide", e.message); }
if (manifest) {
  check(manifest.display === "standalone", 'display: "standalone"');
  check(JSON.stringify(manifest.display_override) === JSON.stringify(["fullscreen", "standalone"]), 'display_override: ["fullscreen","standalone"]');
  check(manifest.orientation === "portrait-primary", 'orientation: "portrait-primary"');
  const sizes = (manifest.icons || []).map((i) => i.sizes);
  check(sizes.includes("192x192") && sizes.includes("512x512"), "icônes 192 & 512 déclarées");
}
function pngSize(file) {
  const b = fs.readFileSync(path.join(ROOT, file));
  if (b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length };
}
for (const [f, dim] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
  const s = fs.existsSync(path.join(ROOT, f)) ? pngSize(f) : null;
  check(s && s.w === dim && s.h === dim && s.bytes > 1024, `${f} : PNG ${dim}×${dim} > 1 Ko`, s ? JSON.stringify(s) : "absent");
}
check(fs.existsSync(path.join(ROOT, ".nojekyll")), ".nojekyll présent");
check(fs.existsSync(path.join(ROOT, "README.md")), "README.md présent");

// ---------------------------------------------------------------------------
console.log("\n3. Service Worker");
const sw = read("sw.js");
check(/const CACHE_NAME = "physiquest-pwa-v\d+"/.test(sw), "CACHE_NAME versionné");
check(sw.includes("skipWaiting()") && sw.includes("clients.claim()"), "skipWaiting() + clients.claim()");
check(/Network-First/.test(sw) && /fetch\(new Request\(req, \{ cache: "no-cache" \}\)\)/.test(sw), "Network-First pour les navigations HTML");
check(/Cache-First/.test(sw) && /caches\.match\(req\)/.test(sw), "Cache-First pour icônes/manifeste");
check(/reg\.update\(\)/.test(inlineScript) && /controllerchange/.test(inlineScript) && /hadController/.test(inlineScript), "reg.update() + reload unique sur controllerchange gardé par hadController");
const swVer = (sw.match(/physiquest-pwa-(v\d+)/) || [])[1];
const appVer = (inlineScript.match(/APP_VERSION = "(v\d+)"/) || [])[1];
check(swVer && swVer === appVer, `version SW (${swVer}) = version affichée (${appVer})`);

// ---------------------------------------------------------------------------
console.log("\n4. Autonomie hors-ligne & règles CSS");
const urls = (html.match(/https?:\/\/[^\s"'<>)]+/g) || []).filter((u) => u !== "http://www.w3.org/2000/svg");
check(urls.length === 0, "aucune URL réseau externe dans index.html", urls.join(", "));
check(!/<script[^>]+src=/i.test(html) && !/<link[^>]+stylesheet/i.test(html), "aucun script/feuille de style externe");
check(/\.hidden \{ display: none !important; \}/.test(html), ".hidden { display: none !important; } présent");
check(!/toast/i.test(html), "aucun toast flottant (aucune occurrence de « toast »)");
check(!/window\.confirm|confirm\(/.test(inlineScript), "aucun window.confirm");
check(/touch-action: manipulation/.test(html) && /-webkit-tap-highlight-color: transparent/.test(html), "touch-action + tap-highlight");
check(/#calc-input \{ font-size: 16px !important; \}/.test(html), "input de calcul en 16 px (anti-zoom iOS)");
check(/env\(safe-area-inset-bottom\)/.test(html), "safe-area-inset-bottom sur la barre basse");
check(/main\.pq-main\s*\{[^}]*padding-bottom:\s*calc\(136px \+ env\(safe-area-inset-bottom\)\)/.test(html), "main.pq-main définit padding-bottom: calc(136px + env(safe-area-inset-bottom))");
const mainTag = (html.match(/<main[^>]*>/) || [""])[0];
check(mainTag && !/\bpy-4\b|\bsm:py-6\b/.test(mainTag), "<main> sans utilitaires py-4 / sm:py-6 qui écrasaient padding-bottom", mainTag);
const onclickCurrentTab = (html.match(/onclick="[^"]*currentTab[^"]*"/g) || []);
check(onclickCurrentTab.length === 0, "aucun onclick inline ne référence la variable locale currentTab", onclickCurrentTab.join(", "));
check(/@media \(prefers-color-scheme: dark\)/.test(html), "mode sombre (prefers-color-scheme)");

// ---------------------------------------------------------------------------
console.log("\n5. Programme : hors-périmètre");
const plain = html.replace(/<[^>]+>/g, " ");
const banned = plain.match(/cin[ée]tique|catalyseur|diffraction|interf[ée]rence|interfrange|doppler|niveau sonore|d[ée]cibels?/gi);
check(!banned, "aucune référence à cinétique / diffraction / interférences / Doppler / décibels", banned && banned.join(", "));

// ---------------------------------------------------------------------------
// Chargement runtime (jsdom) avec un crochet de test injecté (non livré)
let JSDOM;
try { ({ JSDOM } = require("jsdom")); }
catch (e) { console.log("\n⚠️  jsdom introuvable : npm install --no-save jsdom"); process.exit(1); }

const HOOK = `
    window.__PQ_TEST__ = { MODULES, SPRINT_FORMULAS, TRAPS_QUESTIONS, BADGES, ALL_QUESTIONS,
      getState: () => state, getSession: () => session, getWorld: () => activeWorldIndex,
      getSheet: () => selectedSheetId, getQcmOrder: () => qcmOrder };
  })();`;
const testHtml = html.replace(/\n  \}\)\(\);\n  <\/script>/, HOOK + "\n  </script>");
if (testHtml === html) { console.log("Impossible d'injecter le crochet de test"); process.exit(1); }

const OLD_STATE = {
  xp: 120, streak: 3, lastPlayDate: "2026-01-01", stageScale: 10,
  completedStages: { "ab-s1": 8, "ci-s1": 3, "on-s2": 2 },
  mistakes: ["ab-1-3", "ci-1-1", "on-2-4", "dop-3-1"],
  badges: ["first_step", "wave_master", "kinetics_pro"],
  bestSprint: 2, bestBacBlanc: -1, carMode: false, soundOn: false
};

function makeDom(initialState = OLD_STATE) {
  const shared = { shareCalls: [], clip: [], audioCalls: 0 };
  const dom = new JSDOM(testHtml, {
    runScripts: "dangerously",
    pretendToBeVisual: true,
    url: "https://ovarloud.github.io/physiquest/",
    beforeParse(win) {
      win.localStorage.setItem("physiquest_v1", JSON.stringify(initialState));
      win.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {} });
      win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
      win.scrollTo = () => {};
      win.AudioContext = class {
        constructor() { this.currentTime = 0; this.state = "running"; this.destination = {}; shared.audioCalls++; }
        createOscillator() { return { type: "", frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
        createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
        resume() {}
      };
    }
  });
  return { dom, win: dom.window, shared };
}

const { dom, win, shared } = makeDom();
const T = win.__PQ_TEST__;
const $ = (sel) => win.document.querySelector(sel);
const $$ = (sel) => Array.from(win.document.querySelectorAll(sel));
const view = () => $("#app-view").innerHTML;
const clickOn = (needle) => {
  const b = $$("#app-view button").find((x) => (x.getAttribute("onclick") || "") === needle);
  if (!b) throw new Error("bouton introuvable : " + needle);
  b.click();
};

// ---------------------------------------------------------------------------
console.log("\n6. Structure du contenu pédagogique");
const M = T.MODULES;
check(M.length === 4, "4 modules / 4 mondes", M.length);
check(M.map((m) => m.world.name).join("|") === "Le Labo des Potions|La Cité des Spectres|Le Parc des Trajectoires|L'Archipel de Kepler", "noms des 4 mondes");
const stages = M.flatMap((m) => m.stages);
check(stages.length === 12 && M.every((m) => m.stages.length === 3), "12 étapes (3 par module)");
check(M.every((m) => m.stages.map((s) => s.title).join("|") === "Découverte|Entraînement Bac|Boss du chapitre"), "étapes Découverte → Entraînement Bac → Boss");
check(stages.every((s) => s.questions.length === 10), "10 questions par étape");
const Q = T.ALL_QUESTIONS;
check(Q.length === 120, "120 questions", Q.length);
check(new Set(Q.map((q) => q.id)).size === 120, "120 identifiants uniques");
check(new Set(Q.map((q) => q.prompt)).size === 120, "120 énoncés uniques");
const types = new Set(Q.map((q) => q.type));
check(["qcm", "match", "calc", "order"].every((t) => types.has(t)) && types.size === 4, "4 mécaniques (qcm, match, calc, order)");
check(M.every((m) => new Set(m.stages.flatMap((s) => s.questions.map((q) => q.type))).size === 4), "chaque module mélange les 4 mécaniques");
check(Q.filter((q) => q.type === "qcm").every((q) => q.choices.length === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4 && new Set(q.choices).size === 4 && q.hint && q.explanation), "QCM : 4 choix distincts, réponse valide, indice + explication");
check(Q.filter((q) => q.type === "match").every((q) => q.pairs.length === 4 && new Set(q.pairs.map((p) => p.right)).size === 4), "Match : 4 paires distinctes");
check(Q.filter((q) => q.type === "order").every((q) => q.steps.length === 4 && new Set(q.steps).size === 4), "Order : 4 étapes distinctes");
check(Q.filter((q) => q.type === "calc").every((q) => typeof q.answer === "number" && q.tolerance > 0 && "unit" in q), "Calc : réponse numérique, tolérance > 0, unité");
check(M.every((m) => m.sheet.formulas.length === 5 && m.sheet.traps.length === 3), "4 fiches : 5 formules + 3 pièges chacune");
check(M.every((m) => m.sheet.formulas.every((f) => f.units && f.units.length > 0)), "unités indiquées sous chaque formule de fiche");
check(T.SPRINT_FORMULAS.length === 18 && new Set(T.SPRINT_FORMULAS.map((f) => f.q)).size === 18 && new Set(T.SPRINT_FORMULAS.map((f) => f.a)).size === 18, "18 formules Sprint uniques");
check(T.TRAPS_QUESTIONS.length === 10 && T.TRAPS_QUESTIONS.some((t) => t.isTrue) && T.TRAPS_QUESTIONS.some((t) => !t.isTrue), "10 Pièges du Bac (Vrai et Faux)");
check(T.BADGES.length === 8 && new Set(T.BADGES.map((b) => b.id)).size === 8, "8 badges");

// ---------------------------------------------------------------------------
console.log("\n7. Vérification numérique indépendante de toutes les questions de calcul");
// Chaque valeur est recalculée à partir des données de l'énoncé, avec les formules officielles.
const EXPECTED = {
  // Acides, bases & titrages (12)
  "ab-1-3": -Math.log10(1.0e-2),                    // pH = −log[H3O+]
  "ab-1-6": -Math.log10(1.0e-4),                    // pH = −log[H3O+]
  "ab-1-9": -Math.log10(1.0e-4),                    // pKa = −log(Ka)
  "ab-2-1": (0.10 * 15.0) / 20.0,                   // cA = cB·VE / VA
  "ab-2-4": 0.25 / 5,                               // cfille = cmère / F
  "ab-2-6": (0.050 * 100) / 0.25,                   // Vmère = cfille·Vfille / cmère
  "ab-2-8": (0.20 * 12.5) / 10.0,                   // cA = cB·VE / VA
  "ab-3-1": 10 * 0.042,                             // cmère = F · cdil
  "ab-3-3": -Math.log10(1.0e-2 / 10),               // dilution ×10 d'un acide fort
  "ab-3-5": -Math.log10(1.0e-14 / 1.0e-2),          // pH = −log(Ke/[HO−])
  "ab-3-7": (0.10 * 16.0) / (2 * 20.0),             // diacide : cA = cB·VE / (2·VA)
  "ab-3-9": 20 * 0.035,                             // cmère = F · cdil
  // Méthodes physiques d'analyse (14)
  "ap-1-3": 2.5e-3 * 1000,                          // mol/L → mol/m³
  "ap-1-4": 27 + 273.15,                            // T(K) = θ + 273,15
  "ap-1-6": (2.0 * 1.0e5) / 1.0e3,                  // bar → kPa
  "ap-1-8": 45,                                     // 1 mol/m³ = 1 mmol/L
  "ap-2-1": (0.50 / 250) * 1000,                    // c = A/k, en mmol/L
  "ap-2-4": ((1.0 * 8.31 * 300) / 1.0e5) * 1000,    // V = nRT/P, en L
  "ap-2-6": 6.0 / 0.25,                             // Vm = V/n
  "ap-2-8": 400 * 1.0 * 2.0e-3,                     // A = ε·ℓ·c
  "ap-2-10": ((0.10 * 8.31 * 300) / 2.0e-3) / 1000, // P = nRT/V, en kPa
  "ap-3-1": (5.0 + 7.6) * 10,                       // σ = Σ λi[Xi] (mS/m)
  "ap-3-3": (4.0e-3 / 2.0) * 1000,                  // G = I/U, en mS
  "ap-3-5": 2 * 5.0,                                // MgCl2 → Mg2+ + 2 Cl−
  "ap-3-7": 0.010 * 250,                            // G = kcell·σ (mS)
  "ap-3-9": (7.4 + 7.6) * 2.0,                      // σ = Σ λi[Xi] (mS/m)
  // Cinématique & lois de Newton (14)
  "me-1-4": (1000 * 2.5) / 1000,                    // F = m·a, en kN
  "me-1-6": (10.0 - 4.0) / 3.0,                     // a = Δv / Δt
  "me-1-8": (10 ** 2) / 25,                         // an = v²/R
  "me-1-10": 0.50 * 9.8,                            // P = m·g
  "me-2-2": (20 * 0.50) / 10,                       // tS = v0·sinα / g
  "me-2-4": 7000 ** 2 / 7.0e6,                      // an = v²/R
  "me-2-5": 10 * 0.50,                              // vx = v0·cosα
  "me-2-7": 0.5 * 10 * 3.0 ** 2,                    // d = ½·g·t²
  "me-2-10": 2 * 1.2,                               // timpact = 2·tS
  "me-3-1": -0.5 * 10 * 1.0 ** 2 + 20 * 0.50 * 1.0, // y(tS)
  "me-3-3": 6 * 2 - 2,                              // vx = dx/dt = 6t − 2
  "me-3-5": 4.0,                                    // ax = d²x/dt² = 4
  "me-3-7": 9.8 * 0.50,                             // a = g·sinβ
  "me-3-9": 15 * 2.0,                               // xmax = v0x·timpact
  // Lois de Kepler & satellites (12)
  "ke-1-3": 6370 + 430,                             // r = RT + h
  "ke-1-7": 6370 + 400,                             // r = RT + h
  "ke-1-10": 1.5 * 3600,                            // h → s
  "ke-2-1": (2 * 3.14 * 7.0e6) / 7000 / 60,         // T = 2πr/v, en min
  "ke-2-3": Math.sqrt(4 ** 3) * 1.0,                // 3e loi de Kepler
  "ke-2-6": Math.sqrt(9 ** 3),                      // T² = a³ (UA, ans)
  "ke-2-8": 4.5e7 / 6000,                           // v = 2πr / T
  "ke-3-1": Math.sqrt(4.0e14 / 1.6e7) / 1000,       // v = √(GM/r), en km/s
  "ke-3-3": 4.0e14 / (2.0e7) ** 2,                  // a = GM/r²
  "ke-3-6": Math.sqrt(4.0e14 / 1.0e8) / 1000,       // v = √(GM/r), en km/s
  "ke-3-7": Math.sqrt(4 ** 3) * 2.0,                // T2 = T1·√(4³)
  "ke-3-9": 2.5e14 / (5.0e6) ** 2                   // g0 = GM / R²
};
const calcs = Q.filter((q) => q.type === "calc");
check(calcs.every((q) => q.id in EXPECTED), `toutes les questions calc ont un recalcul de référence (${calcs.length})`, calcs.filter((q) => !(q.id in EXPECTED)).map((q) => q.id).join(","));
for (const q of calcs) {
  const exp = EXPECTED[q.id];
  const diff = Math.abs(exp - q.answer);
  const relTol = q.tolerance / Math.abs(exp);
  check(diff <= q.tolerance && relTol <= 0.05, `${q.id} : attendu ${+exp.toPrecision(6)} ${q.unit} — corrigé ${q.answer} ± ${q.tolerance}`, `écart ${diff}, tolérance relative ${(relTol * 100).toFixed(1)} %`);
}

// ---------------------------------------------------------------------------
console.log("\n8. Smoke test runtime");
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const st = T.getState();

  function answerQuestionCorrect(q, rootWin = win) {
    const q$ = (sel) => rootWin.document.querySelector(sel);
    const q$$ = (sel) => Array.from(rootWin.document.querySelectorAll(sel));
    const qClick = (needle) => {
      const b = q$$("#app-view button").find((x) => (x.getAttribute("onclick") || "") === needle);
      if (!b) throw new Error("bouton introuvable : " + needle);
      b.click();
    };
    if (q.type === "qcm") qClick(`submitQCM(${q.answer})`);
    else if (q.type === "calc") { q$("#calc-input").value = String(q.answer).replace(".", ","); qClick("submitCalc()"); }
    else if (q.type === "match") { for (let k = 0; k < 4; k++) { qClick(`clickMatchLeft(${k})`); qClick(`clickMatchRight(${k})`); } }
    else if (q.type === "order") {
      for (let k = 0; k < 4; k++) {
        const btns = q$$("#app-view button").filter((b) => /^pickOrderStep\(/.test(b.getAttribute("onclick") || ""));
        const target = btns.find((b) => b.textContent.includes(q.steps[k].replace(/<[^>]+>/g, "").slice(0, 25)));
        target.click();
      }
      qClick("submitOrder()");
    }
  }
  function answerQuestionWrong(q) {
    if (q.type === "qcm") clickOn(`submitQCM(${(q.answer + 1) % 4})`);
    else if (q.type === "calc") { $("#calc-input").value = String(q.answer + q.tolerance * 20 + 5); clickOn("submitCalc()"); }
    else if (q.type === "match") {
      clickOn("clickMatchLeft(0)"); clickOn("clickMatchRight(1)");
      for (let k = 0; k < 4; k++) { clickOn(`clickMatchLeft(${k})`); clickOn(`clickMatchRight(${k})`); }
    } else if (q.type === "order") {
      for (let k = 3; k >= 0; k--) {
        const btns = $$("#app-view button").filter((b) => /^pickOrderStep\(/.test(b.getAttribute("onclick") || ""));
        const target = btns.find((b) => b.textContent.includes(q.steps[k].replace(/<[^>]+>/g, "").slice(0, 25)));
        target.click();
      }
      clickOn("submitOrder()");
    }
  }

  // Migration v4/v5 (/4 sans stageScale) → v6 (/10)
  const legacy = makeDom({
    xp: 120, streak: 3, lastPlayDate: "2026-01-01",
    completedStages: { "ab-s1": 4, "ab-s2": 3 },
    mistakes: ["ab-1-3"], badges: ["first_step", "wave_master"],
    bestSprint: 5, bestBacBlanc: 15, carMode: false, soundOn: false
  });
  const lst = legacy.win.__PQ_TEST__.getState();
  check(
    lst.stageScale === 10 &&
    Object.keys(lst.completedStages).length === 0 &&
    lst.xp === 120 && lst.streak === 3 &&
    JSON.stringify(lst.badges) === JSON.stringify(["first_step"]),
    "migration stageScale : completedStages remis à zéro, XP/série/badges valides conservés",
    JSON.stringify({ stageScale: lst.stageScale, completedStages: lst.completedStages, xp: lst.xp, badges: lst.badges })
  );
  legacy.dom.window.close();

  // Nettoyage des anciens IDs (avec stageScale: 10)
  check(JSON.stringify(st.mistakes) === JSON.stringify(["ab-1-3"]), "loadState() purge les IDs obsolètes de mistakes", JSON.stringify(st.mistakes));
  check(JSON.stringify(Object.keys(st.completedStages)) === JSON.stringify(["ab-s1"]), "loadState() purge completedStages", JSON.stringify(st.completedStages));
  check(JSON.stringify(st.badges) === JSON.stringify(["first_step"]), "loadState() purge les badges obsolètes", JSON.stringify(st.badges));

  // Parcours & mondes + verrouillage initial de l'étape 3 (seule ab-s1 est faite)
  check($("#app-view .world-selector") && $$(".world-pill").length === 4, "Parcours : sélecteur des 4 mondes");
  check(/← Préc\./.test(view()) && /Suiv\. →/.test(view()), "boutons ← Préc. / Suiv. →");
  check($$(".map-node-btn").length === 3 && $(".map-basecamp-btn"), "3 nœuds d'étape + Camp de base");
  check($(".map-quarky-pos") && $(".node-current-ring"), "Quarky positionné + anneau pulsant sur l'étape active");
  check(/★/.test(view()) && /8\/10/.test(view()), "étoiles de maîtrise + score /10 affichés pour l'étape validée");
  check(/🔒/.test(view()) && /6\/10/.test(view()), "étape 3 verrouillée tant que l'étape 2 n'est pas validée (6/10)");
  win.startStage("acides-bases", "ab-s3");
  check(!T.getSession() && /6\/10/.test(view()) && /Valider l'étape 2|valider d'abord l'étape 2|étape 2/i.test(view()), "impossible de lancer ab-s3 verrouillée (reste sur le parcours avec avis 6/10)");
  win.selectWorld(2); check(T.getWorld() === 2 && /Le Parc des Trajectoires/.test(view()), "selectWorld(2) → Monde 3");
  win.selectWorld(4); check(T.getWorld() === 0 && /Le Labo des Potions/.test(view()), "selectWorld boucle (4 → Monde 1)");
  win.selectWorld(-1); check(T.getWorld() === 3 && /L'Archipel de Kepler/.test(view()), "selectWorld boucle (−1 → Monde 4)");

  // Fiches
  win.openModuleSheet("kepler");
  check(/L'essentiel en 30 secondes/.test(view()) && /Lois de Kepler/.test(view()), "Camp de base → fiche du module");
  clickOn("selectSheet('analyse-physique')");
  check(T.getSheet() === "analyse-physique" && /Beer-Lambert/.test(view()), "changement d'onglet de fiche (selectSheet)");

  // Échec sur ab-s2 (< 6/10) : reste non validée, ab-s3 reste verrouillée, bouton Retenter
  win.navigate("path");
  win.selectWorld(0);
  win.startStage("acides-bases", "ab-s2");
  check($("#mobile-nav").classList.contains("is-hidden"), "barre de navigation basse masquée pendant le quiz");
  check($("#quarky-banner").classList.contains("hidden"), "bandeau masqué pendant le quiz");
  for (let i = 0; i < 10; i++) {
    const s = T.getSession(); const q = s.questions[s.index];
    if (i < 5) answerQuestionCorrect(q);
    else answerQuestionWrong(q);
    clickOn("nextQuestion()");
  }
  check(
    T.getState().completedStages["ab-s2"] === undefined &&
    /5 \/ 10/.test(view()) &&
    /Retenter l'étape/.test(view()) &&
    /6\/10/.test(view()),
    "score 5/10 : étape non validée, bouton Retenter affiché, objectif 6/10 rappelé"
  );
  win.startStage("acides-bases", "ab-s3");
  check(!T.getSession() && /6\/10/.test(view()), "ab-s3 reste verrouillée après un échec 5/10 à ab-s2");

  // Réussite sur ab-s2 (10/10) → débloque ab-s3
  win.startStage("acides-bases", "ab-s2");
  let ab2AllOk = true;
  for (let i = 0; i < 10; i++) {
    const s = T.getSession(); const q = s.questions[s.index];
    answerQuestionCorrect(q);
    if (!/✅ Excellent/.test(view())) ab2AllOk = false;
    clickOn("nextQuestion()");
  }
  check(ab2AllOk && T.getState().completedStages["ab-s2"] === 10 && /Étape suivante →/.test(view()), "ab-s2 : 10/10 validé, bouton Étape suivante affiché");

  // Étape complète ab-s3 (10 questions) jouée via l'UI → débloque Monde suivant
  win.startStage("acides-bases", "ab-s3");
  let ab3AllOk = true;
  for (let i = 0; i < 10; i++) {
    const s = T.getSession(); const q = s.questions[s.index];
    answerQuestionCorrect(q);
    if (!/✅ Excellent/.test(view())) ab3AllOk = false;
    clickOn("nextQuestion()");
  }
  check(ab3AllOk && T.getState().completedStages["ab-s3"] === 10 && /Partager mon score/.test(view()) && /Monde suivant →/.test(view()), "bilan d'étape ab-s3 : 10/10 + Partager + Monde suivant");
  check(T.getState().maxCombo >= 10 && T.getState().xp > 120, "XP et combo (>= 10) mis à jour");
  clickOn("goToWorld(1)");
  check(T.getWorld() === 1 && /La Cité des Spectres/.test(view()), "bouton Monde suivant → goToWorld(1) (La Cité des Spectres)");

  // Monde 2 : ap-s1 (10 q.) puis ap-s2 (10 q., contenant order)
  win.startStage("analyse-physique", "ap-s1");
  for (let i = 0; i < 10; i++) { answerQuestionCorrect(T.getSession().questions[i]); clickOn("nextQuestion()"); }
  check(T.getState().completedStages["ap-s1"] === 10, "ap-s1 : 10/10 validé (débloque ap-s2)");
  win.startStage("analyse-physique", "ap-s2");
  for (let i = 0; i < 10; i++) {
    const s = T.getSession(); const q = s.questions[s.index];
    answerQuestionCorrect(q);
    check(/✅ Excellent/.test(view()), `ap-s2 question ${i + 1} (${q.type}) validée via l'interface`);
    clickOn("nextQuestion()");
  }
  check(T.getState().completedStages["ap-s2"] === 10, "ap-s2 : 10/10 validé");

  // Association (match) avec erreur volontaire → compté comme raté + correction affichée
  win.startStage("acides-bases", "ab-s1");
  for (let i = 0; i < 10; i++) {
    const s = T.getSession(); const q = s.questions[s.index];
    if (q.type === "match") {
      clickOn("clickMatchLeft(0)"); clickOn("clickMatchRight(1)"); // erreur volontaire
      for (let k = 0; k < 4; k++) { clickOn(`clickMatchLeft(${k})`); clickOn(`clickMatchRight(${k})`); }
      check(/Piège repéré/.test(view()) && /Les bonnes paires/.test(view()) && T.getState().mistakes.includes(q.id), "match avec erreur → compté comme raté + correction affichée");
      T.getState().mistakes = T.getState().mistakes.filter((id) => id !== q.id);
      break;
    }
    answerQuestionCorrect(q);
    clickOn("nextQuestion()");
  }

  // Mélange des QCM : sur 200 tirages, la bonne réponse n'est pas toujours en A
  const seen = new Set();
  for (let k = 0; k < 200; k++) { win.startStage("acides-bases", "ab-s1"); seen.add(T.getQcmOrder().indexOf(0)); }
  check(seen.size === 4, "choix QCM mélangés (bonne réponse sur A, B, C et D)");

  // Mauvaise réponse → Atelier Zéro Erreur
  win.startStage("acides-bases", "ab-s1");
  const s1 = T.getSession(); const q1 = s1.questions[0];
  clickOn(`submitQCM(${(q1.answer + 1) % 4})`);
  check(T.getState().mistakes.includes(q1.id) && /Piège repéré/.test(view()), "réponse fausse → ajoutée aux erreurs + feedback bienveillant");
  // Partage (fallback presse-papiers puis navigator.share)
  win.navigate("challenges");
  const nErr = T.getState().mistakes.length;
  win.startQuickChallenge("errors");
  check(T.getSession().mode === "errors" && T.getSession().questions.length === nErr, "Atelier « Zéro Erreur » lancé avec les questions ratées");
  const xpBefore = T.getState().xp;
  for (let k = 0; k < nErr; k++) {
    const s = T.getSession(); const q = s.questions[s.index];
    if (q.type === "qcm") clickOn(`submitQCM(${q.answer})`);
    else if (q.type === "calc") { $("#calc-input").value = String(q.answer); clickOn("submitCalc()"); }
    else if (q.type === "match") { for (let j = 0; j < 4; j++) { clickOn(`clickMatchLeft(${j})`); clickOn(`clickMatchRight(${j})`); } }
    else { for (let j = 0; j < 4; j++) { const btns = $$("#app-view button").filter((b) => /^pickOrderStep\(/.test(b.getAttribute("onclick") || "")); btns.find((b) => b.textContent.includes(q.steps[j].replace(/<[^>]+>/g, "").slice(0, 25))).click(); } clickOn("submitOrder()"); }
    clickOn("nextQuestion()");
  }
  check(T.getState().mistakes.length === 0 && T.getState().xp - xpBefore >= 15 * nErr, "erreurs effacées dès réussite (+15 XP min. chacune)");

  // Partage du score
  win.navigator.clipboard = { writeText: (t) => { shared.clip.push(t); return Promise.resolve(); } };
  win.shareScore(); await sleep(20);
  check(shared.clip.length === 1 && /Score copié/.test($("#share-feedback").textContent), "partage : fallback copie presse-papiers");
  win.navigator.share = (d) => { shared.shareCalls.push(d); return Promise.resolve(); };
  win.shareScore(); await sleep(20);
  check(shared.shareCalls.length === 1 && /PhysiQuest/.test(shared.shareCalls[0].text), "partage : navigator.share");

  // Mini Bac Blanc
  win.startQuickChallenge("bacblanc");
  const bb = T.getSession();
  const perMod = {}; bb.questions.forEach((q) => (perMod[q.moduleId] = (perMod[q.moduleId] || 0) + 1));
  check(bb.questions.length === 12 && Object.values(perMod).every((n) => n === 3) && Object.keys(perMod).length === 4 && bb.timeLeft === 600, "Mini Bac Blanc : 12 questions (3/module), chrono 10 min");
  check($("#quiz-timer") !== null, "chrono affiché");
  for (let k = 0; k < 12; k++) {
    const s = T.getSession(); const q = s.questions[s.index];
    if (q.type === "qcm") clickOn(`submitQCM(${q.answer})`);
    else if (q.type === "calc") { $("#calc-input").value = String(q.answer); clickOn("submitCalc()"); }
    else if (q.type === "match") { for (let j = 0; j < 4; j++) { clickOn(`clickMatchLeft(${j})`); clickOn(`clickMatchRight(${j})`); } }
    else { for (let j = 0; j < 4; j++) { const btns = $$("#app-view button").filter((b) => /^pickOrderStep\(/.test(b.getAttribute("onclick") || "")); btns.find((b) => b.textContent.includes(q.steps[j].replace(/<[^>]+>/g, "").slice(0, 25))).click(); } clickOn("submitOrder()"); }
    clickOn("nextQuestion()");
  }
  check(/20 \/ 20/.test(view()) && /Mention Très Bien/.test(view()) && /Bilan par module/.test(view()), "note /20, mention et barres par module");
  check(T.getState().bestBacBlanc === 20 && T.getState().badges.includes("bac_ready"), "record Bac Blanc + badge débloqué");

  // Sprint Formules
  win.startQuickChallenge("sprint");
  check(T.getSession().mode === "sprint" && T.getSession().timeLeft === 60 && $("#sprint-timer"), "Sprint 60 s lancé");
  for (let k = 0; k < 9; k++) {
    const s = T.getSession(); const idx = s.choices.findIndex((c) => c.q === s.currentItem.q); win.answerSprint(idx);
  }
  T.getSession().timeLeft = 1; await sleep(1150);
  check(/Sprint Formules terminé/.test(view()) && T.getState().bestSprint === 9 && T.getState().badges.includes("sprinter_60"), "fin du Sprint, record sauvegardé (9), badge Sprinter");

  // Pièges du Bac (chrono)
  win.startQuickChallenge("traps");
  check(T.getSession().items.length === 8 && $("#traps-timer") && T.getSession().timeLeft === 120, "Pièges du Bac : 8 Vrai/Faux + chrono");
  for (let k = 0; k < 8; k++) { win.answerTrap(T.getSession().items[T.getSession().index].isTrue); win.nextTrap(); }
  check(/Chasse aux pièges terminée/.test(view()) && /8 \/ 8/.test(view()) && T.getState().trapsDone === 1, "Pièges du Bac : bilan 8/8");
  win.startQuickChallenge("traps"); T.getSession().timeLeft = 1; await sleep(1150);
  check(/Temps écoulé/.test(view()), "Pièges du Bac : fin au chrono");

  // Badges silencieux : aucun élément flottant ajouté
  const fixedEls = $$("body *").filter((el) => win.getComputedStyle(el).position === "fixed").map((el) => el.id || el.className);
  check(fixedEls.every((id) => ["confetti-canvas", "mobile-nav", "mobile-nav "].includes(String(id).trim())), "aucun toast/bannière flottante (seuls canvas confettis + nav basse sont fixes)", fixedEls.join(","));

  // Mode Voiture & son
  win.toggleCarMode();
  check(win.document.body.classList.contains("car-mode") && T.getState().carMode === true && JSON.parse(win.localStorage.getItem("physiquest_v1")).carMode === true, "Mode Voiture activé et persisté");
  win.toggleCarMode();
  check(!win.document.body.classList.contains("car-mode"), "Mode Voiture désactivé");
  check($("#sound-icon").textContent === "🔇" && T.getState().soundOn === false, "son muet par défaut");
  win.toggleSound();
  check($("#sound-icon").textContent === "🔊" && shared.audioCalls === 1, "son activé (Web Audio API synthétique)");
  win.toggleSound();

  // Badges & réinitialisation inline
  win.navigate("badges");
  check($$("#app-view .grid > div").length >= 8 && /Trophées \(\d\/8\)/.test(view()), "onglet Badges : 8 trophées");
  check(/Version v\d+ · Hors-ligne/.test(view()), "numéro de version affiché dans le pied de l'onglet Badges");
  clickOn("setResetConfirm(true)");
  check(/Tout effacer \?/.test(view()), "réinitialisation : confirmation inline");
  clickOn("setResetConfirm(false)");
  check(!/Tout effacer \?/.test(view()), "réinitialisation : annulation");
  clickOn("setResetConfirm(true)"); clickOn("resetProgress()");
  check(T.getState().xp === 0 && T.getState().badges.length === 0, "réinitialisation effective");

  // Navigation globale
  for (const tab of ["path", "sheets", "challenges", "badges"]) {
    win.navigate(tab);
    const active = $(`.mob-nav-btn[data-tab="${tab}"]`).classList.contains("is-active");
    check(active && !$("#mobile-nav").classList.contains("is-hidden"), `navigation : onglet ${tab}`);
  }

  // Bouton ✕ (quitSession) dans tous les modes de quiz/défis
  win.navigate("path");
  win.startStage("acides-bases", "ab-s1");
  clickOn("quitSession()");
  check(
    T.getSession() === null &&
    !$("#mobile-nav").classList.contains("is-hidden") &&
    !$("#quarky-banner").classList.contains("hidden") &&
    $(".world-stage-map") !== null,
    "croix ✕ depuis un quiz lancé via Parcours → ferme la session et réaffiche la carte"
  );

  win.openModuleSheet("kepler");
  clickOn("startStage('kepler', 'ke-s1')");
  clickOn("quitSession()");
  check(
    T.getSession() === null &&
    $(`.mob-nav-btn[data-tab="sheets"]`).classList.contains("is-active") &&
    /L'essentiel en 30 secondes/.test(view()),
    "croix ✕ depuis un quiz lancé via Fiches → revient sur l'onglet Fiches"
  );

  for (const [mode, label] of [["bacblanc", "Mini Bac Blanc"], ["sprint", "Sprint 60s"], ["traps", "Pièges du Bac"]]) {
    win.navigate("challenges");
    win.startQuickChallenge(mode);
    clickOn("quitSession()");
    check(
      T.getSession() === null &&
      $(`.mob-nav-btn[data-tab="challenges"]`).classList.contains("is-active") &&
      !$("#mobile-nav").classList.contains("is-hidden") &&
      !$("#quarky-banner").classList.contains("hidden") &&
      /Atelier « Zéro Erreur »/.test(view()),
      `croix ✕ depuis ${label} → ferme la session, coupe le chrono et revient sur Défis`
    );
  }

  console.log(`\nRésultat : ${passes} vérifications OK, ${failures} échec(s).`);
  dom.window.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error("Erreur du smoke test :", e); process.exit(1); });
