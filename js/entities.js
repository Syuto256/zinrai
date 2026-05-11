class Player {
    constructor(game) {
        this.game = game;
        this.x = game.width / 2;
        this.y = game.height - 100;
        this.speed = 2;
        this.radius = 16;
        this.hp = 5;
        
        this.zCooldown = 0;
        this.xCooldown = 0;
        this.earthChargeTimer = 0; // 追加：巨大アースチャージ用
        
        this.isInvincible = false;
        this.invincibleTimer = 0;
        
        this.angle = 0;
    }

    update() {
        if (this.isInvincible) {
            this.invincibleTimer--;
            if (this.invincibleTimer <= 0) {
                this.isInvincible = false;
            }
        }

        if (!this.game.isCombatPhase) return;

        const mult = Input.keys.Shift ? 0.4 : 1;
        
        if (Input.keys.a) this.x -= this.speed * mult;
        if (Input.keys.d) this.x += this.speed * mult;

        this.x = Math.max(this.radius, Math.min(this.game.width - this.radius, this.x));
        this.y = this.game.height - 100;

        if (this.zCooldown > 0) this.zCooldown--;
        if (this.xCooldown > 0) this.xCooldown--;

        // 帯電 (Charge)
        if ((Input.keys.z || Input.keys.mouse) && this.zCooldown <= 0) {
            if (this.game.cableSourceEnemy && !this.game.cableSourceEnemy.isDead) {
                // ケーブル接続処理
                if (this.game.lockedEnemy && !this.game.lockedEnemy.isDead && this.game.lockedEnemy !== this.game.cableSourceEnemy) {
                    const src = this.game.cableSourceEnemy;
                    const dst = this.game.lockedEnemy;
                    src.cableLinks.push(dst);
                    dst.cableLinks.push(src);
                    this.game.effects.push(new Lightning(this.game, src.x, src.y, dst.x, dst.y));
                    this.game.effects.push(new TextEffect(this.game, dst.x, dst.y - 30, "LINKED!", '#bfff00'));
                } else {
                    this.game.effects.push(new TextEffect(this.game, this.x, this.y - 30, "CANCELED", '#ff0000'));
                }
                this.game.cableSourceEnemy = null;
            } else {
                this.shootZ();
            }
            this.zCooldown = 8;
        }
        
        // 点火 (Ignite)
        if (Input.keys.x && this.xCooldown <= 0) {
            this.shootX();
            this.xCooldown = 180;
        }
        
        // 巨大アース (Giant Earth) - Cキー長押し
        if (Input.keys.c) {
            if (this.game.cableSourceEnemy) {
                this.game.cableSourceEnemy = null;
                this.game.effects.push(new TextEffect(this.game, this.x, this.y - 30, "CANCELED", '#ff0000'));
            }
            this.earthChargeTimer++;
            if (this.earthChargeTimer >= 60) {
                this.shootC(true);
                this.earthChargeTimer = 0;
            }
        } else {
            // Cキーを離したとき、短ければ通常アースとする
            if (this.earthChargeTimer > 0 && this.earthChargeTimer < 30) {
                this.shootC(false);
            }
            this.earthChargeTimer = 0;
        }

        // 通常アース (Normal Earth) - 右クリック/L2
        if (Input.isRightJustPressed()) {
            if (this.game.cableSourceEnemy) {
                this.game.cableSourceEnemy = null;
                this.game.effects.push(new TextEffect(this.game, this.x, this.y - 30, "CANCELED", '#ff0000'));
            } else {
                this.shootC(false);
            }
        }
        
        // アイテム使用
        if (Input.isJustPressed('1')) this.game.useItem(0);
        if (Input.isJustPressed('2')) this.game.useItem(1);
        if (Input.isJustPressed('3')) this.game.useItem(2);

        // スマート・ロックオン
        const enemies = this.game.enemies.filter(e => !e.isDead && e.y < this.game.height);
        let closest = null;
        let minDist = Infinity;
        enemies.forEach(e => {
            const dist = Math.sqrt((e.x - Input.aimX)**2 + (e.y - Input.aimY)**2);
            if (dist < 150) { // 吸い付き範囲
                if (dist < minDist) {
                    minDist = dist;
                    closest = e;
                }
            }
        });
        
        // 敵が死んでいたら解除
        if (this.game.lockedEnemy && this.game.lockedEnemy.isDead) {
            this.game.lockedEnemy = null;
        }

        if (closest) {
            this.game.lockedEnemy = closest;
        }

        if (this.game.lockedEnemy) {
            const dx = this.game.lockedEnemy.x - this.x;
            const dy = this.game.lockedEnemy.y - this.y;
            this.angle = Math.atan2(dy, dx) + Math.PI / 2;
            if (this.angle > Math.PI / 2) this.angle = Math.PI / 2;
            if (this.angle < -Math.PI / 2) this.angle = -Math.PI / 2;
        } else {
            this.angle = 0;
        }
    }

    shootZ() {
        if (this.game.lockedEnemy) {
            const target = this.game.lockedEnemy;
            if (target.type !== 'insulator') {
                target.isCharged = true;
                this.game.effects.push(new Lightning(this.game, this.x, this.y, target.x, target.y));
                target.hitZ(); // 伝播処理など
            } else {
                target.hp -= 1;
                this.game.effects.push(new Lightning(this.game, this.x, this.y, target.x, target.y));
            }
        } else {
            this.game.bullets.push(new PlayerBullet(this.game, this.x, this.y - 15, 'Z', this.angle));
        }
    }

    shootX() {
        if (this.game.ignitionBulletsRemaining <= 0) return;
        this.game.ignitionBulletsRemaining--;
        this.game.updateUI();
        if (this.game.lockedEnemy) {
            const target = this.game.lockedEnemy;
            this.game.effects.push(new Lightning(this.game, this.x, this.y, target.x, target.y));
            target.hitX();
        } else {
            this.game.bullets.push(new PlayerBullet(this.game, this.x, this.y - 15, 'X', this.angle));
        }
    }

    shootC(isGiant) {
        if (isGiant) {
            // 無限使用に変更。発動までのチャージはupdateで管理済み
            // 画面エフェクト
            this.game.effects.push(new RingEffect(this.game, this.game.width/2, this.game.height/2, 1000));
            this.game.effects.push(new TextEffect(this.game, this.x, this.y - 40, "STAGE RESET", '#ff9900'));
            
            // ウェーブ全体をリセット（手動やり直し）
            this.game.waveManager.restartCurrentWave();
        } else {
            // Normal Grounding: ロックオンしている敵の帯電のみを解除
            if (this.game.lockedEnemy && this.game.lockedEnemy.isCharged) {
                this.game.lockedEnemy.isCharged = false;
                this.game.lockedEnemy.hazardTimer = 0;
                this.game.effects.push(new Particle(this.game, this.game.lockedEnemy.x, this.game.lockedEnemy.y, '#ff9900'));
                this.game.effects.push(new TextEffect(this.game, this.game.lockedEnemy.x, this.game.lockedEnemy.y - 20, "GROUNDED", '#ff9900'));
                this.game.effects.push(new Lightning(this.game, this.x, this.y, this.game.lockedEnemy.x, this.game.lockedEnemy.y));
            }
        }
    }

    takeDamage() {
        this.hp--;
        this.game.updateUI();
        
        this.isInvincible = true;
        this.invincibleTimer = 120; // 2 seconds at 60fps
        
        // Spawn particles
        for(let i=0; i<10; i++) {
            this.game.effects.push(new Particle(this.game, this.x, this.y, '#ff0000'));
        }

        if (this.hp <= 0) {
            this.game.lives--;
            this.game.updateUI();
            
            if (this.game.lives <= 0) {
                this.game.isGameOver = true;
            } else {
                this.hp = 5;
                this.x = this.game.width / 2;
                this.y = this.game.height - 100;
                this.game.updateUI();
            }
        }
    }

    draw(ctx) {
        if (this.isInvincible && Math.floor(Date.now() / 100) % 2 === 0) {
            return; // flicker
        }

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        // JINRAI Striker Design (Neon Vector)
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 2;
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00e5ff';
        ctx.fillStyle = 'rgba(0, 229, 255, 0.1)';

        // Main body
        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.lineTo(-15, 10);
        ctx.lineTo(0, 5);
        ctx.lineTo(15, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Drone wings
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(-25, 15);
        ctx.lineTo(-10, 10);
        ctx.moveTo(10, 0);
        ctx.lineTo(25, 15);
        ctx.lineTo(10, 10);
        ctx.stroke();

        // Engine glow
        ctx.fillStyle = '#ff3366';
        ctx.shadowColor = '#ff3366';
        ctx.beginPath();
        ctx.arc(-8, 12, 3, 0, Math.PI * 2);
        ctx.arc(8, 12, 3, 0, Math.PI * 2);
        ctx.fill();
        
        // Hitbox display if slow mode
        if (Input.keys.Shift) {
            ctx.fillStyle = '#ff0000';
            ctx.shadowBlur = 0;
            ctx.beginPath();
            ctx.arc(0, 0, 4, 0, Math.PI * 2);
            ctx.fill();
        }
        
        // 巨大アースのチャージエフェクト
        if (this.earthChargeTimer > 0) {
            ctx.strokeStyle = `rgba(255, 153, 0, ${this.earthChargeTimer / 60})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 30 + Math.random() * 10, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();

        // ターゲットマーカー描画
        if (this.game.lockedEnemy) {
            ctx.strokeStyle = '#ffaa00';
            ctx.lineWidth = 2;
            const tx = this.game.lockedEnemy.x;
            const ty = this.game.lockedEnemy.y;
            ctx.beginPath();
            ctx.moveTo(tx - 10, ty - 20); ctx.lineTo(tx - 20, ty - 20); ctx.lineTo(tx - 20, ty - 10);
            ctx.moveTo(tx + 10, ty - 20); ctx.lineTo(tx + 20, ty - 20); ctx.lineTo(tx + 20, ty - 10);
            ctx.moveTo(tx - 10, ty + 20); ctx.lineTo(tx - 20, ty + 20); ctx.lineTo(tx - 20, ty + 10);
            ctx.moveTo(tx + 10, ty + 20); ctx.lineTo(tx + 20, ty + 20); ctx.lineTo(tx + 20, ty + 10);
            ctx.stroke();
            
            // 射線（薄い線）
            ctx.strokeStyle = 'rgba(255, 170, 0, 0.2)';
            ctx.beginPath();
            ctx.moveTo(this.x, this.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();
        }
    }
}

class PlayerBullet {
    constructor(game, x, y, type, angle = 0) {
        this.game = game;
        this.x = x;
        this.y = y;
        this.type = type; // 'Z' = Charge(O), 'X' = Ignite(X)
        this.radius = type === 'Z' ? 4 : 24; // 点火弾(X)の弾を大きめに
        this.speed = type === 'Z' ? 20 : 25;
        this.isDead = false;
        this.isPlayerBullet = true;
        this.damage = type === 'Z' ? 1 : 5;
        
        this.vx = Math.sin(angle) * this.speed;
        this.vy = -Math.cos(angle) * this.speed;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        if (this.y < -50 || this.x < -50 || this.x > this.game.width + 50 || this.y > this.game.height + 50) {
            this.isDead = true;
        }
    }

    draw(ctx) {
        ctx.shadowBlur = 10;
        if (this.type === 'Z') {
            ctx.fillStyle = '#00e5ff';
            ctx.shadowColor = '#00e5ff';
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fill();
        } else if (this.type === 'magnet') {
            ctx.fillStyle = '#ff3366';
            ctx.shadowColor = '#ff3366';
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.fillStyle = '#ff3366';
            ctx.shadowColor = '#ff3366';
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fill();
            // inner 
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius/2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.shadowBlur = 0;
    }
}

class EnemyBullet {
    constructor(game, x, y, vx, vy, color = '#ff00ff') {
        this.game = game;
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.radius = 5;
        this.color = color;
        this.isDead = false;
        this.isPlayerBullet = false;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        if (this.y > this.game.height + 50 || this.x < -50 || this.x > this.game.width + 50 || this.y < -50) {
            this.isDead = true;
        }
    }

    draw(ctx) {
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fillStyle = this.color;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius/2, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.shadowBlur = 0;
    }
}

class Enemy {
    constructor(game, x, y, type = 'normal') {
        this.game = game;
        this.x = x;
        this.y = y;
        this.type = type; // 'normal', 'detonator', 'insulator', 'hazard'
        this.isDead = false;
        
        // Stats
        this.hp = type === 'insulator' ? 20 : 5;
        if(type === 'dynamite') this.hp = 1;
        if(type === 'detonator') this.hp = 10;
        
        this.isCharged = false;
        this.hazardTimer = 0; // 感電禁止カウント用
        this.cableLinks = []; // ケーブルによるリンク状態
        
        this.timer = 0;
        // Basic movement
        this.startX = x;
        this.startY = y;
        this.targetY = this.startY + 300; // 定位置を初期位置+300に設定
    }

    update() {
        this.timer++;
        
        // 敵の移動速度を1/3以下にして、定位置で止まるようにする
        if (this.y < this.targetY) {
            this.y += 0.3;
        }

        if (this.type === 'hazard' && this.isCharged) {
            if (this.game.activeItems && this.game.activeItems.sprayTimer > 0) {
                // Ignore charge penalty when spray is active
            } else {
                this.hazardTimer++;
                if (this.hazardTimer > 180) { // 約3秒
                    this.triggerHazardExplosion();
                }
            }
        }

        if (this.y > this.game.height + 50) {
            this.isDead = true;
        }
    }

    triggerHazardExplosion() {
        if (this.isDead) return;
        this.isDead = true;
        this.game.player.takeDamage();
        
        // 全リセット (画面内の帯電を全て解除し、自らは爆発する)
        this.game.effects.push(new RingEffect(this.game, this.x, this.y, 800));
        this.game.effects.push(new TextEffect(this.game, this.x, this.y, "HAZARD!", '#ff0000'));
        for(let i=0; i<20; i++) {
            this.game.effects.push(new Particle(this.game, this.x, this.y, '#ff0000'));
        }
        this.game.enemies.forEach(e => {
            e.isCharged = false;
            e.hazardTimer = 0;
        });
    }

    hit(pBullet) {
        if (pBullet.type === 'Z') this.hitZ();
        else if (pBullet.type === 'X') this.hitX();
    }

    hitZ() {
        if (this.type !== 'insulator') {
            this.isCharged = true;
            
            const chargeRadius = 200;
            const ring = new RingEffect(this.game, this.x, this.y, chargeRadius);
            ring.color = '#00e5ff';
            this.game.effects.push(ring);
            
            this.game.enemies.forEach(other => {
                if (other !== this && !other.isDead && other.type !== 'insulator' && !other.isCharged) {
                    const dx = this.x - other.x;
                    const dy = this.y - other.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    
                    if (dist <= chargeRadius) {
                        other.isCharged = true;
                        this.game.effects.push(new Lightning(this.game, this.x, this.y, other.x, other.y));
                    }
                }
            });
            
        } else {
            this.hp -= 1;
        }
        if(this.hp <= 0 && !this.isDead) this.die();
    }

    hitX() {
        if (this.isCharged || this.type === 'detonator') {
            this.triggerExplosion(1);
        }
    }
    
    die() {
        this.isDead = true;
        this.game.addScore(100);
        for(let i=0; i<5; i++) {
            this.game.effects.push(new Particle(this.game, this.x, this.y, '#fff'));
        }
    }

    triggerExplosion(chainCount) {
        if (this.isDead) return;
        this.isDead = true;
        
        // Combo UI
        this.game.triggerChainCombo(this.x, this.y, chainCount);
        
        // Effect
        this.game.effects.push(new RingEffect(this.game, this.x, this.y, this.type === 'dynamite' ? 300 : (this.type === 'detonator' ? 200 : 120)));

        if (this.type === 'dynamite') {
            this.game.timeScale = 0.2; // Slow motion
            this.game.effects.push(new TextEffect(this.game, this.game.width/2, this.game.height/2, "AWESOME!!!", '#ff00ff'));
            for(let i=0; i<30; i++) {
                this.game.effects.push(new Particle(this.game, this.x, this.y, '#ff3366'));
            }
        } else {
            for(let i=0; i<10; i++) {
                this.game.effects.push(new Particle(this.game, this.x, this.y, '#ffff00'));
            }
        }

        // Chain logic
        const chainRadius = this.type === 'dynamite' ? 350 : (this.type === 'detonator' ? 250 : 150);
        
        // ケーブルリンク先の起爆（距離無視）
        this.cableLinks.forEach(other => {
            if (!other.isDead) {
                this.game.effects.push(new Lightning(this.game, this.x, this.y, other.x, other.y));
                setTimeout(() => {
                    if(!this.game.isGameOver && !this.game.isClear) {
                        other.triggerExplosion(chainCount + 1);
                    }
                }, 100); 
            }
        });

        this.game.enemies.forEach(other => {
            if (other === this || other.isDead || other.type === 'insulator') return;
            
            // Dynamite explosion ignores whether other is charged or not, and ignores Hazard penalty
            if (other.isCharged || this.type === 'dynamite') {
                const dx = this.x - other.x;
                const dy = this.y - other.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                
                if (dist < chainRadius) {
                    // Draw Lightning between them
                    this.game.effects.push(new Lightning(this.game, this.x, this.y, other.x, other.y));
                    
                    // Delay execution slightly for domino effect
                    setTimeout(() => {
                        if(!game.isGameOver && !game.isClear) {
                            other.triggerExplosion(chainCount + 1);
                        }
                    }, 100); 
                }
            } else {
                // If within radius but not charged, take minor damage
                const dx = this.x - other.x;
                const dy = this.y - other.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                if(dist < chainRadius / 2) {
                    other.hp -= 5;
                    if(other.hp <= 0) other.die();
                }
            }
        });
    }

    draw(ctx) {
        ctx.shadowBlur = this.isCharged ? 15 : 0;
        ctx.shadowColor = '#ffff00';
        
        ctx.lineWidth = 2;
        
        if (this.type === 'normal') {
            // Blue Cube (Cyan Square)
            ctx.strokeStyle = '#00e5ff';
            ctx.fillStyle = 'rgba(0, 229, 255, 0.2)';
            ctx.beginPath();
            ctx.rect(this.x - 12, this.y - 12, 24, 24);
            ctx.fill();
            ctx.stroke();
        } else if (this.type === 'insulator') {
            // Gray Hexagon
            ctx.strokeStyle = '#888';
            ctx.fillStyle = 'rgba(136, 136, 136, 0.2)';
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const angle = i * Math.PI / 3;
                const vx = this.x + 15 * Math.cos(angle);
                const vy = this.y + 15 * Math.sin(angle);
                if (i === 0) ctx.moveTo(vx, vy);
                else ctx.lineTo(vx, vy);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else if (this.type === 'hazard') {
            // Magenta Tetrahedron (Triangle)
            ctx.strokeStyle = '#ff3366';
            ctx.fillStyle = 'rgba(255, 51, 102, 0.2)';
            ctx.beginPath();
            ctx.moveTo(this.x, this.y - 15);
            ctx.lineTo(this.x - 15, this.y + 12);
            ctx.lineTo(this.x + 15, this.y + 12);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else if (this.type === 'detonator') {
            // Detonator (Red Diamond)
            ctx.strokeStyle = '#ff3366';
            ctx.fillStyle = 'rgba(255, 51, 102, 0.2)';
            ctx.beginPath();
            ctx.moveTo(this.x, this.y - 15);
            ctx.lineTo(this.x + 15, this.y);
            ctx.lineTo(this.x, this.y + 15);
            ctx.lineTo(this.x - 15, this.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else if (this.type === 'dynamite') {
            // Dynamite (Flashy Diamond)
            ctx.strokeStyle = '#ff00ff';
            ctx.fillStyle = 'rgba(255, 0, 255, 0.5)';
            ctx.beginPath();
            ctx.moveTo(this.x, this.y - 18);
            ctx.lineTo(this.x + 18, this.y);
            ctx.lineTo(this.x, this.y + 18);
            ctx.lineTo(this.x - 18, this.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            
            // "DYNAMITE" text indicator
            ctx.fillStyle = '#fff';
            ctx.font = '8px Orbitron';
            ctx.fillText("BOMB", this.x - 12, this.y + 3);
        }

        if (this.isCharged) {
            ctx.strokeStyle = '#ffff00';
            if (this.type === 'hazard') ctx.strokeStyle = '#ff0000'; // hazardが帯電していると警告色
            ctx.lineWidth = 2;
            
            // Random sparks
            if(Math.random()<0.3) {
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius + 5 + Math.random()*5, 0, Math.PI * 2);
                ctx.stroke();
            }

            // Hazard warning counter
            if (this.type === 'hazard') {
                ctx.fillStyle = '#ff0000';
                ctx.font = '12px Orbitron';
                ctx.fillText(Math.ceil((180 - this.hazardTimer)/60), this.x - 5, this.y - 20);
            }
        }
        
        if (this.cableLinks.length > 0) {
            ctx.strokeStyle = 'rgba(191, 255, 0, 0.5)';
            ctx.lineWidth = 2;
            this.cableLinks.forEach(target => {
                if (!target.isDead) {
                    ctx.beginPath();
                    ctx.moveTo(this.x, this.y);
                    ctx.lineTo(target.x, target.y);
                    ctx.stroke();
                }
            });
            
            ctx.strokeStyle = '#bfff00';
            ctx.lineWidth = 2;
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#bfff00';
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius + 15, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#bfff00';
            ctx.font = '10px Orbitron';
            ctx.fillText("LINK", this.x - 12, this.y - 25);
        }
        ctx.shadowBlur = 0;
    }
}

// Effects
class Particle {
    constructor(game, x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.vx = (Math.random() - 0.5) * 10;
        this.vy = (Math.random() - 0.5) * 10;
        this.life = 1.0;
        this.isDead = false;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= 0.05;
        if (this.life <= 0) this.isDead = true;
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.life;
        ctx.fillRect(this.x, this.y, 4, 4);
        ctx.globalAlpha = 1.0;
    }
}

class RingEffect {
    constructor(game, x, y, maxRadius) {
        this.x = x;
        this.y = y;
        this.radius = 10;
        this.maxRadius = maxRadius;
        this.isDead = false;
        this.color = '#ffff00';
    }

    update() {
        this.radius += 15; // expand fast
        if (this.radius > this.maxRadius) this.isDead = true;
    }

    draw(ctx) {
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 4 * (1 - this.radius / this.maxRadius);
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.stroke();
        
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1;
    }
}

class Lightning {
    constructor(game, x1, y1, x2, y2) {
        this.game = game;
        this.x1 = x1;
        this.y1 = y1;
        this.x2 = x2;
        this.y2 = y2;
        this.life = 1.0;
        this.isDead = false;
    }

    update() {
        this.life -= 0.1;
        if (this.life <= 0) this.isDead = true;
    }

    draw(ctx) {
        ctx.strokeStyle = '#ffff00';
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#ffff00';
        ctx.lineWidth = 3 * this.life;
        
        ctx.beginPath();
        ctx.moveTo(this.x1, this.y1);
        
        // Jagged line
        const dx = this.x2 - this.x1;
        const dy = this.y2 - this.y1;
        const dist = Math.sqrt(dx*dx + dy*dy);
        const steps = Math.floor(dist / 20);
        
        for (let i = 1; i < steps; i++) {
            const p = i / steps;
            const nx = this.x1 + dx * p + (Math.random() - 0.5) * 30;
            const ny = this.y1 + dy * p + (Math.random() - 0.5) * 30;
            ctx.lineTo(nx, ny);
        }
        
        ctx.lineTo(this.x2, this.y2);
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

class TextEffect {
    constructor(game, x, y, text, color) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.color = color;
        this.life = 1.0;
        this.vy = -2;
        this.isDead = false;
    }

    update() {
        this.y += this.vy;
        this.life -= 0.02;
        if(this.life <= 0) this.isDead = true;
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.life;
        ctx.font = 'bold 20px Orbitron';
        ctx.textAlign = 'center';
        ctx.fillText(this.text, this.x, this.y);
        ctx.globalAlpha = 1.0;
    }
}
