class WaveManager {
    constructor(game) {
        this.game = game;
        this.currentWave = 0;
        this.waveTimer = 0;
        
        // Define waves
        // duration をこれ以降敵がスポーンしない時間とし、全滅したらすぐ次へ行くようにする
        this.waves = [
            { id: 1, duration: 100, func: this.wave1.bind(this) },
            { id: 2, duration: 100, func: this.wave2.bind(this) },
            { id: 3, duration: 100, func: this.wave3.bind(this) },
            { id: 4, duration: 100, func: this.wave4.bind(this) },
            { id: 5, duration: 100, func: this.wave5.bind(this) }
        ];
    }

    update(timestamp) {
        if (this.currentWave >= this.waves.length) {
            // End of defined waves = Clear (only if all required enemies are dead)
            const activeEnemies = this.game.enemies.filter(e => !e.isDead && e.type !== 'insulator');
            if (activeEnemies.length === 0) {
                if (!this.game.isClear) {
                    if (!this.game.usedEarthBullet) {
                        this.game.score = Math.floor(this.game.score * 1.5); // 1.5倍ボーナス
                        this.game.effects.push(new TextEffect(this.game, this.game.width/2, this.game.height/2, "PERFECT BONUS: SCORE x1.5", '#ffff00'));
                    }
                    this.game.isClear = true;
                    this.game.evaluateClearRank(); // ランク評価とUI更新
                    this.game.updateUI();
                }
                this.game.bullets.forEach(b => { if (!b.isPlayerBullet) b.isDead = true; });
                this.game.enemies.forEach(e => e.isDead = true);
            }
            return;
        }

        const wave = this.waves[this.currentWave];
        
        // 初期状態のリセット
        if (this.waveTimer === 0) {
            this.game.isCombatPhase = false;
        }

        // スポーン期間中のみ敵を出す
        if (this.waveTimer < wave.duration) {
            wave.func(this.waveTimer);
        }
        
        // 全ての敵が出現し、かつ画面内の全ての敵が定位置についたか
        const allSpawned = this.waveTimer >= wave.duration;
        const allReady = this.game.enemies.length > 0 && this.game.enemies.every(e => e.y >= e.targetY);

        if (allSpawned && allReady && !this.game.isCombatPhase) {
            this.game.isCombatPhase = true;
            this.game.ignitionBulletsRemaining = 1;
            this.game.updateUI();
            this.announceWave(this.currentWave + 1);
        }

        this.waveTimer++;

        // ウェーブ進行条件: 戦闘フェーズ中かつ、絶縁体以外の敵が全滅したら次へ
        const activeEnemies = this.game.enemies.filter(e => !e.isDead && e.type !== 'insulator');
        
        if (this.game.isCombatPhase && activeEnemies.length === 0) {
            this.currentWave++;
            this.waveTimer = 0;
            this.game.isCombatPhase = false;
            
            // 敵と敵の弾を消す（残った絶縁体も消去）
            this.game.bullets.forEach(b => { if (!b.isPlayerBullet) b.isDead = true; });
            this.game.enemies.forEach(e => e.isDead = true);
            
            // ボーナスアイテム付与
            if (this.currentWave < this.waves.length) {
                if (this.currentWave === 3) {
                    // WAVE3が終わった後 (this.currentWave が 3 になったタイミング)
                    this.game.addItem(4);
                    
                    const popup = document.getElementById('item-get-popup');
                    if (popup) {
                        popup.classList.remove('hidden');
                        popup.style.animation = 'none';
                        popup.offsetHeight;
                        popup.style.animation = 'popInAndFadeOut 3.5s forwards';
                        
                        setTimeout(() => {
                            popup.classList.add('hidden');
                        }, 3500);
                    }
                }
            }
        }

    }

    retryCurrentWave() {
        this.game.lives--;
        this.game.updateUI();
        
        if (this.game.lives < 0) {
            this.game.isGameOver = true;
            this.game.updateUI();
            return;
        }
        
        this.game.effects.push(new TextEffect(this.game, this.game.width/2, this.game.height/2, "STAGE RETRY - LIFE LOST", '#ff0000'));
        
        // 敵や弾をすべて消去してやり直し
        this.game.enemies = [];
        this.game.bullets = [];
        
        this.waveTimer = 0;
        this.game.isCombatPhase = false;
        this.game.ignitionBulletsRemaining = 1; // 点火弾をリセット
        this.game.updateUI();
    }

    restartCurrentWave() {
        // ライフ消費なしの手動リセット（C長押し用）
        this.game.effects.push(new TextEffect(this.game, this.game.width/2, this.game.height/2, "STAGE RESET", '#ff9900'));
        
        // 敵や弾をすべて消去してやり直し
        this.game.enemies = [];
        this.game.bullets = [];
        this.game.cableSourceEnemy = null;
        this.game.lockedEnemy = null;
        
        this.waveTimer = 0;
        this.game.isCombatPhase = false;
        this.game.ignitionBulletsRemaining = 1; // 点火弾をリセット
        this.game.updateUI();
    }

    announceWave(num) {
        const titleScene = document.getElementById('scene-title').classList.contains('active');
        if(titleScene) return;
        
        const ui = document.getElementById('ui-layer');
        const txt = document.createElement('h2');
        txt.innerText = num === 6 ? "OVERLOAD MODE" : `WAVE ${num}`;
        txt.className = 'glitched-title';
        txt.style.position = 'absolute';
        txt.style.top = '30%';
        txt.style.left = '50%';
        txt.style.transform = 'translateX(-50%)';
        txt.style.color = num === 6 ? '#ff3366' : '#fff';
        txt.style.animation = 'slideUpFade 2s forwards';
        ui.appendChild(txt);
        setTimeout(()=> {
            txt.remove();
        }, 2000);
    }

    wave1(t) {
        // 画像4: 横に3つ並んだ配置（元wave4）
        if (t === 60) {
            [200, 300, 400].forEach(fx => {
                this.game.enemies.push(new Enemy(this.game, fx, 200 - 300, 'normal'));
            });
        }
    }

    wave2(t) {
        // 画像2: 十字型の配置（中央に赤、周囲に青を点火弾前提の距離に）
        if (t === 60) {
            this.game.enemies.push(new Enemy(this.game, 300, 250 - 300, 'detonator')); // 中央（赤）
            this.game.enemies.push(new Enemy(this.game, 300, 70 - 300, 'normal')); // 上 (距離180)
            this.game.enemies.push(new Enemy(this.game, 300, 430 - 300, 'normal')); // 下 (距離180)
            this.game.enemies.push(new Enemy(this.game, 120, 250 - 300, 'normal')); // 左 (距離180)
            this.game.enemies.push(new Enemy(this.game, 480, 250 - 300, 'normal')); // 右 (距離180)
        }
    }

    wave3(t) {
        // 画像3: 中央に赤、左右に青が縦に3つずつ（点火弾前提の距離に）
        if (t === 60) {
            this.game.enemies.push(new Enemy(this.game, 300, 250 - 300, 'detonator')); // 中央（赤）
            const finalYs = [120, 250, 380];
            finalYs.forEach(fy => {
                this.game.enemies.push(new Enemy(this.game, 120, fy - 300, 'normal')); // 左 (x距離180)
                this.game.enemies.push(new Enemy(this.game, 480, fy - 300, 'normal')); // 右 (x距離180)
            });
        }
    }

    wave4(t) {
        // 画像1: 左右に3つずつ縦に並んだ配置（元wave1）
        if (t === 60) {
            const finalYs = [150, 250, 350];
            finalYs.forEach(fy => {
                this.game.enemies.push(new Enemy(this.game, 200, fy - 300, 'normal'));
                this.game.enemies.push(new Enemy(this.game, 400, fy - 300, 'normal'));
            });
        }
    }

    wave5(t) {
        // 画像5: 絶縁体の壁と、後方の多数の青敵
        if (t === 60) {
            // 絶縁体 (左側に寄せて4つ配置)
            [100, 180, 260, 340, 420].forEach(fx => {
                this.game.enemies.push(new Enemy(this.game, fx, 450 - 300, 'insulator'));
            });

            // 右側の起爆用？青敵
            this.game.enemies.push(new Enemy(this.game, 500, 450 - 300, 'normal'));
            
            // 後方の青敵群
            const pts = [
                [100, 150], [100, 250], [100, 350],
                [180, 150], [180, 250],
                [260, 150], [260, 250], [260, 350],
                [340, 350],
                [420, 150], [420, 250], [420, 350],
                [500, 100], [500, 200], [500, 300]
            ];
            pts.forEach(([fx, fy]) => {
                this.game.enemies.push(new Enemy(this.game, fx, fy - 300, 'normal'));
            });
        }
    }
}
