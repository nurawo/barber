import { VIEW_W, VIEW_H, GROUND_Y, BODY_W, BODY_H } from "./config.js";
import { State } from "./fighter.js";

const PALETTES = {
  player: { shirt: "#2b3a67", apron: "#d8402f", trim: "#f2f2f2", skin: "#f0c8a0", hair: "#eeeeee" },
  cpu: { shirt: "#3a2b4f", apron: "#2f6fd8", trim: "#ffd75e", skin: "#e8b88f", hair: "#dddddd" },
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.debug = false;
    this.time = 0;
  }

  resize() {
    // 論理960x540固定。CSS側で拡縮する。
    this.canvas.width = VIEW_W;
    this.canvas.height = VIEW_H;
  }

  draw(game) {
    const c = this.ctx;
    this.time += 1 / 60;
    c.clearRect(0, 0, VIEW_W, VIEW_H);
    this.drawBackground(c);
    this.drawGround(c);

    for (const f of game.fighters) this.drawFighter(c, f);

    this.drawHUD(c, game);
    if (this.debug) this.drawDebug(c, game);
    this.drawBanner(c, game);
  }

  drawBackground(c) {
    // 空
    const sky = c.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, "#bfe3ff");
    sky.addColorStop(0.7, "#e8f4ff");
    sky.addColorStop(1, "#ffe9c9");
    c.fillStyle = sky;
    c.fillRect(0, 0, VIEW_W, VIEW_H);

    // 商店街の建物シルエット
    c.fillStyle = "#9db8d2";
    c.fillRect(0, 300, 180, 170);
    c.fillRect(780, 280, 180, 190);
    c.fillStyle = "#8aa8c4";
    c.fillRect(20, 320, 30, 30);
    c.fillRect(80, 340, 30, 30);
    c.fillRect(810, 310, 30, 30);
    c.fillRect(870, 340, 30, 30);

    // バーバーポール(回転する縞)
    const px = 480, py = 210;
    c.save();
    c.translate(px, py);
    c.fillStyle = "#ffffff";
    c.fillRect(-16, -70, 32, 140);
    c.fillStyle = "#d8402f";
    for (let i = 0; i < 6; i++) {
      const y = -70 + ((i * 47 + this.time * 30) % 140);
      c.beginPath();
      c.moveTo(-16, y);
      c.lineTo(16, y + 14);
      c.lineTo(16, y + 30);
      c.lineTo(-16, y + 16);
      c.closePath();
      c.fill();
    }
    c.fillStyle = "#888";
    c.beginPath(); c.arc(0, -78, 18, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#fff";
    c.beginPath(); c.arc(0, -78, 10, 0, Math.PI * 2); c.fill();
    c.restore();

    // 看板
    c.fillStyle = "#5a3b22";
    c.fillRect(px - 110, 90, 220, 44);
    c.fillStyle = "#ffe9b0";
    c.font = "bold 26px sans-serif";
    c.textAlign = "center";
    c.fillText("バーバー馬場", px, 122);
  }

  drawGround(c) {
    c.fillStyle = "#8a6f4d";
    c.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
    c.fillStyle = "#a5875f";
    c.fillRect(0, GROUND_Y, VIEW_W, 6);
    // タイル目地
    c.strokeStyle = "rgba(0,0,0,0.12)";
    c.lineWidth = 2;
    for (let x = 0; x < VIEW_W; x += 80) {
      c.beginPath(); c.moveTo(x, GROUND_Y + 6); c.lineTo(x - 20, VIEW_H); c.stroke();
    }
  }

  drawFighter(c, f) {
    const p = PALETTES[f.paletteKey || "player"];
    const dir = f.facing;
    const cx = f.x;
    const feetY = GROUND_Y;
    const hitFlash = f.debugFlash > 0;

    c.save();
    c.translate(cx, feetY);
    c.scale(dir, 1); // 向きで反転

    const attacking = f.state === State.ATTACK || f.state === State.COUNTER_STRIKE;
    const active = attacking && f.attackFrame >= f.move.startupFrames && f.attackFrame < f.move.startupFrames + f.move.activeFrames;
    const windup = attacking && f.attackFrame < f.move.startupFrames;

    // 足
    c.fillStyle = "#333";
    c.fillRect(-14, -14, 12, 14);
    c.fillRect(4, -14, 12, 14);

    // 脚(ズボン)
    c.fillStyle = "#2c2c34";
    c.fillRect(-16, -56, 32, 44);

    // 胴体(シャツ)
    c.fillStyle = hitFlash ? "#fff" : p.shirt;
    c.fillRect(-20, -96, 40, 44);

    // エプロン
    c.fillStyle = p.apron;
    c.fillRect(-18, -78, 36, 30);
    c.fillStyle = p.trim;
    c.fillRect(-18, -78, 36, 5);
    c.fillRect(-3, -78, 6, 30);

    // 腕
    c.fillStyle = hitFlash ? "#fff" : p.shirt;
    const armY = -88;
    if (f.state === State.GUARD || f.state === State.GUARD_STUN) {
      // ガード: 両腕を前に
      c.fillRect(8, armY, 26, 8);
      c.fillRect(8, armY + 12, 26, 8);
    } else if (attacking) {
      // 攻撃: 前腕を伸ばす。発生中は前へ、硬直は引く
      const ext = active ? 34 : windup ? 14 : 20;
      c.fillRect(10, armY - 2, ext, 9);
      c.fillRect(10, armY + 13, ext * 0.7, 9);
    } else if (f.state === State.COUNTER) {
      // 知恵袋: 腕を組む/構える
      c.fillRect(6, armY, 22, 8);
      c.fillRect(6, armY + 12, 22, 8);
      c.fillStyle = "#ffe9b0";
      c.font = "bold 14px sans-serif";
      c.textAlign = "center";
      c.fillText("?", 26, armY - 6);
    } else if (f.state === State.HIT_STUN) {
      // 被弾: 後ろにのけぞる
      c.fillRect(-30, armY, 20, 8);
      c.fillRect(-34, armY + 12, 22, 8);
    } else {
      // 通常: 軽く腕を下ろす
      c.fillRect(8, armY + 4, 16, 8);
      c.fillRect(8, armY + 18, 16, 8);
    }

    // 頭
    c.fillStyle = hitFlash ? "#fff" : p.skin;
    c.beginPath(); c.arc(0, -108, 14, 0, Math.PI * 2); c.fill();
    // 白髪リーゼント
    c.fillStyle = p.hair;
    c.beginPath();
    c.arc(0, -114, 13, Math.PI, 0);
    c.fill();
    c.fillRect(-13, -116, 5, 12); // 後ろ髪
    c.fillRect(8, -116, 5, 12);
    // 目(向き固定で描画。scale済みなので正面のみ)
    c.fillStyle = "#222";
    c.fillRect(3, -110, 3, 3);

    c.restore();

    // 知恵袋のエフェクト(反転の影響を受けないようワールド座標で)
    if (f.state === State.COUNTER) {
      c.save();
      c.translate(cx, feetY - 120);
      const t = (f.counterPhase / 45) * Math.PI * 2;
      c.strokeStyle = "rgba(255,220,100,0.8)";
      c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, 30 + Math.sin(t) * 6, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
  }

  drawHUD(c, game) {
    const [p1, p2] = game.fighters;

    // 体力バー
    const bar = (f, x, y, w, h, alignRight) => {
      c.fillStyle = "rgba(0,0,0,0.5)";
      c.fillRect(x - 2, y - 2, w + 4, h + 4);
      const ratio = f.hp / 100;
      c.fillStyle = ratio > 0.5 ? "#6fd66f" : ratio > 0.25 ? "#e8c33f" : "#e05a4e";
      const fw = w * ratio;
      if (alignRight) c.fillRect(x + w - fw, y, fw, h);
      else c.fillRect(x, y, fw, h);
      c.strokeStyle = "#fff";
      c.lineWidth = 2;
      c.strokeRect(x, y, w, h);
    };

    c.font = "bold 16px sans-serif";
    c.textAlign = "left";
    c.fillStyle = "#fff";
    c.fillText("P1 馬場", 30, 34);
    bar(p1, 30, 44, 340, 18, false);
    c.textAlign = "right";
    c.fillText("CPU 馬場", VIEW_W - 30, 34);
    bar(p2, VIEW_W - 370, 44, 340, 18, true);

    // タイマー
    c.textAlign = "center";
    c.font = "bold 34px sans-serif";
    c.fillStyle = "rgba(0,0,0,0.55)";
    c.fillRect(VIEW_W / 2 - 45, 20, 90, 48);
    c.fillStyle = game.timer <= 10 ? "#ff7a6b" : "#fff";
    c.fillText(String(Math.max(0, Math.ceil(game.timer))), VIEW_W / 2, 56);

    // 知恵袋・状態ヒント(プレイヤー側のみ小さく)
    c.font = "13px sans-serif";
    c.textAlign = "left";
    c.fillStyle = "rgba(255,255,255,0.85)";
    const hint = p1.state === State.COUNTER
      ? p1.counterWindowActive ? "受け流し!" : "構え中…"
      : "";
    c.fillText(hint, 30, 80);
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
    c.font = "bold 56px sans-serif";
    c.fillStyle = "rgba(0,0,0,0.45)";
    const w = c.measureText(game.banner.text).width + 60;
    c.fillRect(VIEW_W / 2 - w / 2, 200, w, 80);
    c.fillStyle = game.banner.color || "#fff";
    c.fillText(game.banner.text, VIEW_W / 2, 258);
  }
}
