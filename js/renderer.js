import { VIEW_W, VIEW_H, GROUND_Y, BODY_W, BODY_H } from "./config.js";
import { State } from "./fighter.js";
import { GAUGE_MAX } from "./config.js";

// 参照プロトタイプの配色
const COL = {
  bg: "#f5ebdd",
  ink: "#24364b",
  red: "#d84a3a",
  redDark: "#a83a2c",
  gold: "#e8b957",
  blue: "#3c8dad",
  green: "#3c6e57",
  skin: "#f0c39c",
  hairBaba: "#f4f2ee",
  hairToki: "#dfe6ee",
  ground: "#6b6259",
  wall: "#c9a27c",
  win: "#8fb8c4",
};

const PALETTES = {
  player: { side: "left" },
  cpu: { side: "right" },
};

const MAX_PARTICLES = 48;
const MAX_POPUPS = 6;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.debug = false;
    this.time = 0;
    this.bg = null;
    this.particles = [];
    this.popups = [];
    this.shake = 0;
  }

  resize() {
    this.canvas.width = VIEW_W;
    this.canvas.height = VIEW_H;
    this.bg = null;
  }

  // ---- エフェクト生成 ----
  fxHit(x, y, damage, heavy) {
    const n = heavy ? 12 : 7;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * (heavy ? 220 : 140);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: 0, max: 18 + Math.random() * 10,
        color: heavy ? COL.red : COL.gold,
        size: 3 + Math.random() * 4, star: true,
      });
    }
    this.popup(x, y - 40, `-${damage}`, heavy ? 30 : 22, heavy ? COL.red : COL.ink);
    this.capParticles();
  }

  fxGuard(x, y) {
    for (let i = 0; i < 5; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 80, vy: -40 - Math.random() * 60,
        life: 0, max: 14, color: COL.blue, size: 3, star: false,
      });
    }
    this.popup(x, y - 50, "ガード", 18, COL.blue);
    this.capParticles();
  }

  fxCounter(x, y) {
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
        life: 0, max: 30, color: i % 2 ? COL.red : COL.ink,
        size: 4 + Math.random() * 4, star: true,
      });
    }
    this.popup(x, VIEW_H / 2 - 60, "K.O.!", 64, COL.red);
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

  // ---- 背景(参照版構図・事前描画) ----
  buildBackground() {
    const c = document.createElement("canvas");
    c.width = VIEW_W;
    c.height = VIEW_H;
    const g = c.getContext("2d");

    // 地は生成り
    g.fillStyle = COL.bg;
    g.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);

    // 床屋の壁(ベージュ+朱赤の帯)
    g.fillStyle = COL.wall;
    g.fillRect(150, 140, 660, 310);
    g.fillStyle = COL.red;
    g.fillRect(150, 140, 660, 60);
    g.fillStyle = "#fff";
    g.font = "bold 40px sans-serif";
    g.textAlign = "center";
    g.fillText("バーバー馬場", 480, 184);

    // ショーウィンドウ
    g.fillStyle = COL.win;
    g.fillRect(220, 240, 220, 210);
    g.fillRect(520, 240, 220, 210);
    g.fillStyle = COL.ink;
    g.font = "bold 17px sans-serif";
    g.textAlign = "center";
    g.fillText("町内会長選挙", 330, 290);
    g.fillText("顔そり あります", 630, 290);
    // 窓の桟
    g.strokeStyle = "rgba(36,54,75,0.4)";
    g.lineWidth = 4;
    g.strokeRect(220, 240, 220, 210);
    g.strokeRect(520, 240, 220, 210);
    g.beginPath();
    g.moveTo(330, 240); g.lineTo(330, 450);
    g.moveTo(220, 345); g.lineTo(440, 345);
    g.moveTo(630, 240); g.lineTo(630, 450);
    g.moveTo(520, 345); g.lineTo(740, 345);
    g.stroke();

    // 左端のバーバーポール(縞)
    const px = 90;
    g.fillStyle = "#fff";
    g.fillRect(px - 17, 200, 34, 220);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = i % 2 ? COL.red : COL.blue;
      g.fillRect(px - 17, 210 + i * 30, 34, 15);
    }
    g.fillStyle = COL.ink;
    g.beginPath(); g.arc(px, 192, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = COL.gold;
    g.beginPath(); g.arc(px, 192, 7, 0, Math.PI * 2); g.fill();

    // 地面
    g.fillStyle = COL.ground;
    g.fillRect(-20, GROUND_Y - 20, VIEW_W + 40, VIEW_H - GROUND_Y + 40);
    g.fillStyle = "rgba(255,255,255,0.15)";
    g.fillRect(-20, GROUND_Y - 20, VIEW_W + 40, 5);

    // 路面の目地
    g.strokeStyle = "rgba(0,0,0,0.15)";
    g.lineWidth = 2;
    for (let x = 0; x < VIEW_W; x += 120) {
      g.beginPath();
      g.moveTo(x, GROUND_Y - 10);
      g.lineTo(x - 60, VIEW_H);
      g.stroke();
    }

    this.bg = c;
  }

  // ---- メイン描画 ----
  draw(game) {
    const c = this.ctx;
    this.time += 1 / 60;
    c.clearRect(0, 0, VIEW_W, VIEW_H);

    const fx = game.effectsEnabled !== false;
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

    for (const f of game.fighters) this.drawFighter(c, f, fx, game);

    // 時止めの暗転
    if (game.stopFrames > 0) {
      c.fillStyle = "rgba(36,54,75,0.35)";
      c.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
      c.fillStyle = COL.gold;
      c.font = "900 30px sans-serif";
      c.textAlign = "center";
      c.fillText("時 が と ま っ た …", VIEW_W / 2, 120);
    }

    if (fx) this.drawParticles(c);
    c.restore();

    if (fx) {
      this.drawPopups(c);
      // 知恵袋成功時の金色フラッシュ
      if (game.flash > 0) {
        c.fillStyle = `rgba(232,185,87,${game.flash / 60})`;
        c.fillRect(0, 0, VIEW_W, VIEW_H);
      }
    }
    this.drawHUD(c, game);
    if (this.debug) this.drawDebug(c, game);
    this.drawBanner(c, game);
    this.drawMsg(c, game);
  }

  // ---- キャラクター描画(参照版の楕円スタイルを96px判定に合わせて再構成) ----
  drawFighter(c, f, fx, game) {
    const ch = f.char;
    const dir = f.facing;
    const cx = f.x;
    const feetY = f.feetY;
    const t = this.time;
    const isToki = ch.id === "toki";

    const st = f.state;
    const attacking = st === State.ATTACK || st === State.COUNTER_STRIKE;
    const windup = attacking && f.move && f.attackFrame < f.move.startupFrames;
    const active = attacking && f.move && f.attackFrame >= f.move.startupFrames && f.attackFrame < f.move.startupFrames + f.move.activeFrames;

    const flash = fx && f.flash > 0 ? f.flash / 6 : 0;
    const ink = (col) => (flash > 0 ? "#ffffff" : col);

    c.save();
    c.translate(cx, feetY);
    c.scale(dir * (isToki ? 0.94 : 1), isToki ? 0.96 : 1); // ときは少し小柄

    if (st === State.KO) {
      c.rotate(-Math.PI / 2 * 0.9);
      c.translate(0, -8);
    } else {
      if (st === State.IDLE) c.translate(0, Math.sin(t * 4) * 1.2);
      if (st === State.WALK) c.translate(0, Math.abs(Math.sin(t * 10)) * -2);
      if (st === State.GUARD || st === State.GUARD_STUN) c.translate(0, 4);
      if (st === State.HIT_STUN) c.rotate(-0.2);
      if (st === State.CAST) c.translate(0, Math.sin(t * 8) * 2);
      if (windup && f.moveId === "heavy") c.translate(-6, 0);
      if (active) c.translate(8, 0);
    }

    const skin = ink(COL.skin);
    const body = ink(ch.bodyColor);
    const hair = ink(ch.hairColor);
    const step = st === State.WALK ? Math.sin(t * 10) * 5 : 0;

    // ---- 脚 ----
    c.strokeStyle = ink("#2a1d18");
    c.lineWidth = 9;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-8, -46);
    c.lineTo(-10 + step, -4);
    c.moveTo(8, -46);
    c.lineTo(10 - step, -4);
    c.stroke();
    // 靴
    c.fillStyle = ink("#2a1d18");
    c.beginPath(); c.ellipse(-12 + step, -3, 9, 4, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(12 - step, -3, 9, 4, 0, 0, Math.PI * 2); c.fill();

    // ---- 胴体(楕円) ----
    c.fillStyle = body;
    c.beginPath();
    c.ellipse(0, -66, 21, 24, 0, 0, Math.PI * 2);
    c.fill();

    // ---- エプロン(キャラ別3色縞) ----
    c.save();
    c.beginPath();
    c.rect(-17, -82, 34, 30);
    c.clip();
    ch.apron.forEach((col, i) => {
      c.fillStyle = ink(col);
      c.fillRect(-17 + i * (34 / 3), -82, 34 / 3 + 1, 30);
    });
    c.restore();
    // エプロン紐
    c.strokeStyle = ink("#fff");
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-12, -82); c.lineTo(-18, -90);
    c.moveTo(12, -82); c.lineTo(18, -90);
    c.stroke();

    // ---- 腕 ----
    const drawArm = (hx, hy, lw = 10) => {
      c.strokeStyle = body;
      c.lineWidth = lw;
      c.beginPath();
      c.moveTo(12, -84);
      c.quadraticCurveTo((12 + hx) / 2 + 4, (hy - 84) / 2, hx, hy);
      c.stroke();
      c.fillStyle = skin;
      c.beginPath(); c.arc(hx, hy, lw * 0.62, 0, Math.PI * 2); c.fill();
    };

    let hx = 26, hy = -70; // 通常: 軽く下ろす
    if (st === State.GUARD || st === State.GUARD_STUN) {
      hx = 34; hy = -108;
    } else if (attacking) {
      if (active) { hx = f.moveId === "air" ? 44 : 42; hy = f.moveId === "heavy" ? -60 : -92; }
      else if (windup) { hx = f.moveId === "heavy" ? 10 : 24; hy = f.moveId === "heavy" ? -130 : -100; }
      else { hx = 30; hy = -80; }
    } else if (st === State.COUNTER) {
      const wig = Math.sin(t * 14) * 4;
      hx = 36 + wig; hy = -120 + wig * 0.4;
    } else if (st === State.CAST) {
      hx = 34; hy = -140; // 両手を掲げる構え
    } else if (st === State.HIT_STUN) {
      hx = -18; hy = -96;
    } else if (st === State.JUMP || st === State.LAND) {
      hx = 30; hy = -60;
    }
    drawArm(hx, hy);
    // 反対の腕(ガード・構え時のみ見せる)
    if (st === State.GUARD || st === State.GUARD_STUN || st === State.CAST) {
      c.strokeStyle = body;
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(-12, -82);
      c.lineTo(-30, st === State.CAST ? -120 : -100);
      c.stroke();
    }

    // ---- 頭 ----
    c.fillStyle = skin;
    c.beginPath(); c.arc(3, -102, 15, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(-14, -98, 5, 0, Math.PI * 2); c.fill(); // 横髪/耳

    // 髪型(キャラ別)
    if (isToki) {
      // 大きな丸い髪+後ろの房
      c.fillStyle = hair;
      c.beginPath(); c.arc(-2, -122, 18, Math.PI * 0.9, Math.PI * 2.1); c.fill();
      c.beginPath(); c.arc(8, -134, 15, Math.PI, Math.PI * 2); c.fill();
      c.strokeStyle = hair;
      c.lineWidth = 5;
      c.beginPath(); c.moveTo(-16, -118); c.quadraticCurveTo(-24, -100, -20, -88); c.stroke();
    } else {
      // 白髪リーゼント: 頭頂+後ろ髪+白い筋
      c.fillStyle = hair;
      c.beginPath(); c.arc(-2, -126, 16, Math.PI * 0.95, Math.PI * 2.05); c.fill();
      c.fillRect(-17, -128, 5, 14);
      c.fillRect(10, -128, 5, 14);
      c.strokeStyle = "#bbb";
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(-8, -134); c.quadraticCurveTo(2, -142, 16, -132); c.stroke();
    }

    // 顔
    if (st === State.KO) {
      c.strokeStyle = ink(COL.ink);
      c.lineWidth = 2;
      for (const ex of [8, 14]) {
        c.beginPath();
        c.moveTo(ex - 2, -106); c.lineTo(ex + 2, -102);
        c.moveTo(ex + 2, -106); c.lineTo(ex - 2, -102);
        c.stroke();
      }
    } else {
      c.fillStyle = ink(COL.ink);
      c.beginPath(); c.arc(10, -103, isToki ? 2.6 : 2, 0, Math.PI * 2); c.fill();
      c.strokeStyle = ink("#555");
      c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(6, -110); c.lineTo(16, isToki ? -111 : -107); c.stroke();
    }
    // 鼻・口
    c.strokeStyle = ink("#c48a6a");
    c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(16, -97); c.lineTo(19, -94); c.stroke();
    c.strokeStyle = ink("#8a3b30");
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(8, -91);
    c.quadraticCurveTo(13, st === State.HIT_STUN ? -87 : -89, 18, -91);
    c.stroke();

    // ---- 状態エフェクト ----
    if (st === State.GUARD || st === State.GUARD_STUN) {
      c.strokeStyle = COL.blue;
      c.lineWidth = 5;
      c.beginPath();
      c.arc(10, -80, 46, -Math.PI * 0.7, Math.PI * 0.5);
      c.stroke();
    }
    if (st === State.COUNTER && f.counterWindowActive) {
      // 受付中: 金色の予告(構え自体は青系)
      c.fillStyle = COL.gold;
      c.font = "900 20px sans-serif";
      c.textAlign = "center";
      c.fillText("✦", hx + 10, hy - 14);
    }
    if (st === State.CAST) {
      // 時止め構え: 金の時計エフェクト
      c.fillStyle = COL.gold;
      c.beginPath(); c.arc(hx, hy - 16, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = COL.ink;
      c.fillRect(hx - 1, hy - 24, 2, 8);
      c.fillRect(hx - 1, hy - 16, 5, 2);
    }
    if (st === State.COUNTER_STRIKE && active) {
      // 返しの斬撃エフェクト
      c.strokeStyle = "rgba(232,185,87,0.9)";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(30, -80, 34, -0.9, 0.5);
      c.stroke();
    }

    c.restore();

    // 被弾フラッシュ
    if (flash > 0 && fx) {
      c.save();
      c.globalAlpha = flash * 0.5;
      c.fillStyle = "#fff";
      c.fillRect(cx - 26, feetY - BODY_H, 52, BODY_H);
      c.restore();
      f.flash--;
    }

    // 名前(足元)
    c.font = "bold 15px sans-serif";
    c.textAlign = "center";
    c.lineWidth = 3;
    c.strokeStyle = "#fff";
    c.strokeText(`${f.name} ${ch.name}`, cx, feetY + 22);
    c.fillStyle = COL.ink;
    c.fillText(`${f.name} ${ch.name}`, cx, feetY + 22);
  }

  // ---- エフェクト ----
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
      const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.6 : 1.2 - (t - 0.15) * 0.3;
      c.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      c.font = `900 ${Math.round(p.size * pop)}px sans-serif`;
      c.lineWidth = 5;
      c.strokeStyle = "#fff";
      c.strokeText(p.text, p.x, y);
      c.fillStyle = p.color;
      c.fillText(p.text, p.x, y);
      c.globalAlpha = 1;
    }
  }

  // ---- HUD(参照版: 体力バー+ゲージバー) ----
  drawHUD(c, game) {
    const [p1, p2] = game.fighters;

    const hud = (f, x, alignRight) => {
      const w = 360;
      const ch = f.char;
      const label = `${f.name} ${ch.name}　体力${Math.ceil(f.hp)}`;
      c.font = "bold 15px sans-serif";
      c.textAlign = "left";
      c.lineWidth = 3;
      c.strokeStyle = "#fff";
      c.strokeText(label, x, 40);
      c.fillStyle = COL.ink;
      c.fillText(label, x, 40);

      // 体力バー
      c.fillStyle = COL.ink;
      c.fillRect(x, 48, w, 24);
      const hpRatio = f.hp / ch.maxHp;
      c.fillStyle = COL.red;
      const fw = (w - 6) * hpRatio;
      if (alignRight) c.fillRect(x + w - 3 - fw, 51, fw, 18);
      else c.fillRect(x + 3, 51, fw, 18);

      // 知恵袋ゲージ
      c.fillStyle = COL.ink;
      c.fillRect(x, 80, w, 16);
      const gRatio = f.gauge / GAUGE_MAX;
      const gw = (w - 6) * gRatio;
      const full = f.canKnowL();
      c.fillStyle = full ? COL.gold : COL.blue;
      if (alignRight) c.fillRect(x + w - 3 - gw, 83, gw, 10);
      else c.fillRect(x + 3, 83, gw, 10);

      // ゲージ状態テキスト
      c.font = "bold 13px sans-serif";
      const gText = `BBA ${Math.floor(f.gauge)}/${GAUGE_MAX}${full ? "　知恵袋OK" : ""}`;
      c.textAlign = alignRight ? "right" : "left";
      c.strokeText(gText, alignRight ? x + w : x, 110);
      c.fillStyle = full ? COL.red : COL.ink;
      c.fillText(gText, alignRight ? x + w : x, 110);
    };

    hud(p1, 30, false);
    hud(p2, VIEW_W - 30 - 360, true);

    // タイマー
    const t = Math.max(0, Math.ceil(game.timer));
    c.font = "900 44px sans-serif";
    c.textAlign = "center";
    c.lineWidth = 5;
    c.strokeStyle = "#fff";
    c.strokeText(String(t), VIEW_W / 2, 58);
    c.fillStyle = t <= 10 ? COL.red : COL.ink;
    c.fillText(String(t), VIEW_W / 2, 58);

    // 知恵袋ヒント
    const hint = p1.state === State.COUNTER
      ? (p1.counterWindowActive ? "受け流し!" : "構え中…")
      : p1.state === State.CAST ? "時を操る…" : "";
    if (hint) {
      c.font = "bold 15px sans-serif";
      c.textAlign = "left";
      c.lineWidth = 3;
      c.strokeStyle = "#fff";
      c.strokeText(hint, 30, 130);
      c.fillStyle = p1.counterWindowActive ? COL.gold : COL.blue;
      c.fillText(hint, 30, 130);
    }
  }

  drawMsg(c, game) {
    if (game.msgT <= 0 || !game.msg) return;
    const t = game.msgT / 60;
    c.globalAlpha = Math.min(1, t * 3);
    c.font = "900 38px sans-serif";
    c.textAlign = "center";
    c.lineWidth = 7;
    c.strokeStyle = "#fff";
    c.strokeText(game.msg, VIEW_W / 2, 250);
    c.fillStyle = COL.red;
    c.fillText(game.msg, VIEW_W / 2, 250);
    c.globalAlpha = 1;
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
    c.fillStyle = "rgba(36,54,75,0.85)";
    c.fillRect(VIEW_W / 2 - w / 2, 195, w, 86);
    c.strokeStyle = game.banner.color || "#fff";
    c.lineWidth = 4;
    c.strokeRect(VIEW_W / 2 - w / 2, 195, w, 86);
    c.fillStyle = game.banner.color || "#fff";
    c.fillText(txt, VIEW_W / 2, 258);
  }
}
