class Game {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = canvas.width;
        this.height = canvas.height;
        this.lastTimestamp = 0; // 追加
    }

    init() {
        this.player = new Player(this);
        this.enemies = [];
        this.bullets = []; // both player and enemy bullets
        this.effects = [];
        
        this.score = 0;
        this.chainCount = 0;
        this.maxChainCount = 0;
        this.lives = 3;
        this.ignitionBulletsRemaining = 1;
        this.earthBulletsRemaining = 3; // アース弾
        this.usedEarthBullet = false; // クリア報酬用フラグ
        this.waveManager = new WaveManager(this);
        
        this.lockedEnemy = null; // ロックオン対象
        this.cableSourceEnemy = null; // ケーブル起点
        
        // Items (Inventory System)
        this.inventory = []; 
        this.hasAcquiredItem = false; // アイテムを入手したことがあるか
        this.activeItems = {
            sprayTimer: 0,
            raijinTimer: 0
        };
        
        this.timeScale = 1.0;
        this.timeAccumulator = 0;
        
        this.startTime = Date.now();
        this.clearTime = 0;
        
        this.isGameOver = false;
        this.isClear = false;
        this.isCombatPhase = false;
        
        this.updateUI();
    }

    update(timestamp) {
        if (this.isGameOver || this.isClear) return;

        // Delta Time の計算（秒単位）
        const dt = (timestamp - this.lastTimestamp) / 1000;
        this.lastTimestamp = timestamp;

        // 異常に大きなdtを制限（タブ切り替え時などのワープ防止）
        const capDt = Math.min(dt, 0.1);

        // タイムスケールを考慮した蓄積
        this.timeAccumulator += capDt * this.timeScale * 60; // 60fps基準

        while (this.timeAccumulator >= 1) {
            this.doUpdate();
            this.timeAccumulator -= 1;
        }
    }

    doUpdate() {
        if (this.activeItems.sprayTimer > 0) this.activeItems.sprayTimer--;
        if (this.activeItems.raijinTimer > 0) {
            this.activeItems.raijinTimer--;
            this.player.isInvincible = true;
            this.player.invincibleTimer = 10;
            // Auto lightning
            if (this.activeItems.raijinTimer % 10 === 0) {
                const enemies = this.enemies.filter(e => !e.isDead && e.y < this.height && e.type !== 'insulator');
                if (enemies.length > 0) {
                    const target = enemies[Math.floor(Math.random() * enemies.length)];
                    this.effects.push(new Lightning(this, this.player.x, this.player.y, target.x, target.y));
                    target.isCharged = true;
                }
            }
        }

        this.player.update();
        
        // 更新処理
        this.bullets.forEach(b => b.update());
        this.enemies.forEach(e => e.update());
        this.effects.forEach(e => e.update());

        // 【最適化】filter() を使わず、配列を逆順に回して削除（GC負荷の削減）
        this.removeDeadEntities(this.bullets);
        this.removeDeadEntities(this.enemies);
        this.removeDeadEntities(this.effects);

        if (this.cableSourceEnemy && this.cableSourceEnemy.isDead) {
            this.cableSourceEnemy = null;
        }

        this.checkCollisions();
        this.waveManager.update(performance.now());
    }

    removeDeadEntities(array) {
        for (let i = array.length - 1; i >= 0; i--) {
            if (array[i].isDead) {
                array.splice(i, 1);
            }
        }
    }

    draw() {
        // Clear background
        this.ctx.fillStyle = '#050510';
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Draw grid/stars background effect
        this.ctx.strokeStyle = 'rgba(0, 229, 255, 0.1)';
        this.ctx.beginPath();
        for (let i = 0; i < this.width; i += 50) {
            this.ctx.moveTo(i, 0);
            this.ctx.lineTo(i, this.height);
        }
        for (let i = 0; i < this.height; i += 50) {
            this.ctx.moveTo(0, i);
            this.ctx.lineTo(this.width, i);
        }
        this.ctx.stroke();

        // 加算合成を活用（影を使わずに光を表現）
        this.ctx.globalCompositeOperation = 'lighter';
        this.enemies.forEach(e => e.draw(this.ctx));
        this.bullets.forEach(b => b.draw(this.ctx));
        this.player.draw(this.ctx);
        this.effects.forEach(e => e.draw(this.ctx));
        this.ctx.globalCompositeOperation = 'source-over';
        if (this.cableSourceEnemy && !this.cableSourceEnemy.isDead) {
            this.ctx.save();
            this.ctx.strokeStyle = '#bfff00';
            this.ctx.lineWidth = 2;
            this.ctx.setLineDash([5, 5]);
            this.ctx.beginPath();
            this.ctx.moveTo(this.cableSourceEnemy.x, this.cableSourceEnemy.y);
            this.ctx.lineTo(Input.aimX, Input.aimY);
            this.ctx.stroke();
            this.ctx.restore();
            
            this.ctx.fillStyle = '#bfff00';
            this.ctx.font = '12px Orbitron';
            this.ctx.fillText("WAITING FOR TARGET...", Input.aimX + 15, Input.aimY);
        }

        // エイムカーソルの描画
        if (this.isCombatPhase && !this.isGameOver && !this.isClear) {
            this.ctx.strokeStyle = '#fff';
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            this.ctx.moveTo(Input.aimX - 10, Input.aimY);
            this.ctx.lineTo(Input.aimX + 10, Input.aimY);
            this.ctx.moveTo(Input.aimX, Input.aimY - 10);
            this.ctx.lineTo(Input.aimX, Input.aimY + 10);
            this.ctx.stroke();
            this.ctx.beginPath();
            this.ctx.arc(Input.aimX, Input.aimY, 5, 0, Math.PI * 2);
            this.ctx.stroke();
        }

        this.ctx.globalCompositeOperation = 'source-over';
    }

    checkCollisions() {
        // Player Bullets vs Enemies
        const playerBullets = this.bullets.filter(b => b.isPlayerBullet);
        
        for (const pBullet of playerBullets) {
            for (const enemy of this.enemies) {
                if (enemy.isSpawning || enemy.isDead) continue;
                
                if (!pBullet.hitTargets) pBullet.hitTargets = new Set();
                if (pBullet.hitTargets.has(enemy)) continue;

                if (this.isColliding(pBullet, enemy)) {
                    pBullet.hitTargets.add(enemy);
                    pBullet.isDead = true; // 貫通させない
                    
                    if (pBullet.type === 'magnet') {
                        // 敵をプレイヤー側に手繰り寄せる
                        enemy.y = Math.min(enemy.y + 150, this.player.y - 100);
                        const ring = new RingEffect(this, enemy.x, enemy.y, 100);
                        ring.color = '#ff3366';
                        this.effects.push(ring);
                    } else {
                        enemy.hit(pBullet);
                    }
                    break; // この弾の処理は終了
                }
            }
        }

        // Enemy Bullets/Enemies vs Player
        if (!this.player.isInvincible) {
            const enemyBullets = this.bullets.filter(b => !b.isPlayerBullet);
            
            // Check bullets against player hitbox
            for (const eBullet of enemyBullets) {
                // Player's core hitbox is smaller
                const playerHitbox = { x: this.player.x, y: this.player.y, radius: 4 };
                if (this.isCollidingCircle(playerHitbox, eBullet)) {
                    eBullet.isDead = true;
                    this.player.takeDamage();
                    break;
                }
            }
            
            // Note: Enemy body collision vs player is optional. Let's add it for strictness
            for (const enemy of this.enemies) {
                if (enemy.isSpawning || enemy.isDead) continue;
                const playerHitbox = { x: this.player.x, y: this.player.y, radius: 4 };
                if (this.isCollidingCircle(playerHitbox, enemy)) {
                    this.player.takeDamage();
                    break;
                }
            }
        }
    }

    isColliding(rect, circle) {
        // Simplified AABB vs Circle
        // In this game, let's treat everything mostly as circles for easier calculation
        return this.isCollidingCircle(
            { x: rect.x, y: rect.y, radius: rect.radius || rect.width/2 }, 
            { x: circle.x, y: circle.y, radius: circle.radius || circle.width/2 }
        );
    }
    
    isCollidingCircle(c1, c2) {
        const dx = c1.x - c2.x;
        const dy = c1.y - c2.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        return dist < (c1.radius + c2.radius);
    }

    addScore(amount) {
        this.score += amount;
        this.updateUI();
    }

    updateUI() {
        const elScore = document.getElementById('val-score');
        if(elScore) elScore.innerText = this.score;
        
        const elLives = document.getElementById('val-lives');
        if(elLives) elLives.innerText = this.lives;
        
        const ammoEl = document.getElementById('val-ammo');
        if (ammoEl) ammoEl.innerText = this.ignitionBulletsRemaining;
        
        const earthEl = document.getElementById('val-earth');
        if (earthEl) earthEl.innerText = this.earthBulletsRemaining;
        
        const hpBar = document.getElementById('hp-bar-inner');
        if(hpBar) {
            hpBar.style.width = (this.player ? this.player.hp * 20 : 100) + 'px';
            if(this.player && this.player.hp <= 1) {
                hpBar.style.background = '#ff0000';
                hpBar.style.boxShadow = '0 0 10px #ff0000';
            } else {
                hpBar.style.background = 'var(--primary-glow)';
                hpBar.style.boxShadow = '0 0 10px var(--primary-glow)';
            }
        }
        
        // Items UI
        const rightPanel = document.getElementById('right-panel');
        if (rightPanel) {
            if (this.hasAcquiredItem) {
                rightPanel.classList.remove('hidden');
            } else {
                rightPanel.classList.add('hidden');
            }
        }
        
        const itemNames = ["絶縁スプレー", "電磁マグネット", "P・エラー", "雷神プロトコル", "C・ケーブル"];
        const itemColors = ["#00e5ff", "#ff3366", "#ff00ff", "#ffff00", "#bfff00"];
        
        const slotsContainer = document.getElementById('inventory-slots');
        if (slotsContainer) {
            const slots = slotsContainer.children;
            for(let i=0; i<3; i++) {
                const nameEl = slots[i].querySelector('.slot-name');
                const iconEl = slots[i].querySelector('.slot-icon');
                if (i < this.inventory.length) {
                    slots[i].className = 'slot filled';
                    const itemId = this.inventory[i];
                    if (nameEl) nameEl.innerText = itemNames[itemId];
                    if (iconEl) {
                        iconEl.style.background = itemColors[itemId];
                        iconEl.style.boxShadow = `0 0 10px ${itemColors[itemId]}`;
                    }
                    slots[i].style.borderColor = itemColors[itemId];
                    slots[i].style.boxShadow = `0 0 10px ${itemColors[itemId]} inset`;
                } else {
                    slots[i].className = 'slot empty';
                    if (nameEl) nameEl.innerText = '';
                    if (iconEl) {
                        iconEl.style.background = 'transparent';
                        iconEl.style.boxShadow = 'none';
                    }
                    slots[i].style.borderColor = 'rgba(255, 255, 255, 0.3)';
                    slots[i].style.boxShadow = 'none';
                }
            }
        }
    }

    addItem(itemId) {
        this.hasAcquiredItem = true;
        if (this.inventory.length >= 3) {
            this.addScore(500);
            this.effects.push(new TextEffect(this, this.player.x, this.player.y - 40, "ITEM OVERFLOW +500", '#ffff00'));
            this.inventory.shift(); // 古いものを削除
        }
        this.inventory.push(itemId);
        this.updateUI();
    }

    useItem(slotIndex) {
        if (this.isGameOver || this.isClear) return;
        if (slotIndex >= this.inventory.length) return;
        
        const itemId = this.inventory[slotIndex];
        
        // Use item effect
        if (itemId === 0) {
            this.activeItems.sprayTimer = 180; // 3 seconds
            this.effects.push(new TextEffect(this, this.player.x, this.player.y - 30, "INSULATING SPRAY", '#00e5ff'));
        } else if (itemId === 1) {
            // Magnet: 発射して敵を引き寄せる
            let dx = 0, dy = -10; // デフォルトは上方向
            if (this.lockedEnemy && !this.lockedEnemy.isDead) {
                const vecX = this.lockedEnemy.x - this.player.x;
                const vecY = this.lockedEnemy.y - this.player.y;
                const dist = Math.sqrt(vecX*vecX + vecY*vecY);
                if (dist > 0) {
                    dx = (vecX / dist) * 15;
                    dy = (vecY / dist) * 15;
                }
            }
            let angle = 0;
            if (dx !== 0 || dy !== 0) {
                angle = Math.atan2(dx, -dy);
            }
            this.bullets.push(new PlayerBullet(this, this.player.x, this.player.y, 'magnet', angle));
            this.effects.push(new TextEffect(this, this.player.x, this.player.y - 30, "MAGNET SHOT", '#ff3366'));
        } else if (itemId === 2) {
            this.enemies.forEach(e => {
                if (e.type === 'normal') { e.type = 'insulator'; e.hp = 20; }
                else if (e.type === 'insulator') { e.type = 'normal'; e.hp = 5; }
            });
            this.effects.push(new TextEffect(this, this.width/2, this.height/2, "PROTOCOL ERROR", '#ff00ff'));
        } else if (itemId === 3) {
            this.activeItems.raijinTimer = 300; // 5 seconds
            this.effects.push(new TextEffect(this, this.player.x, this.player.y - 30, "RAIJIN PROTOCOL", '#ffff00'));
        } else if (itemId === 4) {
            if (this.lockedEnemy && !this.lockedEnemy.isDead) {
                this.cableSourceEnemy = this.lockedEnemy;
                this.effects.push(new TextEffect(this, this.lockedEnemy.x, this.lockedEnemy.y - 30, "SELECT DESTINATION", '#bfff00'));
            } else {
                this.effects.push(new TextEffect(this, this.player.x, this.player.y - 30, "NO TARGET!", '#ff0000'));
                return; // 不発時は消費しない
            }
        }
        
        // Consume item
        this.inventory.splice(slotIndex, 1);
        
        this.updateUI();
    }

    evaluateClearRank() {
        this.clearTime = Math.floor((Date.now() - this.startTime) / 1000);
        document.getElementById('clear-time').innerText = this.clearTime;
        document.getElementById('clear-max-chain').innerText = this.maxChainCount;
        
        // Rank Calculation
        let rank = "B";
        let rankColor = "#fff";
        const points = this.score + (this.maxChainCount * 500) - (this.clearTime * 10) + (this.earthBulletsRemaining * 1000) + (this.lives * 2000);
        
        if (points > 30000 && this.maxChainCount >= 10 && this.lives === 3) {
            rank = "LEGEND";
            rankColor = "#ffaa00";
        } else if (points > 20000) {
            rank = "S";
            rankColor = "#ffff00";
        } else if (points > 10000) {
            rank = "A";
            rankColor = "#00e5ff";
        } else if (points > 5000) {
            rank = "B";
            rankColor = "#33ffcc";
        } else {
            rank = "C";
            rankColor = "#ff3366";
        }
        
        const rankEl = document.getElementById('clear-rank');
        rankEl.innerText = rank;
        rankEl.style.color = rankColor;
        rankEl.style.textShadow = `0 0 15px ${rankColor}`;
        
        document.getElementById('clear-score').innerText = this.score;
    }

    triggerChainCombo(x, y, count) {
        this.chainCount = Math.max(this.chainCount, count);
        this.maxChainCount = Math.max(this.maxChainCount, count);
        // show combo ui briefly
        const chainDisplay = document.querySelector('.chain-display');
        chainDisplay.classList.remove('hidden');
        document.getElementById('val-chain').innerText = count;
        
        // Remove animation to restart it
        chainDisplay.style.animation = 'none';
        chainDisplay.offsetHeight; // trigger reflow
        chainDisplay.style.animation = null;

        // hide after a bit if chain stops
        if(this.chainTimer) clearTimeout(this.chainTimer);
        this.chainTimer = setTimeout(() => {
            chainDisplay.classList.add('hidden');
        }, 1500);

        // create pop text effect in game view
        const popScore = 100 * Math.pow(1.5, count - 1); // Exponential scoring
        this.addScore(Math.floor(popScore));
        
        this.effects.push(new TextEffect(this, x, y, `${count} CHAIN!`, '#ffaa00')); // その場にもコンボ数を表示
        this.effects.push(new TextEffect(this, x, y + 20, `+${Math.floor(popScore)}`, '#ffff00'));

        if (count > 0 && count % 5 === 0) {
            const dynamite = new Enemy(this, x, y, 'dynamite');
            dynamite.targetY = y;
            this.enemies.push(dynamite);
            this.effects.push(new TextEffect(this, x, y - 40, "DYNAMITE!", '#ff3366'));
            
            setTimeout(() => {
                if (!this.isGameOver && !this.isClear && !dynamite.isDead) {
                    dynamite.triggerExplosion(count + 1);
                }
            }, 800);
        }

        // 画面中央の大きなポップアップUIも更新
        const popup = document.getElementById('combo-popup');
        const pText = document.getElementById('combo-text');
        const pScore = document.getElementById('combo-score');
        
        popup.classList.remove('hidden');
        pText.innerText = count + " CHAIN!";
        pScore.innerText = "+" + Math.floor(popScore);
        
        // アニメーションを再スタートさせる
        popup.style.animation = 'none';
        popup.offsetHeight; 
        popup.style.animation = 'slideUpFade 1.5s forwards';
    }
}
