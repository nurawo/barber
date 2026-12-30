// キャラクターの造形。すべてこのゲーム用のオリジナルデザイン。
import * as THREE from "three";
import { cone, ell, sculpt, projectUV, paint } from "./sdf.js";
import { toon, inkOutline, canvasTex } from "./materials.js";
import { Cloth, Lock } from "./soft.js";

export const BONES = ["hips", "spine", "chest", "neck", "head", "armL", "foreL", "handL", "armR", "foreR", "handR", "legL", "shinL", "footL", "legR", "shinR", "footR"];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));

export const DIM = {
  akemi: { hip: 1.0, spine: 1.11, chest: 1.25, neck: 1.47, head: 1.54, sh: 0.172, shY: 1.42, ua: 0.27, fa: 0.25, lx: 0.092, legY: 0.97, thigh: 0.465, shin: 0.425, hunch: 0.04, headScale: 1.1, scale: 0.99 },
  hachi: { hip: 0.9, spine: 1.03, chest: 1.19, neck: 1.42, head: 1.48, sh: 0.235, shY: 1.36, ua: 0.27, fa: 0.25, lx: 0.13, legY: 0.87, thigh: 0.4, shin: 0.39, hunch: 0.36, headScale: 1.2, scale: 1.03 },
  tsuru: { hip: 0.9, spine: 1.01, chest: 1.14, neck: 1.35, head: 1.41, sh: 0.15, shY: 1.3, ua: 0.27, fa: 0.25, lx: 0.085, legY: 0.87, thigh: 0.41, shin: 0.38, hunch: 0.78, headScale: 1.36, scale: 0.88 },
  baba: { hip: 0.93, spine: 1.05, chest: 1.2, neck: 1.43, head: 1.5, sh: 0.205, shY: 1.375, ua: 0.265, fa: 0.25, lx: 0.115, legY: 0.9, thigh: 0.425, shin: 0.4, hunch: 0.42, headScale: 1.24, scale: 0.95 },
  toki: { hip: 0.99, spine: 1.1, chest: 1.24, neck: 1.46, head: 1.53, sh: 0.165, shY: 1.41, ua: 0.27, fa: 0.25, lx: 0.09, legY: 0.96, thigh: 0.46, shin: 0.42, hunch: 0.26, headScale: 1.13, scale: 1 },
};

// 顔の個性。age はしわの深さ(0〜1.4)
const TRAIT = {
  akemi: { fat: 0, soft: 1, age: 0.32, skin: "#f0c4a2", fold: "#a8604e", lip: "#d3294f", lid: "#3f8fb0", eye: "#6b3b22", brow: "#5a2a22", open: 1.02 },
  toki: { fat: 0, age: 0.85, skin: "#ecc9ae", fold: "#83505a", lip: "#7d1f45", lid: "#7b4a8c", eye: "#1c8f70", brow: "#c9c6d6", open: 0.78, mole: 1 },
  baba: { fat: 1, age: 1, skin: "#e0a47c", fold: "#7c3527", lip: "#c23a4e", lid: "#5a8fb5", eye: "#6a4a2a", brow: "#5b3f6e", open: 0.72, gold: 1 },
  hachi: { fat: 1, age: 1.12, skin: "#c98a5e", fold: "#66301e", lip: "#a34a40", lid: null, eye: "#3a2a20", brow: "#efeae0", open: 0.66, thick: 1 },
  tsuru: { fat: 0, age: 1.38, skin: "#e6c3a4", fold: "#7d4a3c", lip: "#a8606a", lid: null, eye: "#5d7fb0", brow: "#ffffff", open: 0.8, sleepy: 1, toothless: 1 },
};

const both = (f) => [...f(1, "L"), ...f(-1, "R")];

function hand(s, S, d, big = 1) {
  const x = s * (d.sh + d.ua + d.fa), y = d.shY, h = B["hand" + S];
  const out = [ell(h, [x + s * 0.045, y, 0], [0.052 * big, 0.03 * big, 0.045 * big])];
  for (let i = 0; i < 4; i++) { // 握った指
    const z = (i - 1.5) * 0.021 * big;
    out.push(cone(h, [x + s * 0.085 * big, y + 0.006, z], [x + s * 0.105 * big, y - 0.022, z], 0.0125 * big));
    out.push(cone(h, [x + s * 0.105 * big, y - 0.026, z], [x + s * 0.066 * big, y - 0.044, z], 0.0115 * big));
  }
  out.push(cone(h, [x + s * 0.03, y - 0.012, 0.038 * big], [x + s * 0.082, y - 0.04, 0.036 * big], 0.0145 * big, 0.0115 * big));
  return out;
}

function headPrims(d, id) {
  const y = d.head + 0.115, h = B.head, common = [ell(h, [0, y + 0.03, -0.012], [0.088, 0.104, 0.102])];
  return TRAIT[id].fat ? [...common, // 下ぶくれ。頬と顎がたるんでいる
    ell(h, [0, y - 0.05, 0.026], [0.084, 0.068, 0.068]), ell(h, [0, y - 0.1, 0.05], [0.036, 0.022, 0.03]),
    ell(h, [0, y - 0.122, 0.018], [0.058, 0.026, 0.046]),
    ...both((s) => [ell(h, [s * 0.052, y - 0.03, 0.058], [0.034, 0.026, 0.03]), ell(h, [s * 0.063, y - 0.078, 0.038], [0.031, 0.036, 0.036])]),
  ] : TRAIT[id].soft ? [...common, // まだ張りの残る頬
    ell(h, [0, y - 0.046, 0.027], [0.073, 0.07, 0.066]), ell(h, [0, y - 0.1, 0.06], [0.027, 0.022, 0.026]),
    ...both((s) => [ell(h, [s * 0.048, y - 0.026, 0.057], [0.032, 0.026, 0.028])]),
  ] : [...common, // 頬がこけ、顎がとがっている
    ell(h, [0, y - 0.045, 0.024], [0.066, 0.072, 0.064]), ell(h, [0, y - 0.108, 0.068], [0.021, 0.027, 0.024]),
    ...both((s) => [ell(h, [s * 0.056, y - 0.016, 0.054], [0.028, 0.02, 0.028]), cone(h, [s * 0.062, y - 0.05, 0.02], [s * 0.02, y - 0.108, 0.055], 0.016, 0.015)]),
  ];
}
const faceBits = (d, id) => {
  const y = d.head + 0.115, h = B.head;
  return [
    ...(TRAIT[id].fat
      ? [cone(h, [0, y + 0.012, 0.08], [0, y - 0.03, 0.108], 0.009, 0.015), ell(h, [0, y - 0.034, 0.108], [0.021, 0.017, 0.018]), ...both((s) => [ell(h, [s * 0.017, y - 0.039, 0.096], [0.011, 0.011, 0.013])])]
      : TRAIT[id].soft ? [cone(h, [0, y + 0.012, 0.082], [0, y - 0.034, 0.101], 0.0072, 0.0112)]
      : [cone(h, [0, y + 0.02, 0.08], [0, y - 0.006, 0.108], 0.007, 0.0105), cone(h, [0, y - 0.006, 0.108], [0, y - 0.044, 0.111], 0.0105, 0.0095), ...both((s) => [ell(h, [s * 0.012, y - 0.039, 0.094], [0.008, 0.008, 0.011])])]),
    ...both((s) => [ell(h, [s * 0.091, y - 0.01, -0.008], [0.012, 0.038, 0.023], [0, s * 0.35, 0]), ell(h, [s * 0.09, y - 0.044, -0.004], [0.009, 0.015, 0.012])]), // 福耳
  ];
};
// 落ちくぼんだ目とこけた頬
const faceCuts = (d, id) => {
  const y = d.head + 0.115, h = B.head;
  return both((s) => [ell(h, [s * 0.04, y + 0.004, 0.106], [0.026, 0.0155, 0.02]), ...(!TRAIT[id].fat && !TRAIT[id].soft ? [ell(h, [s * 0.082, y - 0.056, 0.066], [0.022, 0.03, 0.026])] : [])]);
};

// ---- 顔(正面投影テクスチャ)。表情ごとに描き分ける ----
export const FACE_BOX = (d) => [-0.14, d.head - 0.02, 0.14, d.head + 0.27];
const EXPR = ["calm", "fierce", "shout", "hurt", "shut", "smile"];

function stroke(g, w, c, pts, close = false) {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 4) g.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]);
  if (close) { g.closePath(); g.fillStyle = c; g.fill(); } else { g.lineWidth = w; g.strokeStyle = c; g.lineCap = "round"; g.stroke(); }
}

function drawFace(g, d, id, ex) {
  const y = d.head + 0.115, T = TRAIT[id], { fat, fold, age } = T, ink = "#1c1220", soft = T.soft ? "rgba(190,96,84,.2)" : fat ? "rgba(150,62,44,.34)" : "rgba(140,78,92,.32)";
  g.fillStyle = SKIN[id]; g.fillRect(-1, 0, 2, 3);
  // しわは年齢で太さと本数が変わる
  const line = (w, pts, c = fold) => { if (c === fold) { if (age < 0.5 && w < 0.0034) return; w *= 0.4 + 0.62 * age; } stroke(g, w, c, pts); };
  const shade = (pts) => stroke(g, 0, soft, pts, true);
  // しみ
  g.fillStyle = `rgba(120,62,40,${age > 0.5 ? 0.18 + age * 0.13 : 0})`;
  for (const [x, dy, q] of [[-0.066, 0.03, 0.005], [0.071, 0.022, 0.004], [-0.058, -0.03, 0.0035], [0.03, 0.082, 0.004], [-0.04, 0.09, 0.003], [0.064, -0.05, 0.004]]) { g.beginPath(); g.ellipse(x, y + dy, q * 1.3, q, x * 9, 0, 7); g.fill(); }
  const shut = ex === "shut" || ex === "hurt" || ex === "smile" || (T.sleepy && ex === "calm"), mad = ex === "fierce" || ex === "shout", ang = mad ? 1.15 : ex === "hurt" ? -0.9 : 0.35;
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    // 眼窩・頬・ほうれい線の影
    shade([0.012, y + 0.014, 0.036, y + 0.034, 0.074, y + 0.012, 0.062, y - 0.032, 0.022, y - 0.018, 0.012, y - 0.004, 0.012, y + 0.014]);
    if (fat) { shade([0.024, y - 0.04, 0.05, y - 0.06, 0.05, y - 0.104, 0.036, y - 0.088, 0.024, y - 0.04]); shade([0.048, y - 0.112, 0.084, y - 0.1, 0.098, y - 0.06, 0.1, y - 0.13, 0.048, y - 0.13]); }
    else { shade([0.05, y - 0.024, 0.074, y - 0.034, 0.088, y - 0.02, 0.078, y - 0.086, 0.044, y - 0.098, 0.054, y - 0.06, 0.05, y - 0.024]); shade([0.02, y - 0.044, 0.036, y - 0.066, 0.032, y - 0.094, 0.026, y - 0.07, 0.02, y - 0.044]); }
    if (shut) {
      line(0.006, [0.016, y + (ex === "smile" ? -0.004 : 0.004), 0.04, ex === "smile" ? y + 0.018 : y - 0.012, 0.066, y + (ex === "smile" ? -0.006 : 0.004)], ink);
      if (ex === "hurt") line(0.004, [0.02, y + 0.016, 0.04, y + 0.004, 0.066, y + 0.002], ink);
    } else {
      const open = ex === "shout" ? 1.3 : mad ? Math.max(0.92, T.open) : T.open;
      g.save();
      g.beginPath(); g.moveTo(0.016, y - 0.002); g.quadraticCurveTo(0.036, y + 0.018 * open, 0.063, y + 0.002); g.quadraticCurveTo(0.044, y - 0.012, 0.016, y - 0.002);
      g.fillStyle = "#fff6e2"; g.fill(); g.clip();
      g.fillStyle = T.eye; g.beginPath(); g.arc(0.039, y + 0.0005, ex === "shout" ? 0.0074 : 0.0092, 0, 7); g.fill();
      g.fillStyle = ink; g.beginPath(); g.arc(0.039, y + 0.001, ex === "shout" ? 0.0034 : 0.0046, 0, 7); g.fill();
      g.strokeStyle = "rgba(190,40,30,.6)"; g.lineWidth = 0.0009; for (const k of [0, 1, 2]) { g.beginPath(); g.moveTo(0.061, y + 0.002 - k * 0.002); g.lineTo(0.05, y + 0.004 - k * 0.004); g.stroke(); } // 血走り
      g.fillStyle = "rgba(40,20,40,.4)"; g.fillRect(0, y + 0.0065 * open, 0.1, 0.02);
      g.fillStyle = "#fff"; g.beginPath(); g.arc(0.043, y + 0.0045, 0.0022, 0, 7); g.fill();
      g.restore();
      line(0.0066, [0.013, y - 0.002, 0.036, y + 0.0205 * open, 0.068, y - 0.001], ink); // かぶさった瞼
      line(0.0026, [0.02, y - 0.006, 0.044, y - 0.0145, 0.062, y - 0.001], ink);
      if (T.soft || id === "toki") { line(0.0042, [0.064, y + 0.0, 0.074, y + 0.003, 0.08, y + 0.011], ink); line(0.005, [0.018, y + 0.015, 0.04, y + 0.03, 0.07, y + 0.012], T.lid); }
      else if (T.lid) line(0.005, [0.018, y + 0.015, 0.04, y + 0.028, 0.068, y + 0.01], T.lid); // 青いアイシャドウ
    }
    line(0.003, [0.016, y + 0.018, 0.038, y + 0.034, 0.072, y + 0.012]); // 二重に垂れた瞼
    // 目袋
    line(0.0036, [0.016, y - 0.013, 0.038, y - 0.032, 0.064, y - 0.012]); line(0.0024, [0.022, y - 0.021, 0.042, y - 0.04, 0.066, y - 0.021]);
    // 目尻の烏の足跡
    for (const k of [-1, 0, 1, 2]) line(0.0026, [0.07, y + 0.002 - k * 0.006, 0.079, y + 0.003 - k * 0.011, 0.089, y + 0.008 - k * 0.018]);
    // ほうれい線・口角のたるみ・頬のしわ
    if (fat) { line(0.0048, [0.022, y - 0.032, 0.046, y - 0.046, 0.044, y - 0.09]); line(0.0036, [0.033, y - 0.082, 0.04, y - 0.098, 0.034, y - 0.116]); line(0.0028, [0.058, y - 0.05, 0.068, y - 0.072, 0.058, y - 0.1]); line(0.0024, [0.071, y - 0.04, 0.081, y - 0.066, 0.074, y - 0.092]); }
    else { line(0.004, [0.017, y - 0.034, 0.036, y - 0.05, 0.032, y - 0.088]); line(0.003, [0.027, y - 0.08, 0.031, y - 0.096, 0.024, y - 0.112]); for (const k of [0, 1, 2]) line(0.0024, [0.05 + k * 0.012, y - 0.03 - k * 0.004, 0.056 + k * 0.012, y - 0.055, 0.047 + k * 0.011, y - 0.082]); }
    // 眉
    const by = y + 0.04, th = T.thick ? 0.013 : T.sleepy ? 0.012 : fat ? 0.0085 : 0.005;
    g.fillStyle = T.brow; g.beginPath(); g.moveTo(0.011, by - 0.012 * ang); g.quadraticCurveTo(0.038, by + (fat ? 0.017 : 0.021), 0.074, by - 0.004); g.quadraticCurveTo(0.038, by + (fat ? 0.017 : 0.021) - th * 1.6, 0.012, by - 0.012 * ang - th); g.fill(); g.lineWidth = 0.002; g.strokeStyle = ink; g.stroke();
    if (fat || T.soft) { g.fillStyle = "rgba(222,70,70,.3)"; g.beginPath(); g.ellipse(0.057, y - 0.036, 0.021, 0.014, 0, 0, 7); g.fill(); }
    g.restore();
  }
  // 額のしわ・眉間
  for (const k of [0, 1, 2]) line(0.0032 - k * 0.0004, [-0.05 + k * 0.006, y + 0.058 + k * 0.0115, -0.022, y + 0.067 + k * 0.0115, 0, y + 0.062 + k * 0.0115, 0.024, y + 0.057 + k * 0.0115, 0.05 - k * 0.006, y + 0.06 + k * 0.0115]);
  for (const s of [-1, 1]) line(mad ? 0.0042 : 0.0028, [s * 0.006, y + 0.045, s * 0.01, y + 0.032, s * 0.006, y + 0.02], mad ? ink : fold);
  for (const k of [0, 1]) line(0.0024, [-0.009, y + 0.014 - k * 0.007, 0, y + 0.011 - k * 0.007, 0.009, y + 0.014 - k * 0.007]);
  // 鼻
  const ny = fat ? y - 0.046 : y - 0.05;
  line(0.0038, [-0.016, ny + 0.003, 0, ny - 0.005, 0.016, ny + 0.003], ink); for (const s of [-1, 1]) line(0.003, [s * 0.021, ny + 0.012, s * 0.027, ny + 0.004, s * 0.019, ny - 0.001], fold);
  // 口: しぼんだ唇と縦じわ
  const my = y - 0.075, lip = T.lip;
  if (age > 0.5) for (let k = -4; k <= 4; k++) if (k) line(0.0019, [k * 0.0058, my + 0.011, k * 0.0061, my + 0.015, k * 0.0068, my + 0.0195]);
  if (ex === "shout" || ex === "hurt") {
    const dn = ex === "shout" ? 0.034 : 0.018, w = 0.029;
    g.fillStyle = lip; g.beginPath(); g.moveTo(-w - 0.004, my + 0.007); g.quadraticCurveTo(0, my + 0.021, w + 0.004, my + 0.007); g.quadraticCurveTo(w * 0.9, my - dn - 0.005, 0, my - dn - 0.005); g.quadraticCurveTo(-w * 0.9, my - dn - 0.005, -w - 0.004, my + 0.007); g.fill();
    g.save(); g.beginPath(); g.moveTo(-w, my + 0.006); g.quadraticCurveTo(0, my + 0.014, w, my + 0.006); g.quadraticCurveTo(w * 0.8, my - dn, 0, my - dn); g.quadraticCurveTo(-w * 0.8, my - dn, -w, my + 0.006); g.fillStyle = "#4a0d1c"; g.fill(); g.clip();
    g.fillStyle = "#d0566a"; g.beginPath(); g.ellipse(0, my - dn + 0.002, 0.017, 0.009, 0, 0, 7); g.fill();
    teeth(g, my + 0.0085, 0.0085, T); g.restore();
    line(0.0032, [-w - 0.004, my + 0.007, 0, my + 0.021, w + 0.004, my + 0.007], ink);
  } else if (ex === "smile") { // にたり。金歯がのぞく
    g.save(); g.beginPath(); g.moveTo(-0.035, my + 0.014); g.quadraticCurveTo(0, my - 0.002, 0.035, my + 0.014); g.quadraticCurveTo(0, my - 0.026, -0.035, my + 0.014); g.fillStyle = "#4a0d1c"; g.fill(); g.clip(); teeth(g, my + 0.005, 0.0105, T, 0.7); g.restore();
    line(0.0052, [-0.037, my + 0.015, 0, my - 0.0275, 0.037, my + 0.015], lip); line(0.0044, [-0.037, my + 0.015, 0, my + 0.0, 0.037, my + 0.015], lip); line(0.002, [-0.036, my + 0.014, 0, my - 0.002, 0.036, my + 0.014], ink);
    for (const s of [-1, 1]) line(0.0034, [s * 0.038, my + 0.02, s * 0.045, my + 0.013, s * 0.042, my + 0.004], ink);
  } else {
    const dn = mad ? -0.011 : -0.006;
    g.fillStyle = lip; g.beginPath(); g.moveTo(-0.027, my + dn); g.quadraticCurveTo(-0.01, my + 0.01, 0, my + 0.0055); g.quadraticCurveTo(0.01, my + 0.01, 0.027, my + dn); g.quadraticCurveTo(0, my - 0.011, -0.027, my + dn); g.fill();
    line(0.0044, [-0.031, my + dn - 0.002, 0, my + 0.0045, 0.031, my + dn - 0.002], ink);
    line(0.0026, [-0.013, my - 0.0165, 0, my - 0.0125, 0.013, my - 0.0165]);
  }
  if (age > 1.2) { // 百年ぶんのしわ
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) line(0.0024, [s * (0.044 + k * 0.009), y - 0.022 - k * 0.002, s * (0.052 + k * 0.0095), y - 0.05, s * (0.04 + k * 0.0085), y - 0.088 + k * 0.004]);
    for (let k = 0; k < 3; k++) line(0.0024, [-0.044 + k * 0.008, y + 0.093 + k * 0.011, 0, y + 0.099 + k * 0.011, 0.044 - k * 0.008, y + 0.093 + k * 0.011]);
    for (const k of [-1, 0, 1]) line(0.0022, [k * 0.01 - 0.005, my - 0.022, k * 0.012, my - 0.03, k * 0.01 + 0.004, my - 0.037]);
  }
  if (T.mole || T.soft) { g.fillStyle = ink; g.beginPath(); g.arc(0.036, y - 0.062, 0.0032, 0, 7); g.fill(); } // ほくろ
}
function teeth(g, y, h, T, w = 1) {
  for (let k = -3; k <= 3; k++) { if (T.toothless ? k !== 1 && k !== -2 : T.age > 0.5 && !T.gold && k === 1) continue; g.fillStyle = T.gold && k === -1 ? "#ffc23a" : T.age < 0.5 ? "#fffaf0" : "#f3e6c4"; g.fillRect(k * 0.0082 * w - 0.0038 * w, y - h, 0.0074 * w, h + 0.012); }
}

const SKIN = Object.fromEntries(Object.entries(TRAIT).map(([k, t]) => [k, t.skin]));
function faceTextures(d, id) {
  const out = {};
  for (const ex of EXPR) out[ex] = paint(FACE_BOX(d), 1500, (g, side) => {
    if (side === "front") drawFace(g, d, id, ex);
    else { g.fillStyle = SKIN[id]; g.fillRect(-1, 0, 2, 3); }
  });
  return out;
}

// ---- 共通の部品 ----
const ellipseAt = (u, rx, rz, y, from, to) => { const t = from + (to - from) * u; return [Math.sin(t) * rx, y, Math.cos(t) * rz]; };

export function makeScissors(scale = 1, mats) {
  const g = new THREE.Group(), blades = [];
  for (const s of [-1, 1]) {
    const b = new THREE.Group();
    const sh = new THREE.Shape();
    sh.moveTo(-0.012, -0.05); sh.lineTo(-0.03, 0.1); sh.quadraticCurveTo(-0.034, 0.42, 0.012, 0.66); sh.quadraticCurveTo(0.03, 0.4, 0.022, 0.05); sh.lineTo(0.02, -0.05);
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.005, bevelSegments: 1 }), mats.steel);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.2, 3, 8), mats.grip);
    arm.position.set(-s * 0 + 0.02, -0.15, 0.006); arm.rotation.z = -0.2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.015, 7, 18), mats.grip);
    ring.position.set(0.07, -0.29, 0.006); ring.scale.y = 1.25;
    b.add(blade, arm, ring);
    if (mats.ink) for (const m of [blade, arm, ring]) { const o = new THREE.Mesh(m.geometry, mats.ink); o.position.copy(m.position); o.rotation.copy(m.rotation); o.scale.copy(m.scale); b.add(o); }
    const holder = new THREE.Group();
    b.scale.x = s; b.position.z = s * 0.007;
    holder.add(b); blades.push(holder); g.add(holder);
  }
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.045, 12), mats.gold);
  pin.rotation.x = Math.PI / 2; g.add(pin);
  g.traverse((o) => { if (o.isMesh) o.castShadow = o.material !== mats.ink; });
  g.scale.setScalar(scale);
  g.userData.open = (a) => { blades[0].rotation.z = a; blades[1].rotation.z = -a; };
  g.userData.open(0.2);
  return g;
}

const STRIPE = ["#d8402e", "#fbf5e6", "#2b6fae"];
function apronTex() {
  return canvasTex(384, 384, (g, w, h) => {
    const n = 9;
    for (let i = 0; i < n; i++) { g.fillStyle = STRIPE[i % 3]; g.fillRect((i * w) / n, 0, w / n + 1, h); }
    g.fillStyle = "#f3b43c"; g.fillRect(0, h - 34, w, 14);
    g.strokeStyle = "#150f1c"; g.lineWidth = 12; g.strokeRect(2, -20, w - 4, h + 16);
    g.fillStyle = "#1d2c48"; g.fillRect(w * 0.29, h * 0.2, w * 0.42, h * 0.32); g.lineWidth = 6; g.strokeRect(w * 0.29, h * 0.2, w * 0.42, h * 0.32);
    g.fillStyle = "#fbf5e6"; g.font = "900 78px 'Dela Gothic One','Noto Sans CJK JP',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("馬", w / 2, h * 0.37);
  });
}

function leopard(g, x0, y0, w, h) {
  g.fillStyle = "#e8a848"; g.fillRect(x0, y0, w, h);
  let q = 11; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647), n = 0.062;
  for (let y = y0; y < y0 + h; y += n * 0.86) for (let x = x0; x < x0 + w; x += n) {
    const cx = x + rnd() * n * 0.6, cy = y + rnd() * n * 0.5, r = 0.014 + rnd() * 0.009, a0 = rnd() * 6;
    g.fillStyle = "#b9702a"; g.beginPath(); g.ellipse(cx, cy, r, r * 0.8, a0, 0, 7); g.fill();
    g.strokeStyle = "#2a1514"; g.lineWidth = 0.0095; for (const k of [0, 2.2, 4.3]) { g.beginPath(); g.ellipse(cx, cy, r, r * 0.8, a0, k, k + 1.45); g.stroke(); }
  }
}

// ---- 馬場: 大鋏をふるう、床屋歴半世紀のおばあちゃん ----
function buildBaba(shared) {
  const d = DIM.baba, out = { parts: [], cloths: [], locks: [], props: {} };
  const add = (geo, mat, line = 0.0065) => out.parts.push({ geo, mat, line });
  const sk = SKIN.baba;
  const face = faceTextures(d, "baba");
  const headGeo = projectUV(sculpt([...headPrims(d, "baba"), ...faceBits(d, "baba")], { k: 0.018, step: 0.0078, cut: faceCuts(d, "baba"), cutK: 0.022 }), FACE_BOX(d));
  const faceMat = toon(shared, { map: face.calm, hatch: 0.6 });
  add(headGeo, faceMat, 0.0045);
  out.face = { mat: faceMat, tex: face };
  // 首と、鍛えられた腕
  add(sculpt([
    cone(B.neck, [0, 1.38, -0.018], [0, d.head + 0.05, -0.004], 0.056, 0.05),
    ...both((s, S) => {
      const x = s * d.sh, ex = x + s * d.ua, wx = ex + s * d.fa;
      return [
        cone(B["arm" + S], [x + s * 0.06, d.shY, 0], [ex, d.shY, 0], 0.05, 0.041),
        ell(B["arm" + S], [x + s * 0.17, d.shY - 0.024, -0.004], [0.075, 0.046, 0.043]), // 二の腕のたるみ
        ell(B["fore" + S], [ex + s * 0.075, d.shY, 0.004], [0.095, 0.05, 0.05]),
        cone(B["fore" + S], [ex, d.shY, 0], [wx, d.shY, 0], 0.04, 0.03),
        ...hand(s, S, d, 1.16),
      ];
    }),
  ], { k: 0.026, step: 0.011 }), toon(shared, { color: sk }), 0.0055);
  // 紺の仕事着
  const box = [-0.62, 0.78, 0.62, 1.52];
  const tunic = sculpt([
    ell(B.chest, [0, 1.29, 0.0], [0.176, 0.15, 0.122]), ell(B.chest, [0, 1.36, -0.085], [0.125, 0.1, 0.075]), // 丸い背中
    ...both((s, S) => [ell(B.chest, [s * 0.078, 1.165, 0.088], [0.078, 0.078, 0.066]), // 垂れた胸
      ell(B.chest, [s * 0.1, 1.33, -0.05], [0.09, 0.09, 0.07]),
      ell(B["arm" + S], [s * (d.sh + 0.012), d.shY + 0.004, 0], [0.088, 0.078, 0.078]), cone(B["arm" + S], [s * d.sh, d.shY, 0], [s * (d.sh + 0.15), d.shY - 0.004, 0], 0.072, 0.074)]),
    cone(B.spine, [0, 1.05, 0.02], [0, 1.18, 0.01], 0.152, 0.14),
    ell(B.hips, [0, 0.95, 0.004], [0.188, 0.12, 0.162]),
    cone(B.neck, [0, 1.41, -0.012], [0, 1.452, -0.006], 0.07, 0.064),
  ], { k: 0.05, step: 0.0125 });
  const tunicMap = paint(box, 780, (g, side) => {
    const dark = "#6b3a16", gold = "#f3b43c";
    leopard(g, -0.62, 0.78, 1.24, 0.76); // ヒョウ柄
    for (const s of [-1, 1]) { // 袖口
      g.fillStyle = "#d8402e"; g.fillRect(s > 0 ? d.sh + 0.128 : -d.sh - 0.228, 1.2, 0.1, 0.4);
    }
    g.strokeStyle = dark; g.lineWidth = 0.005;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.17, 1.48); g.quadraticCurveTo(s * 0.155, 1.36, s * 0.19, 1.24); g.stroke(); }
    if (side === "front") {
      // 前掛けの胸当て
      const bib = () => { g.beginPath(); g.moveTo(-0.115, 1.345); g.lineTo(0.115, 1.345); g.lineTo(0.15, 1.2); g.lineTo(0.19, 1.02); g.lineTo(-0.19, 1.02); g.lineTo(-0.15, 1.2); g.closePath(); };
      g.save(); bib(); g.clip();
      for (let i = -5; i <= 5; i++) { g.fillStyle = STRIPE[(i + 6) % 3]; g.fillRect(i * 0.043 - 0.0215, 0.9, 0.0435, 0.6); }
      g.fillStyle = gold; g.fillRect(-0.3, 1.325, 0.6, 0.02);
      g.restore(); bib(); g.lineWidth = 0.007; g.strokeStyle = "#150f1c"; g.stroke();
      g.lineWidth = 0.022; g.strokeStyle = "#fbf5e6"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.105, 1.34); g.lineTo(s * 0.085, 1.45); g.stroke(); }
    } else {
      g.strokeStyle = "#fbf5e6"; g.lineWidth = 0.022;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.085, 1.45); g.lineTo(-s * 0.13, 1.08); g.stroke(); }
    }
    g.fillStyle = "#d8402e"; g.fillRect(-0.3, 1.0, 0.6, 0.045);
    g.strokeStyle = "#150f1c"; g.lineWidth = 0.005; g.strokeRect(-0.3, 1.0, 0.6, 0.045);
  });
  add(projectUV(tunic, box), toon(shared, { map: tunicMap, cloth: 1 }));
  // 花柄もんぺ・白い靴下・つっかけ
  const pbox = [-0.32, 0.12, 0.32, 1.04];
  add(projectUV(sculpt([
    ell(B.hips, [0, 0.9, 0], [0.178, 0.105, 0.155]),
    ...both((s, S) => {
      const x = s * d.lx, ky = d.legY - d.thigh;
      return [cone(B["leg" + S], [x, d.legY, 0], [x * 1.02, ky, 0], 0.11, 0.09), cone(B["shin" + S], [x * 1.02, ky, 0], [x, 0.24, -0.008], 0.09, 0.094), ell(B["shin" + S], [x, 0.2, -0.008], [0.066, 0.04, 0.066])];
    }),
  ], { k: 0.035, step: 0.0145, bump: (x, y, z) => Math.sin(y * 60 + x * 25) * 0.0022 }), pbox), toon(shared, { cloth: 1, map: paint(pbox, 620, (g) => {
    g.fillStyle = "#4b3a72"; g.fillRect(-1, 0, 2, 2);
    let q = 5; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    for (let y = 0.12; y < 1.04; y += 0.075) for (let x = -0.32; x < 0.34; x += 0.08) {
      const cx = x + rnd() * 0.05, cy = y + rnd() * 0.045, a = rnd() * 6, c = ["#f27a8c", "#fff0d4", "#f3b43c"][(rnd() * 3) | 0];
      g.fillStyle = "#4f9a6a"; for (const k of [0.4, 3.2]) { g.beginPath(); g.ellipse(cx + Math.cos(a + k) * 0.022, cy + Math.sin(a + k) * 0.022, 0.012, 0.005, a + k, 0, 7); g.fill(); }
      g.fillStyle = c; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(cx + Math.cos(a + k * 1.257) * 0.0105, cy + Math.sin(a + k * 1.257) * 0.0105, 0.0085, 0, 7); g.fill(); }
      g.fillStyle = "#7a2438"; g.beginPath(); g.arc(cx, cy, 0.0052, 0, 7); g.fill();
    }
  }) }));
  add(sculpt(both((s, S) => {
    const x = s * d.lx;
    return [cone(B["foot" + S], [x, 0.07, -0.035], [x, 0.058, 0.13], 0.043, 0.036), cone(B["shin" + S], [x, 0.09, -0.012], [x, 0.2, -0.01], 0.043, 0.047)];
  }), { k: 0.03, step: 0.012 }), toon(shared, { color: "#fbf5ea" }), 0.0055);
  add(sculpt(both((s, S) => {
    const x = s * d.lx, f = B["foot" + S];
    return [cone(f, [x, 0.012, -0.055], [x, 0.012, 0.14], 0.05, 0.054), ell(f, [x, 0.064, 0.105], [0.053, 0.044, 0.05])];
  }), { k: 0.02, step: 0.0115, clip: (x, y) => 0.002 - y }), toon(shared, { color: "#8a4a2c", spec: 0.2 }), 0.0055);
  // 紫に染めた、きつめのおばさんパーマ
  const hy = d.head + 0.115, curls = [];
  for (let i = 0; i < 118; i++) {
    const v = 1 - ((i + 0.5) / 118) * 1.5, a = i * 2.39996, q = Math.sqrt(1 - v * v), x = Math.cos(a) * q, z = Math.sin(a) * q;
    if (z > 0.3 && v < 0.62 - Math.abs(x) * 0.35) continue; // 顔を空ける
    if (v < -0.32 && z > -0.1) continue;
    const r = 0.027 + ((i * 7) % 5) * 0.0022;
    curls.push(ell(B.head, [x * 0.112, hy + 0.042 + v * 0.118, -0.022 + z * 0.118], [r, r, r]));
  }
  const curlBump = (x, y, z) => Math.sin(x * 190 + Math.sin(y * 120) * 2) * Math.sin(y * 170 + Math.sin(z * 140) * 2) * 0.0024;
  add(sculpt([ell(B.head, [0, hy + 0.045, -0.024], [0.106, 0.112, 0.11]), ...curls], { k: 0.012, step: 0.0088, bump: curlBump, cut: [ell(B.head, [0, hy - 0.012, 0.115], [0.074, 0.074, 0.075])], cutK: 0.012 }), toon(shared, { color: "#c3a0e0", hatch: 0.7, spec: 0.2 }), 0.0055);
  // 丸眼鏡・櫛・耳飾り
  const gold = toon(shared, { color: "#f3b43c", spec: 0.6, hatch: 0 }), red = toon(shared, { color: "#d8402e", spec: 0.3 });
  const steel = toon(shared, { color: "#cfe0ea", spec: 1, hatch: 0.6 }), ink = inkOutline(0.005);
  out.rigid = [];
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0325, 0.0034, 6, 28), gold);
    ring.position.set(s * 0.041, hy - 0.004, 0.112); ring.rotation.y = s * 0.22; out.rigid.push([ring, "head"]);
    const temple = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.1, 5), gold);
    temple.position.set(s * 0.086, hy + 0.008, 0.05); temple.rotation.x = Math.PI / 2; temple.rotation.z = s * 0.24; out.rigid.push([temple, "head"]);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 8), red); ear.position.set(s * 0.096, hy - 0.044, -0.004); out.rigid.push([ear, "head"]);
  }
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.003, 5, 10, Math.PI), gold); bridge.position.set(0, hy + 0.006, 0.112); out.rigid.push([bridge, "head"]);
  // 外し忘れたカーラー
  const pink = toon(shared, { color: "#ff7fa6", spec: 0.3, hatch: 0.4 }), hole = new THREE.MeshBasicMaterial({ color: "#8c2a4a" }), inkR = inkOutline(0.004);
  for (const [x, dy, z, rz, rx] of [[0, 0.158, 0.062, Math.PI / 2, 0], [0.004, 0.19, -0.004, Math.PI / 2, 0], [-0.088, 0.13, 0.03, 0.9, 0.2], [0.09, 0.13, 0.03, -0.9, 0.2]]) {
    const c = new THREE.Group(), geo = new THREE.CylinderGeometry(0.03, 0.03, 0.088, 14);
    c.add(new THREE.Mesh(geo, pink), new THREE.Mesh(geo, inkR));
    for (let a = 0; a < 8; a++) for (const h of [-0.026, 0, 0.026]) { const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0048, 6), hole), t = (a / 8) * Math.PI * 2 + h * 9; dot.position.set(Math.sin(t) * 0.0308, h, Math.cos(t) * 0.0308); dot.rotation.y = t; c.add(dot); }
    for (const e of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CircleGeometry(0.021, 12), hole); cap.position.y = e * 0.0446; cap.rotation.x = -e * Math.PI / 2; c.add(cap); }
    c.position.set(x, hy + dy, z); c.rotation.set(rx, 0, rz); out.rigid.push([c, "head"]);
  }
  // 帯の結び目
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), red); b.scale.set(1.25, 0.75, 0.42); b.position.set(s * 0.06, 1.03, -0.145); b.rotation.z = s * 0.4; out.rigid.push([b, "spine"]); }
  // 首に巻いた手ぬぐい
  add(sculpt([...Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * 5.1 + Math.PI, a2 = ((i + 0.9) / 8 - 0.5) * 5.1 + Math.PI; return cone(B.neck, [Math.sin(a) * 0.082, 1.435 - Math.cos(a) * 0.022, Math.cos(a) * 0.084 - 0.01], [Math.sin(a2) * 0.082, 1.435 - Math.cos(a2) * 0.022, Math.cos(a2) * 0.084 - 0.01], 0.026); }),
    ...both((s) => [cone(B.chest, [s * 0.045, 1.4, 0.075], [s * 0.075, 1.235, 0.152], 0.026, 0.033)])], { k: 0.016, step: 0.011, bump: (x, y, z) => Math.sin(y * 90 + x * 60) * 0.0018 }), toon(shared, { color: "#f8f4ea" }), 0.0055);
  // 前掛け
  const apMat = toon(shared, { map: apronTex(), cloth: 1, side: THREE.DoubleSide });
  out.cloths.push({ bone: "hips", cols: 11, rows: 10, material: apMat, rest: (u, v) => {
    const [x, , z] = ellipseAt(u, 0.205 + v * 0.05, 0.195 + v * 0.05, 0, -1.25, 1.25); return [x, 0.085 - v * 0.52, z];
  } });
  const sc = makeScissors(1.12, { steel, grip: red, gold, ink });
  sc.userData.from = [0, 0.12, 0]; sc.userData.to = [0, 0.66, 0]; sc.position.y = 0.24;
  out.props.scissors = out.props.weapon = sc;
  return out;
}

// ---- とき: 毛糸店の看板娘。砂時計を帯に提げ、時を寝かせる ----
function buildToki(shared) {
  const d = DIM.toki, out = { parts: [], cloths: [], locks: [], props: {} };
  const add = (geo, mat, line = 0.006) => out.parts.push({ geo, mat, line });
  const green = "#1f7560", gold = "#f0bd4e", wine = "#a12c4f";
  const face = faceTextures(d, "toki");
  const faceMat = toon(shared, { map: face.calm, hatch: 0.5 });
  add(projectUV(sculpt([...headPrims(d, "toki"), ...faceBits(d, "toki")], { k: 0.018, step: 0.0078, cut: faceCuts(d, "toki"), cutK: 0.022 }), FACE_BOX(d)), faceMat, 0.0042);
  out.face = { mat: faceMat, tex: face };
  add(sculpt([
    cone(B.neck, [0, 1.42, -0.014], [0, d.head + 0.05, -0.002], 0.039, 0.036), ...both((s) => [cone(B.neck, [s * 0.012, 1.42, 0.022], [s * 0.034, d.head + 0.05, 0.02], 0.009, 0.009)]), // 首の筋
    ell(B.chest, [0, 1.39, 0.03], [0.085, 0.05, 0.05]),
    ...both((s, S) => { const wx = s * (d.sh + d.ua + d.fa); return [cone(B["fore" + S], [wx - s * 0.14, d.shY, 0], [wx, d.shY, 0], 0.034, 0.026), ...hand(s, S, d, 0.94)]; }),
  ], { k: 0.022, step: 0.0105 }), toon(shared, { color: SKIN.toki }), 0.005);
  // 深緑の羽織(身頃と広袖)
  const box = [-0.7, 0.84, 0.7, 1.52];
  const coat = sculpt([
    ell(B.chest, [0, 1.315, 0.0], [0.142, 0.125, 0.098]), ell(B.chest, [0, 1.37, -0.062], [0.1, 0.085, 0.056]),
    ...both((s, S) => {
      const x = s * d.sh, ex = x + s * d.ua;
      return [ell(B.chest, [s * 0.058, 1.2, 0.062], [0.052, 0.07, 0.044]), ell(B["arm" + S], [x, d.shY, 0], [0.066, 0.062, 0.062]),
        cone(B["arm" + S], [x, d.shY, 0], [ex, d.shY, 0], 0.056, 0.055), cone(B["fore" + S], [ex, d.shY, 0], [ex + s * 0.13, d.shY - 0.012, -0.012], 0.056, 0.098), cone(B["fore" + S], [ex + s * 0.13, d.shY - 0.012, -0.012], [ex + s * 0.17, d.shY - 0.014, -0.014], 0.098, 0.106)];
    }),
    cone(B.spine, [0, 1.09, 0], [0, 1.2, 0], 0.099, 0.104),
    ell(B.hips, [0, 0.99, -0.008], [0.146, 0.09, 0.118]),
  ], { k: 0.04, step: 0.012, cut: both((s, S) => { const cx = s * (d.sh + d.ua + 0.23); return [ell(B["fore" + S], [cx, d.shY - 0.014, -0.014], [0.07, 0.088, 0.088])]; }), cutK: 0.008 });
  const map = paint(box, 720, (g, side) => {
    g.fillStyle = green; g.fillRect(-1, 0, 2, 2);
    // 毛糸玉と糸の文様
    g.lineWidth = 0.0035; g.strokeStyle = "rgba(240,189,78,.75)";
    for (const [x, y, r] of [[-0.52, 1.44, 0.03], [0.5, 1.37, 0.034], [-0.3, 1.38, 0.026], [0.27, 1.43, 0.026], [0.1, 1.24, 0.028], [-0.1, 1.36, 0.03]]) {
      if (side === "front" && Math.abs(x) < 0.12) continue;
      for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x, y, r, r * (0.25 + k * 0.25), k * 0.8, 0, 7); g.stroke(); }
    }
    for (const s of [-1, 1]) { g.fillStyle = gold; g.fillRect(s > 0 ? d.sh + d.ua + 0.225 : -d.sh - d.ua - 0.285, 1.2, 0.06, 0.4); }
    if (side === "front") {
      // 合わせ襟
      g.fillStyle = "#f8efe0"; g.beginPath(); g.moveTo(-0.075, 1.47); g.lineTo(0.075, 1.47); g.lineTo(0.0, 1.2); g.fill();
      g.fillStyle = wine; g.beginPath(); g.moveTo(-0.052, 1.48); g.lineTo(0.052, 1.48); g.lineTo(0.0, 1.27); g.fill();
      g.fillStyle = SKIN.toki; g.beginPath(); g.moveTo(-0.036, 1.49); g.lineTo(0.036, 1.49); g.lineTo(0.0, 1.335); g.fill();
      g.lineWidth = 0.024; g.strokeStyle = gold; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.088, 1.48); g.lineTo(-s * 0.02, 1.13); g.stroke(); }
      g.lineWidth = 0.004; g.strokeStyle = "#150f1c"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.074, 1.48); g.lineTo(-s * 0.03, 1.13); g.stroke(); }
    } else { g.fillStyle = gold; g.beginPath(); g.arc(0, 1.35, 0.05, 0, 7); g.fill(); g.fillStyle = green; g.font = "900 .07px 'Dela Gothic One',sans-serif"; g.save(); g.translate(0, 1.35); g.scale(0.001, -0.001); g.font = "900 70px 'Dela Gothic One','Noto Sans CJK JP',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("と", 0, 4); g.restore(); }
    g.fillStyle = wine; g.fillRect(-0.3, 1.055, 0.6, 0.105);
    g.fillStyle = gold; g.fillRect(-0.3, 1.1, 0.6, 0.014);
    g.strokeStyle = "#150f1c"; g.lineWidth = 0.005; g.strokeRect(-0.4, 1.055, 0.8, 0.105);
  });
  add(projectUV(coat, box), toon(shared, { map, cloth: 1 }));
  add(sculpt([
    ell(B.hips, [0, 0.95, -0.01], [0.13, 0.08, 0.105]),
    ...both((s, S) => {
      const x = s * d.lx, ky = d.legY - d.thigh;
      return [cone(B["leg" + S], [x, d.legY, 0], [x, ky, 0], 0.078, 0.05), cone(B["shin" + S], [x, ky, 0], [x, 0.3, -0.01], 0.047, 0.045), ell(B["shin" + S], [x, 0.38, -0.02], [0.05, 0.085, 0.05])];
    }),
  ], { k: 0.035, step: 0.0125 }), toon(shared, { color: "#33304a", spec: 0.25 }));
  add(sculpt(both((s, S) => {
    const x = s * d.lx;
    return [cone(B["foot" + S], [x, 0.075, -0.03], [x, 0.036, 0.11], 0.038, 0.032), ell(B["foot" + S], [x, 0.032, 0.125], [0.034, 0.03, 0.05]), cone(B["foot" + S], [x, 0.012, -0.05], [x, 0.07, -0.04], 0.013, 0.024), cone(B["shin" + S], [x, 0.09, -0.012], [x, 0.34, -0.014], 0.041, 0.053)];
  }), { k: 0.022, step: 0.011, clip: (x, y) => 0.003 - y }), toon(shared, { color: wine, spec: 0.5 }));
  // 生え際の上がった白髪をひっつめ、頭の上で団子にする
  const hy = d.head + 0.115, hairMat = toon(shared, { color: "#e6e6ee", spec: 0.3, hatch: 0.7 }), hairInk = inkOutline(0.0045);
  add(sculpt([
    ell(B.head, [0, hy + 0.05, -0.03], [0.099, 0.095, 0.104]),
    ...both((s) => [ell(B.head, [s * 0.086, hy + 0.016, -0.004], [0.016, 0.055, 0.04])]),
    ell(B.head, [0, hy - 0.035, -0.07], [0.078, 0.075, 0.046]),
  ], { k: 0.022, step: 0.0088, bump: (x, y, z) => Math.sin(Math.atan2(x, y - hy - 0.17 + z * 0.35) * 34) * 0.0024, cut: [ell(B.head, [0, hy + 0.0, 0.098], [0.077, 0.084, 0.072])], cutK: 0.012 }), hairMat, 0.005);
  add(sculpt([ell(B.head, [0, hy + 0.178, -0.05], [0.062, 0.05, 0.058]), ell(B.head, [0, hy + 0.137, -0.045], [0.04, 0.026, 0.04])],
    { k: 0.014, step: 0.0085, bump: (x, y, z) => Math.sin(Math.atan2(z + 0.05, x) * 5 + (y - hy) * 190) * 0.0034 }), hairMat, 0.005);
  for (let i = 0; i < 7; i++) {
    const t = (i / 6 - 0.5) * 2, a0 = t * 1.05, pts = [];
    for (let k = 0; k < 10; k++) { const v = k / 9; pts.push([Math.sin(a0) * (0.086 + v * 0.05), 0.0 - v * (0.52 + 0.16 * Math.cos(i * 2.1)), -Math.cos(a0) * (0.085 + v * 0.07) - 0.01]); }
    out.locks.push({ bone: "head", points: pts, r0: 0.027, flat: 0.5, material: hairMat, outline: hairInk });
  }
  for (const s of [-1, 1]) out.locks.push({ bone: "head", points: Array.from({ length: 6 }, (_, k) => [s * (0.092 + k * 0.005), 0.03 - k * 0.042, 0.022 + k * 0.004]), r0: 0.0075, flat: 0.6, material: hairMat, outline: hairInk });
  // かんざし・砂時計
  const goldM = toon(shared, { color: gold, spec: 0.7, hatch: 0 }), wineM = toon(shared, { color: wine, spec: 0.4 });
  out.rigid = [];
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0025, 0.26, 6), goldM); pin.position.set(0.0, hy + 0.185, -0.045); pin.rotation.set(0.15, 0, -1.2); out.rigid.push([pin, "head"]);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 10), wineM); ball.position.set(-0.121, hy + 0.139, -0.063); out.rigid.push([ball, "head"]);
  // 鼻先の老眼鏡と鎖
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0028, 6, 22, Math.PI * 1.12), goldM); ring.position.set(s * 0.033, hy - 0.013, 0.114); ring.rotation.set(-0.12, s * 0.2, Math.PI * 0.94); out.rigid.push([ring, "head"]);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.054, 5), goldM); top.position.set(s * 0.033, hy - 0.008, 0.115); top.rotation.set(0, 0, Math.PI / 2); out.rigid.push([top, "head"]);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.11, 5), goldM); arm.position.set(s * 0.076, hy - 0.004, 0.056); arm.rotation.set(Math.PI / 2, 0, s * 0.33); out.rigid.push([arm, "head"]);
    const chain = new THREE.CatmullRomCurve3([[s * 0.09, hy - 0.004, 0.0], [s * 0.104, hy - 0.08, 0.02], [s * 0.085, hy - 0.12, -0.03], [s * 0.05, hy - 0.118, -0.075]].map((q) => new THREE.Vector3(...q)));
    for (let k = 0; k <= 13; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 6, 5), goldM); b.position.copy(chain.getPoint(k / 13)); out.rigid.push([b, "head"]); }
  }
  const hg = makeHourglass({ frame: goldM, sand: toon(shared, { color: "#ffe2a0", hatch: 0 }) }); hg.scale.setScalar(0.085); hg.position.set(0.13, 0.965, 0.09); hg.rotation.z = -0.18; out.rigid.push([hg, "hips"]);
  // 帯の長い垂れと羽織の裾
  const coatTex = canvasTex(768, 512, (g, w, h) => {
    g.fillStyle = green; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(240,189,78,.8)"; g.lineWidth = 3;
    for (let i = 0; i < 9; i++) { const x = 60 + i * 84, y = 230 + ((i * 97) % 190), r = 28 + ((i * 31) % 18); for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x, y, r, r * (0.15 + k * 0.21), k * 0.7, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(x + r, y); g.bezierCurveTo(x + r + 40, y + 50, x + 70, y - 90, x + 130, y - 30); g.stroke(); }
    g.fillStyle = gold; g.fillRect(0, h - 40, w, 22); g.fillRect(12, 0, 20, h); g.fillRect(w - 32, 0, 20, h);
    g.strokeStyle = "#150f1c"; g.lineWidth = 14; g.strokeRect(2, -20, w - 4, h + 16);
  });
  out.cloths.push({ bone: "hips", cols: 21, rows: 11, material: toon(shared, { map: coatTex, cloth: 1, side: THREE.DoubleSide }), rest: (u, v) => {
    const [x, , z] = ellipseAt(u, 0.152 + v * 0.17, 0.13 + v * 0.17, 0, 0.62, Math.PI * 2 - 0.62); return [x, 0.075 - v * 0.64, z];
  } });
  // 手編みのショール(四角つなぎ)
  const shawl = canvasTex(1024, 256, (g, w, h) => {
    const n = 12, c = w / n, C = ["#a12c4f", "#f0bd4e", "#e9e2d2", "#3d6fa8", "#d9713a"];
    for (let y = 0; y < 3; y++) for (let x = 0; x < n; x++) { for (let k = 0; k < 4; k++) { const m = k * c * 0.125; g.fillStyle = k === 0 ? "#2a2036" : C[(x * 2 + y * 3 + k * 2) % 5]; g.fillRect(x * c + m + 2, y * c * 0.86 + m * 0.86 + 2, c - m * 2 - 4, c * 0.86 - m * 1.72 - 4); } g.fillStyle = "#fff6e0"; g.beginPath(); g.arc((x + 0.5) * c, (y + 0.5) * c * 0.86, 6, 0, 7); g.fill(); }
    g.fillStyle = "#2a2036"; g.fillRect(0, h - 38, w, 10); for (let x = 0; x < w; x += 11) { g.fillStyle = (x / 11) % 2 ? "#e9e2d2" : "#a12c4f"; g.fillRect(x, h - 30, 7, 30); }
  });
  out.cloths.push({ bone: "chest", cols: 25, rows: 8, gravity: 9, stiff: 0.6, material: toon(shared, { map: shawl, cloth: 1, side: THREE.DoubleSide }), rest: (u, v) => {
    const [x, , z] = ellipseAt(u, 0.09 + Math.min(1, v * 2.2) * 0.17 + v * 0.03, 0.09 + v * 0.1, 0, 0.42, Math.PI * 2 - 0.42); return [x, 0.215 - v * 0.05 - v * v * 0.24, z - 0.012];
  } });
  const sashTex = canvasTex(64, 256, (g, w, h) => { g.fillStyle = wine; g.fillRect(0, 0, w, h); g.fillStyle = gold; g.fillRect(0, h - 40, w, 10); g.fillRect(0, h - 22, w, 6); g.strokeStyle = "#150f1c"; g.lineWidth = 7; g.strokeRect(1, 1, w - 2, h - 2); });
  for (const s of [-1, 1]) out.cloths.push({ bone: "spine", cols: 3, rows: 11, drag: 0.98, gravity: 5, material: toon(shared, { map: sashTex, cloth: 1, side: THREE.DoubleSide }), rest: (u, v) => [s * (0.035 + v * 0.05) + (u - 0.5) * 0.07, 0.0 - v * 0.72, -0.135 - v * 0.2] });
  return out;
}

export function makeHourglass({ frame, sand, glass }) {
  const g = new THREE.Group();
  for (const y of [-0.62, 0.62]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 20), frame); p.position.y = y; g.add(p); }
  for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 6), frame); p.position.set(Math.cos(i * 2.09) * 0.36, 0, Math.sin(i * 2.09) * 0.36); g.add(p); }
  const prof = [[0.3, -0.56], [0.31, -0.38], [0.2, -0.14], [0.035, 0], [0.2, 0.14], [0.31, 0.38], [0.3, 0.56]].map((q) => new THREE.Vector2(...q));
  if (glass) g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 22), glass));
  const low = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.3, 18), sand); low.position.y = -0.4; g.add(low);
  const up = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.28, 18), sand); up.position.y = 0.16; up.rotation.x = Math.PI; g.add(up);
  return g;
}

// ---- 3人で使い回す体の部品 ----
const armSkin = (d, r = 0.034) => both((s, S) => { const ex = s * (d.sh + d.ua), wx = ex + s * d.fa; return [cone(B["fore" + S], [ex, d.shY, 0], [wx, d.shY, 0], r * 1.18, r * 0.82), ...hand(s, S, d, r / 0.036)]; });
const neckSkin = (d, r) => [cone(B.neck, [0, d.neck - 0.04, -0.014], [0, d.head + 0.05, -0.002], r, r * 0.93)];
const headMesh = (d, id, add, shared, out) => {
  const face = faceTextures(d, id), mat = toon(shared, { map: face.calm, hatch: 0.5 });
  add(projectUV(sculpt([...headPrims(d, id), ...faceBits(d, id)], { k: 0.018, step: 0.0078, cut: faceCuts(d, id), cutK: 0.022 }), FACE_BOX(d)), mat, 0.0044);
  out.face = { mat, tex: face };
};
const newLook = () => { const out = { parts: [], cloths: [], locks: [], props: {}, rigid: [] }; return [out, (geo, mat, line = 0.006) => out.parts.push({ geo, mat, line })]; };
const inked = (geo, mat, w = 0.005) => { const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, inkOutline(w))); return g; };
const pants = (d, r1, r2, r3, low) => [ell(B.hips, [0, d.legY, 0], [d.lx + r1 * 0.72, 0.1, r1 * 1.32]), ...both((s, S) => { const x = s * d.lx, ky = d.legY - d.thigh; return [cone(B["leg" + S], [x, d.legY, 0], [x, ky, 0], r1, r2), cone(B["shin" + S], [x, ky, 0], [x, low, -0.008], r2, r3)]; })];

export function makeTray(m) {
  const g = new THREE.Group();
  const rim = inked(new THREE.TorusGeometry(0.2, 0.013, 7, 30), m.rim, 0.005), plate = inked(new THREE.CylinderGeometry(0.2, 0.19, 0.014, 30).rotateX(Math.PI / 2), m.plate, 0.004);
  const deco = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.135, 28), m.rim); deco.position.z = 0.0085; const deco2 = deco.clone(); deco2.rotation.y = Math.PI; deco2.position.z = -0.0085;
  g.add(rim, plate, deco, deco2); return g;
}
export function makeDaikon(m, scale = 1) {
  const g = new THREE.Group();
  const prof = [[0.001, 0.62], [0.012, 0.56], [0.045, 0.42], [0.075, 0.24], [0.083, 0.08], [0.076, -0.04], [0.05, -0.1], [0.001, -0.11]].map((q) => new THREE.Vector2(...q)).reverse();
  g.add(inked(new THREE.LatheGeometry(prof, 18), m.root, 0.007));
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.079, 0.058, 0.07, 18), m.neck); collar.position.y = -0.055; g.add(collar);
  for (let i = 0; i < 6; i++) { const l = inked(new THREE.ConeGeometry(0.035, 0.3, 5).translate(0, 0.15, 0).scale(1, 1, 0.35), m.leaf, 0.005); l.position.y = -0.1; l.rotation.set(Math.PI + Math.cos(i * 1.05) * 0.5, i, Math.sin(i * 1.05) * 0.5); g.add(l); }
  for (const [y, r] of [[0.12, 0.0825], [0.3, 0.068], [0.44, 0.042]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0022, 4, 18, 2.4), m.line); t.rotation.x = Math.PI / 2; t.rotation.z = y * 9; t.position.y = y; g.add(t); }
  g.scale.setScalar(scale); return g;
}

// ---- あけみ(60): 喫茶ひぐれのママ。盛り髪、真っ赤な口紅、片手に銀のお盆 ----
function buildAkemi(shared) {
  const d = DIM.akemi, [out, add] = newLook(), black = "#2a2230", wine = "#a3204f", gold = "#f3b43c", hy = d.head + 0.115;
  headMesh(d, "akemi", add, shared, out);
  add(sculpt([...neckSkin(d, 0.042), ell(B.chest, [0, 1.395, 0.032], [0.09, 0.052, 0.052]), ...armSkin(d, 0.034)], { k: 0.024, step: 0.0105 }), toon(shared, { color: SKIN.akemi }), 0.005);
  const box = [-0.62, 0.86, 0.62, 1.54];
  add(projectUV(sculpt([
    ell(B.chest, [0, 1.315, 0], [0.146, 0.128, 0.1]), cone(B.spine, [0, 1.1, 0], [0, 1.22, 0], 0.104, 0.112), ell(B.hips, [0, 1.0, -0.004], [0.158, 0.095, 0.128]),
    ...both((s, S) => { const x = s * d.sh, ex = x + s * d.ua; return [ell(B.chest, [s * 0.072, 1.285, 0.076], [0.074, 0.072, 0.07]), ell(B["arm" + S], [x, d.shY, 0], [0.066, 0.064, 0.064]), cone(B["arm" + S], [x, d.shY, 0], [ex, d.shY, 0], 0.055, 0.058), cone(B["fore" + S], [ex, d.shY, 0], [ex + s * 0.05, d.shY, 0], 0.058, 0.06)]; }),
  ], { k: 0.04, step: 0.012 }), box), toon(shared, { cloth: 1, map: paint(box, 720, (g, side) => {
    g.fillStyle = black; g.fillRect(-1, 0, 2, 2);
    for (const s of [-1, 1]) { g.fillStyle = "#fbf5ea"; g.fillRect(s > 0 ? d.sh + d.ua + 0.012 : -d.sh - d.ua - 0.112, 1.2, 0.1, 0.4); }
    if (side === "front") {
      g.fillStyle = SKIN.akemi; g.beginPath(); g.moveTo(-0.075, 1.5); g.lineTo(0.075, 1.5); g.lineTo(0, 1.315); g.fill();
      g.fillStyle = "#fbf5ea"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.07, 1.5); g.lineTo(s * 0.125, 1.43); g.lineTo(s * 0.075, 1.36); g.lineTo(0, 1.315); g.fill(); g.lineWidth = 0.004; g.strokeStyle = "#150f1c"; g.stroke(); }
      const bib = () => { g.beginPath(); g.moveTo(-0.085, 1.29); g.quadraticCurveTo(0, 1.255, 0.085, 1.29); g.lineTo(0.12, 1.02); g.lineTo(-0.12, 1.02); g.closePath(); };
      bib(); g.fillStyle = wine; g.fill(); g.lineWidth = 0.007; g.strokeStyle = "#150f1c"; g.stroke();
      g.fillStyle = "#fff3dc"; for (let k = -4; k <= 4; k++) { g.beginPath(); g.arc(k * 0.0205, 1.279 - (16 - k * k) * 0.0006 + 0.002, 0.0115, 0, 7); g.fill(); }
      g.save(); g.translate(0, 1.155); g.scale(0.001, -0.001); g.fillStyle = gold; g.font = "900 50px 'Dela Gothic One','Noto Sans CJK JP',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("ひぐれ", 0, 0); g.restore();
    }
    g.fillStyle = wine; g.fillRect(-0.3, 1.045, 0.6, 0.042); g.strokeStyle = "#150f1c"; g.lineWidth = 0.005; g.strokeRect(-0.3, 1.045, 0.6, 0.042);
  }) }));
  add(sculpt(pants(d, 0.084, 0.054, 0.042, 0.13), { k: 0.035, step: 0.0125 }), toon(shared, { color: "#6d4a4c", spec: 0.45 }));
  add(sculpt(both((s, S) => { const x = s * d.lx, f = B["foot" + S]; return [cone(f, [x, 0.082, -0.035], [x, 0.034, 0.105], 0.034, 0.03), ell(f, [x, 0.03, 0.12], [0.033, 0.029, 0.046]), cone(f, [x, 0.012, -0.052], [x, 0.075, -0.044], 0.011, 0.024)]; }), { k: 0.02, step: 0.0105, clip: (x, y) => 0.003 - y }), toon(shared, { color: "#d3294f", spec: 0.7 }), 0.005);
  // 逆毛を立てて盛り上げた髪、外はねの毛先
  const hair = toon(shared, { color: "#9c4a30", spec: 0.6, hatch: 0.6 });
  add(sculpt([
    ell(B.head, [0, hy + 0.06, -0.026], [0.108, 0.105, 0.112]), ell(B.head, [0, hy + 0.142, -0.022], [0.092, 0.064, 0.094]),
    ell(B.head, [0.036, hy + 0.1, 0.068], [0.072, 0.036, 0.042], [-0.35, 0, -0.4]), ell(B.head, [-0.052, hy + 0.09, 0.056], [0.05, 0.036, 0.042], [-0.3, 0, 0.6]),
    ...both((s) => [ell(B.head, [s * 0.1, hy - 0.004, -0.012], [0.032, 0.082, 0.058]), ell(B.head, [s * 0.118, hy - 0.085, 0.008], [0.036, 0.034, 0.044]), ell(B.head, [s * 0.146, hy - 0.092, 0.018], [0.024, 0.019, 0.03], [0, 0, s * 0.7])]),
    ell(B.head, [0, hy - 0.06, -0.09], [0.1, 0.062, 0.046]),
  ], { k: 0.026, step: 0.0088, bump: (x, y, z) => Math.sin(Math.atan2(x, z + (y - hy) * 0.7) * 26 + y * 24) * 0.0024, cut: [ell(B.head, [0, hy - 0.024, 0.114], [0.072, 0.078, 0.076])], cutK: 0.014 }), hair, 0.0055);
  const goldM = toon(shared, { color: gold, spec: 0.8, hatch: 0 }), red = toon(shared, { color: wine, spec: 0.4 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0042, 7, 18), goldM); e.position.set(s * 0.093, hy - 0.072, 0.022); out.rigid.push([e, "head"]); }
  for (let k = 0; k < 13; k++) { const a = (k / 12 - 0.5) * 2.5, b = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), toon(shared, { color: "#fff6ea", spec: 0.8, hatch: 0 })); b.position.set(Math.sin(a) * 0.07, 1.405 + (1 - Math.cos(a)) * 0.05, 0.046 + Math.cos(a) * 0.04); out.rigid.push([b, "chest"]); }
  const bow = new THREE.Group(); for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), red); b.scale.set(1.2, 0.72, 0.4); b.position.x = s * 0.06; b.rotation.z = s * 0.4; bow.add(b); } bow.position.set(0, 1.07, -0.13); out.rigid.push([bow, "spine"]);
  // 裾の広がるスカートと前掛け
  const st = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = black; g.fillRect(0, 0, w, h); g.fillStyle = wine; g.fillRect(w * 0.36, 0, w * 0.28, h * 0.86); g.fillStyle = "#fff3dc"; for (let k = 0; k <= 13; k++) { g.beginPath(); g.arc(w * (0.36 + (k / 13) * 0.28), h * 0.86, 13, 0, 7); g.fill(); } g.strokeStyle = "#150f1c"; g.lineWidth = 8; g.strokeRect(w * 0.36, -20, w * 0.28, h * 0.86 + 12); g.fillStyle = "#d3294f"; g.fillRect(0, h - 18, w, 9); g.fillStyle = "#150f1c"; g.fillRect(0, h - 7, w, 7); });
  out.cloths.push({ bone: "hips", cols: 27, rows: 8, stiff: 1.3, material: toon(shared, { map: st, cloth: 1, side: THREE.DoubleSide }), rest: (u, v) => { const [x, , z] = ellipseAt(u, 0.163 + v * 0.17, 0.136 + v * 0.17, 0, -Math.PI, Math.PI); return [x, 0.065 - v * 0.4, z]; } });
  const tray = makeTray({ rim: toon(shared, { color: "#f4f8ff", spec: 1, hatch: 0 }), plate: toon(shared, { color: "#b9c9d8", spec: 1, hatch: 0.5 }) });
  tray.position.y = 0.2; Object.assign(tray.userData, { from: [0, 0, 0], to: [0, 0.21, 0] }); out.props.weapon = tray;
  return out;
}

// ---- はち(90): 青果まるはちの大黒柱。割烹着とほっかむり、得物は大根 ----
function buildHachi(shared) {
  const d = DIM.hachi, [out, add] = newLook(), hy = d.head + 0.115, white = "#f7f1e4";
  headMesh(d, "hachi", add, shared, out);
  add(sculpt([...neckSkin(d, 0.066), ...armSkin(d, 0.043)], { k: 0.026, step: 0.0115 }), toon(shared, { color: SKIN.hachi }), 0.0055);
  const box = [-0.74, 0.7, 0.74, 1.5];
  add(projectUV(sculpt([
    ell(B.chest, [0, 1.27, 0], [0.2, 0.16, 0.14]), ell(B.chest, [0, 1.34, -0.09], [0.15, 0.11, 0.085]), cone(B.spine, [0, 1.02, 0.03], [0, 1.15, 0.015], 0.18, 0.165), ell(B.hips, [0, 0.93, 0.012], [0.215, 0.125, 0.185]),
    ...both((s, S) => { const x = s * d.sh, ex = x + s * d.ua; return [ell(B.chest, [s * 0.088, 1.13, 0.105], [0.088, 0.088, 0.075]), ell(B["arm" + S], [x, d.shY, 0], [0.1, 0.092, 0.09]), cone(B["arm" + S], [x, d.shY, 0], [ex, d.shY - 0.012, 0], 0.084, 0.082), cone(B["fore" + S], [ex, d.shY - 0.012, 0], [ex + s * 0.1, d.shY - 0.01, 0], 0.082, 0.078), ell(B["fore" + S], [ex + s * 0.135, d.shY, 0], [0.026, 0.056, 0.056])]; }),
  ], { k: 0.05, step: 0.0135, bump: (x, y, z) => (Math.abs(x) > 0.3 ? Math.sin(x * 95) * 0.0022 : 0) }), box), toon(shared, { cloth: 1, map: paint(box, 640, (g, side) => {
    g.fillStyle = white; g.fillRect(-1, 0, 2, 2);
    if (side === "front") {
      g.fillStyle = "#3f7a48"; g.beginPath(); g.moveTo(-0.1, 1.5); g.lineTo(0.1, 1.5); g.lineTo(0.09, 1.38); g.quadraticCurveTo(0, 1.345, -0.09, 1.38); g.fill(); g.lineWidth = 0.007; g.strokeStyle = "#150f1c"; g.stroke();
      g.fillStyle = "#c9d2dc"; g.fillRect(-0.105, 0.93, 0.21, 0.004);
      g.lineWidth = 0.006; g.strokeStyle = "#8f9aa8"; g.strokeRect(-0.1, 0.94, 0.2, 0.13);
      g.save(); g.translate(0, 1.2); g.scale(0.001, -0.001); g.fillStyle = "#3f7a48"; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill(); g.fillStyle = white; g.font = "900 78px 'Dela Gothic One','Noto Sans CJK JP',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("八", 0, 6); g.restore();
    } else { g.strokeStyle = "#8f9aa8"; g.lineWidth = 0.02; for (const y of [1.3, 1.08]) { g.beginPath(); g.moveTo(-0.17, y); g.lineTo(0.17, y); g.stroke(); } }
    g.fillStyle = "rgba(120,84,50,.2)"; for (const [x, y, q] of [[-0.1, 1.0, 0.03], [0.13, 0.88, 0.04], [0.06, 1.09, 0.02], [-0.16, 0.85, 0.035]]) { g.beginPath(); g.ellipse(x, y, q, q * 0.6, x * 9, 0, 7); g.fill(); }
  }) }), 0.007);
  add(sculpt(pants(d, 0.122, 0.1, 0.094, 0.3), { k: 0.035, step: 0.0145, bump: (x, y) => Math.sin(y * 55 + x * 20) * 0.0022 }), toon(shared, { color: "#4f6a45", cloth: 1 }));
  add(sculpt(both((s, S) => { const x = s * d.lx, f = B["foot" + S]; return [cone(f, [x, 0.06, -0.035], [x, 0.05, 0.13], 0.056, 0.052), ell(f, [x, 0.055, 0.135], [0.06, 0.052, 0.062]), cone(B["shin" + S], [x, 0.1, -0.01], [x, 0.31, -0.012], 0.062, 0.088), ell(B["shin" + S], [x, 0.325, -0.012], [0.096, 0.02, 0.096])]; }), { k: 0.028, step: 0.0125, clip: (x, y) => 0.003 - y }), toon(shared, { color: "#2f3850", spec: 0.7 }));
  // 豆絞りのほっかむり
  const hb = [-0.2, hy - 0.24, 0.2, hy + 0.2];
  add(projectUV(sculpt([
    ell(B.head, [0, hy + 0.036, -0.022], [0.112, 0.118, 0.117]), ell(B.head, [0, hy - 0.07, -0.06], [0.098, 0.075, 0.066]),
    ...both((s) => [cone(B.head, [s * 0.1, hy - 0.01, 0.0], [s * 0.066, hy - 0.115, 0.05], 0.022, 0.018), cone(B.head, [s * 0.066, hy - 0.115, 0.05], [0, hy - 0.142, 0.085], 0.018, 0.018), cone(B.head, [0, hy - 0.142, 0.092], [s * 0.05, hy - 0.185, 0.105], 0.014, 0.02)]),
    ell(B.head, [0, hy - 0.142, 0.092], [0.021, 0.018, 0.018]), ell(B.head, [0, hy + 0.112, 0.052], [0.085, 0.03, 0.05], [0.5, 0, 0]),
  ], { k: 0.018, step: 0.0088, bump: (x, y, z) => Math.sin(Math.atan2(x, y - hy + 0.14) * 17) * 0.0017, cut: [ell(B.head, [0, hy - 0.026, 0.12], [0.079, 0.092, 0.084])], cutK: 0.01 }), hb), toon(shared, { cloth: 1, map: paint(hb, 1300, (g) => { g.fillStyle = "#fbf6ea"; g.fillRect(-1, 0, 2, 3); g.fillStyle = "#2b4a86"; for (let y = hb[1], k = 0; y < hb[3]; y += 0.0265, k++) for (let x = -0.2; x < 0.2; x += 0.03) { g.beginPath(); g.arc(x + (k % 2) * 0.015, y, 0.0088, 0, 7); g.fill(); } }) }), 0.0055);
  add(sculpt([ell(B.head, [0.012, hy + 0.062, 0.079], [0.058, 0.026, 0.024], [-0.2, 0, 0.2])], { k: 0.02, step: 0.0085, bump: (x) => Math.sin(x * 300) * 0.002 }), toon(shared, { color: "#e9e6e2" }), 0.0045);
  // 割烹着の裾
  const ht = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = white; g.fillRect(0, 0, w, h); g.fillStyle = "#cfd8e2"; for (let k = 0; k < 16; k++) g.fillRect(k * 64 + 28, 0, 5, h); g.fillStyle = "rgba(120,84,50,.22)"; g.beginPath(); g.ellipse(w * 0.55, h * 0.6, 50, 26, 0.4, 0, 7); g.ellipse(w * 0.44, h * 0.8, 34, 18, 0, 0, 7); g.fill(); g.fillStyle = "#150f1c"; g.fillRect(0, h - 9, w, 9); });
  out.cloths.push({ bone: "hips", cols: 25, rows: 9, material: toon(shared, { map: ht, cloth: 1, side: THREE.DoubleSide }), rest: (u, v) => { const [x, , z] = ellipseAt(u, 0.222 + v * 0.1, 0.2 + v * 0.1, 0, -2.75, 2.75); return [x, 0.05 - v * 0.4, z]; } });
  const dk = makeDaikon({ root: toon(shared, { color: "#fbf8ee", spec: 0.5, hatch: 0.8 }), neck: toon(shared, { color: "#a9cf7a" }), leaf: toon(shared, { color: "#3f8a4a" }), line: new THREE.MeshBasicMaterial({ color: "#b9b39a" }) }, 1.35);
  dk.position.y = 0.17; Object.assign(dk.userData, { from: [0, 0.05, 0], to: [0, 0.6, 0] }); out.props.weapon = dk;
  return out;
}

// ---- つる(100): 町内最長老。金の頭巾とちゃんちゃんこ、曲がった杖 ----
function buildTsuru(shared) {
  const d = DIM.tsuru, [out, add] = newLook(), hy = d.head + 0.115, gold = "#eab72f", purple = "#5d4a86";
  headMesh(d, "tsuru", add, shared, out);
  add(sculpt([...neckSkin(d, 0.036), ...both((s) => [cone(B.neck, [s * 0.012, d.neck - 0.04, 0.02], [s * 0.032, d.head + 0.05, 0.02], 0.009, 0.009)]), ...armSkin(d, 0.027)], { k: 0.02, step: 0.0105 }), toon(shared, { color: SKIN.tsuru }), 0.005);
  const box = [-0.66, 0.72, 0.66, 1.42], motif = (g, x, y, r) => { g.fillStyle = "#fff3c8"; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.047) * r * 0.62, y + Math.sin(k * 1.047) * r * 0.62, r * 0.36, 0, 7); g.fill(); } g.fillStyle = "#c2452f"; g.beginPath(); g.arc(x, y, r * 0.3, 0, 7); g.fill(); };
  // 紫の着物
  add(projectUV(sculpt([
    ell(B.chest, [0, 1.2, 0], [0.12, 0.12, 0.09]), cone(B.spine, [0, 0.98, 0], [0, 1.1, 0], 0.1, 0.1), ell(B.hips, [0, 0.9, 0], [0.138, 0.09, 0.115]),
    ...both((s, S) => { const x = s * d.sh, ex = x + s * d.ua; return [cone(B["arm" + S], [x, d.shY, 0], [ex, d.shY - 0.01, 0], 0.058, 0.062), cone(B["fore" + S], [ex, d.shY - 0.01, 0], [ex + s * 0.15, d.shY - 0.03, -0.01], 0.062, 0.1)]; }),
  ], { k: 0.04, step: 0.012, cut: both((s, S) => [ell(B["fore" + S], [s * (d.sh + d.ua + 0.2), d.shY - 0.03, -0.01], [0.066, 0.084, 0.084])]), cutK: 0.008 }), box), toon(shared, { cloth: 1, map: paint(box, 680, (g) => { g.fillStyle = purple; g.fillRect(-1, 0, 2, 2); g.fillStyle = "#8f7cc0"; for (let y = 0.72, k = 0; y < 1.42; y += 0.034, k++) for (let x = -0.66; x < 0.66; x += 0.042) { g.beginPath(); g.arc(x + (k % 2) * 0.021, y, 0.005, 0, 7); g.fill(); } g.fillStyle = "#fbf5ea"; g.beginPath(); g.moveTo(-0.07, 1.42); g.lineTo(0.07, 1.42); g.lineTo(0, 1.17); g.fill(); g.fillStyle = "#c2452f"; g.fillRect(-0.3, 0.95, 0.6, 0.06); }) }));
  // 綿の入ったちゃんちゃんこ
  add(projectUV(sculpt([
    ell(B.chest, [0, 1.2, -0.01], [0.166, 0.135, 0.128]), ell(B.chest, [0, 1.275, -0.092], [0.135, 0.11, 0.09]), cone(B.spine, [0, 0.96, -0.014], [0, 1.1, -0.014], 0.146, 0.142),
    ...both((s, S) => [ell(B.chest, [s * (d.sh - 0.012), d.shY - 0.006, 0], [0.074, 0.076, 0.082]), ell(B["arm" + S], [s * (d.sh + 0.03), d.shY, 0], [0.05, 0.074, 0.074])]),
  ], { k: 0.045, step: 0.0125, bump: (x, y) => Math.cos(y * 74) * 0.0036, cut: [ell(B.chest, [0, 1.14, 0.15], [0.03, 0.32, 0.075])], cutK: 0.02 }), box), toon(shared, { cloth: 1, spec: 0.35, map: paint(box, 680, (g) => { g.fillStyle = gold; g.fillRect(-1, 0, 2, 2); for (const [x, y, r] of [[-0.1, 1.22, 0.034], [0.11, 1.1, 0.03], [-0.09, 1.02, 0.026], [0.09, 1.28, 0.026], [0, 1.2, 0.05], [-0.13, 0.93, 0.024], [0.03, 0.98, 0.028]]) motif(g, x, y, r); g.lineWidth = 0.02; g.strokeStyle = "#c2452f"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.062, 1.42); g.lineTo(s * 0.036, 0.8); g.stroke(); } }) }), 0.007);
  add(sculpt([...pants(d, 0.062, 0.045, 0.038, 0.1)], { k: 0.03, step: 0.012 }), toon(shared, { color: "#efe4d6" }));
  add(sculpt(both((s, S) => { const x = s * d.lx, f = B["foot" + S]; return [cone(f, [x, 0.062, -0.03], [x, 0.052, 0.105], 0.034, 0.031)]; }), { k: 0.02, step: 0.011 }), toon(shared, { color: "#fbf8f0" }), 0.005);
  add(sculpt(both((s, S) => { const x = s * d.lx, f = B["foot" + S]; return [cone(f, [x, 0.012, -0.05], [x, 0.012, 0.125], 0.042, 0.046), cone(f, [x, 0.07, 0.05], [x + 0.03, 0.03, 0.015], 0.008), cone(f, [x, 0.07, 0.05], [x - 0.03, 0.03, 0.015], 0.008)]; }), { k: 0.012, step: 0.0105, clip: (x, y) => 0.002 - y }), toon(shared, { color: "#c2452f" }), 0.005);
  // 金の頭巾
  add(sculpt([
    ell(B.head, [0, hy + 0.112, -0.022], [0.128, 0.062, 0.126]), ell(B.head, [0, hy + 0.156, -0.03], [0.1, 0.034, 0.1]), ell(B.head, [0, hy + 0.196, -0.03], [0.016, 0.014, 0.016]),
  ], { k: 0.026, step: 0.0092, bump: (x, y, z) => (y > hy + 0.11 ? Math.cos(Math.atan2(x, z + 0.03) * 12) * 0.0042 : 0), cut: [ell(B.head, [0, hy + 0.03, 0.01], [0.098, 0.06, 0.106])], cutK: 0.01 }), toon(shared, { color: gold, cloth: 1, spec: 0.45 }), 0.006);
  add(sculpt([ell(B.head, [0, hy + 0.076, -0.018], [0.108, 0.017, 0.112])], { k: 0.01, step: 0.0088, cut: [ell(B.head, [0, hy + 0.076, -0.018], [0.09, 0.05, 0.094])], cutK: 0.006 }), toon(shared, { color: "#c2452f", cloth: 1 }), 0.005);
  // 薄くなった白髪と、長く垂れた眉
  const wh = toon(shared, { color: "#fbfaf8", hatch: 0.5 }), wi = inkOutline(0.0035);
  add(sculpt([ell(B.head, [0, hy - 0.012, -0.066], [0.089, 0.066, 0.052]), ...both((s) => [ell(B.head, [s * 0.09, hy + 0.012, -0.022], [0.013, 0.046, 0.032])])], { k: 0.02, step: 0.009, bump: (x, y) => Math.sin(x * 210) * 0.002 }), wh, 0.0045);
  for (const s of [-1, 1]) out.locks.push({ bone: "head", points: Array.from({ length: 6 }, (_, k) => [s * (0.05 + Math.min(k, 2) * 0.019 + k * 0.003), 0.04 - k * k * 0.0052 - k * 0.004, 0.096 - Math.min(k, 2) * 0.013 - k * 0.004]), r0: 0.0082, flat: 0.7, hold: 0.22, material: wh, outline: wi });
  for (let i = 0; i < 4; i++) { const a = (i / 3 - 0.5) * 1.5; out.locks.push({ bone: "head", points: Array.from({ length: 7 }, (_, k) => [Math.sin(a) * (0.08 + k * 0.006), -0.05 - k * 0.045, -Math.cos(a) * (0.088 + k * 0.008)]), r0: 0.012, flat: 0.6, material: wh, outline: wi }); }
  // 着物の裾
  const kt = canvasTex(768, 384, (g, w, h) => { g.fillStyle = purple; g.fillRect(0, 0, w, h); g.fillStyle = "#8f7cc0"; for (let y = 10, k = 0; y < h; y += 24, k++) for (let x = 0; x < w; x += 30) { g.beginPath(); g.arc(x + (k % 2) * 15, y, 3.6, 0, 7); g.fill(); } g.save(); g.scale(1, 1); for (const [x, y, r] of [[120, 270, 46], [330, 300, 38], [560, 262, 50], [690, 310, 32]]) { g.fillStyle = "#fbf5ea"; g.beginPath(); g.ellipse(x, y, r, r * 0.36, -0.4, 0, 7); g.fill(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * 1.5, y - r); g.lineTo(x + r * 0.5, y + 4); g.fill(); g.fillStyle = "#c2452f"; g.beginPath(); g.arc(x + r * 1.45, y - r * 0.96, r * 0.13, 0, 7); g.fill(); } g.restore(); g.fillStyle = "#c2452f"; g.fillRect(0, h - 20, w, 11); g.fillStyle = "#150f1c"; g.fillRect(0, h - 8, w, 8); g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h); });
  out.cloths.push({ bone: "hips", cols: 21, rows: 11, material: toon(shared, { map: kt, cloth: 1, side: THREE.DoubleSide }), rest: (u, v) => { const [x, , z] = ellipseAt(u, 0.146 + v * 0.075, 0.122 + v * 0.085, 0, 0.12, Math.PI * 2 - 0.12); return [x, 0.05 - v * 0.66, z]; } });
  // こぶのある杖
  const w = toon(shared, { color: "#8a5a34", hatch: 1 }), cane = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([[0.1, -0.05, 0], [0.09, -0.12, 0], [0.03, -0.15, 0], [0, -0.09, 0], [0.012, 0.1, 0.01], [-0.01, 0.32, -0.008], [0.012, 0.54, 0.006], [0, 0.76, 0]].map((q) => new THREE.Vector3(...q)));
  cane.add(inked(new THREE.TubeGeometry(curve, 50, 0.0155, 8), w, 0.005));
  for (const [t, r] of [[0.5, 0.025], [0.68, 0.022], [0.84, 0.021]]) { const k = inked(new THREE.SphereGeometry(r, 10, 8), w, 0.005); k.position.copy(curve.getPoint(t)); cane.add(k); }
  const bell = inked(new THREE.SphereGeometry(0.021, 12, 10), toon(shared, { color: gold, spec: 0.9, hatch: 0 }), 0.004); bell.position.set(0.1, -0.02, 0); cane.add(bell);
  cane.position.y = 0.06; Object.assign(cane.userData, { from: [0, 0.2, 0], to: [0, 0.76, 0] }); out.props.weapon = cane;
  return out;
}

// 同キャラ対戦では重い造形を使い回す
const scoped = (id, fn) => (shared) => { sculpt.scope = id; sculpt.n = 0; const out = fn(shared); sculpt.scope = null; return out; };
export const BUILD = { akemi: scoped("akemi", buildAkemi), toki: scoped("toki", buildToki), baba: scoped("baba", buildBaba), hachi: scoped("hachi", buildHachi), tsuru: scoped("tsuru", buildTsuru) };
