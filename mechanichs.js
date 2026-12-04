      // --------------------------------------------------------------------------
      // 1. SINTETIZADOR DE AUDIO RETRO SEGURO (NUNCA BLOQUEA EL ARRANQUE EN MÓVIL)
      // --------------------------------------------------------------------------
      class RetroAudio {
        constructor() {
          this.ctx = null;
          this.muted = false;
          this.bgmStarted = false;
          this.step = 0;
          this.mode = "normal";
        }

        unlock() {
          try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            if (!this.ctx) {
              this.ctx = new AudioCtx();
            }
            if (this.ctx.state === "suspended") {
              this.ctx.resume().catch(() => {});
            }
            if (!this.bgmStarted) {
              this.bgmStarted = true;
              setInterval(() => this.tickBGM(), 190);
            }
          } catch (e) {
            // Ignorar errores de audio en navegadores restringidos para no bloquear el juego
          }
        }

        toggleMute() {
          this.muted = !this.muted;
          return this.muted;
        }

        playTone(freq, type, duration, vol = 0.06, slideTo = null) {
          if (this.muted || !this.ctx || this.ctx.state !== "running") return;
          try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            if (slideTo)
              osc.frequency.exponentialRampToValueAtTime(
                Math.max(20, slideTo),
                now + duration,
              );
            gain.gain.setValueAtTime(vol, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now);
            osc.stop(now + duration);
          } catch (e) {}
        }

        playNoise(duration, vol = 0.08) {
          if (this.muted || !this.ctx || this.ctx.state !== "running") return;
          try {
            const now = this.ctx.currentTime;
            const bufSize = Math.floor(this.ctx.sampleRate * duration);
            const buffer = this.ctx.createBuffer(
              1,
              bufSize,
              this.ctx.sampleRate,
            );
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
            const noise = this.ctx.createBufferSource();
            noise.buffer = buffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = "lowpass";
            filter.frequency.setValueAtTime(750, now);
            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(vol, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
            noise.connect(filter);
            filter.connect(gain);
            gain.connect(this.ctx.destination);
            noise.start(now);
          } catch (e) {}
        }

        tickBGM() {
          if (
            this.muted ||
            !this.ctx ||
            this.ctx.state !== "running" ||
            gameState.screen !== "playing" ||
            gameState.paused
          )
            return;
          const bassNormal = [
            65.41, 65.41, 77.78, 65.41, 98.0, 87.31, 77.78, 58.27,
          ];
          const bassFrenzy = [
            82.41, 110.0, 82.41, 123.47, 98.0, 130.81, 110.0, 146.83,
          ];
          const bassBoss = [55.0, 55.0, 58.27, 55.0, 65.41, 58.27, 51.91, 49.0];
          const seq =
            this.mode === "boss"
              ? bassBoss
              : this.mode === "frenzy"
                ? bassFrenzy
                : bassNormal;
          const note = seq[this.step % seq.length];
          this.playTone(note, "sawtooth", 0.16, 0.032);
          if (this.step % 2 === 0)
            this.playTone(note * 2, "square", 0.08, 0.016);
          this.step++;
        }

        sfxMissile() {
          this.playTone(460, "square", 0.11, 0.04, 130);
        }
        sfxExplosion() {
          this.playNoise(0.18, 0.07);
          this.playTone(105, "sawtooth", 0.18, 0.05, 35);
        }
        sfxZombieHit() {
          this.playTone(175, "triangle", 0.06, 0.03, 95);
        }
        sfxXp() {
          this.playTone(720 + Math.random() * 180, "sine", 0.07, 0.035, 1080);
        }
        sfxPickup() {
          this.playTone(523.25, "square", 0.08, 0.045);
          setTimeout(() => this.playTone(783.99, "square", 0.13, 0.045), 75);
        }
        sfxLevelUp() {
          [523.25, 659.25, 783.99, 1046.5].forEach((n, i) =>
            setTimeout(() => this.playTone(n, "square", 0.13, 0.055), i * 80),
          );
        }
        sfxFrenzy() {
          [220, 330, 440, 660, 880].forEach((n, i) =>
            setTimeout(() => this.playTone(n, "sawtooth", 0.16, 0.065), i * 65),
          );
        }
        sfxBossFire() {
          this.playNoise(0.32, 0.1);
          this.playTone(135, "sawtooth", 0.32, 0.07, 45);
        }
        sfxBossSpikes() {
          this.playTone(860, "triangle", 0.2, 0.06, 210);
        }
        sfxPlayerHurt() {
          this.playNoise(0.16, 0.09);
          this.playTone(145, "sawtooth", 0.18, 0.065, 55);
        }
        sfxVictory() {
          [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5].forEach((n, i) =>
            setTimeout(() => this.playTone(n, "triangle", 0.22, 0.07), i * 140),
          );
        }
      }

      const audio = new RetroAudio();

      // --------------------------------------------------------------------------
      // 2. GENERADOR DE SPRITES PIXEL-ART DE ALTA DEFINICIÓN (ED-209 EN 8 DIRECCIONES)
      // --------------------------------------------------------------------------
      const Sprites = {};

      function createPixelCanvas(w, h, drawFn) {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const cx = c.getContext("2d");
        cx.imageSmoothingEnabled = false;
        drawFn(cx);
        return c;
      }

      /**
       * Dibuja el mecha ED-209 con Daniel en la escotilla superior (64x64)
       * Soporta vistas: 'down' (frente), 'up' (espalda), 'side' (perfil lateral),
       * 'diag_down' (diagonal frontal) y 'diag_up' (diagonal trasera) + evoluciones visuales.
       */
      function renderDanielED209(cx, opts) {
        const {
          dir = "down",
          walkPhase = 0,
          breath = 0,
          blink = false,
          frenzy = false,
          upgrades = {},
        } = opts;

        const bodyY = Math.round(breath);
        const hullDark = frenzy ? "#450a0a" : "#334155";
        const hullMid = frenzy ? "#991b1b" : "#64748b";
        const hullMain = frenzy ? "#dc2626" : "#8599ad";
        const hullLight = frenzy ? "#fca5a5" : "#cbd5e1";

        // --- 1. PIERNAS ARTICULADAS INVERSAS TIPO ED-209 ---
        const drawReverseLeg = (lx, ly, stride, isBackLeg) => {
          cx.save();
          cx.translate(lx, ly + stride * 2);

          // Muslo hacia atrás (articulación inversa característica del ED-209)
          cx.fillStyle = hullDark;
          cx.fillRect(-5, -2, 8, 9);
          cx.fillStyle = hullMid;
          cx.fillRect(-4, -1, 6, 7);

          // Pistón hidráulico plateado trasero
          cx.fillStyle = "#e2e8f0";
          cx.fillRect(-7, -5, 3, 12);
          cx.fillStyle = "#475569";
          cx.fillRect(-6, -3, 1, 8);

          // Espinillera robusta inclinada hacia adelante
          cx.fillStyle = hullDark;
          cx.fillRect(-4, 5, 10, 12);
          cx.fillStyle = isBackLeg ? hullMid : hullMain;
          cx.fillRect(-3, 6, 8, 10);

          // Panel técnico rojo/amarillo en la pierna
          cx.fillStyle = "#ef4444";
          cx.fillRect(0, 8, 2, 3);
          cx.fillStyle = "#fbbf24";
          cx.fillRect(0, 12, 2, 2);

          // Propulsores de Botas Turbo si están mejoradas
          if ((upgrades.turbo_boots || 0) > 0) {
            cx.fillStyle = "#0284c7";
            cx.fillRect(-6, 11, 3, 5);
            cx.fillStyle = "#38bdf8";
            cx.fillRect(-7, 13, 2, 3);
          }

          // Pie ancho triangular ED-209 con dedos mecánicos
          cx.fillStyle = "#1e293b";
          cx.fillRect(-6, 16, 15, 4);
          cx.fillStyle = hullMain;
          cx.fillRect(-5, 15, 13, 3);
          cx.fillStyle = "#0f172a";
          cx.fillRect(2, 16, 1, 4);
          cx.restore();
        };

        if (dir === "side" || dir === "diag_down" || dir === "diag_up") {
          drawReverseLeg(27, 39, -walkPhase * 1.5, true);
          drawReverseLeg(34, 41, walkPhase * 1.5, false);
        } else {
          const lStride = walkPhase * 1.6;
          const rStride = -walkPhase * 1.6;
          // Pierna izquierda
          cx.fillStyle = hullDark;
          cx.fillRect(16, 38 + lStride, 9, 17);
          cx.fillStyle = hullMain;
          cx.fillRect(17, 39 + lStride, 7, 14);
          cx.fillStyle = "#cbd5e1";
          cx.fillRect(15, 36 + lStride, 2, 10);
          cx.fillStyle = "#1e293b";
          cx.fillRect(14, 54 + lStride, 12, 5);

          // Pierna derecha
          cx.fillStyle = hullDark;
          cx.fillRect(39, 38 + rStride, 9, 17);
          cx.fillStyle = hullMain;
          cx.fillRect(40, 39 + rStride, 7, 14);
          cx.fillStyle = "#cbd5e1";
          cx.fillRect(47, 36 + rStride, 2, 10);
          cx.fillStyle = "#1e293b";
          cx.fillRect(38, 54 + rStride, 12, 5);

          if ((upgrades.turbo_boots || 0) > 0) {
            cx.fillStyle = "#38bdf8";
            cx.fillRect(14, 48 + lStride, 2, 5);
            cx.fillRect(48, 48 + rStride, 2, 5);
          }
        }

        // --- 2. CINTURA HIDRÁULICA (Fuelle negro articulado) ---
        cx.fillStyle = "#0f172a";
        cx.fillRect(23, 33 + bodyY, 18, 7);
        cx.fillStyle = "#334155";
        cx.fillRect(24, 34 + bodyY, 16, 2);
        cx.fillRect(24, 37 + bodyY, 16, 2);

        // --- 3. TORSO BLINDADO ED-209 ---
        if (dir === "side" || dir === "diag_down" || dir === "diag_up") {
          cx.fillStyle = hullDark;
          cx.fillRect(16, 19 + bodyY, 32, 16);
          cx.fillStyle = hullMain;
          cx.fillRect(17, 20 + bodyY, 30, 13);
          // Cúpula superior negra texturizada del ED-209
          cx.fillStyle = "#111827";
          cx.fillRect(18, 16 + bodyY, 26, 6);
          cx.fillStyle = "#1f2937";
          cx.fillRect(20, 17 + bodyY, 22, 3);

          // Rejilla frontal negra característica del ED-209
          if (dir !== "diag_up") {
            cx.fillStyle = "#090d16";
            cx.fillRect(42, 23 + bodyY, 6, 7);
            cx.fillStyle = "#ef4444";
            cx.fillRect(44, 25 + bodyY, 2, 2);
          }

          // Cañón rotatorio lateral + cargador negro con franja amarilla
          cx.fillStyle = hullMid;
          cx.fillRect(26, 23 + bodyY, 14, 8);
          cx.fillStyle = hullLight;
          cx.fillRect(27, 24 + bodyY, 12, 3);
          cx.fillStyle = "#0f172a";
          cx.fillRect(40, 24 + bodyY, 11, 2);
          cx.fillRect(40, 28 + bodyY, 11, 2);
          cx.fillStyle = "#111827";
          cx.fillRect(28, 31 + bodyY, 10, 5);
          cx.fillStyle = "#fbbf24";
          cx.fillRect(29, 32 + bodyY, 8, 1);

          // Biblia en la parte trasera en vista lateral/diagonal trasera
          if (dir === "diag_up") {
            cx.fillStyle = "#451a03";
            cx.fillRect(15, 22 + bodyY, 6, 7);
            cx.fillStyle = "#ffd700";
            cx.fillRect(17, 24 + bodyY, 2, 3);
          }
        } else {
          cx.fillStyle = hullDark;
          cx.fillRect(14, 18 + bodyY, 36, 17);
          cx.fillStyle = hullMain;
          cx.fillRect(15, 19 + bodyY, 34, 14);
          cx.fillStyle = "#111827";
          cx.fillRect(18, 15 + bodyY, 28, 6);

          // Pods de cañones laterales
          cx.fillStyle = hullMid;
          cx.fillRect(6, 21 + bodyY, 9, 11);
          cx.fillRect(49, 21 + bodyY, 9, 11);
          cx.fillStyle = "#0f172a";
          cx.fillRect(7, 25 + bodyY, 7, 4);
          cx.fillRect(50, 25 + bodyY, 7, 4);
          cx.fillStyle = "#111827";
          cx.fillRect(7, 32 + bodyY, 7, 4);
          cx.fillRect(50, 32 + bodyY, 7, 4);
          cx.fillStyle = "#fbbf24";
          cx.fillRect(8, 33 + bodyY, 5, 1);
          cx.fillRect(51, 33 + bodyY, 5, 1);

          if (dir === "down") {
            cx.fillStyle = "#090d16";
            cx.fillRect(23, 24 + bodyY, 18, 7);
            cx.fillStyle = "#334155";
            cx.fillRect(24, 26 + bodyY, 16, 1);
            cx.fillRect(24, 28 + bodyY, 16, 1);

            // CRUZ CRISTIANA DORADA EN EL PECHO
            cx.fillStyle = "#ffd700";
            cx.fillRect(31, 21 + bodyY, 2, 11);
            cx.fillRect(28, 24 + bodyY, 8, 2);

            // BIBLIA SAGRADA SUJETA EN EL COSTADO
            cx.fillStyle = "#451a03";
            cx.fillRect(41, 27 + bodyY, 6, 7);
            cx.fillStyle = "#fbbf24";
            cx.fillRect(43, 29 + bodyY, 2, 3);
          } else {
            // ESPALDA DEL ROBOT (dir === 'up')
            cx.fillStyle = "#1e293b";
            cx.fillRect(20, 21 + bodyY, 24, 10);
            cx.fillStyle = "#38bdf8";
            cx.fillRect(23, 24 + bodyY, 4, 4);
            cx.fillRect(37, 24 + bodyY, 4, 4);
            cx.fillStyle = "#451a03";
            cx.fillRect(29, 23 + bodyY, 6, 7);
            cx.fillStyle = "#ffd700";
            cx.fillRect(31, 25 + bodyY, 2, 3);
          }
        }

        // --- 4. EVOLUCIONES VISUALES EN EL ROBOT ---
        const missileLvl = upgrades.double_missiles || 0;
        if (missileLvl > 0) {
          cx.fillStyle = "#1e293b";
          cx.fillRect(12, 12 + bodyY, 7, 7);
          cx.fillRect(45, 12 + bodyY, 7, 7);
          cx.fillStyle = "#ef4444";
          cx.fillRect(14, 13 + bodyY, 3, 2);
          cx.fillRect(47, 13 + bodyY, 3, 2);
          if (missileLvl >= 3) {
            cx.fillStyle = "#fbbf24";
            cx.fillRect(10, 10 + bodyY, 5, 5);
            cx.fillRect(49, 10 + bodyY, 5, 5);
          }
        }

        if ((upgrades.armor_bible || 0) > 0) {
          cx.fillStyle = "#fbbf24";
          cx.fillRect(15, 18 + bodyY, 5, 2);
          cx.fillRect(44, 18 + bodyY, 5, 2);
        }

        // --- 5. CABEZA DE DANIEL EN LA ESCOTILLA SUPERIOR (8 DIRECCIONES) ---
        const hx = 32;
        const hy = 5 + bodyY;

        if (dir === "up" || dir === "diag_up") {
          // VISTA DE ESPALDA DE DANIEL: Cabello negro liso corte hongo + nuca
          cx.fillStyle = "#a86840";
          cx.fillRect(hx - 4, hy + 9, 8, 3);
          cx.fillStyle = "#111116";
          cx.fillRect(hx - 7, hy, 14, 10);
          cx.fillRect(hx - 8, hy + 2, 16, 6);
          cx.fillStyle = "#1f2937";
          cx.fillRect(hx - 5, hy + 1, 10, 2);
        } else if (dir === "side" || dir === "diag_down") {
          // VISTA DE PERFIL DE DANIEL
          cx.fillStyle = "#c6865c";
          cx.fillRect(hx - 5, hy + 2, 11, 10);
          cx.fillRect(hx + 6, hy + 6, 2, 2);
          cx.fillStyle = "#111116";
          cx.fillRect(hx - 7, hy - 1, 13, 5);
          cx.fillRect(hx - 7, hy + 3, 5, 6);
          if (!blink) {
            cx.fillStyle = "#ffffff";
            cx.fillRect(hx + 1, hy + 4, 4, 4);
            cx.fillStyle = "#1e100a";
            cx.fillRect(hx + 3, hy + 5, 2, 2);
          } else {
            cx.fillStyle = "#1e100a";
            cx.fillRect(hx + 1, hy + 6, 4, 1);
          }
          cx.fillStyle = "#ffd700";
          cx.fillRect(hx + 4, hy + 13, 2, 6);
          cx.fillRect(hx + 2, hy + 15, 6, 2);
        } else {
          // VISTA FRONTAL DE DANIEL ('down')
          cx.fillStyle = "#a86840";
          cx.fillRect(hx - 7, hy + 2, 14, 10);
          cx.fillStyle = "#c6865c";
          cx.fillRect(hx - 6, hy + 2, 12, 10);
          cx.fillStyle = "#a86840";
          cx.fillRect(hx - 8, hy + 5, 1, 3);
          cx.fillRect(hx + 7, hy + 5, 1, 3);
          cx.fillStyle = "#111116";
          cx.fillRect(hx - 7, hy - 1, 14, 4);
          cx.fillRect(hx - 8, hy + 1, 16, 3);
          cx.fillStyle = "#1a120e";
          cx.fillRect(hx - 5, hy + 3, 3, 1);
          cx.fillRect(hx + 2, hy + 3, 3, 1);
          if (!blink) {
            cx.fillStyle = "#ffffff";
            cx.fillRect(hx - 5, hy + 4, 4, 4);
            cx.fillRect(hx + 1, hy + 4, 4, 4);
            cx.fillStyle = "#1e100a";
            cx.fillRect(hx - 4, hy + 5, 2, 2);
            cx.fillRect(hx + 2, hy + 5, 2, 2);
          } else {
            cx.fillStyle = "#1e100a";
            cx.fillRect(hx - 5, hy + 6, 4, 1);
            cx.fillRect(hx + 1, hy + 6, 4, 1);
          }
          cx.fillStyle = "#7c3f2c";
          cx.fillRect(hx - 2, hy + 10, 4, 1);
        }
      }

      function buildAllSprites() {
        const buildZombie = (variant) => {
          return createPixelCanvas(32, 36, (cx) => {
            const isEvo = variant === "evolved";
            const isTank = variant === "tank";
            const isRunner = variant === "runner";

            cx.fillStyle = isEvo ? "#311042" : isTank ? "#1f2937" : "#1e3a5f";
            cx.fillRect(10, 24, 5, 10);
            cx.fillRect(17, 24, 5, 10);

            cx.fillStyle = isEvo
              ? "#4c1d95"
              : isTank
                ? "#374151"
                : isRunner
                  ? "#991b1b"
                  : "#5c4033";
            cx.fillRect(isTank ? 5 : 8, 12, isTank ? 22 : 16, 13);

            cx.fillStyle = "#e5e7eb";
            cx.fillRect(14, 12, 4, 8);
            cx.fillStyle = "#dc2626";
            cx.fillRect(15, 13, 2, 8);

            cx.fillStyle = isEvo ? "#6d28d9" : isTank ? "#4b5563" : "#5c4033";
            cx.fillRect(3, 13, 5, 5);
            cx.fillRect(24, 13, 5, 5);
            cx.fillStyle = isEvo ? "#a855f7" : "#6b8e6e";
            cx.fillRect(2, 14, 3, 4);
            cx.fillRect(27, 14, 3, 4);

            cx.fillStyle = isEvo ? "#9333ea" : "#749c75";
            cx.fillRect(9, 3, 14, 10);
            cx.fillStyle = isEvo ? "#fef08a" : "#ffffff";
            cx.fillRect(11, 5, 3, 3);
            cx.fillRect(18, 5, 3, 3);
            cx.fillStyle = isEvo ? "#ef4444" : "#111111";
            cx.fillRect(12, 6, 1, 1);
            cx.fillRect(19, 6, 1, 1);
            cx.fillStyle = "#291518";
            cx.fillRect(12, 10, 8, 2);

            if (variant === "cone") {
              cx.fillStyle = "#f97316";
              cx.fillRect(10, 1, 12, 3);
              cx.fillRect(12, -1, 8, 2);
            } else if (variant === "bucket") {
              cx.fillStyle = "#94a3b8";
              cx.fillRect(9, 0, 14, 5);
              cx.fillStyle = "#cbd5e1";
              cx.fillRect(10, 1, 12, 2);
            } else if (isTank) {
              cx.fillStyle = "#111827";
              cx.fillRect(8, 1, 16, 5);
              cx.fillStyle = "#ef4444";
              cx.fillRect(10, 5, 12, 2);
            } else if (isRunner) {
              cx.fillStyle = "#ef4444";
              cx.fillRect(9, 3, 14, 2);
            } else if (isEvo) {
              cx.fillStyle = "#f43f5e";
              cx.fillRect(8, 1, 2, 3);
              cx.fillRect(22, 1, 2, 3);
            }
          });
        };

        Sprites.zombieNormal = buildZombie("normal");
        Sprites.zombieCone = buildZombie("cone");
        Sprites.zombieBucket = buildZombie("bucket");
        Sprites.zombieRunner = buildZombie("runner");
        Sprites.zombieTank = buildZombie("tank");
        Sprites.zombieEvolved = buildZombie("evolved");

        Sprites.boss = createPixelCanvas(80, 80, (cx) => {
          const armOffsets = [20, 35, 50];
          armOffsets.forEach((ay, idx) => {
            const reach = idx === 1 ? 18 : 14;
            cx.fillStyle = "#4c1d95";
            cx.fillRect(18 - reach, ay, reach, 7);
            cx.fillStyle = "#ef4444";
            cx.fillRect(14 - reach, ay - 2, 5, 11);

            cx.fillStyle = "#4c1d95";
            cx.fillRect(62, ay, reach, 7);
            cx.fillStyle = "#ef4444";
            cx.fillRect(62 + reach - 1, ay - 2, 5, 11);
          });

          cx.fillStyle = "#1e1b4b";
          cx.fillRect(18, 18, 44, 46);
          cx.fillStyle = "#3b0764";
          cx.fillRect(21, 20, 38, 42);

          cx.fillStyle = "#dc2626";
          cx.fillRect(30, 32, 20, 18);
          cx.fillStyle = "#f97316";
          cx.fillRect(33, 35, 14, 12);
          cx.fillStyle = "#fef08a";
          cx.fillRect(37, 38, 6, 6);

          cx.fillStyle = "#1e1b4b";
          cx.fillRect(20, 64, 14, 14);
          cx.fillRect(46, 64, 14, 14);

          cx.fillStyle = "#581c87";
          cx.fillRect(25, 5, 30, 17);
          cx.fillStyle = "#fbbf24";
          cx.fillRect(20, 1, 5, 9);
          cx.fillRect(55, 1, 5, 9);
          cx.fillStyle = "#fef08a";
          cx.fillRect(29, 9, 5, 4);
          cx.fillRect(46, 9, 5, 4);
          cx.fillRect(38, 6, 4, 3);
          cx.fillStyle = "#7f1d1d";
          cx.fillRect(30, 15, 20, 6);
          cx.fillStyle = "#f97316";
          cx.fillRect(32, 16, 16, 4);
        });
      }

      buildAllSprites();

      // --------------------------------------------------------------------------
      // 3. ESTADO GLOBAL DEL JUEGO Y JUGADOR
      // --------------------------------------------------------------------------
      const canvas = document.getElementById("gameCanvas");
      const ctx = canvas.getContext("2d");
      const WORLD_SIZE = 2400;

      const gameState = {
        screen: "start",
        paused: false,
        autoFire: false, // desactivado por defecto para facilidad total en celular
        time: 0,
        kills: 0,
        level: 1,
        maxLevel: 16,
        xp: 0,
        xpNext: 200,
        lightningCharge: 0,
        lightningDuration: 0,
        lightningStrikeTimer: 0,
        fireBeamCharge: 0,
        manualAimTimer: 0,
        frenzy: false,
        phase: "explore",
        gauntletWave: 0,
        gauntletRemaining: 0,
        gauntletToSpawn: 0,
        shakeTime: 0,
        shakeIntensity: 0,
      };

      const player = {
        x: WORLD_SIZE / 2,
        y: WORLD_SIZE / 2,
        radius: 22,
        speed: 205,
        hp: 120,
        maxHp: 120,
        aimAngle: 0,
        facingDir: "down",
        flipX: false,
        fireCooldown: 0,
        fireRate: 0.3,
        missileCount: 1,
        missileDamage: 32,
        blastRadius: 38,
        shieldMax: 0,
        shieldHp: 0,
        shieldRegenTimer: 0,
        shieldAngle: 0,
        fireRingLevel: 0,
        fireRingAngle: 0,
        fireRingTick: 0,
        droneLevel: 0,
        droneAngle: 0,
        droneCooldown: 0,
        holyWaveTimer: 0,
        invulnTimer: 0,
        walkAnim: 0,
        breathTimer: 0,
        blinkTimer: 2.5,
        isBlinking: false,
        thrusterTimer: 0,
        upgrades: {},
      };

      let bullets = [];
      let enemyProjectiles = [];
      let zombies = [];
      let xpGems = [];
      let crates = [];
      let particles = [];
      let floatingTexts = [];
      let lightningBolts = [];
      let fireBeamEffects = [];
      let pillars = [];
      let boss = null;
      const LIGHTNING_CHARGE_MAX = 100;
      const LIGHTNING_RADIUS = 380;
      const LIGHTNING_DURATION = 3;
      const FIRE_BEAM_CHARGE_MAX = 100;
      const FIRE_BEAM_CHARGE_PER_ZOMBIE = 10;
      const FIRE_BEAM_RANGE = 1100;
      const FIRE_BEAM_WIDTH = 64;
      const FIRE_BEAM_DAMAGE = 420;

      // Vista previa animada en pantalla de inicio
      (function drawStartPreview() {
        const pCanvas = document.getElementById("preview-canvas");
        if (!pCanvas) return;
        const pcx = pCanvas.getContext("2d");
        pcx.imageSmoothingEnabled = false;
        let t = 0;
        const animPreview = () => {
          if (gameState.screen !== "start") return;
          t += 0.06;
          pcx.clearRect(0, 0, 128, 128);
          pcx.fillStyle = "#07122b";
          pcx.fillRect(0, 0, 128, 128);
          pcx.strokeStyle = "#1e4b8f";
          pcx.lineWidth = 2;
          pcx.strokeRect(8, 8, 112, 112);

          pcx.fillStyle = "rgba(0,0,0,0.5)";
          pcx.beginPath();
          pcx.ellipse(64, 112, 32, 9, 0, 0, Math.PI * 2);
          pcx.fill();

          const tempC = createPixelCanvas(64, 64, (c) => {
            renderDanielED209(c, {
              dir: "diag_down",
              walkPhase: Math.sin(t * 1.5) * 0.4,
              breath: Math.sin(t * 3) * 1.1,
              blink: Math.sin(t * 0.7) > 0.96,
              upgrades: { double_missiles: 2, armor_bible: 1 },
            });
          });
          pcx.drawImage(tempC, 12, 10, 104, 104);
          requestAnimationFrame(animPreview);
        };
        animPreview();
      })();

      function generateWorldObstacles() {
        pillars = [];
        for (let i = 0; i < 26; i++) {
          const px = 220 + Math.random() * (WORLD_SIZE - 440);
          const py = 220 + Math.random() * (WORLD_SIZE - 440);
          if (Math.hypot(px - WORLD_SIZE / 2, py - WORLD_SIZE / 2) < 240)
            continue;
          pillars.push({ x: px, y: py, w: 64, h: 64 });
        }
      }

      // --------------------------------------------------------------------------
      // 4. CONTROLES TÁCTILES DUAL-JOYSTICK + TECLADO/RATÓN
      // --------------------------------------------------------------------------
      const moveStick = {
        active: false,
        id: null,
        startX: 0,
        startY: 0,
        curX: 0,
        curY: 0,
        dx: 0,
        dy: 0,
      };
      const aimStick = {
        active: false,
        id: null,
        startX: 0,
        startY: 0,
        curX: 0,
        curY: 0,
        dx: 0,
        dy: 0,
        firing: false,
      };
      const keys = {};
      const mouse = { x: 0, y: 0, down: false };

      function handleTouchStart(e) {
        audio.unlock();
        if (gameState.screen !== "playing" || gameState.paused) return;
        if (e.cancelable) e.preventDefault();

        const halfW = window.innerWidth / 2;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.clientX < halfW && !moveStick.active) {
            moveStick.active = true;
            moveStick.id = t.identifier;
            moveStick.startX = t.clientX;
            moveStick.startY = t.clientY;
            moveStick.curX = t.clientX;
            moveStick.curY = t.clientY;
            moveStick.dx = 0;
            moveStick.dy = 0;
          } else if (t.clientX >= halfW && !aimStick.active) {
            aimStick.active = true;
            aimStick.id = t.identifier;
            aimStick.startX = t.clientX;
            aimStick.startY = t.clientY;
            aimStick.curX = t.clientX;
            aimStick.curY = t.clientY;
            aimStick.firing = true;
          }
        }
      }

      function handleTouchMove(e) {
        if (gameState.screen !== "playing" || gameState.paused) return;
        if (e.cancelable) e.preventDefault();

        const maxR = 46;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (moveStick.active && t.identifier === moveStick.id) {
            moveStick.curX = t.clientX;
            moveStick.curY = t.clientY;
            const vx = t.clientX - moveStick.startX;
            const vy = t.clientY - moveStick.startY;
            const dist = Math.hypot(vx, vy);
            if (dist > 4) {
              const clamped = Math.min(dist, maxR) / maxR;
              moveStick.dx = (vx / dist) * clamped;
              moveStick.dy = (vy / dist) * clamped;
            } else {
              moveStick.dx = 0;
              moveStick.dy = 0;
            }
          } else if (aimStick.active && t.identifier === aimStick.id) {
            aimStick.curX = t.clientX;
            aimStick.curY = t.clientY;
            const vx = t.clientX - aimStick.startX;
            const vy = t.clientY - aimStick.startY;
            const dist = Math.hypot(vx, vy);
            if (dist > 6) {
              aimStick.dx = vx / dist;
              aimStick.dy = vy / dist;
              player.aimAngle = Math.atan2(vy, vx);
              gameState.manualAimTimer = 2;
            }
            aimStick.firing = true;
          }
        }
      }

      function handleTouchEnd(e) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (moveStick.active && t.identifier === moveStick.id) {
            moveStick.active = false;
            moveStick.id = null;
            moveStick.dx = 0;
            moveStick.dy = 0;
          }
          if (aimStick.active && t.identifier === aimStick.id) {
            aimStick.active = false;
            aimStick.id = null;
            aimStick.dx = 0;
            aimStick.dy = 0;
            aimStick.firing = false;
          }
        }
      }

      canvas.addEventListener("touchstart", handleTouchStart, {
        passive: false,
      });
      canvas.addEventListener("touchmove", handleTouchMove, { passive: false });
      canvas.addEventListener("touchend", handleTouchEnd);
      canvas.addEventListener("touchcancel", handleTouchEnd);

      window.addEventListener("keydown", (e) => {
        keys[e.code] = true;
      });
      window.addEventListener("keyup", (e) => {
        keys[e.code] = false;
      });
      canvas.addEventListener("mousemove", (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        if (gameState.screen === "playing" && !gameState.paused) {
          player.aimAngle = Math.atan2(
            mouse.y - canvas.height / 2,
            mouse.x - canvas.width / 2,
          );
          gameState.manualAimTimer = 2;
        }
      });
      canvas.addEventListener("mousedown", (e) => {
        audio.unlock();
        if (e.button === 0) mouse.down = true;
      });
      window.addEventListener("mouseup", () => {
        mouse.down = false;
      });

      // --------------------------------------------------------------------------
      // 5. SISTEMA DE MEJORAS EVOLUCIONABLES (HASTA NIVEL 5) Y ANUNCIO DE EDAD
      // --------------------------------------------------------------------------
      const UPGRADE_CATALOG = [
        {
          id: "fire_ring",
          icon: "🔥",
          title: "Aro de Fuego ED-209",
          maxLvl: 5,
          desc: "Genera un anillo giratorio de llamas alrededor del ED-209 que incinera zombies.",
          apply: () => {
            player.fireRingLevel = (player.fireRingLevel || 0) + 1;
            player.upgrades.fire_ring = player.fireRingLevel;
          },
        },
        {
          id: "double_missiles",
          icon: "🚀",
          title: "Batería de Misiles ED-209",
          maxLvl: 5,
          desc: "Añade lanzadores en los hombros y +1 misil simultáneo de alto calibre.",
          apply: () => {
            player.missileCount = Math.min(7, player.missileCount + 1);
            player.upgrades.double_missiles =
              (player.upgrades.double_missiles || 0) + 1;
          },
        },
        {
          id: "plasma_shield",
          icon: "🛡️",
          title: "Cúpula de Escudo Plasma",
          maxLvl: 5,
          desc: "Escudo energético visible que absorbe impactos, quema enemigos y se regenera.",
          apply: () => {
            player.shieldMax += 45;
            player.shieldHp = player.shieldMax;
            player.upgrades.plasma_shield =
              (player.upgrades.plasma_shield || 0) + 1;
            document
              .getElementById("shield-container")
              .classList.remove("hidden");
          },
        },
        {
          id: "turbo_boots",
          icon: "🥾",
          title: "Propulsores Hidráulicos",
          maxLvl: 5,
          desc: "Instala turbinas azul neón en las piernas inversas (+16% velocidad y cadencia).",
          apply: () => {
            player.speed = Math.min(390, player.speed * 1.16);
            player.fireRate = Math.max(0.1, player.fireRate * 0.9);
            player.upgrades.turbo_boots =
              (player.upgrades.turbo_boots || 0) + 1;
          },
        },
        {
          id: "orbital_drones",
          icon: "🛸",
          title: "Drones Tácticos Orbitales",
          maxLvl: 5,
          desc: "Despliega drones láser alrededor del mecha que disparan automáticamente.",
          apply: () => {
            player.droneLevel = (player.droneLevel || 0) + 1;
            player.upgrades.orbital_drones = player.droneLevel;
          },
        },
        {
          id: "armor_bible",
          icon: "✝️",
          title: "Blindaje Dorado y Cruz",
          maxLvl: 5,
          desc: "Refuerza la armadura (+30% HP), repara vida y emite ondas de choque sagradas.",
          apply: () => {
            player.maxHp = Math.round(player.maxHp * 1.3);
            player.hp = player.maxHp;
            player.upgrades.armor_bible =
              (player.upgrades.armor_bible || 0) + 1;
          },
        },
        {
          id: "warhead",
          icon: "💥",
          title: "Ojiva Termobárica",
          maxLvl: 5,
          desc: "Aumenta +32% el daño explosivo y amplía el radio de detonación.",
          apply: () => {
            player.missileDamage = Math.round(player.missileDamage * 1.32);
            player.blastRadius += 10;
            player.upgrades.warhead = (player.upgrades.warhead || 0) + 1;
          },
        },
      ];

      function showAnnouncement(
        mainText,
        subText = "",
        color = "#fbbf24",
        duration = 2500,
      ) {
        const box = document.getElementById("center-announcement");
        const m = document.getElementById("announce-main");
        const s = document.getElementById("announce-sub");
        m.style.color = color;
        m.textContent = mainText;
        s.textContent = subText;
        box.classList.add("show");
        clearTimeout(box._timer);
        box._timer = setTimeout(() => box.classList.remove("show"), duration);
      }

      function addFloatingText(x, y, text, color = "#ffffff", size = 13) {
        floatingTexts.push({ x, y, text, color, size, life: 1.0 });
      }

      function spawnParticles(x, y, color, count = 10, speed = 130) {
        for (let i = 0; i < count; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = (0.3 + Math.random() * 0.7) * speed;
          particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            color,
            size: 2 + Math.random() * 3,
            life: 0.35 + Math.random() * 0.35,
            maxLife: 0.7,
          });
        }
      }

      function spawnRandomCrate() {
        if (crates.length >= 7) return;
        const types = ["weapon", "armor", "heal", "xp_core"];
        const type = types[Math.floor(Math.random() * types.length)];
        const angle = Math.random() * Math.PI * 2;
        const dist = 220 + Math.random() * 460;
        const cx = Math.max(
          100,
          Math.min(WORLD_SIZE - 100, player.x + Math.cos(angle) * dist),
        );
        const cy = Math.max(
          100,
          Math.min(WORLD_SIZE - 100, player.y + Math.sin(angle) * dist),
        );
        crates.push({ x: cx, y: cy, type, pulse: 0 });
      }

      function openLevelUpModal() {
        gameState.paused = true;
        gameState.screen = "levelup";
        audio.sfxLevelUp();

        let available = UPGRADE_CATALOG.filter(
          (u) => (player.upgrades[u.id] || 0) < u.maxLvl,
        );
        if (available.length === 0) available = [...UPGRADE_CATALOG];

        if (gameState.level === 2 && !player.upgrades.fire_ring) {
          const fireUpg = available.find((u) => u.id === "fire_ring");
          const others = available
            .filter((u) => u.id !== "fire_ring")
            .sort(() => Math.random() - 0.5);
          available = [fireUpg, ...others];
        } else {
          available.sort(() => Math.random() - 0.5);
        }

        const choices = available.slice(0, 3);
        const container = document.getElementById("upgrade-options");
        container.innerHTML = "";

        document.getElementById("levelup-title").textContent =
          `🎂 EDAD: ${gameState.level} ${gameState.level === 1 ? "AÑO" : "AÑOS"} 🎂`;
        document.getElementById("levelup-subtitle").textContent =
          "Selecciona una evolución para tu armadura ED-209:";

        choices.forEach((upg) => {
          const curLvl = player.upgrades[upg.id] || 0;
          const nextLvl = curLvl + 1;
          const btn = document.createElement("div");
          btn.className = "upgrade-item";

          const selectUpgrade = (e) => {
            if (e && e.cancelable) e.preventDefault();
            upg.apply();
            spawnParticles(player.x, player.y, "#ffd700", 26, 180);
            document.getElementById("levelup-screen").classList.add("hidden");
            gameState.paused = false;
            gameState.screen = "playing";
            updateHUD();
            showAnnouncement(
              `🎂 EDAD: ${gameState.level} ${gameState.level === 1 ? "AÑO" : "AÑOS"} 🎂`,
              `${upg.title} evolucionado a Nivel ${nextLvl}`,
              "#fbbf24",
              2200,
            );
          };

          btn.addEventListener("click", selectUpgrade);
          btn.innerHTML = `
          <div class="upgrade-icon">${upg.icon}</div>
          <div style="flex:1;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <span style="font-size:15px; font-weight:700; color:#fbbf24;">${upg.title}</span>
              <span class="pixel-font" style="font-size:8px; color:#38bdf8; background:#061026; padding:3px 6px; border-radius:6px;">NVL ${nextLvl}/${upg.maxLvl}</span>
            </div>
            <div style="font-size:12px; color:#cbd5e1; margin-top:3px;">${upg.desc}</div>
          </div>
        `;
          container.appendChild(btn);
        });

        document.getElementById("levelup-screen").classList.remove("hidden");
      }

      function triggerLevel16Frenzy() {
        gameState.level = 16;
        gameState.frenzy = true;
        gameState.phase = "gauntlet";
        gameState.gauntletWave = 1;
        gameState.gauntletToSpawn = 50;
        gameState.gauntletRemaining = 50;

        player.hp = player.maxHp;
        player.missileCount = Math.max(5, player.missileCount + 2);
        player.fireRate = Math.min(0.1, player.fireRate * 0.65);
        player.missileDamage = Math.round(player.missileDamage * 1.45);
        player.speed *= 1.15;
        player.fireRingLevel = Math.max(3, player.fireRingLevel + 1);
        player.upgrades.fire_ring = player.fireRingLevel;

        if (player.shieldMax === 0) {
          player.shieldMax = 70;
          document
            .getElementById("shield-container")
            .classList.remove("hidden");
        }
        player.shieldHp = player.shieldMax;

        audio.mode = "frenzy";
        audio.sfxFrenzy();
        triggerShake(0.7, 11);
        spawnParticles(player.x, player.y, "#ef4444", 40, 230);
        spawnParticles(player.x, player.y, "#fbbf24", 35, 200);

        showAnnouncement(
          "🎂 EDAD: 16 AÑOS • ¡FRENESÍ! 🔥",
          "Cada zombie morado carga tu rayo de fuego. ¡Sobrevive a 4 oleadas!",
          "#ef4444",
          3400,
        );
        updateHUD();
      }

      function gainXp(amount) {
        if (gameState.level >= 16) return;
        gameState.xp += amount;
        if (gameState.xp >= gameState.xpNext) {
          gameState.xp -= gameState.xpNext;
          gameState.level++;
          const levelProgress = gameState.level - 1;
          gameState.xpNext = Math.round(
            200 + levelProgress * 30 + levelProgress ** 2 * 3,
          );

          if (gameState.level >= 16) {
            triggerLevel16Frenzy();
          } else {
            openLevelUpModal();
          }
        }
        updateHUD();
      }

      // --------------------------------------------------------------------------
      // 6. GENERACIÓN DE ZOMBIES DENSOS Y BOSS FINAL DE 6 BRAZOS
      // --------------------------------------------------------------------------
      function spawnZombie(forceEvolved = false, bossMinion = false) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.max(canvas.width, canvas.height) * 0.58 + 70;
        const zx = Math.max(
          60,
          Math.min(WORLD_SIZE - 60, player.x + Math.cos(angle) * dist),
        );
        const zy = Math.max(
          60,
          Math.min(WORLD_SIZE - 60, player.y + Math.sin(angle) * dist),
        );

        if (forceEvolved) {
          const isMegaMutant = Math.random() < 0.25;
          zombies.push({
            x: zx,
            y: zy,
            radius: isMegaMutant ? 28 : 21,
            scale: isMegaMutant ? 1.85 : 1.42,
            hp: isMegaMutant ? 340 : 145,
            maxHp: isMegaMutant ? 340 : 145,
            speed: isMegaMutant ? 105 : 132 + Math.random() * 25,
            damage: isMegaMutant ? 20 : 14,
            attackCooldown: 0,
            attackInterval: 0.62,
            variant: "evolved",
            xpValue: 0,
            bossMinion,
            fuseTimer: bossMinion ? 0.8 : 0,
            hitFlash: 0,
          });
        } else {
          const roll = Math.random();
          let variant = "normal";
          let hp = 40 + gameState.level * 9;
          let speed = 72 + gameState.level * 2.5 + Math.random() * 16;
          let radius = 16;
          let scale = 1.15;
          let damage = 8 + Math.floor(gameState.level * 0.6);
          let xpValue = 12;

          if (gameState.level >= 2 && roll > 0.52 && roll <= 0.72) {
            variant = "cone";
            hp *= 1.85;
            xpValue = 18;
          } else if (gameState.level >= 4 && roll > 0.72 && roll <= 0.86) {
            variant = "runner";
            hp *= 1.15;
            speed *= 1.42;
            xpValue = 20;
          } else if (gameState.level >= 5 && roll > 0.86 && roll <= 0.94) {
            variant = "bucket";
            hp *= 2.8;
            speed *= 0.92;
            xpValue = 28;
          } else if (gameState.level >= 6 && roll > 0.94) {
            variant = "tank";
            hp *= 5.2;
            speed *= 0.74;
            radius = 24;
            scale = 1.62;
            damage = Math.round(damage * 1.5);
            xpValue = 48;
          }

          zombies.push({
            x: zx,
            y: zy,
            radius,
            scale,
            hp,
            maxHp: hp,
            speed,
            damage,
            attackCooldown: 0,
            attackInterval: 0.9,
            variant,
            xpValue,
            hitFlash: 0,
          });
        }
      }

      function spawnFinalBoss() {
        gameState.phase = "boss";
        audio.mode = "boss";
        audio.sfxBossFire();
        triggerShake(0.9, 13);

        const angle = player.aimAngle;
        const bx = Math.max(
          240,
          Math.min(WORLD_SIZE - 240, player.x + Math.cos(angle) * 350),
        );
        const by = Math.max(
          240,
          Math.min(WORLD_SIZE - 240, player.y + Math.sin(angle) * 350),
        );

        const playerDpsEstimate =
          (player.missileDamage * player.missileCount) / player.fireRate;
        const scaledBossHp = Math.max(
          38000,
          Math.round(playerDpsEstimate * 28),
        );

        boss = {
          x: bx,
          y: by,
          radius: 52,
          hp: scaledBossHp,
          maxHp: scaledBossHp,
          speed: 86,
          fireTimer: 3.0, // Fuego por la boca cada 3s -> 15% de vida
          spikeTimer: 7.0, // Espinas radiales cada 7s -> 6% de vida
          minionTimer: 9.0,
          telegraphFire: 0,
          hitFlash: 0,
        };

        document.getElementById("boss-hud").style.display = "block";
        showAnnouncement(
          "👹 ¡JEFE FINAL: ABOMINACIÓN DE 6 BRAZOS! 👹",
          "Esquiva su aliento, las espinas y los 3 esbirros explosivos",
          "#f87171",
          3400,
        );
        updateHUD();
      }

      // --------------------------------------------------------------------------
      // 7. DISPAROS, DAÑO PORCENTUAL Y COLISIONES
      // --------------------------------------------------------------------------
      function firePlayerMissiles() {
        audio.sfxMissile();
        const count = player.missileCount;
        const spread = 0.14;
        const startAngle = player.aimAngle - ((count - 1) * spread) / 2;

        for (let i = 0; i < count; i++) {
          const ang = startAngle + i * spread;
          const speed = gameState.frenzy ? 640 : 520;
          bullets.push({
            x: player.x + Math.cos(ang) * 24,
            y: player.y + Math.sin(ang) * 24,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed,
            damage: player.missileDamage,
            blastRadius: player.blastRadius,
            frenzy: gameState.frenzy,
            life: 1.4,
          });
        }
      }

      function damagePlayer(amount, isPercentLabel = null) {
        if (player.invulnTimer > 0 || gameState.screen !== "playing") return;

        let remaining = amount;
        if (player.shieldHp > 0) {
          const absorbed = Math.min(player.shieldHp, remaining);
          player.shieldHp -= absorbed;
          remaining -= absorbed;
          player.shieldRegenTimer = 4.0;
          spawnParticles(player.x, player.y, "#38bdf8", 8, 110);
        }

        if (remaining > 0) {
          player.hp = Math.max(0, player.hp - remaining);
          player.invulnTimer = 0.35;
          audio.sfxPlayerHurt();
          triggerShake(0.22, 6);
          const label = isPercentLabel || `-${Math.round(remaining)}`;
          addFloatingText(player.x, player.y - 24, label, "#f87171", 15);
        } else {
          addFloatingText(player.x, player.y - 24, "ESCUDO", "#38bdf8", 12);
        }

        updateHUD();

        if (player.hp <= 0) {
          gameState.paused = true;
          gameState.screen = "continue";
          document.getElementById("continue-screen").classList.remove("hidden");
        }
      }

      function triggerShake(duration, intensity) {
        gameState.shakeTime = duration;
        gameState.shakeIntensity = intensity;
      }

      function createLightningBolt(x, y) {
        const startX = x + (Math.random() - 0.5) * 90;
        const startY = y - 190;
        const points = [{ x: startX, y: startY }];

        for (let i = 1; i < 6; i++) {
          const progress = i / 6;
          points.push({
            x: startX + (x - startX) * progress + (Math.random() - 0.5) * 42,
            y: startY + (y - startY) * progress,
          });
        }
        points.push({ x, y });
        lightningBolts.push({ points, life: 0.24, maxLife: 0.24 });
      }

      function activateLightning() {
        if (
          gameState.screen !== "playing" ||
          gameState.paused ||
          gameState.lightningCharge < LIGHTNING_CHARGE_MAX ||
          gameState.lightningDuration > 0
        ) {
          return;
        }

        gameState.lightningCharge = 0;
        gameState.lightningDuration = LIGHTNING_DURATION;
        gameState.lightningStrikeTimer = 0;
        audio.sfxExplosion();
        triggerShake(0.35, 6);
        addFloatingText(
          player.x,
          player.y - 36,
          "TORMENTA ELÉCTRICA",
          "#38bdf8",
          15,
        );
        updateHUD();
      }

      function activateFireBeam() {
        if (
          gameState.screen !== "playing" ||
          gameState.paused ||
          (gameState.phase !== "gauntlet" && gameState.phase !== "boss") ||
          gameState.fireBeamCharge < FIRE_BEAM_CHARGE_MAX
        ) {
          return;
        }

        gameState.fireBeamCharge = 0;
        const angle = player.aimAngle;
        const dirX = Math.cos(angle);
        const dirY = Math.sin(angle);
        fireBeamEffects.push({
          x: player.x,
          y: player.y,
          angle,
          range: FIRE_BEAM_RANGE,
          width: FIRE_BEAM_WIDTH,
          life: 0.28,
          maxLife: 0.28,
        });
        audio.sfxExplosion();
        triggerShake(0.18, 5);
        addFloatingText(
          player.x,
          player.y - 42,
          "RAYO DE FUEGO",
          "#f97316",
          15,
        );

        for (let i = zombies.length - 1; i >= 0; i--) {
          const z = zombies[i];
          const dx = z.x - player.x;
          const dy = z.y - player.y;
          const along = dx * dirX + dy * dirY;
          const across = Math.abs(dx * dirY - dy * dirX);
          if (
            along >= 0 &&
            along <= FIRE_BEAM_RANGE &&
            across <= FIRE_BEAM_WIDTH / 2 + z.radius
          ) {
            z.hp -= FIRE_BEAM_DAMAGE;
            z.hitFlash = 0.18;
            spawnParticles(z.x, z.y, "#f97316", 16, 190);
            if (z.hp <= 0) killZombie(i);
          }
        }

        if (boss) {
          const dx = boss.x - player.x;
          const dy = boss.y - player.y;
          const along = dx * dirX + dy * dirY;
          const across = Math.abs(dx * dirY - dy * dirX);
          if (
            along >= 0 &&
            along <= FIRE_BEAM_RANGE &&
            across <= FIRE_BEAM_WIDTH / 2 + boss.radius
          ) {
            boss.hp -= FIRE_BEAM_DAMAGE;
            boss.hitFlash = 0.18;
            spawnParticles(boss.x, boss.y, "#f97316", 24, 220);
            if (boss.hp <= 0) {
              defeatBoss();
              return;
            }
          }
        }
        updateHUD();
      }

      // --------------------------------------------------------------------------
      // 8. BUCLE DE ACTUALIZACIÓN (UPDATE LOOP)
      // --------------------------------------------------------------------------
      let spawnTimer = 0;
      let crateTimer = 4;

      function update(dt) {
        if (gameState.screen !== "playing" || gameState.paused) return;
        gameState.time += dt;

        player.breathTimer += dt * 4.2;
        player.blinkTimer -= dt;
        if (player.blinkTimer <= 0) {
          if (!player.isBlinking) {
            player.isBlinking = true;
            player.blinkTimer = 0.14;
          } else {
            player.isBlinking = false;
            player.blinkTimer = 2.4 + Math.random() * 2.2;
          }
        }

        if (gameState.shakeTime > 0) gameState.shakeTime -= dt;
        if (player.invulnTimer > 0) player.invulnTimer -= dt;
        if (gameState.manualAimTimer > 0) {
          gameState.manualAimTimer = Math.max(0, gameState.manualAimTimer - dt);
        }

        if (player.shieldMax > 0 && player.shieldHp < player.shieldMax) {
          if (player.shieldRegenTimer > 0) {
            player.shieldRegenTimer -= dt;
          } else {
            player.shieldHp = Math.min(
              player.shieldMax,
              player.shieldHp + 14 * dt,
            );
          }
        }
        player.shieldAngle += dt * 3.8;

        // ARO DE FUEGO ALREDEDOR DEL CAMPEÓN
        if (player.fireRingLevel > 0) {
          player.fireRingAngle += dt * (2.6 + player.fireRingLevel * 0.45);
          player.fireRingTick -= dt;
          const ringRadius = 56 + player.fireRingLevel * 12;
          const ringDamage =
            (18 + player.fireRingLevel * 14) * (gameState.frenzy ? 1.5 : 1);

          if (player.fireRingTick <= 0) {
            player.fireRingTick = 0.22;
            for (let j = zombies.length - 1; j >= 0; j--) {
              const z = zombies[j];
              const dist = Math.hypot(z.x - player.x, z.y - player.y);
              if (dist <= ringRadius + z.radius) {
                z.hp -= ringDamage * 0.22;
                z.hitFlash = 0.06;
                if (dist > 0) {
                  z.x += ((z.x - player.x) / dist) * 8;
                  z.y += ((z.y - player.y) / dist) * 8;
                }
                if (z.hp <= 0) killZombie(j);
              }
            }
            if (
              boss &&
              Math.hypot(boss.x - player.x, boss.y - player.y) <=
                ringRadius + boss.radius
            ) {
              boss.hp -= ringDamage * 0.22;
              boss.hitFlash = 0.05;
              updateHUD();
              if (boss.hp <= 0) {
                defeatBoss();
                return;
              }
            }
          }
        }

        // DRONES ORBITALES LÁSER
        if (player.droneLevel > 0) {
          player.droneAngle += dt * 2.4;
          player.droneCooldown -= dt;
          if (player.droneCooldown <= 0) {
            player.droneCooldown = Math.max(
              0.28,
              0.75 - player.droneLevel * 0.08,
            );
            let target = boss;
            let minD = 380;
            if (!target) {
              for (const z of zombies) {
                const d = Math.hypot(z.x - player.x, z.y - player.y);
                if (d < minD) {
                  minD = d;
                  target = z;
                }
              }
            }
            if (target) {
              const dCount = Math.min(3, player.droneLevel);
              for (let d = 0; d < dCount; d++) {
                const a = player.droneAngle + (d * Math.PI * 2) / dCount;
                const dx = player.x + Math.cos(a) * 44;
                const dy = player.y + Math.sin(a) * 44;
                const shotAng = Math.atan2(target.y - dy, target.x - dx);
                bullets.push({
                  x: dx,
                  y: dy,
                  vx: Math.cos(shotAng) * 620,
                  vy: Math.sin(shotAng) * 620,
                  damage: Math.round(
                    player.missileDamage * (0.45 + player.droneLevel * 0.12),
                  ),
                  blastRadius: 18,
                  frenzy: true,
                  life: 0.9,
                });
              }
            }
          }
        }

        // ONDA SAGRADA PERIÓDICA
        if ((player.upgrades.armor_bible || 0) >= 2) {
          player.holyWaveTimer -= dt;
          if (player.holyWaveTimer <= 0) {
            player.holyWaveTimer = Math.max(
              2.5,
              5.5 - player.upgrades.armor_bible * 0.5,
            );
            spawnParticles(player.x, player.y, "#ffd700", 24, 210);
            for (let j = zombies.length - 1; j >= 0; j--) {
              const z = zombies[j];
              const dist = Math.hypot(z.x - player.x, z.y - player.y);
              if (dist < 150) {
                z.hp -= 45 * player.upgrades.armor_bible;
                if (dist > 0) {
                  z.x += ((z.x - player.x) / dist) * 45;
                  z.y += ((z.y - player.y) / dist) * 45;
                }
                if (z.hp <= 0) killZombie(j);
              }
            }
          }
        }

        // Movimiento del jugador
        let mx = moveStick.dx;
        let my = moveStick.dy;
        if (keys["KeyW"] || keys["ArrowUp"]) my -= 1;
        if (keys["KeyS"] || keys["ArrowDown"]) my += 1;
        if (keys["KeyA"] || keys["ArrowLeft"]) mx -= 1;
        if (keys["KeyD"] || keys["ArrowRight"]) mx += 1;

        const mLen = Math.hypot(mx, my);
        if (mLen > 0) {
          if (mLen > 1) {
            mx /= mLen;
            my /= mLen;
          }
          player.x += mx * player.speed * dt;
          player.y += my * player.speed * dt;
          player.walkAnim += dt * (gameState.frenzy ? 15 : 10);

          player.thrusterTimer -= dt;
          if (
            (player.upgrades.turbo_boots || 0) > 0 &&
            player.thrusterTimer <= 0
          ) {
            player.thrusterTimer = 0.05;
            spawnParticles(player.x, player.y + 14, "#38bdf8", 3, 55);
          }
        }

        // Perfil de 8 direcciones según movimiento o apuntado
        const dirX =
          aimStick.firing || mouse.down ? Math.cos(player.aimAngle) : mx;
        const dirY =
          aimStick.firing || mouse.down ? Math.sin(player.aimAngle) : my;
        if (Math.hypot(dirX, dirY) > 0.15) {
          const ang = Math.atan2(dirY, dirX);
          const deg = (ang * 180) / Math.PI;
          player.flipX = dirX < -0.15;

          if (deg >= -112.5 && deg < -67.5) {
            player.facingDir = "up";
          } else if (deg >= 67.5 && deg < 112.5) {
            player.facingDir = "down";
          } else if (
            (deg >= -22.5 && deg < 22.5) ||
            deg >= 157.5 ||
            deg < -157.5
          ) {
            player.facingDir = "side";
          } else if (deg < -22.5 && deg >= -157.5) {
            player.facingDir = "diag_up";
          } else {
            player.facingDir = "diag_down";
          }
        }

        // Límites del mapa y pilares
        player.x = Math.max(45, Math.min(WORLD_SIZE - 45, player.x));
        player.y = Math.max(45, Math.min(WORLD_SIZE - 45, player.y));
        for (const p of pillars) {
          const cx = Math.max(p.x, Math.min(player.x, p.x + p.w));
          const cy = Math.max(p.y, Math.min(player.y, p.y + p.h));
          const dx = player.x - cx;
          const dy = player.y - cy;
          const dist = Math.hypot(dx, dy);
          if (dist < player.radius && dist > 0) {
            const push = player.radius - dist;
            player.x += (dx / dist) * push;
            player.y += (dy / dist) * push;
          }
        }

        // Auto-apuntado al enemigo más cercano
        if (
          gameState.autoFire &&
          !aimStick.active &&
          !mouse.down &&
          gameState.manualAimTimer <= 0
        ) {
          let nearest = null;
          let minDist = 540;
          for (const z of zombies) {
            const d = Math.hypot(z.x - player.x, z.y - player.y);
            if (d < minDist) {
              minDist = d;
              nearest = z;
            }
          }
          if (boss) {
            const d = Math.hypot(boss.x - player.x, boss.y - player.y);
            if (d < minDist + 180) nearest = boss;
          }
          if (nearest) {
            player.aimAngle = Math.atan2(
              nearest.y - player.y,
              nearest.x - player.x,
            );
          }
        }

        // Disparo de misiles
        player.fireCooldown -= dt;
        const wantsToFire =
          aimStick.firing || mouse.down || gameState.autoFire || keys["Space"];
        if (
          wantsToFire &&
          player.fireCooldown <= 0 &&
          (zombies.length > 0 || boss || aimStick.firing || mouse.down)
        ) {
          player.fireCooldown = player.fireRate;
          firePlayerMissiles();
        }

        // Cajas aleatorias
        crateTimer -= dt;
        if (crateTimer <= 0) {
          crateTimer = 6.5;
          spawnRandomCrate();
        }

        for (let i = crates.length - 1; i >= 0; i--) {
          const c = crates[i];
          c.pulse += dt * 4;
          if (Math.hypot(c.x - player.x, c.y - player.y) < player.radius + 20) {
            audio.sfxPickup();
            spawnParticles(c.x, c.y, "#fbbf24", 16, 130);
            if (c.type === "weapon") {
              player.missileDamage += 6;
              addFloatingText(c.x, c.y - 16, "+DAÑO MISILES", "#fbbf24", 13);
            } else if (c.type === "armor") {
              player.maxHp += 15;
              player.hp = Math.min(player.maxHp, player.hp + 25);
              addFloatingText(c.x, c.y - 16, "+ARMADURA", "#38bdf8", 13);
            } else if (c.type === "heal") {
              player.hp = Math.min(
                player.maxHp,
                player.hp + Math.round(player.maxHp * 0.35),
              );
              addFloatingText(c.x, c.y - 16, "+REPARACIÓN", "#34d399", 13);
            } else {
              gainXp(28);
              addFloatingText(c.x, c.y - 16, "+NÚCLEO EXP", "#a7f3d0", 13);
            }
            crates.splice(i, 1);
            updateHUD();
          }
        }

        // Oleadas
        if (gameState.phase === "explore") {
          spawnTimer -= dt;
          const maxZombies = Math.min(85, 22 + gameState.level * 4);
          if (spawnTimer <= 0 && zombies.length < maxZombies) {
            spawnTimer = Math.max(0.16, 0.72 - gameState.level * 0.035);
            spawnZombie(false);
            if (gameState.level >= 4 && Math.random() < 0.45)
              spawnZombie(false);
          }
        } else if (gameState.phase === "gauntlet") {
          spawnTimer -= dt;
          if (
            gameState.gauntletToSpawn > 0 &&
            spawnTimer <= 0 &&
            zombies.length < 55
          ) {
            spawnTimer = 0.11;
            spawnZombie(true);
            gameState.gauntletToSpawn--;
          }
          if (gameState.gauntletToSpawn === 0 && zombies.length === 0) {
            if (gameState.gauntletWave < 4) {
              gameState.gauntletWave++;
              gameState.gauntletToSpawn = 50;
              gameState.gauntletRemaining = 50;
              audio.sfxFrenzy();
              showAnnouncement(
                `⚡ OLEADA EVOLUCIONADA ${gameState.gauntletWave} / 4 ⚡`,
                "¡50 Zombies Mutantes se aproximan!",
                "#c084fc",
              );
              updateHUD();
            } else {
              spawnFinalBoss();
            }
          }
        } else if (gameState.phase === "boss") {
          spawnTimer -= dt;
          const waveZombieCount = zombies.filter((z) => !z.bossMinion).length;
          if (spawnTimer <= 0 && waveZombieCount < 45) {
            spawnTimer = 0.24;
            spawnZombie(true);
          }
        }

        // Misiles
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.life -= dt;

          if (Math.random() < 0.55) {
            particles.push({
              x: b.x,
              y: b.y,
              vx: (Math.random() - 0.5) * 30,
              vy: (Math.random() - 0.5) * 30,
              color: b.frenzy ? "#fbbf24" : "#f97316",
              size: 2.5,
              life: 0.18,
              maxLife: 0.18,
            });
          }

          let exploded = b.life <= 0;
          if (!exploded) {
            for (const z of zombies) {
              if (Math.hypot(z.x - b.x, z.y - b.y) < z.radius + 8) {
                exploded = true;
                break;
              }
            }
          }
          if (
            !exploded &&
            boss &&
            Math.hypot(boss.x - b.x, boss.y - b.y) < boss.radius + 10
          ) {
            exploded = true;
          }

          if (exploded) {
            audio.sfxExplosion();
            spawnParticles(b.x, b.y, b.frenzy ? "#ef4444" : "#f97316", 12, 150);
            for (let j = zombies.length - 1; j >= 0; j--) {
              const z = zombies[j];
              if (
                Math.hypot(z.x - b.x, z.y - b.y) <=
                b.blastRadius + z.radius
              ) {
                z.hp -= b.damage;
                z.hitFlash = 0.1;
                if (z.hp <= 0) killZombie(j);
              }
            }
            if (
              boss &&
              Math.hypot(boss.x - b.x, boss.y - b.y) <=
                b.blastRadius + boss.radius
            ) {
              boss.hp -= b.damage;
              boss.hitFlash = 0.08;
              updateHUD();
              if (boss.hp <= 0) {
                defeatBoss();
                return;
              }
            }
            bullets.splice(i, 1);
          }
        }

        // Zombies
        let minionExplosionDamage = 0;
        for (let i = zombies.length - 1; i >= 0; i--) {
          const z = zombies[i];
          if (z.hitFlash > 0) z.hitFlash -= dt;
          if (z.attackCooldown > 0) z.attackCooldown -= dt;

          const dx = player.x - z.x;
          const dy = player.y - z.y;
          const dist = Math.hypot(dx, dy);

          if (dist > 0) {
            z.x += (dx / dist) * z.speed * dt;
            z.y += (dy / dist) * z.speed * dt;
          }

          if (z.bossMinion) {
            if (dist <= 180) {
              z.fuseTimer -= dt;
              if (z.fuseTimer <= 0) {
                spawnParticles(z.x, z.y, "#f97316", 28, 230);
                spawnParticles(z.x, z.y, "#fbbf24", 18, 180);
                triggerShake(0.18, 5);
                if (dist <= 150 + player.radius) {
                  minionExplosionDamage += Math.round(player.maxHp * 0.12);
                }
                killZombie(i);
                continue;
              }
            } else {
              z.fuseTimer = Math.min(0.8, z.fuseTimer + dt * 1.5);
            }
          }

          if (
            !z.bossMinion &&
            player.shieldHp > 0 &&
            dist < player.radius + z.radius + 14
          ) {
            z.hp -= 35 * dt;
            if (z.hp <= 0) {
              killZombie(i);
              continue;
            }
          }

          if (
            !z.bossMinion &&
            dist < player.radius + z.radius + 4 &&
            z.attackCooldown <= 0
          ) {
            z.attackCooldown = z.attackInterval;
            damagePlayer(z.damage);
          }
        }

        if (minionExplosionDamage > 0) {
          const damagePct = Math.round(
            (minionExplosionDamage / player.maxHp) * 100,
          );
          damagePlayer(
            minionExplosionDamage,
            `-${damagePct}% VIDA (ESBIRROS)`,
          );
        }

        // Gemas XP
        for (let i = xpGems.length - 1; i >= 0; i--) {
          const g = xpGems[i];
          const dx = player.x - g.x;
          const dy = player.y - g.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 185) {
            g.x += (dx / dist) * 350 * dt;
            g.y += (dy / dist) * 350 * dt;
          }
          if (dist < player.radius + 10) {
            audio.sfxXp();
            if (g.val >= 28 && gameState.lightningDuration <= 0) {
              const chargeGain = g.val >= 48 ? 50 : 25;
              gameState.lightningCharge = Math.min(
                LIGHTNING_CHARGE_MAX,
                gameState.lightningCharge + chargeGain,
              );
            }
            gainXp(g.val);
            xpGems.splice(i, 1);
            updateHUD();
          }
        }

        if (gameState.lightningDuration > 0) {
          gameState.lightningDuration = Math.max(
            0,
            gameState.lightningDuration - dt,
          );
          if (gameState.lightningDuration > 0) {
            gameState.lightningStrikeTimer -= dt;
            if (gameState.lightningStrikeTimer <= 0) {
              gameState.lightningStrikeTimer = 0.24;
              let hitCount = 0;

              for (let i = zombies.length - 1; i >= 0; i--) {
                const z = zombies[i];
                if (
                  Math.hypot(z.x - player.x, z.y - player.y) <=
                  LIGHTNING_RADIUS
                ) {
                  createLightningBolt(z.x, z.y);
                  killZombie(i);
                  hitCount++;
                }
              }

              if (hitCount === 0) {
                const angle = Math.random() * Math.PI * 2;
                const distance = Math.random() * LIGHTNING_RADIUS;
                createLightningBolt(
                  player.x + Math.cos(angle) * distance,
                  player.y + Math.sin(angle) * distance,
                );
              } else {
                triggerShake(0.1, 3);
              }
              updateHUD();
            }
          } else {
            updateHUD();
          }
        }

        // Boss Final de 6 Brazos
        if (boss) {
          if (boss.hitFlash > 0) boss.hitFlash -= dt;
          const dx = player.x - boss.x;
          const dy = player.y - boss.y;
          const dist = Math.hypot(dx, dy);

          const bossEnraged = boss.hp < boss.maxHp * 0.5;
          const currentSpeed = bossEnraged ? boss.speed * 1.25 : boss.speed;

          if (dist > 220) {
            boss.x += (dx / dist) * currentSpeed * dt;
            boss.y += (dy / dist) * currentSpeed * dt;
          }

          boss.minionTimer -= dt;
          if (boss.minionTimer <= 0) {
            boss.minionTimer = 8.5;
            const activeMinions = zombies.filter((z) => z.bossMinion).length;
            for (let m = activeMinions; m < 3; m++) {
              spawnZombie(true, true);
            }
          }

          // Fuego cada 3.0s -> 15% vida
          boss.fireTimer -= dt;
          boss.telegraphFire =
            boss.fireTimer <= 0.5 && boss.fireTimer > 0 ? 1 : 0;

          if (boss.fireTimer <= 0) {
            boss.fireTimer = 3.0;
            audio.sfxBossFire();
            const baseAng = Math.atan2(dy, dx);
            const spreadArr = bossEnraged
              ? [-0.26, -0.13, 0, 0.13, 0.26]
              : [-0.18, 0, 0.18];
            spreadArr.forEach((offset) => {
              const a = baseAng + offset;
              enemyProjectiles.push({
                x: boss.x,
                y: boss.y - 18,
                vx: Math.cos(a) * 340,
                vy: Math.sin(a) * 340,
                radius: 11,
                type: "fire",
                percentDamage: 0.15,
                life: 3.2,
              });
            });
          }

          // Espinas cada 7.0s -> 6% vida
          boss.spikeTimer -= dt;
          if (boss.spikeTimer <= 0) {
            boss.spikeTimer = 7.0;
            audio.sfxBossSpikes();
            triggerShake(0.25, 6);
            const spikeCount = 18;
            for (let s = 0; s < spikeCount; s++) {
              const a = (s / spikeCount) * Math.PI * 2;
              enemyProjectiles.push({
                x: boss.x,
                y: boss.y,
                vx: Math.cos(a) * 260,
                vy: Math.sin(a) * 260,
                radius: 7,
                type: "spike",
                percentDamage: 0.06,
                angle: a,
                life: 3.8,
              });
            }
          }
        }

        // Proyectiles del Boss
        for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
          const ep = enemyProjectiles[i];
          ep.x += ep.vx * dt;
          ep.y += ep.vy * dt;
          ep.life -= dt;

          if (
            Math.hypot(ep.x - player.x, ep.y - player.y) <
            ep.radius + player.radius - 4
          ) {
            const dmg = Math.max(
              1,
              Math.round(player.maxHp * ep.percentDamage),
            );
            const pctLabel =
              ep.type === "fire" ? "-15% VIDA (FUEGO)" : "-6% VIDA (ESPINA)";
            damagePlayer(dmg, pctLabel);
            spawnParticles(
              ep.x,
              ep.y,
              ep.type === "fire" ? "#f97316" : "#e2e8f0",
              10,
              120,
            );
            enemyProjectiles.splice(i, 1);
            continue;
          }

          if (ep.life <= 0) enemyProjectiles.splice(i, 1);
        }

        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) particles.splice(i, 1);
        }

        for (let i = lightningBolts.length - 1; i >= 0; i--) {
          lightningBolts[i].life -= dt;
          if (lightningBolts[i].life <= 0) lightningBolts.splice(i, 1);
        }

        for (let i = fireBeamEffects.length - 1; i >= 0; i--) {
          fireBeamEffects[i].life -= dt;
          if (fireBeamEffects[i].life <= 0) fireBeamEffects.splice(i, 1);
        }

        for (let i = floatingTexts.length - 1; i >= 0; i--) {
          const ft = floatingTexts[i];
          ft.y -= 34 * dt;
          ft.life -= dt;
          if (ft.life <= 0) floatingTexts.splice(i, 1);
        }
      }

      function killZombie(index) {
        const z = zombies[index];
        audio.sfxZombieHit();
        spawnParticles(
          z.x,
          z.y,
          z.variant === "evolved" ? "#a855f7" : "#65a30d",
          10,
          110,
        );
        gameState.kills++;

        if (gameState.phase === "gauntlet") {
          gameState.gauntletRemaining = Math.max(
            0,
            gameState.gauntletRemaining - 1,
          );
        } else if (z.xpValue > 0) {
          xpGems.push({ x: z.x, y: z.y, val: z.xpValue });
        }

        if (
          (gameState.phase === "gauntlet" || gameState.phase === "boss") &&
          z.variant === "evolved" &&
          !z.bossMinion
        ) {
          gameState.fireBeamCharge = Math.min(
            FIRE_BEAM_CHARGE_MAX,
            gameState.fireBeamCharge + FIRE_BEAM_CHARGE_PER_ZOMBIE,
          );
        }

        zombies.splice(index, 1);
        updateHUD();
      }

      function defeatBoss() {
        const bx = boss.x;
        const by = boss.y;
        boss = null;
        enemyProjectiles = [];
        zombies = [];
        document.getElementById("boss-hud").style.display = "none";

        audio.sfxExplosion();
        triggerShake(1.0, 14);
        for (let k = 0; k < 5; k++) {
          setTimeout(() => {
            audio.sfxExplosion();
            spawnParticles(
              bx + (Math.random() - 0.5) * 90,
              by + (Math.random() - 0.5) * 90,
              k % 2 === 0 ? "#fbbf24" : "#ef4444",
              26,
              240,
            );
          }, k * 180);
        }

        setTimeout(() => showVictoryCinematic(), 1150);
      }

      // --------------------------------------------------------------------------
      // 9. RENDERIZADO DEL MUNDO CIBERNÉTICO AZUL OSCURO Y PERSONAJES
      // --------------------------------------------------------------------------
      function drawWorld(camX, camY) {
        const w = canvas.width;
        const h = canvas.height;

        ctx.fillStyle = "#060d1f";
        ctx.fillRect(0, 0, w, h);

        const tileSize = 80;
        const startCol = Math.floor(camX / tileSize);
        const endCol = startCol + Math.ceil(w / tileSize) + 1;
        const startRow = Math.floor(camY / tileSize);
        const endRow = startRow + Math.ceil(h / tileSize) + 1;

        for (let r = startRow; r <= endRow; r++) {
          for (let c = startCol; c <= endCol; c++) {
            const sx = c * tileSize - camX;
            const sy = r * tileSize - camY;

            if (
              c < 0 ||
              r < 0 ||
              c * tileSize >= WORLD_SIZE ||
              r * tileSize >= WORLD_SIZE
            ) {
              ctx.fillStyle = "#02050d";
              ctx.fillRect(sx, sy, tileSize, tileSize);
              continue;
            }

            const checker = (r + c) % 2 === 0;
            ctx.fillStyle = checker ? "#08132b" : "#0a1836";
            ctx.fillRect(sx, sy, tileSize, tileSize);

            ctx.fillStyle = "rgba(2, 6, 18, 0.45)";
            ctx.fillRect(sx + 2, sy + tileSize - 6, tileSize - 2, 6);

            ctx.strokeStyle = "#122c5c";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(sx, sy, tileSize, tileSize);

            if ((r * 7 + c * 13) % 11 === 0) {
              ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
              ctx.fillRect(sx + 10, sy + 10, tileSize - 20, tileSize - 20);
              ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
              ctx.strokeRect(sx + 10, sy + 10, tileSize - 20, tileSize - 20);
            }
          }
        }

        for (const p of pillars) {
          const sx = p.x - camX;
          const sy = p.y - camY;
          if (sx < -120 || sy < -120 || sx > w + 120 || sy > h + 120) continue;

          ctx.fillStyle = "rgba(1, 4, 14, 0.72)";
          ctx.fillRect(sx + 14, sy + 16, p.w, p.h);

          ctx.fillStyle = "#0f2347";
          ctx.fillRect(sx, sy, p.w, p.h);
          ctx.strokeStyle = "#2563eb";
          ctx.lineWidth = 2;
          ctx.strokeRect(sx, sy, p.w, p.h);

          ctx.fillStyle = "#1d4ed8";
          ctx.fillRect(sx + 14, sy + 14, p.w - 28, p.h - 28);
          ctx.fillStyle = "#38bdf8";
          ctx.fillRect(sx + 26, sy + 26, p.w - 52, p.h - 52);
        }

        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 4;
        ctx.strokeRect(-camX, -camY, WORLD_SIZE, WORLD_SIZE);
      }

      function render() {
        const w = canvas.width;
        const h = canvas.height;

        let shakeX = 0,
          shakeY = 0;
        if (gameState.shakeTime > 0) {
          shakeX = (Math.random() - 0.5) * gameState.shakeIntensity * 2;
          shakeY = (Math.random() - 0.5) * gameState.shakeIntensity * 2;
        }

        const camX = player.x - w / 2 + shakeX;
        const camY = player.y - h / 2 + shakeY;

        drawWorld(camX, camY);

        // 1. Cajas
        for (const c of crates) {
          const sx = c.x - camX;
          const sy = c.y - camY;
          const glow = 18 + Math.sin(c.pulse) * 4;

          ctx.fillStyle = "rgba(0,0,0,0.6)";
          ctx.beginPath();
          ctx.ellipse(sx, sy + 14, 16, 6, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, glow, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = "#1e3a8a";
          ctx.fillRect(sx - 12, sy - 12, 24, 24);
          ctx.strokeStyle = "#fbbf24";
          ctx.lineWidth = 2;
          ctx.strokeRect(sx - 12, sy - 12, 24, 24);

          ctx.fillStyle = "#fbbf24";
          ctx.font = "bold 13px Rajdhani";
          ctx.textAlign = "center";
          const iconMap = {
            weapon: "🚀",
            armor: "🛡️",
            heal: "➕",
            xp_core: "💎",
          };
          ctx.fillText(iconMap[c.type] || "★", sx, sy + 5);
        }

        // 2. Gemas XP
        for (const g of xpGems) {
          const sx = g.x - camX;
          const sy = g.y - camY;
          ctx.fillStyle =
            g.val >= 48
              ? "#fbbf24"
              : g.val >= 28
                ? "#c084fc"
                : g.val >= 20
                  ? "#60a5fa"
                  : g.val >= 18
                    ? "#22d3ee"
                    : "#34d399";
          ctx.beginPath();
          ctx.moveTo(sx, sy - 6);
          ctx.lineTo(sx + 5, sy);
          ctx.lineTo(sx, sy + 6);
          ctx.lineTo(sx - 5, sy);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#a7f3d0";
          ctx.fillRect(sx - 1, sy - 2, 2, 2);
        }

        // 3. Zombies
        for (const z of zombies) {
          const sx = z.x - camX;
          const sy = z.y - camY;
          if (sx < -60 || sy < -60 || sx > w + 60 || sy > h + 60) continue;

          ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
          ctx.beginPath();
          ctx.ellipse(
            sx,
            sy + 18 * z.scale,
            14 * z.scale,
            5 * z.scale,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();

          if (
            z.bossMinion &&
            Math.hypot(z.x - player.x, z.y - player.y) <= 180
          ) {
            const fuseProgress = 1 - z.fuseTimer / 0.8;
            ctx.strokeStyle =
              fuseProgress > 0.65 ? "#fef08a" : "rgba(249, 115, 22, 0.85)";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(
              sx,
              sy,
              z.radius + 12 + Math.sin(gameState.time * 18) * 3,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
          }

          let sprite = Sprites.zombieNormal;
          if (z.variant === "cone") sprite = Sprites.zombieCone;
          else if (z.variant === "bucket") sprite = Sprites.zombieBucket;
          else if (z.variant === "runner") sprite = Sprites.zombieRunner;
          else if (z.variant === "tank") sprite = Sprites.zombieTank;
          else if (z.variant === "evolved") sprite = Sprites.zombieEvolved;

          const sw = 32 * z.scale;
          const sh = 36 * z.scale;
          ctx.save();
          ctx.translate(sx, sy);
          if (player.x < z.x) ctx.scale(-1, 1);
          ctx.drawImage(sprite, -sw / 2, -sh / 2, sw, sh);
          if (z.hitFlash > 0) {
            ctx.fillStyle = "rgba(255,255,255,0.6)";
            ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
          }
          ctx.restore();
        }

        for (const bolt of lightningBolts) {
          ctx.save();
          ctx.globalAlpha = bolt.life / bolt.maxLife;
          ctx.beginPath();
          bolt.points.forEach((point, index) => {
            const sx = point.x - camX;
            const sy = point.y - camY;
            if (index === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          });
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 7;
          ctx.shadowColor = "#38bdf8";
          ctx.shadowBlur = 16;
          ctx.stroke();
          ctx.strokeStyle = "#fef08a";
          ctx.lineWidth = 2.5;
          ctx.shadowBlur = 0;
          ctx.stroke();
          ctx.restore();
        }

        // 4. Boss Final de 6 Brazos
        if (boss) {
          const bx = boss.x - camX;
          const by = boss.y - camY;

          ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
          ctx.beginPath();
          ctx.ellipse(bx, by + 56, 56, 16, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = boss.telegraphFire
            ? "#fef08a"
            : "rgba(239, 68, 68, 0.55)";
          ctx.lineWidth = boss.telegraphFire ? 5 : 3;
          ctx.beginPath();
          ctx.arc(
            bx,
            by,
            68 + Math.sin(gameState.time * 10) * 6,
            0,
            Math.PI * 2,
          );
          ctx.stroke();

          ctx.save();
          ctx.translate(bx, by);
          if (player.x < boss.x) ctx.scale(-1, 1);
          ctx.drawImage(Sprites.boss, -64, -64, 128, 128);
          if (boss.hitFlash > 0) {
            ctx.fillStyle = "rgba(255,255,255,0.55)";
            ctx.fillRect(-64, -64, 128, 128);
          }
          ctx.restore();
        }

        // 5. JUGADOR PRINCIPAL: DANIEL EN ARMADURA ED-209
        const px = player.x - camX;
        const py = player.y - camY;

        ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
        ctx.beginPath();
        ctx.ellipse(px, py + 27, 24, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // ARO DE FUEGO ED-209 GIRATORIO
        if (player.fireRingLevel > 0) {
          const ringRadius = 56 + player.fireRingLevel * 12;
          const fireBalls = 5 + player.fireRingLevel * 2;
          ctx.strokeStyle = "rgba(249, 115, 22, 0.35)";
          ctx.lineWidth = 4 + player.fireRingLevel;
          ctx.beginPath();
          ctx.arc(px, py, ringRadius, 0, Math.PI * 2);
          ctx.stroke();

          for (let f = 0; f < fireBalls; f++) {
            const ang = player.fireRingAngle + (f * Math.PI * 2) / fireBalls;
            const fx = px + Math.cos(ang) * ringRadius;
            const fy = py + Math.sin(ang) * ringRadius;
            ctx.fillStyle = "#ef4444";
            ctx.beginPath();
            ctx.arc(fx, fy, 7 + player.fireRingLevel, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#fef08a";
            ctx.beginPath();
            ctx.arc(fx, fy, 3.5 + player.fireRingLevel * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (gameState.frenzy) {
          ctx.strokeStyle = "rgba(239, 68, 68, 0.8)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(
            px,
            py,
            35 + Math.sin(gameState.time * 16) * 4,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }

        ctx.strokeStyle = gameState.frenzy
          ? "rgba(251, 191, 36, 0.55)"
          : "rgba(56, 189, 248, 0.45)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(
          px + Math.cos(player.aimAngle) * 115,
          py + Math.sin(player.aimAngle) * 115,
        );
        ctx.stroke();
        ctx.setLineDash([]);

        const rx = px + Math.cos(player.aimAngle) * 115;
        const ry = py + Math.sin(player.aimAngle) * 115;
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx, ry, 7, 0, Math.PI * 2);
        ctx.stroke();

        const mechCanvas = createPixelCanvas(64, 64, (c) => {
          renderDanielED209(c, {
            dir: player.facingDir,
            walkPhase: Math.sin(player.walkAnim),
            breath: Math.sin(player.breathTimer) * 1.1,
            blink: player.isBlinking,
            frenzy: gameState.frenzy,
            upgrades: player.upgrades,
          });
        });

        ctx.save();
        ctx.translate(px, py);
        if (player.flipX) ctx.scale(-1, 1);
        ctx.drawImage(mechCanvas, -32, -34, 64, 64);
        ctx.restore();

        if (player.shieldHp > 0) {
          const shLvl = player.upgrades.plasma_shield || 1;
          ctx.strokeStyle = "rgba(56, 189, 248, 0.88)";
          ctx.lineWidth = 2 + shLvl * 0.5;
          ctx.beginPath();
          ctx.arc(px, py, 38, 0, Math.PI * 2);
          ctx.stroke();

          for (let k = 0; k < shLvl + 1; k++) {
            const a = player.shieldAngle + (k * Math.PI * 2) / (shLvl + 1);
            ctx.fillStyle = "#fbbf24";
            ctx.fillRect(
              px + Math.cos(a) * 38 - 3,
              py + Math.sin(a) * 38 - 3,
              6,
              6,
            );
          }
        }

        if (player.droneLevel > 0) {
          const dCount = Math.min(3, player.droneLevel);
          for (let d = 0; d < dCount; d++) {
            const a = player.droneAngle + (d * Math.PI * 2) / dCount;
            const dx = px + Math.cos(a) * 44;
            const dy = py + Math.sin(a) * 44;
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(dx - 5, dy - 4, 10, 8);
            ctx.fillStyle = "#fbbf24";
            ctx.fillRect(dx - 2, dy - 2, 4, 4);
          }
        }

        for (const beam of fireBeamEffects) {
          const startX = beam.x - camX;
          const startY = beam.y - camY;
          const endX = startX + Math.cos(beam.angle) * beam.range;
          const endY = startY + Math.sin(beam.angle) * beam.range;

          ctx.save();
          ctx.globalAlpha = beam.life / beam.maxLife;
          ctx.lineCap = "round";
          ctx.shadowColor = "#f97316";
          ctx.shadowBlur = 20;
          ctx.strokeStyle = "#ea580c";
          ctx.lineWidth = beam.width;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(endX, endY);
          ctx.stroke();
          ctx.shadowBlur = 8;
          ctx.strokeStyle = "#fbbf24";
          ctx.lineWidth = beam.width * 0.62;
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = "#fff7ed";
          ctx.lineWidth = beam.width * 0.28;
          ctx.stroke();
          ctx.restore();
        }

        // 6. Misiles
        for (const b of bullets) {
          const bx = b.x - camX;
          const by = b.y - camY;
          const ang = Math.atan2(b.vy, b.vx);
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(ang);
          ctx.fillStyle = b.frenzy ? "#fbbf24" : "#e2e8f0";
          ctx.fillRect(-7, -3, 14, 6);
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(4, -3, 4, 6);
          ctx.restore();
        }

        // 7. Proyectiles del Boss
        for (const ep of enemyProjectiles) {
          const ex = ep.x - camX;
          const ey = ep.y - camY;
          if (ep.type === "fire") {
            ctx.fillStyle = "#ef4444";
            ctx.beginPath();
            ctx.arc(ex, ey, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#fef08a";
            ctx.beginPath();
            ctx.arc(ex, ey, 5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.save();
            ctx.translate(ex, ey);
            ctx.rotate(ep.angle);
            ctx.fillStyle = "#e2e8f0";
            ctx.beginPath();
            ctx.moveTo(10, 0);
            ctx.lineTo(-7, -4);
            ctx.lineTo(-7, 4);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }

        // 8. Partículas y Textos
        for (const p of particles) {
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.fillRect(
            p.x - camX - p.size / 2,
            p.y - camY - p.size / 2,
            p.size,
            p.size,
          );
        }
        ctx.globalAlpha = 1;

        for (const ft of floatingTexts) {
          ctx.globalAlpha = Math.max(0, ft.life);
          ctx.fillStyle = ft.color;
          ctx.font = `bold ${ft.size}px Rajdhani`;
          ctx.textAlign = "center";
          ctx.fillText(ft.text, ft.x - camX, ft.y - camY);
        }
        ctx.globalAlpha = 1;

        if (moveStick.active) {
          drawVirtualStick(
            moveStick.startX,
            moveStick.startY,
            moveStick.curX,
            moveStick.curY,
            "#38bdf8",
          );
        }
        if (aimStick.active) {
          drawVirtualStick(
            aimStick.startX,
            aimStick.startY,
            aimStick.curX,
            aimStick.curY,
            "#fbbf24",
          );
        }
      }

      function drawVirtualStick(sx, sy, cx, cy, color) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(sx, sy, 46, 0, Math.PI * 2);
        ctx.stroke();

        const dx = cx - sx;
        const dy = cy - sy;
        const dist = Math.hypot(dx, dy);
        const maxR = 46;
        const kx = dist > maxR ? sx + (dx / dist) * maxR : cx;
        const ky = dist > maxR ? sy + (dy / dist) * maxR : cy;

        ctx.fillStyle = color;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(kx, ky, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // --------------------------------------------------------------------------
      // 10. HUD Y CINEMÁTICA FINAL DE CUMPLEAÑOS CON EL ROBOT ED-209
      // --------------------------------------------------------------------------
      function updateHUD() {
        const hpPct = Math.max(0, Math.round((player.hp / player.maxHp) * 100));
        document.getElementById("hp-bar").style.width = hpPct + "%";
        document.getElementById("hp-text").textContent =
          `HP ${hpPct}% (${Math.ceil(player.hp)}/${player.maxHp})`;

        if (player.shieldMax > 0) {
          const shPct = Math.max(
            0,
            Math.round((player.shieldHp / player.shieldMax) * 100),
          );
          document.getElementById("shield-bar").style.width = shPct + "%";
        }

        const xpPct =
          gameState.level >= 16
            ? 100
            : Math.min(
                100,
                Math.round((gameState.xp / gameState.xpNext) * 100),
              );
        document.getElementById("xp-bar").style.width = xpPct + "%";
        document.getElementById("xp-text").textContent =
          gameState.level >= 16
            ? "FRENESÍ MÁXIMO"
            : `EXP ${gameState.xp}/${gameState.xpNext}`;

        const lvlEl = document.getElementById("lvl-badge");
        lvlEl.textContent =
          gameState.level >= 16
            ? "EDAD: 16 AÑOS 🔥"
            : `EDAD: ${gameState.level} ${gameState.level === 1 ? "AÑO" : "AÑOS"}`;
        lvlEl.style.color = gameState.level >= 16 ? "#fbbf24" : "#38bdf8";

        document.getElementById("kills-badge").textContent =
          `💀 ${gameState.kills}`;

        const lightningPct = Math.round(gameState.lightningCharge);
        const lightningActive = gameState.lightningDuration > 0;
        const lightningReady =
          lightningPct >= LIGHTNING_CHARGE_MAX && !lightningActive;
        document.getElementById("lightning-charge-bar").style.width =
          `${lightningPct}%`;
        document.getElementById("lightning-charge-label").textContent =
          lightningActive
            ? `TORMENTA ${gameState.lightningDuration.toFixed(1)}s`
            : lightningReady
              ? "RAYO LISTO"
              : `RAYO ${lightningPct}%`;
        const lightningButton = document.getElementById("btn-lightning");
        lightningButton.disabled = !lightningReady;
        lightningButton.classList.toggle("ready", lightningReady);
        lightningButton.classList.toggle("active", lightningActive);
        lightningButton.setAttribute(
          "aria-label",
          lightningActive
            ? `Tormenta eléctrica activa ${gameState.lightningDuration.toFixed(1)} segundos`
            : `Habilidad de rayos, carga ${lightningPct} por ciento`,
        );

        const showFireBeam =
          gameState.phase === "gauntlet" || gameState.phase === "boss";
        document
          .getElementById("fire-beam-control")
          .classList.toggle("hidden", !showFireBeam);
        const fireBeamPct = Math.round(gameState.fireBeamCharge);
        const fireBeamReady = fireBeamPct >= FIRE_BEAM_CHARGE_MAX;
        document.getElementById("fire-beam-charge-bar").style.width =
          `${fireBeamPct}%`;
        document.getElementById("fire-beam-charge-label").textContent =
          fireBeamReady ? "FUEGO LISTO" : `FUEGO ${fireBeamPct}%`;
        const fireBeamButton = document.getElementById("btn-fire-beam");
        fireBeamButton.disabled = !fireBeamReady || !showFireBeam;
        fireBeamButton.classList.toggle("ready", fireBeamReady);
        fireBeamButton.setAttribute(
          "aria-label",
          `Rayo de fuego, carga ${fireBeamPct} por ciento`,
        );

        const wTitle = document.getElementById("wave-title");
        const wSub = document.getElementById("wave-sub");
        if (gameState.phase === "explore") {
          wTitle.textContent = "SECTOR CIBERNÉTICO";
          wTitle.style.color = "#38bdf8";
          wSub.textContent = `Recoge cajas y sube hasta los 16 años (faltan ${16 - gameState.level})`;
        } else if (gameState.phase === "gauntlet") {
          wTitle.textContent = `🔥 16 AÑOS • OLEADA ${gameState.gauntletWave} / 4 🔥`;
          wTitle.style.color = "#fbbf24";
          wSub.textContent = `Zombies evolucionados restantes: ${gameState.gauntletRemaining} / 50`;
        } else if (gameState.phase === "boss") {
          wTitle.textContent = "⚠️ BATALLA FINAL ⚠️";
          wTitle.style.color = "#f87171";
          wSub.textContent = "¡Derrota a la Abominación de 6 Brazos!";
        }

        if (boss) {
          const bPct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
          document.getElementById("boss-hp-fill").style.width = bPct + "%";
          document.getElementById("boss-hp-pct").textContent = `${bPct}%`;
        }
      }

      function showVictoryCinematic() {
        gameState.screen = "victory";
        gameState.paused = true;
        audio.mode = "victory";
        audio.sfxVictory();

        document.getElementById("hud").classList.add("hidden");
        document.getElementById("victory-screen").classList.remove("hidden");

        const vc = document.getElementById("victory-canvas");
        const vcx = vc.getContext("2d");
        vcx.imageSmoothingEnabled = false;

        let animT = 0;
        const drawScene = () => {
          if (gameState.screen !== "victory") return;
          animT += 0.05;

          vcx.fillStyle = "#07132e";
          vcx.fillRect(0, 0, 240, 135);
          vcx.fillStyle = "#0f295c";
          vcx.fillRect(0, 62, 240, 73);

          vcx.fillStyle = "#f59e0b";
          vcx.beginPath();
          vcx.arc(120, 74, 34, 0, Math.PI * 2);
          vcx.fill();
          vcx.fillStyle = "#fde68a";
          vcx.beginPath();
          vcx.arc(120, 74, 22, 0, Math.PI * 2);
          vcx.fill();

          vcx.fillStyle = "#050c1d";
          vcx.fillRect(0, 88, 240, 47);
          vcx.strokeStyle = "#1e4b8f";
          vcx.lineWidth = 1;
          for (let x = 0; x <= 240; x += 24) {
            vcx.beginPath();
            vcx.moveTo(x, 88);
            vcx.lineTo(x + (x - 120) * 0.4, 135);
            vcx.stroke();
          }

          // ROBOT ED-209 COMPLETO EN VISTA LATERAL DERECHA CON ESCOTILLA ABIERTA
          vcx.fillStyle = "rgba(0,0,0,0.65)";
          vcx.beginPath();
          vcx.ellipse(66, 116, 40, 9, 0, 0, Math.PI * 2);
          vcx.fill();

          const edCanvas = createPixelCanvas(64, 64, (c) => {
            renderDanielED209(c, {
              dir: "diag_down",
              walkPhase: 0,
              breath: Math.sin(animT * 2) * 0.8,
              blink: false,
              frenzy: false,
              upgrades: player.upgrades,
            });
            c.fillStyle = "#07132e";
            c.fillRect(22, 2, 22, 14);
            c.fillStyle = "#1e293b";
            c.fillRect(16, 6, 12, 4);
          });
          vcx.drawImage(edCanvas, 16, 20, 98, 98);

          // DANIEL EN PRIMER PLANO JUNTO AL ED-209
          const bob = Math.sin(animT * 2.2) * 1.3;
          const dx = 156;
          const dy = 34 + bob;

          vcx.fillStyle = "rgba(0,0,0,0.65)";
          vcx.beginPath();
          vcx.ellipse(dx, 124, 24, 6, 0, 0, Math.PI * 2);
          vcx.fill();

          vcx.fillStyle = "#1e293b";
          vcx.fillRect(dx - 22, dy + 42, 44, 52);
          vcx.fillStyle = "#334155";
          vcx.fillRect(dx - 18, dy + 44, 36, 48);

          // Cruz Cristiana Dorada
          vcx.fillStyle = "#ffd700";
          vcx.fillRect(dx - 2, dy + 52, 4, 16);
          vcx.fillRect(dx - 7, dy + 56, 14, 4);

          // Biblia Sagrada
          vcx.fillStyle = "#451a03";
          vcx.fillRect(dx + 16, dy + 52, 22, 28);
          vcx.strokeStyle = "#fbbf24";
          vcx.lineWidth = 2;
          vcx.strokeRect(dx + 16, dy + 52, 22, 28);
          vcx.fillStyle = "#ffd700";
          vcx.fillRect(dx + 26, dy + 59, 2, 13);
          vcx.fillRect(dx + 22, dy + 63, 10, 2);

          // Cabeza de Daniel
          vcx.fillStyle = "#a86840";
          vcx.fillRect(dx - 8, dy + 34, 16, 10);
          vcx.fillStyle = "#c6865c";
          vcx.fillRect(dx - 18, dy + 4, 36, 32);

          vcx.fillStyle = "#111116";
          vcx.fillRect(dx - 20, dy - 4, 40, 14);
          vcx.fillRect(dx - 21, dy + 2, 42, 8);

          vcx.fillStyle = "#1a120e";
          vcx.fillRect(dx - 13, dy + 13, 9, 2);
          vcx.fillRect(dx + 4, dy + 13, 9, 2);

          vcx.fillStyle = "#ffffff";
          vcx.fillRect(dx - 13, dy + 16, 9, 8);
          vcx.fillRect(dx + 4, dy + 16, 9, 8);
          vcx.fillStyle = "#2b1810";
          vcx.fillRect(dx - 10, dy + 18, 4, 4);
          vcx.fillRect(dx + 7, dy + 18, 4, 4);
          vcx.fillStyle = "#ffffff";
          vcx.fillRect(dx - 9, dy + 18, 1, 1);
          vcx.fillRect(dx + 8, dy + 18, 1, 1);

          vcx.fillStyle = "#7c3f2c";
          vcx.fillRect(dx - 7, dy + 29, 14, 2);
          vcx.fillStyle = "#ffffff";
          vcx.fillRect(dx - 5, dy + 29, 10, 1);

          for (let i = 0; i < 20; i++) {
            const cx = (i * 37 + animT * 12) % 240;
            const cy = (i * 23 + animT * 28) % 135;
            vcx.fillStyle = i % 2 === 0 ? "#ffd700" : "#38bdf8";
            vcx.fillRect(cx, cy, 3, 3);
          }

          requestAnimationFrame(drawScene);
        };
        drawScene();
      }

      // --------------------------------------------------------------------------
      // 11. ARRANQUE INFALIBLE EN CELULAR Y EVENTOS DE INTERFAZ
      // --------------------------------------------------------------------------
      function resizeCanvas() {
        canvas.width =
          window.innerWidth || document.documentElement.clientWidth || 360;
        canvas.height =
          window.innerHeight || document.documentElement.clientHeight || 640;
        ctx.imageSmoothingEnabled = false;
      }
      window.addEventListener("resize", resizeCanvas);
      resizeCanvas();

      function resetGame() {
        resizeCanvas();
        gameState.screen = "playing";
        gameState.paused = false;
        gameState.time = 0;
        gameState.kills = 0;
        gameState.level = 1;
        gameState.xp = 0;
        gameState.xpNext = 200;
        gameState.lightningCharge = 0;
        gameState.lightningDuration = 0;
        gameState.lightningStrikeTimer = 0;
        gameState.fireBeamCharge = 0;
        gameState.manualAimTimer = 0;
        gameState.frenzy = false;
        gameState.phase = "explore";
        gameState.gauntletWave = 0;
        gameState.gauntletRemaining = 0;
        gameState.gauntletToSpawn = 0;

        player.x = WORLD_SIZE / 2;
        player.y = WORLD_SIZE / 2;
        player.hp = 120;
        player.maxHp = 120;
        player.speed = 205;
        player.fireRate = 0.3;
        player.missileCount = 1;
        player.missileDamage = 32;
        player.blastRadius = 38;
        player.shieldMax = 0;
        player.shieldHp = 0;
        player.fireRingLevel = 0;
        player.droneLevel = 0;
        player.upgrades = {};
        player.invulnTimer = 0;

        bullets = [];
        enemyProjectiles = [];
        zombies = [];
        xpGems = [];
        crates = [];
        particles = [];
        floatingTexts = [];
        lightningBolts = [];
        fireBeamEffects = [];
        boss = null;

        generateWorldObstacles();
        for (let i = 0; i < 6; i++) spawnRandomCrate();
        for (let i = 0; i < 14; i++) spawnZombie(false);

        document.getElementById("shield-container").classList.add("hidden");
        document.getElementById("boss-hud").style.display = "none";
        document.getElementById("start-screen").classList.add("hidden");
        document.getElementById("victory-screen").classList.add("hidden");
        document.getElementById("continue-screen").classList.add("hidden");
        document.getElementById("hud").classList.remove("hidden");

        audio.mode = "normal";
        updateHUD();
        showAnnouncement(
          "🎂 EDAD: 1 AÑO 🎂",
          "Destruye hordas y evoluciona el ED-209 hasta los 16 años",
          "#38bdf8",
        );
      }

      function bindTap(el, fn) {
        if (!el) return;
        let touched = false;
        el.addEventListener(
          "touchstart",
          (e) => {
            touched = true;
            if (e.cancelable) e.preventDefault();
            audio.unlock();
            fn(e);
          },
          { passive: false },
        );
        el.addEventListener("click", (e) => {
          if (touched) {
            touched = false;
            return;
          }
          audio.unlock();
          fn(e);
        });
      }

      bindTap(document.getElementById("btn-start"), () => {
        resetGame();
      });

      bindTap(document.getElementById("btn-continue"), () => {
        player.hp = player.maxHp;
        if (player.shieldMax > 0) player.shieldHp = player.shieldMax;
        player.invulnTimer = 2.5;
        enemyProjectiles = [];
        spawnParticles(player.x, player.y, "#ffd700", 25, 180);

        document.getElementById("continue-screen").classList.add("hidden");
        gameState.paused = false;
        gameState.screen = "playing";
        updateHUD();
        showAnnouncement(
          "✝️ ¡FE RENOVADA! ✝️",
          "Armadura restaurada al 100%",
          "#fbbf24",
        );
      });

      bindTap(document.getElementById("btn-restart"), () => {
        resetGame();
      });

      bindTap(document.getElementById("btn-autofire"), () => {
        const btn = document.getElementById("btn-autofire");
        gameState.autoFire = !gameState.autoFire;
        btn.textContent = gameState.autoFire ? "🎯 AUTO: ON" : "🎯 AUTO: OFF";
        btn.classList.toggle("active", gameState.autoFire);
      });

      bindTap(document.getElementById("btn-audio"), () => {
        const btn = document.getElementById("btn-audio");
        const muted = audio.toggleMute();
        btn.textContent = muted ? "🔇" : "🔊";
      });

      bindTap(document.getElementById("btn-lightning"), activateLightning);
      bindTap(document.getElementById("btn-fire-beam"), activateFireBeam);

      bindTap(document.getElementById("btn-translate"), () => {
        const btn = document.getElementById("btn-translate");
        const spEl = document.getElementById("spanish-text");
        const isHidden = spEl.classList.contains("hidden");
        if (isHidden) {
          spEl.classList.remove("hidden");
          btn.textContent = "🀄 OCULTAR TRADUCCIÓN";
        } else {
          spEl.classList.add("hidden");
          btn.textContent = "🌐 TRADUCIR AL ESPAÑOL";
        }
      });

      let lastTime = 0;
      function gameLoop(timestamp) {
        if (!lastTime) lastTime = timestamp;
        const dt = Math.min(
          0.05,
          Math.max(0.001, (timestamp - lastTime) / 1000),
        );
        lastTime = timestamp;

        update(dt);
        if (gameState.screen !== "start") {
          render();
        }
        requestAnimationFrame(gameLoop);
      }

      if (
        document.readyState === "complete" ||
        document.readyState === "interactive"
      ) {
        requestAnimationFrame(gameLoop);
      } else {
        window.addEventListener("DOMContentLoaded", () =>
          requestAnimationFrame(gameLoop),
        );
      }
