import { VIEW_W, VIEW_H, GROUND_Y, BODY_W, BODY_H } from "./config.js";
import { State } from "./fighter.js";

// 昭和商店街パレット
const COL = {
  cream: "#f4ecd8",
  creamDark: "#e4d6b8",
  vermilion: "#c8402a",
  vermilionDark: "#9c2f1f",
  navy: "#22304f",
  navyDark: "#16213a",
  blue: "#2e5f9e",
  blueLight: "#4a7fb8",
  gold: "#e8b93f",
  ink: "#2b2b33",
  skin: "#f0c8a0",
  skinShade: "#d9a97e",
  hair: "#f2f2f2",
  pants: "#2c2c3a",
};

const PALETTES = {
  player: {
    shirt: COL.navy, apron: COL.vermilion, trim: COL.cream,
    skin: COL.skin, hair: COL.hair, accent: COL.blue,
  },
  cpu: {
    shirt: "#2e3a5c", apron: COL.blue, trim: "#ffd75e",
    skin: "#e8b88f", hair: "#e2e2e2", accent: COL.vermilion,
  },
};

const MAX_PARTICLES = 48;
const MAX_POPUPS = 6;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.debug = false;
    this.time = 0;
    this.bg = null; // 事前描画した背景
    this.particles = [];
    this.popups = [];
    this.shake = 0;
  }

  resize() {
    this.canvas.width = VIEW_W;
    this.canvas.height = VIEW_H;
    this.bg = null; // 解像度変化に備え再描画
  }

  // ---- エフェクト生成(game.jsから呼ばれる。テスト用スタブでは無害) ----
  fxHit(x, y, damage, heavy) {
    const n = heavy ? 12 : 7;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * (heavy ? 220 : 140);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: 0, max: 18 + Math.random() * 10,
        color: heavy ? COL.vermilion : COL.gold,
        size: 3 + Math.random() * 4, star: true,
      });
    }
    this.popup(x, y - 40, `-${damage}`, heavy ? 30 : 22, heavy ? COL.vermilion : COL.ink);
    this.capParticles();
  }

  fxGuard(x, y) {
    for (let i = 0; i < 5; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 80, vy: -40 - Math.random() * 60,
        life: 0, max: 14, color: COL.blueLight, size: 3, star: false,
      });
    }
    this.popup(x, y - 50, "ガード", 18, COL.blue);
    this.capParticles();
  }

  fxCounter(x, y) {
    // 知恵袋成功のみ金色を強調
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.particles.push({
        x, y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200,
        life: 0, max: 24, color: COL.gold, size: 4, star: true,
      });
    }
    this.popup(x, y - 70, "ずれた!", 34, COL.gold);
    this.capParticles();
  }

  fxKO(x, y) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.push({
        x, y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160 - 80,
        life: 0, max: 30, color: i % 2 ? COL.vermilion : COL.navy,
        size: 4 + Math.random() * 4, star: true,
      });
    }
    this.popup(x, VIEW_H / 2 - 60, "K.O.!", 64, COL.vermilion);
    this.capParticles();
  }

  popup(x, y, text, size, color) {
    if (this.popups.length >= MAX_POPUPS) this.popups.shift();
    this.popups.push({ x, y, text, size, color, life: 0, max: 55 });
  }

  capParticles() {
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }

  clearEffects() {
    this.particles.length = 0;
    this.popups.length = 0;
    this.shake = 0;
  }

  // ---- 背景(事前描画) ----
  buildBackground() {
    const c = document.createElement("canvas");
    c.width = VIEW_W;
    c.height = VIEW_H;
    const g = c.getContext("2d");

    // 空: 昭和の青空→生成りの夕焼け
    const sky = g.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, "#a8cdea");
    sky.addColorStop(0.65, "#cfe3f2");
    sky.addColorStop(1, "#f4e3c0");
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW_W, GROUND_Y);

    // 遠景ビル
    g.fillStyle = "#b9c6d8";
    this.block(g, 0, 300, 150, 170);
    this.block(g, 810, 285, 150, 185);
    this.windows(g, 20, 320, 5, 4);
    this.windows(g, 830, 305, 5, 4);

    // 商店街の建物(左右)
    this.building(g, 0, 0, 250, 330, "#e9dfc8", COL.navy);
    this.building(g, VIEW_W - 250, 0, 250, 330, "#ded2b8", COL.navy);
    // 中央は床屋のファサード
    this.barberFront(g);

    // 地面: 石畳
    const gr = g.createLinearGradient(0, GROUND_Y, 0, VIEW_H);
    gr.addColorStop(0, "#9a8a70");
    gr.addColorStop(1, "#7d6f58");
    g.fillStyle = gr;
    g.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
    g.fillStyle = "#b3a488";
    g.fillRect(0, GROUND_Y, VIEW_W, 8);
    g.strokeStyle = "rgba(34,48,79,0.18)";
    g.lineWidth = 2;
    for (let x = -40; x < VIEW_W + 40; x += 90) {
      g.beginPath();
      g.moveTo(x, GROUND_Y + 8);
      g.lineTo(x - 46, VIEW_H);
      g.stroke();
    }
    for (const y of [505, 525]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(VIEW_W, y);
      g.stroke();
    }

    this.bg = c;
  }

  block(g, x, y, w, h) {
    g.fillRect(x, y, w, h);
  }

  windows(g, x, y, cols, rows) {
    g.fillStyle = "rgba(34,48,79,0.35)";
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++)
        g.fillRect(x + i * 26, y + j * 34, 14, 20);
  }

  building(g, x, y, w, h, wall, trim) {
    g.fillStyle = wall;
    g.fillRect(x, y, w, h);
    // 屋根
    g.fillStyle = trim;
    g.beginPath();
    g.moveTo(x - 8, y + 26);
    g.lineTo(x + w / 2, y - 14);
    g.lineTo(x + w + 8, y + 26);
    g.closePath();
    g.fill();
    // 窓(商店のショーウィンドウ風)
    g.fillStyle = "#fdf6e3";
    g.fillRect(x + 24, y + 90, w - 48, 110);
    g.strokeStyle = trim;
    g.lineWidth = 5;
    g.strokeRect(x + 24, y + 90, w - 48, 110);
    g.beginPath();
    g.moveTo(x + w / 2, y + 90);
    g.lineTo(x + w / 2, y + 200);
    g.stroke();
    // 暖簾っぽい上帯
    g.fillStyle = COL.blue;
    g.fillRect(x + 16, y + 60, w - 32, 22);
    g.fillStyle = COL.cream;
    for (let i = 0; i < 5; i++) g.fillRect(x + 22 + i * ((w - 44) / 5), y + 60, 3, 22);
    // 看板
    g.fillStyle = COL.vermilion;
    g.fillRect(x + w / 2 - 52, y + 34, 104, 26);
    g.fillStyle = COL.cream;
    g.font = "bold 15px sans-serif";
    g.textAlign = "center";
    g.fillText("商店街", x + w / 2, y + 53);
  }

  barberFront(g) {
    const x = 250, w = 460, y = 120, h = 210;
    // 壁
    g.fillStyle = "#efe4cb";
    g.fillRect(x, y, w, h);
    g.strokeStyle = COL.navy;
    g.lineWidth = 5;
    g.strokeRect(x, y, w, h);
    // ガラス戸
    g.fillStyle = "#dcebf7";
    g.fillRect(x + 30, y + 50, w - 60, h - 80);
    g.strokeStyle = COL.navy;
    g.lineWidth = 3;
    g.strokeRect(x + 30, y + 50, w - 60, h - 80);
    // 内部のシルエット(椅子と鏡)
    g.fillStyle = "rgba(34,48,79,0.25)";
    g.fillRect(x + 70, y + 90, 60, 40);
    g.fillRect(x + 330, y + 90, 60, 40);
    g.fillRect(x + w / 2 - 30, y + 130, 60, 20);
    // のれん(紺地に白い房)
    g.fillStyle = COL.navy;
    g.fillRect(x + 20, y - 6, w - 40, 44);
    g.fillStyle = COL.cream;
    g.font = "bold 22px sans-serif";
    g.textAlign = "center";
    g.fillText("バーバー馬場", x + w / 2, y + 26);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = COL.cream;
      g.fillRect(x + 26 + i * ((w - 52) / 9), y + 38, 8, 14);
    }
    // 看板
    g.fillStyle = COL.vermilion;
    g.fillRect(x + w / 2 - 130, y - 66, 260, 54);
    g.strokeStyle = COL.cream;
    g.lineWidth = 4;
    g.strokeRect(x + w / 2 - 130, y - 66, 260, 54);
    g.fillStyle = COL.cream;
    g.font = "bold 30px sans-serif";
    g.fillText("バーバー馬場", x + w / 2, y - 28);
    // 左右の提灯
    for (const lx of [x + 14, x + w - 14]) {
      g.fillStyle = COL.vermilion;
      g.beginPath();
      g.ellipse(lx, y + 20, 14, 20, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = COL.cream;
      g.font = "bold 14px sans-serif";
      g.fillText("理", lx, y + 25);
    }
  }

  // ---- メイン描画 ----
  draw(game) {
    const c = this.ctx;
    this.time += 1 / 60;
    c.clearRect(0, 0, VIEW_W, VIEW_H);

    const fx = game.effectsEnabled !== false;
    // 画面揺れ(演出OFF時は無効)
    let sx = 0, sy = 0;
    if (fx && this.shake > 0.3) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake * 0.6;
      this.shake *= 0.86;
    } else {
      this.shake = 0;
    }

    c.save();
    c.translate(sx, sy);

    if (!this.bg) this.buildBackground();
    c.drawImage(this.bg, 0, 0);
    this.drawPole(c);

    for (const f of game.fighters) this.drawFighter(c, f, fx);

    if (fx) this.drawParticles(c);
    c.restore();

    if (fx) this.drawPopups(c);
    this.drawHUD(c, game);
    if (this.debug) this.drawDebug(c, game);
    this.drawBanner(c, game);
  }

  // バーバーポールだけ毎フレーム回転描画(軽量)
  drawPole(c) {
    const px = 480, py = 60, w = 22, h = 96;
    c.save();
    c.translate(px, py);
    c.fillStyle = COL.cream;
    c.fillRect(-w / 2 - 3, -h / 2 - 8, w + 6, h + 16);
    c.save();
    c.beginPath();
    c.rect(-w / 2, -h / 2, w, h);
    c.clip();
    const off = (this.time * 40) % 36;
    for (let y = -h / 2 - 36; y < h / 2 + 36; y += 12) {
      c.fillStyle = COL.vermilion;
      c.beginPath();
      c.moveTo(-w / 2, y + off);
      c.lineTo(w / 2, y + 12 + off);
      c.lineTo(w / 2, y + 24 + off);
      c.lineTo(-w / 2, y + 12 + off);
      c.closePath();
      c.fill();
    }
    c.restore();
    c.fillStyle = COL.navy;
    c.beginPath(); c.arc(0, -h / 2 - 12, 10, 0, Math.PI * 2); c.fill();
    c.fillStyle = COL.cream;
    c.beginPath(); c.arc(0, -h / 2 - 12, 5, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  // ---- キャラクター描画 ----
  // 論理サイズは身体判定(44x96)と同程度に収める。
  drawFighter(c, f, fx) {
    const p = PALETTES[f.paletteKey || "player"];
    const dir = f.facing;
    const cx = f.x;
    const feetY = GROUND_Y;
    const t = this.time;

    const st = f.state;
    const attacking = st === State.ATTACK || st === State.COUNTER_STRIKE;
    const windup = attacking && f.move && f.attackFrame < f.move.startupFrames;
    const active = attacking && f.move && f.attackFrame >= f.move.startupFrames && f.attackFrame < f.move.startupFrames + f.move.activeFrames;
    const recover = attacking && !windup && !active;

    // 演出点滅(被弾フラッシュ)
    const flash = fx && f.flash > 0 ? f.flash / 6 : 0;

    c.save();
    c.translate(cx, feetY);

    // KO: その場に崩れ落ちる
    if (st === State.KO) {
      c.rotate(dir * -Math.PI / 2 * 0.9);
      c.translate(0, -6);
    } else {
      c.scale(dir, 1);
      // 待機の呼吸・歩行の上下動
      if (st === State.IDLE) c.translate(0, Math.sin(t * 4) * 1.2);
      if (st === State.WALK) c.translate(0, Math.abs(Math.sin(t * 10)) * -2);
      if (st === State.GUARD || st === State.GUARD_STUN) c.translate(0, 4); // 少し構える
      if (st === State.HIT_STUN) c.rotate(-0.18);
      if (windup && f.moveId === "heavy") c.translate(-6, 0); // 溜め
      if (active) c.translate(10, 0); // 突進感
    }

    const ink = (col) => (flash > 0 ? "#ffffff" : col);

    // ---- 足とズボン ----
    const step = st === State.WALK ? Math.sin(t * 10) * 6 : 0;
    c.fillStyle = ink(COL.pants);
    c.fillRect(-15 + step * 0.4, -16, 11, 16);
    c.fillRect(5 - step * 0.4, -16, 11, 16);
    c.fillStyle = ink(COL.ink);
    c.fillRect(-17 + step * 0.4, -5, 14, 5);
    c.fillRect(4 - step * 0.4, -5, 14, 5);

    // ---- 胴体: 紺シャツ ----
    c.fillStyle = ink(p.shirt);
    c.beginPath();
    c.roundRect(-21, -98, 42, 46, 6);
    c.fill();
    // 襟
    c.fillStyle = ink(COL.cream);
    c.beginPath();
    c.moveTo(-8, -98); c.lineTo(0, -88); c.lineTo(8, -98); c.closePath();
    c.fill();

    // ---- エプロン: 赤白青の短い3色縞 ----
    const apronTop = -80, apronH = 34;
    c.save();
    c.beginPath();
    c.rect(-19, apronTop, 38, apronH);
    c.clip();
    const stripes = f.paletteKey === "cpu"
      ? [p.accent, COL.cream, COL.vermilion]
      : [COL.vermilion, COL.cream, COL.blue];
    stripes.forEach((col, i) => {
      c.fillStyle = ink(col);
      c.fillRect(-19 + i * (38 / 3), apronTop, 38 / 3 + 1, apronH);
    });
    c.restore();
    // エプロンの紐
    c.strokeStyle = ink(COL.navy);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-14, apronTop); c.lineTo(-20, apronTop - 8);
    c.moveTo(14, apronTop); c.lineTo(20, apronTop - 8);
    c.stroke();

    // ---- 腕(太い前腕が特徴) ----
    const skin = ink(p.skin);
    const sleeve = ink(p.shirt);
    const drawArm = (angle, len, thick) => {
      c.save();
      c.translate(14, -86);
      c.rotate(angle);
      c.fillStyle = sleeve;
      c.fillRect(0, -thick / 2, len * 0.55, thick); // 上腕(袖)
      c.fillStyle = skin;
      c.beginPath();
      c.roundRect(len * 0.45, -thick / 2 - 2, len * 0.55, thick + 4, thick / 2); // 太い前腕
      c.fill();
      c.restore();
    };

    if (st === State.GUARD || st === State.GUARD_STUN) {
      // 両前腕を胸の前でクロス
      drawArm(-0.15, 30, 10);
      c.save();
      c.translate(-14, -84);
      c.rotate(0.5);
      c.fillStyle = sleeve;
      c.fillRect(-16, -5, 16, 10);
      c.fillStyle = skin;
      c.beginPath(); c.roundRect(-18, -7, 18, 14, 7); c.fill();
      c.restore();
    } else if (attacking) {
      if (f.moveId === "heavy") {
        // 襟足そろえ: 溜めは腕を上げ、発生で振り下ろす
        const a = windup ? -2.2 : active ? 0.7 : -0.5;
        drawArm(a, active ? 40 : 30, 11);
      } else if (f.moveId === "counterStrike") {
        // 知恵袋の返し: 横薙ぎ
        const a = windup ? -1.4 : active ? -0.1 : -0.8;
        drawArm(a, active ? 38 : 30, 11);
      } else {
        // 肩こりほぐし: 短いパンチ
        const ext = active ? 36 : windup ? 18 : 22;
        drawArm(-0.1, ext, 10);
        if (active) {
          // 効果線
          c.strokeStyle = "rgba(255,255,255,0.9)";
          c.lineWidth = 3;
          for (let i = 0; i < 3; i++) {
            c.beginPath();
            c.moveTo(30 + i * 8, -92 + i * 10);
            c.lineTo(48 + i * 8, -88 + i * 10);
            c.stroke();
          }
        }
      }
    } else if (st === State.COUNTER) {
      // 知恵袋の構え: 片手を相手に向けて「おいで」の誘導
      const wiggle = Math.sin(t * 14) * 0.25;
      drawArm(-0.4 + wiggle, 30, 10);
      // もう片方は腰に
      c.fillStyle = sleeve;
      c.fillRect(-18, -84, 12, 9);
      // 構え中の合図(青い「!」)
      c.fillStyle = COL.blue;
      c.font = "bold 22px sans-serif";
      c.textAlign = "center";
      c.fillText("!", 30, -108 + Math.sin(t * 10) * 3);
    } else if (st === State.HIT_STUN) {
      // 被弾: 両腕をばたつかせる
      drawArm(-1.9, 24, 9);
      c.save();
      c.translate(-14, -82);
      c.rotate(1.9);
      c.fillStyle = sleeve;
      c.fillRect(-14, -5, 14, 10);
      c.fillStyle = skin;
      c.beginPath(); c.roundRect(-16, -7, 16, 14, 7); c.fill();
      c.restore();
    } else if (recover) {
      drawArm(0.3, 26, 10); // 硬直: 腕を下げる
    } else {
      // 通常: 軽く腕を下ろす
      drawArm(0.25 + Math.sin(t * 2) * 0.05, 24, 9);
      c.fillStyle = sleeve;
      c.fillRect(-19, -82, 10, 9);
    }

    // ---- 頭: 白髪リーゼント ----
    c.fillStyle = ink(p.skin);
    c.beginPath(); c.arc(2, -112, 14, 0, Math.PI * 2); c.fill();
    // 白髪(後頭部〜頭頂のボリューム)
    c.fillStyle = ink(p.hair);
    c.beginPath();
    c.arc(0, -118, 15, Math.PI * 0.95, Math.PI * 2.05);
    c.fill();
    c.fillRect(-15, -122, 6, 16);  // 後ろ髪(左)
    c.fillRect(9, -122, 6, 16);   // 後ろ髪(右)
    c.fillRect(-16, -114, 5, 10);
    c.fillRect(11, -114, 5, 10);
    // 顔: 目と眉
    c.fillStyle = ink(COL.ink);
    if (st === State.KO) {
      // X目
      c.lineWidth = 2;
      for (const ex of [6, 12]) {
        c.beginPath();
        c.moveTo(ex - 2, -114); c.lineTo(ex + 2, -110);
        c.moveTo(ex + 2, -114); c.lineTo(ex - 2, -110);
        c.stroke();
      }
    } else {
      c.beginPath(); c.arc(8, -111, 2, 0, Math.PI * 2); c.fill();
      c.fillRect(5, -117, 6, 2); // 眉
    }
    // 鼻と口
    c.fillStyle = ink(COL.skinShade);
    c.fillRect(13, -106, 3, 3);
    c.strokeStyle = ink(COL.ink);
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(9, -103, 4, 0.2, Math.PI - 0.6);
    c.stroke();

    c.restore();

    // 被弾フラッシュの白フェード
    if (flash > 0 && fx) {
      c.save();
      c.globalAlpha = flash * 0.5;
      c.fillStyle = "#fff";
      c.fillRect(cx - 24, feetY - BODY_H, 48, BODY_H);
      c.restore();
      f.flash--;
    }
  }

  // ---- エフェクト描画 ----
  drawParticles(c) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life++;
      if (p.life >= p.max) { this.particles.splice(i, 1); continue; }
      p.x += p.vx / 60;
      p.y += p.vy / 60;
      p.vy += 300 / 60;
      const a = 1 - p.life / p.max;
      c.globalAlpha = a;
      c.fillStyle = p.color;
      if (p.star) {
        // 4点スター
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.life * 0.3);
        const s = p.size;
        c.beginPath();
        c.moveTo(0, -s); c.lineTo(s * 0.3, -s * 0.3);
        c.lineTo(s, 0); c.lineTo(s * 0.3, s * 0.3);
        c.lineTo(0, s); c.lineTo(-s * 0.3, s * 0.3);
        c.lineTo(-s, 0); c.lineTo(-s * 0.3, -s * 0.3);
        c.closePath();
        c.fill();
        c.restore();
      } else {
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  drawPopups(c) {
    c.textAlign = "center";
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life++;
      if (p.life >= p.max) { this.popups.splice(i, 1); continue; }
      const t = p.life / p.max;
      const y = p.y - t * 50;
      const pop = t < 0.15 ? 0.6 + t / 0.15 * 0.6 : 1.2 - (t - 0.15) * 0.3;
      c.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      c.font = `900 ${Math.round(p.size * pop)}px sans-serif`;
      c.lineWidth = 5;
      c.strokeStyle = COL.cream;
      c.strokeText(p.text, p.x, y);
      c.fillStyle = p.color;
      c.fillText(p.text, p.x, y);
      c.globalAlpha = 1;
    }
  }

  // ---- HUD ----
  drawHUD(c, game) {
    const [p1, p2] = game.fighters;

    const name = (txt, x, align) => {
      c.font = "bold 17px sans-serif";
      c.textAlign = align;
      c.lineWidth = 4;
      c.strokeStyle = COL.navy;
      c.strokeText(txt, x, 36);
      c.fillStyle = COL.cream;
      c.fillText(txt, x, 36);
    };

    const bar = (f, x, y, w, h, alignRight, label) => {
      name(label, alignRight ? x + w : x, alignRight ? "right" : "left");
      // 外枠
      c.fillStyle = COL.navy;
      c.fillRect(x - 4, y - 4, w + 8, h + 8);
      c.fillStyle = COL.creamDark;
      c.fillRect(x, y, w, h);
      const ratio = f.hp / 100;
      const fw = w * ratio;
      // 目盛り
      c.fillStyle = "rgba(34,48,79,0.25)";
      for (let i = 1; i < 10; i++) c.fillRect(x + (w / 10) * i, y, 2, h);
      // 体力(緑→黄→朱赤)
      c.fillStyle = ratio > 0.5 ? "#5aa860" : ratio > 0.25 ? "#d9a83c" : COL.vermilion;
      if (alignRight) c.fillRect(x + w - fw, y, fw, h);
      else c.fillRect(x, y, fw, h);
      // 残りHPチップ
      if (fw > 20) {
        c.fillStyle = "rgba(255,255,255,0.35)";
        if (alignRight) c.fillRect(x + w - fw, y, fw, 5);
        else c.fillRect(x, y, fw, 5);
      }
    };

    bar(p1, 36, 46, 330, 20, false, "P1 馬場");
    bar(p2, VIEW_W - 366, 46, 330, 20, true, "CPU 馬場");

    // タイマー: 看板風
    const t = Math.max(0, Math.ceil(game.timer));
    c.fillStyle = COL.navy;
    c.fillRect(VIEW_W / 2 - 42, 22, 84, 46);
    c.strokeStyle = COL.vermilion;
    c.lineWidth = 3;
    c.strokeRect(VIEW_W / 2 - 42, 22, 84, 46);
    c.font = "900 32px sans-serif";
    c.textAlign = "center";
    c.fillStyle = t <= 10 ? COL.vermilion : COL.cream;
    c.fillText(String(t), VIEW_W / 2, 56);

    // 知恵袋ヒント
    c.font = "bold 14px sans-serif";
    c.textAlign = "left";
    c.lineWidth = 3;
    c.strokeStyle = COL.navy;
    const hint = p1.state === State.COUNTER
      ? (p1.counterWindowActive ? "受け流し!" : "構え中…")
      : "";
    if (hint) {
      c.strokeText(hint, 36, 88);
      c.fillStyle = p1.counterWindowActive ? COL.gold : COL.blueLight;
      c.fillText(hint, 36, 88);
    }
  }

  drawDebug(c, game) {
    for (const f of game.fighters) {
      const draw = (r, color) => {
        if (!r) return;
        c.strokeStyle = color;
        c.lineWidth = 2;
        c.strokeRect(r.x, r.y, r.w, r.h);
      };
      draw(f.bodyRect, "lime");
      draw(f.hurtRect, "orange");
      draw(f.attackRect, "red");
    }
  }

  drawBanner(c, game) {
    if (!game.banner) return;
    c.textAlign = "center";
    c.font = "900 58px sans-serif";
    const txt = game.banner.text;
    const w = c.measureText(txt).width + 70;
    c.fillStyle = "rgba(22,33,58,0.8)";
    c.fillRect(VIEW_W / 2 - w / 2, 195, w, 86);
    c.strokeStyle = game.banner.color || COL.cream;
    c.lineWidth = 4;
    c.strokeRect(VIEW_W / 2 - w / 2, 195, w, 86);
    c.fillStyle = game.banner.color || COL.cream;
    c.fillText(txt, VIEW_W / 2, 258);
  }
}
