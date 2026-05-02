import { CLASSES, TEAM_STYLES } from './config.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const uiList = document.getElementById('entityList');
const aliveCountUI = document.getElementById('aliveCount');
const setupOverlay = document.getElementById('setupOverlay');
const setupGrid = document.getElementById('setupGrid');
const setupTotal = document.getElementById('setupTotal');
const setupWarning = document.getElementById('setupWarning');
const startBattleBtn = document.getElementById('startBattleBtn');
const restartBtn = document.getElementById('restartBtn');
const resultsOverlay = document.getElementById('resultsOverlay');
const resultsSummary = document.getElementById('resultsSummary');
const resultsWinner = document.getElementById('resultsWinner');
const resultsList = document.getElementById('resultsList');
const rematchBtn = document.getElementById('rematchBtn');
const backToSetupBtn = document.getElementById('backToSetupBtn');

let entities = [];
let particles = [];
let visualEffects = [];
let projectiles = [];
let damageNumbers = [];
let trails = [];
let lastTime = 0;
let animationFrameId;
let gameRunning = false;
let matchStartTime = 0;
let matchEndTime = 0;
let lastBattleConfig = null;
let screenShake = { x: 0, y: 0, intensity: 0 };
let comboCounter = { A: 0, B: 0, lastHitTeam: null, timer: 0 };

const distance = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const randomRange = (min, max) => Math.random() * (max - min) + min;

function getKillCreditSource(source) {
    if (!source) return null;
    if (source.className !== 'Skeleton' || source.summonerId == null) return source;
    const summoner = entities.find(ent =>
        ent.id === source.summonerId &&
        ent.team === source.team &&
        ent.className === 'Witch'
    );
    return summoner || source;
}

function addScreenShake(intensity) {
    screenShake.intensity = Math.min(screenShake.intensity + intensity, 15);
}

function addDamageNumber(x, y, amount, color, isCrit = false) {
    damageNumbers.push({
        x: x + randomRange(-10, 10),
        y: y - 10,
        text: isCrit ? Math.round(amount).toString() + '!' : Math.round(amount).toString(),
        color: color,
        life: 1.0,
        vy: -2,
        scale: isCrit ? 1.4 : 1.0
    });
}

function addTrail(entity) {
    if (entity.isDead) return;
    const speed = Math.hypot(entity.vx, entity.vy);
    if (speed < 0.5) return;
    trails.push({
        x: entity.x,
        y: entity.y,
        radius: entity.radius * 0.6,
        color: entity.color,
        teamColor: entity.teamStyle.accentColor,
        life: 1.0,
        decay: 0.06
    });
}

class Particle {
    constructor(x, y, color, speedMultiplier = 1) {
        this.x = x;
        this.y = y;
        this.color = color;
        const angle = Math.random() * Math.PI * 2;
        const speed = randomRange(1, 4) * speedMultiplier;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.life = 1.0;
        this.decay = randomRange(0.02, 0.05);
        this.radius = randomRange(2, 4);
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.98;
        this.vy *= 0.98;
        this.life -= this.decay;
    }
    draw(ctx) {
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(0, this.radius * this.life), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

class RingEffect {
    constructor(x, y, color, maxRadius = 50) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.radius = 5;
        this.maxRadius = maxRadius;
        this.life = 1.0;
        this.lineWidth = 4;
    }
    update() {
        const progress = 1 - this.life;
        this.radius = 5 + (this.maxRadius - 5) * progress;
        this.life -= 0.04;
        this.lineWidth = 4 * this.life;
    }
    draw(ctx) {
        ctx.globalAlpha = Math.max(0, this.life * 0.7);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.lineWidth;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1.0;
    }
}

class ShockwaveEffect {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.radius = 10;
        this.life = 1.0;
    }
    update() {
        this.radius += 8;
        this.life -= 0.03;
    }
    draw(ctx) {
        ctx.globalAlpha = Math.max(0, this.life * 0.5);
        const gradient = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius);
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

class Fireball {
    constructor(owner, target) {
        this.owner = owner;
        this.team = owner.team;
        this.damage = 21;
        this.radius = 8;
        this.life = 150;
        this.pierce = 1;
        this.hitTargets = new Set();
        this.fillColor = '#fb923c';
        this.strokeColor = '#fde68a';
        this.x = owner.weaponX;
        this.y = owner.weaponY;
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const dist = Math.max(0.001, Math.hypot(dx, dy));
        const speed = 7;
        this.vx = (dx / dist) * speed;
        this.vy = (dy / dist) * speed;
        this.trailTimer = 0;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life--;
        this.trailTimer++;
        if (this.trailTimer % 2 === 0) {
            particles.push(new Particle(this.x, this.y, '#fb923c', 0.3));
        }
        if (this.x < -20 || this.x > canvas.width + 20 || this.y < -20 || this.y > canvas.height + 20) {
            this.life = 0;
        }
    }
    draw(ctx) {
        ctx.save();
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#fb923c';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.fillColor;
        ctx.fill();
        ctx.strokeStyle = this.strokeColor;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
    }
}

class PiercingArrow {
    constructor(owner, target) {
        this.owner = owner;
        this.team = owner.team;
        this.damage = 16;
        this.radius = 4;
        this.life = 170;
        this.pierce = 1;
        this.hitTargets = new Set();
        this.fillColor = '#facc15';
        this.strokeColor = '#fef08a';
        this.x = owner.weaponX;
        this.y = owner.weaponY;
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const dist = Math.max(0.001, Math.hypot(dx, dy));
        const speed = 9.5;
        this.vx = (dx / dist) * speed;
        this.vy = (dy / dist) * speed;
        this.angle = Math.atan2(this.vy, this.vx);
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life--;
        if (this.x < -20 || this.x > canvas.width + 20 || this.y < -20 || this.y > canvas.height + 20) {
            this.life = 0;
        }
    }
    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#facc15';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, -4);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-6, 4);
        ctx.closePath();
        ctx.fillStyle = this.fillColor;
        ctx.fill();
        ctx.strokeStyle = this.strokeColor;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
    }
}

class ShadowBolt {
    constructor(owner, target) {
        this.owner = owner;
        this.team = owner.team;
        this.damage = 13;
        this.radius = 6;
        this.life = 155;
        this.pierce = 1;
        this.hitTargets = new Set();
        this.fillColor = '#7c3aed';
        this.strokeColor = '#c4b5fd';
        this.x = owner.weaponX;
        this.y = owner.weaponY;
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const dist = Math.max(0.001, Math.hypot(dx, dy));
        const speed = 8.2;
        this.vx = (dx / dist) * speed;
        this.vy = (dy / dist) * speed;
        this.wobble = 0;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.wobble += 0.2;
        this.x += Math.sin(this.wobble) * 0.5;
        this.life--;
        if (this.life % 3 === 0) {
            particles.push(new Particle(this.x, this.y, '#a78bfa', 0.2));
        }
        if (this.x < -20 || this.x > canvas.width + 20 || this.y < -20 || this.y > canvas.height + 20) {
            this.life = 0;
        }
    }
    draw(ctx) {
        ctx.save();
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#7c3aed';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.fillColor;
        ctx.fill();
        ctx.strokeStyle = this.strokeColor;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
    }
}

class HealingOrb {
    constructor(owner, target) {
        this.owner = owner;
        this.team = owner.team;
        this.healAmount = 16;
        this.radius = 5;
        this.life = 120;
        this.target = target;
        this.x = owner.x;
        this.y = owner.y;
        this.fillColor = '#4ade80';
        this.speed = 5;
    }
    update() {
        if (!this.target || this.target.isDead) {
            this.life = 0;
            return;
        }
        const dx = this.target.x - this.x;
        const dy = this.target.y - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
            healEntity(this.owner, this.target, this.healAmount);
            spawnParticles(this.target.x, this.target.y, '#4ade80', 8, 0.5);
            this.life = 0;
            return;
        }
        this.x += (dx / dist) * this.speed;
        this.y += (dy / dist) * this.speed;
        this.life--;
        if (this.life % 2 === 0) {
            particles.push(new Particle(this.x, this.y, '#86efac', 0.2));
        }
    }
    draw(ctx) {
        ctx.save();
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#4ade80';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.fillColor;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
    }
}

class Entity {
    constructor(id, className, team, spawnSide) {
        this.id = id;
        this.className = className;
        this.team = team;
        const stats = CLASSES[className];
        this.color = stats.color;
        this.maxHp = stats.maxHp;
        this.hp = this.maxHp;
        this.damage = stats.damage;
        this.baseSpeed = stats.speed;
        this.mass = stats.mass;
        this.radius = stats.radius;
        this.abilityCooldown = stats.cooldown;
        this.currentCooldown = randomRange(0, stats.cooldown);
        this.abilityName = stats.abilityName;
        this.weaponReach = stats.weaponReach;
        this.weaponRadius = stats.weaponRadius;
        this.weaponCooldown = stats.weaponCooldown;
        this.currentWeaponCooldown = randomRange(0, this.weaponCooldown);
        this.weaponDamageBonus = 0;
        this.weaponReachBonus = 0;
        this.weaponBuffTimer = 0;
        this.speedBonus = 0;
        this.speedBuffTimer = 0;
        this.teamStyle = TEAM_STYLES[this.team];
        this.weaponX = 0;
        this.weaponY = 0;

        this.slowTimer = 0;
        this.slowFactor = 1;
        this.stunTimer = 0;
        this.comboCount = 0;
        this.comboTimer = 0;
        this.level = 1;
        this.xp = 0;
        this.xpToNext = 50;

        const leftLimit = this.radius + 10;
        const rightLimit = canvas.width - this.radius - 10;
        if (spawnSide === 'left') this.x = randomRange(leftLimit, canvas.width * 0.45);
        else if (spawnSide === 'right') this.x = randomRange(canvas.width * 0.55, rightLimit);
        else this.x = randomRange(leftLimit, rightLimit);
        this.y = randomRange(this.radius + 10, canvas.height - this.radius - 10);
        const angle = Math.random() * Math.PI * 2;
        this.vx = Math.cos(angle) * this.baseSpeed;
        this.vy = Math.sin(angle) * this.baseSpeed;

        this.isDead = false;
        this.invulnerableTimer = 0;
        this.stats = { damageDealt: 0, damageTaken: 0, healingDone: 0, kills: 0, deathTime: null };
        this.summonerId = null;
        this.pulsePhase = Math.random() * Math.PI * 2;
        this.syncWeaponPosition();
    }

    syncWeaponPosition() {
        const dirMag = Math.hypot(this.vx, this.vy) || 1;
        const dirX = this.vx / dirMag;
        const dirY = this.vy / dirMag;
        const currentReach = this.weaponReach + this.weaponReachBonus;
        this.weaponX = this.x + dirX * (this.radius + currentReach);
        this.weaponY = this.y + dirY * (this.radius + currentReach);
    }

    update(dt) {
        if (this.isDead) return;

        this.pulsePhase += dt * 3;

        if (this.comboTimer > 0) {
            this.comboTimer -= dt;
            if (this.comboTimer <= 0) this.comboCount = 0;
        }

        if (this.slowTimer > 0) {
            this.slowTimer -= dt;
            if (this.slowTimer <= 0) this.slowFactor = 1;
        }

        if (this.stunTimer > 0) {
            this.stunTimer -= dt;
            if (this.stunTimer <= 0) this.stunTimer = 0;
        }

        if (this.invulnerableTimer > 0) this.invulnerableTimer -= dt;
        if (this.currentWeaponCooldown > 0) this.currentWeaponCooldown -= dt;
        if (this.weaponBuffTimer > 0) {
            this.weaponBuffTimer -= dt;
            if (this.weaponBuffTimer <= 0) {
                this.weaponDamageBonus = 0;
                this.weaponReachBonus = 0;
            }
        }
        if (this.speedBuffTimer > 0) {
            this.speedBuffTimer -= dt;
            if (this.speedBuffTimer <= 0) this.speedBonus = 0;
        }

        let nearestDist = Infinity;
        let nearestEnemy = null;
        let lowestHpAlly = null;
        let lowestHpRatio = 1;

        for (const other of entities) {
            if (other === this || other.isDead) continue;
            const d = distance(this.x, this.y, other.x, other.y);

            if (other.team !== this.team) {
                if (d < nearestDist) {
                    nearestDist = d;
                    nearestEnemy = other;
                }
            } else if (this.className === 'Healer') {
                const hpRatio = other.hp / other.maxHp;
                if (hpRatio < lowestHpRatio && hpRatio < 0.8) {
                    lowestHpRatio = hpRatio;
                    lowestHpAlly = other;
                }
            }
        }

        if (this.className === 'Healer' && lowestHpAlly && lowestHpRatio < 0.6) {
            const dx = lowestHpAlly.x - this.x;
            const dy = lowestHpAlly.y - this.y;
            const dist = Math.max(0.001, Math.hypot(dx, dy));
            if (dist > 50) {
                this.vx += (dx / dist) * 0.08;
                this.vy += (dy / dist) * 0.08;
            }
        } else if (nearestEnemy) {
            const dx = nearestEnemy.x - this.x;
            const dy = nearestEnemy.y - this.y;
            const dist = Math.max(0.001, Math.hypot(dx, dy));
            const aggression = this.className === 'Tank' ? 0.15 : this.className === 'Assassin' ? 0.12 : 0.1;
            this.vx += (dx / dist) * aggression;
            this.vy += (dy / dist) * aggression;

            if (this.className === 'Ranger' && dist < 100) {
                this.vx -= (dx / dist) * 0.08;
                this.vy -= (dy / dist) * 0.08;
            }
            if (this.className === 'Mage' && dist < 80) {
                this.vx -= (dx / dist) * 0.06;
                this.vy -= (dy / dist) * 0.06;
            }
        }

        if (this.stunTimer <= 0 && this.invulnerableTimer <= 0) {
            const currentSpeed = Math.hypot(this.vx, this.vy);
            const targetSpeed = (this.baseSpeed + this.speedBonus) * this.slowFactor;
            if (currentSpeed > 0) {
                this.vx = (this.vx / currentSpeed) * targetSpeed;
                this.vy = (this.vy / currentSpeed) * targetSpeed;
            }
        }

        this.x += this.vx;
        this.y += this.vy;

        if (this.x - this.radius < 0) {
            this.x = this.radius;
            this.vx *= -0.8;
        } else if (this.x + this.radius > canvas.width) {
            this.x = canvas.width - this.radius;
            this.vx *= -0.8;
        }
        if (this.y - this.radius < 0) {
            this.y = this.radius;
            this.vy *= -0.8;
        } else if (this.y + this.radius > canvas.height) {
            this.y = canvas.height - this.radius;
            this.vy *= -0.8;
        }

        this.syncWeaponPosition();

        if (this.currentCooldown > 0) this.currentCooldown -= dt;
        else this.useAbility();
        this.syncWeaponPosition();

        if (Math.hypot(this.vx, this.vy) > 1) {
            addTrail(this);
        }
    }

    addXP(amount) {
        this.xp += amount;
        while (this.xp >= this.xpToNext) {
            this.xp -= this.xpToNext;
            this.level++;
            this.xpToNext = Math.floor(this.xpToNext * 1.5);
            this.maxHp += 10;
            this.hp = Math.min(this.hp + 15, this.maxHp);
            this.damage += 2;
            this.baseSpeed += 0.1;
            visualEffects.push(new ShockwaveEffect(this.x, this.y, '#fbbf24'));
            spawnParticles(this.x, this.y, '#fbbf24', 20, 1.2);
            addDamageNumber(this.x, this.y - 20, this.level, '#fbbf24', true);
        }
    }

    useAbility() {
        this.currentCooldown = this.abilityCooldown;
        switch (this.className) {
            case 'Tank':
                this.hp = Math.min(this.maxHp, this.hp + 15);
                this.invulnerableTimer = Math.max(this.invulnerableTimer, 0.25);
                visualEffects.push(new RingEffect(this.x, this.y, this.teamStyle.glowColor, 60));
                visualEffects.push(new ShockwaveEffect(this.x, this.y, this.teamStyle.glowColor));
                for (const other of entities) {
                    if (!other.isDead && other.team !== this.team) {
                        const d = distance(this.x, this.y, other.x, other.y);
                        if (d < 80) {
                            const dx = other.x - this.x;
                            const dy = other.y - this.y;
                            const dist = Math.max(0.001, Math.hypot(dx, dy));
                            other.vx += (dx / dist) * 4;
                            other.vy += (dy / dist) * 4;
                            other.slowTimer = 1.0;
                            other.slowFactor = 0.5;
                        }
                    }
                }
                addScreenShake(3);
                break;
            case 'Assassin':
                this.vx *= 3.6;
                this.vy *= 3.6;
                this.invulnerableTimer = 0.42;
                this.speedBonus = Math.max(this.speedBonus, 1.5);
                this.speedBuffTimer = Math.max(this.speedBuffTimer, 0.8);
                spawnParticles(this.x, this.y, this.color, 15);
                visualEffects.push(new RingEffect(this.x, this.y, this.color, 40));
                break;
            case 'Mage': {
                visualEffects.push(new RingEffect(this.x, this.y, '#fb923c', 55));
                const enemies = entities
                    .filter(other => other !== this && !other.isDead && other.team !== this.team)
                    .sort((a, b) => distance(this.x, this.y, a.x, a.y) - distance(this.x, this.y, b.x, b.y))
                    .slice(0, 3);
                enemies.forEach(enemy => projectiles.push(new Fireball(this, enemy)));
                spawnParticles(this.x, this.y, '#fb923c', 18, 1.2);
                addScreenShake(2);
                break;
            }
            case 'Witch': {
                const enemies = entities
                    .filter(other => other !== this && !other.isDead && other.team !== this.team)
                    .sort((a, b) => distance(this.x, this.y, a.x, a.y) - distance(this.x, this.y, b.x, b.y))
                    .slice(0, 3);

                enemies.forEach(enemy => projectiles.push(new ShadowBolt(this, enemy)));

                const drainTarget = enemies[0];
                if (drainTarget && distance(this.x, this.y, drainTarget.x, drainTarget.y) <= 150) {
                    const beforeHp = drainTarget.hp;
                    drainTarget.takeDamage(12, this);
                    drainTarget.slowTimer = 1.5;
                    drainTarget.slowFactor = 0.6;
                    const drained = Math.max(0, beforeHp - drainTarget.hp);
                    if (drained > 0) healEntity(this, this, drained * 0.9);
                    spawnParticles(drainTarget.x, drainTarget.y, '#a78bfa', 12, 0.8);
                }

                const ownedSkeletonsAlive = entities.filter(ent =>
                    !ent.isDead &&
                    ent.className === 'Skeleton' &&
                    ent.team === this.team &&
                    ent.summonerId === this.id
                ).length;
                const summonCount = Math.max(0, Math.min(2, 4 - ownedSkeletonsAlive));
                for (let i = 0; i < summonCount; i++) {
                    const skeleton = new Entity(getNextEntityId(), 'Skeleton', this.team, 'center');
                    const spawnAngle = randomRange(0, Math.PI * 2);
                    const spawnDist = randomRange(this.radius + 14, this.radius + 28);
                    skeleton.x = Math.max(skeleton.radius, Math.min(canvas.width - skeleton.radius, this.x + Math.cos(spawnAngle) * spawnDist));
                    skeleton.y = Math.max(skeleton.radius, Math.min(canvas.height - skeleton.radius, this.y + Math.sin(spawnAngle) * spawnDist));
                    skeleton.summonerId = this.id;
                    entities.push(skeleton);
                    spawnParticles(skeleton.x, skeleton.y, '#e9d5ff', 10, 0.6);
                    visualEffects.push(new RingEffect(skeleton.x, skeleton.y, '#a78bfa', 30));
                }

                visualEffects.push(new RingEffect(this.x, this.y, '#a78bfa', 50));
                spawnParticles(this.x, this.y, '#7c3aed', 18, 1.0);
                addScreenShake(2);
                break;
            }
            case 'Skeleton':
                break;
            case 'Healer':
                healEntity(this, this, 25);
                const alliesToHeal = entities
                    .filter(other => other !== this && !other.isDead && other.team === this.team)
                    .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))
                    .slice(0, 3);
                alliesToHeal.forEach(ally => {
                    projectiles.push(new HealingOrb(this, ally));
                    spawnParticles(ally.x, ally.y, '#86efac', 5, 0.3);
                });
                visualEffects.push(new RingEffect(this.x, this.y, this.teamStyle.glowColor, 45));
                spawnParticles(this.x, this.y, '#4ade80', 18, 0.5);
                break;
            case 'Ranger': {
                const target = entities
                    .filter(other => other !== this && !other.isDead && other.team !== this.team)
                    .sort((a, b) => distance(this.x, this.y, a.x, a.y) - distance(this.x, this.y, b.x, b.y))[0];
                if (target) {
                    projectiles.push(new PiercingArrow(this, target));
                    visualEffects.push(new RingEffect(this.x, this.y, '#facc15', 35));
                    spawnParticles(this.x, this.y, '#fde047', 15, 1.0);
                }
                break;
            }
            case 'Berserker':
                this.weaponDamageBonus = Math.max(this.weaponDamageBonus, 10);
                this.speedBonus = Math.max(this.speedBonus, 1.5);
                this.weaponBuffTimer = Math.max(this.weaponBuffTimer, 2.5);
                this.speedBuffTimer = Math.max(this.speedBuffTimer, 2.5);
                visualEffects.push(new RingEffect(this.x, this.y, '#fb7185', 50));
                visualEffects.push(new ShockwaveEffect(this.x, this.y, '#ef4444'));
                spawnParticles(this.x, this.y, '#f87171', 20, 1.2);
                addScreenShake(4);
                break;
        }
    }

    takeDamage(amount, source = null) {
        if (this.isDead || this.invulnerableTimer > 0) return;
        const realAmount = Math.max(0, Math.min(this.hp, amount));
        this.hp -= realAmount;
        this.stats.damageTaken += realAmount;
        if (source && !source.isDead && source.team !== this.team) {
            source.stats.damageDealt += realAmount;
            source.comboCount++;
            source.comboTimer = 2.0;
            if (source.comboCount >= 3) {
                const bonusDamage = realAmount * 0.2 * Math.min(source.comboCount, 10);
                this.hp -= bonusDamage;
                this.stats.damageTaken += bonusDamage;
                source.stats.damageDealt += bonusDamage;
                addDamageNumber(this.x, this.y - 25, bonusDamage, '#fbbf24', true);
            }
        }
        addDamageNumber(this.x, this.y, realAmount, '#ff6b6b');
        if (this.hp <= 0) {
            this.hp = 0;
            this.isDead = true;
            this.stats.deathTime = performance.now();
            const killer = getKillCreditSource(source);
            if (killer && killer.team !== this.team && this.summonerId === null) {
                killer.stats.kills += 1;
                killer.addXP(25);
                comboCounter.lastHitTeam = killer.team;
                comboCounter[killer.team]++;
                comboCounter.timer = 3.0;
            }
            spawnParticles(this.x, this.y, this.color, 35, 2.5);
            visualEffects.push(new ShockwaveEffect(this.x, this.y, this.color));
            addScreenShake(5);
        }
    }

    draw(ctx) {
        if (this.isDead) return;

        const pulse = Math.sin(this.pulsePhase) * 0.1 + 1;
        const currentRadius = this.radius * pulse;

        if (this.slowTimer > 0) {
            ctx.globalAlpha = 0.3;
            ctx.fillStyle = '#60a5fa';
            ctx.beginPath();
            ctx.arc(this.x, this.y, currentRadius + 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1.0;
        }

        if (this.stunTimer > 0) {
            ctx.fillStyle = '#fbbf24';
            ctx.font = 'bold 12px Segoe UI';
            ctx.textAlign = 'center';
            ctx.fillText('★', this.x, this.y - currentRadius - 12);
        }

        if (this.invulnerableTimer > 0) {
            ctx.globalAlpha = 0.4 + Math.sin(this.pulsePhase * 2) * 0.2;
            ctx.beginPath();
            ctx.arc(this.x, this.y, currentRadius + 3, 0, Math.PI * 2);
            ctx.fillStyle = this.teamStyle.glowColor;
            ctx.fill();
            ctx.globalAlpha = 1.0;
        }

        ctx.save();
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, currentRadius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.strokeStyle = this.teamStyle.accentColor;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(0, currentRadius - 3), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.weaponX, this.weaponY);
        ctx.lineWidth = 3;
        ctx.strokeStyle = this.teamStyle.glowColor;
        ctx.shadowBlur = 8;
        ctx.shadowColor = this.teamStyle.glowColor;
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.beginPath();
        ctx.arc(this.weaponX, this.weaponY, this.weaponRadius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();

        const barWidth = currentRadius * 2.5;
        const barHeight = 4;
        const barX = this.x - barWidth / 2;
        const barY = this.y - currentRadius - 10;
        const hpRatio = this.hp / this.maxHp;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(barX - 1, barY - 1, barWidth + 2, barHeight + 2);

        const hpColor = hpRatio > 0.6 ? '#22c55e' : hpRatio > 0.3 ? '#f59e0b' : '#ef4444';
        ctx.fillStyle = hpColor;
        ctx.fillRect(barX, barY, barWidth * hpRatio, barHeight);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(barX, barY, barWidth, barHeight);

        if (this.level > 1) {
            ctx.fillStyle = '#fbbf24';
            ctx.font = 'bold 9px Segoe UI';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Lv' + this.level, this.x, barY - 7);
        }

        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.max(10, Math.floor(this.radius * 0.75))}px Segoe UI`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = 3;
        ctx.fillText(`${Math.ceil(this.hp)}`, this.x, this.y);
        ctx.shadowBlur = 0;
    }
}

function spawnParticles(x, y, color, count, speedMultiplier = 1) {
    for (let i = 0; i < count; i++) particles.push(new Particle(x, y, color, speedMultiplier));
}

function healEntity(healer, target, amount) {
    if (!healer || !target || target.isDead || amount <= 0) return 0;
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    const healed = target.hp - before;
    if (healed > 0) {
        healer.stats.healingDone += healed;
        addDamageNumber(target.x, target.y - 15, healed, '#4ade80');
    }
    return healed;
}

function resolveCollisions() {
    for (let i = 0; i < entities.length; i++) {
        for (let j = i + 1; j < entities.length; j++) {
            const a = entities[i];
            const b = entities[j];
            if (a.isDead || b.isDead) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minDist = a.radius + b.radius;
            if (!(dist > 0 && dist < minDist)) continue;

            const overlap = minDist - dist;
            const nx = dx / dist;
            const ny = dy / dist;
            const totalMass = a.mass + b.mass;
            const ratioA = b.mass / totalMass;
            const ratioB = a.mass / totalMass;

            a.x -= nx * overlap * ratioA;
            a.y -= ny * overlap * ratioA;
            b.x += nx * overlap * ratioB;
            b.y += ny * overlap * ratioB;

            const kx = a.vx - b.vx;
            const ky = a.vy - b.vy;
            const p = 2.0 * (nx * kx + ny * ky) / totalMass;
            const bounceStrength = 1.2;
            a.vx -= p * b.mass * nx * bounceStrength;
            a.vy -= p * b.mass * ny * bounceStrength;
            b.vx += p * a.mass * nx * bounceStrength;
            b.vy += p * a.mass * ny * bounceStrength;

            const collisionSpeed = Math.hypot(kx, ky);
            if (collisionSpeed > 2) {
                spawnParticles((a.x + b.x) / 2, (a.y + b.y) / 2, '#fff', 8, 0.8);
                addScreenShake(collisionSpeed * 0.3);
            }
        }
    }
}

function resolveWeaponHits() {
    for (const attacker of entities) {
        if (attacker.isDead || attacker.currentWeaponCooldown > 0) continue;
        for (const target of entities) {
            if (target === attacker || target.isDead || target.team === attacker.team) continue;
            const d = distance(attacker.weaponX, attacker.weaponY, target.x, target.y);
            if (d <= attacker.weaponRadius + target.radius) {
                let damage = attacker.damage + attacker.weaponDamageBonus;
                const isCrit = Math.random() < 0.15;
                if (isCrit) damage *= 1.8;
                target.takeDamage(damage, attacker);
                const knockbackDir = Math.hypot(target.x - attacker.x, target.y - attacker.y) || 1;
                const knockback = attacker.className === 'Tank' ? 5 : attacker.className === 'Berserker' ? 4 : 2.5;
                target.vx += ((target.x - attacker.x) / knockbackDir) * knockback;
                target.vy += ((target.y - attacker.y) / knockbackDir) * knockback;
                attacker.currentWeaponCooldown = attacker.weaponCooldown;
                spawnParticles(attacker.weaponX, attacker.weaponY, attacker.color, 10, 1.0);
                addScreenShake(isCrit ? 3 : 1.5);
                break;
            }
        }
    }
}

function updateProjectiles() {
    projectiles.forEach(proj => {
        if (proj.life <= 0) return;
        proj.update();
        if (proj.damage === undefined) return;
        for (const ent of entities) {
            if (ent.isDead || ent.team === proj.team) continue;
            if (proj.hitTargets && proj.hitTargets.has(ent.id)) continue;
            const d = distance(proj.x, proj.y, ent.x, ent.y);
            if (d <= proj.radius + ent.radius) {
                ent.takeDamage(proj.damage, proj.owner || null);
                if (proj.hitTargets) proj.hitTargets.add(ent.id);
                spawnParticles(proj.x, proj.y, proj.fillColor || '#fb923c', 12, 1.2);
                proj.pierce = (proj.pierce ?? 1) - 1;
                if (proj.pierce <= 0) {
                    proj.life = 0;
                    break;
                }
            }
        }
    });
    projectiles = projectiles.filter(proj => proj.life > 0);
}

function getNextEntityId() {
    if (entities.length === 0) return 1;
    return Math.max(...entities.map(ent => ent.id)) + 1;
}

function buildSetupHub() {
    setupGrid.innerHTML = '';
    const spacer = document.createElement('div');
    spacer.textContent = 'Classe';
    spacer.className = 'team-header';
    spacer.style.textAlign = 'left';
    setupGrid.appendChild(spacer);

    const headerA = document.createElement('div');
    headerA.className = 'team-header';
    headerA.textContent = 'Time A';
    setupGrid.appendChild(headerA);

    const headerB = document.createElement('div');
    headerB.className = 'team-header';
    headerB.textContent = 'Time B';
    setupGrid.appendChild(headerB);

    Object.entries(CLASSES).forEach(([className, stats]) => {
        if (stats.summonOnly) return;
        const label = document.createElement('label');
        label.className = 'setup-class';
        label.innerHTML = `<span class="dot" style="background:${stats.color}"></span><span>${className}</span>`;

        const inputA = document.createElement('input');
        inputA.type = 'number';
        inputA.min = '0';
        inputA.max = '120';
        inputA.value = '1';
        inputA.step = '1';
        inputA.dataset.className = className;
        inputA.dataset.team = 'A';
        inputA.addEventListener('input', updateHubSummary);

        const inputB = document.createElement('input');
        inputB.type = 'number';
        inputB.min = '0';
        inputB.max = '120';
        inputB.value = '1';
        inputB.step = '1';
        inputB.dataset.className = className;
        inputB.dataset.team = 'B';
        inputB.addEventListener('input', updateHubSummary);

        setupGrid.appendChild(label);
        setupGrid.appendChild(inputA);
        setupGrid.appendChild(inputB);
    });

    updateHubSummary();
}

function getBattleConfig() {
    const inputs = setupGrid.querySelectorAll('input[data-class-name][data-team]');
    const config = { A: {}, B: {} };
    inputs.forEach(input => {
        const className = input.dataset.className;
        const team = input.dataset.team;
        let amount = parseInt(input.value, 10);
        if (Number.isNaN(amount)) amount = 0;
        amount = Math.max(0, Math.min(120, amount));
        input.value = amount;
        config[team][className] = amount;
    });
    return config;
}

function updateHubSummary() {
    const config = getBattleConfig();
    const totalA = Object.values(config.A).reduce((sum, value) => sum + value, 0);
    const totalB = Object.values(config.B).reduce((sum, value) => sum + value, 0);
    const total = totalA + totalB;
    setupTotal.innerHTML = `Time A: <strong>${totalA}</strong> | Time B: <strong>${totalB}</strong> | Total: <strong>${total}</strong>`;
    if (totalA < 1 || totalB < 1) {
        setupWarning.innerText = 'Cada time precisa ter pelo menos 1 combatente.';
        return false;
    }
    setupWarning.innerText = '';
    return true;
}

function openBattleHub() {
    cancelAnimationFrame(animationFrameId);
    gameRunning = false;
    resultsOverlay.classList.add('hidden');
    setupOverlay.classList.remove('hidden');
    updateHubSummary();
}

function getAliveByTeam() {
    const aliveA = entities.filter(ent => !ent.isDead && ent.team === 'A').length;
    const aliveB = entities.filter(ent => !ent.isDead && ent.team === 'B').length;
    return { aliveA, aliveB };
}

function showPostBattleResults(winnerTeam) {
    const durationSec = Math.max(0, (matchEndTime - matchStartTime) / 1000);
    const scoreboardEntities = entities.filter(ent => !CLASSES[ent.className]?.summonOnly);
    resultsSummary.innerText = `Duração: ${durationSec.toFixed(1)}s | Combatentes: ${scoreboardEntities.length}`;
    resultsWinner.innerText = winnerTeam ? `Vencedor: Time ${winnerTeam}` : 'Empate';
    resultsWinner.style.color = winnerTeam ? TEAM_STYLES[winnerTeam].accentColor : '#f8fafc';

    const ranking = [...scoreboardEntities].sort((a, b) => {
        if (b.stats.kills !== a.stats.kills) return b.stats.kills - a.stats.kills;
        if (b.stats.damageDealt !== a.stats.damageDealt) return b.stats.damageDealt - a.stats.damageDealt;
        return b.stats.healingDone - a.stats.healingDone;
    });

    const header = `
        <div class="result-row header">
            <div class="name">Entidade</div>
            <div>Dano</div>
            <div>Cura</div>
            <div>Kills</div>
            <div>Dano Rec.</div>
            <div>Sobrevida</div>
            <div>Status</div>
        </div>
    `;
    const rows = ranking.map(ent => {
        const diedAt = ent.stats.deathTime || matchEndTime;
        const surviveSec = Math.max(0, (diedAt - matchStartTime) / 1000);
        const status = ent.isDead ? 'Morto' : 'Vivo';
        return `
            <div class="result-row" style="border-left-color:${ent.teamStyle.accentColor}">
                <div class="name">${ent.className + (ent.summonerId ? ' (Summoned)' : '')} [${ent.team}]</div>
                <div>${Math.round(ent.stats.damageDealt)}</div>
                <div>${Math.round(ent.stats.healingDone)}</div>
                <div>${ent.stats.kills}</div>
                <div>${Math.round(ent.stats.damageTaken)}</div>
                <div>${surviveSec.toFixed(1)}s</div>
                <div>${status}</div>
            </div>
        `;
    }).join('');
    resultsList.innerHTML = header + rows;
    resultsOverlay.classList.remove('hidden');
}

function endBattle(winnerTeam) {
    if (!gameRunning) return;
    gameRunning = false;
    cancelAnimationFrame(animationFrameId);
    matchEndTime = performance.now();
    showPostBattleResults(winnerTeam);
}

function createEntityCard(ent) {
    const div = document.createElement('div');
    div.className = 'entity-card';
    div.id = `card-${ent.id}`;
    div.style.borderLeftColor = ent.teamStyle.accentColor;
    div.innerHTML = `
        <div class="entity-header">
            <span>${ent.className} [${ent.team}]</span>
            <span id="hp-text-${ent.id}">${ent.hp}/${ent.maxHp}</span>
        </div>
        <div class="bar-container">
            <div class="bar-fill health-fill" id="hp-bar-${ent.id}" style="width: 100%"></div>
        </div>
        <div class="stats-row">
            <span>Ability: ${ent.abilityName}</span>
            <span id="cd-text-${ent.id}">CD: ${ent.currentCooldown.toFixed(1)}s</span>
        </div>
        <div class="bar-container" style="height: 4px;">
            <div class="bar-fill cooldown-fill" id="cd-bar-${ent.id}" style="width: 0%"></div>
        </div>
    `;
    uiList.appendChild(div);
}

function initUI() {
    uiList.innerHTML = '';
    entities.forEach(createEntityCard);
}

function updateUI() {
    if (!gameRunning) {
        aliveCountUI.innerText = 'Alive: 0';
        return;
    }
    let aliveCount = 0;
    entities.forEach(ent => {
        let card = document.getElementById(`card-${ent.id}`);
        if (!card) {
            createEntityCard(ent);
            card = document.getElementById(`card-${ent.id}`);
        }
        if (!card) return;
        const hpBar = document.getElementById(`hp-bar-${ent.id}`);
        const hpText = document.getElementById(`hp-text-${ent.id}`);
        const cdBar = document.getElementById(`cd-bar-${ent.id}`);
        const cdText = document.getElementById(`cd-text-${ent.id}`);
        if (!hpBar || !hpText || !cdBar || !cdText) return;
        if (ent.isDead) {
            if (!card.classList.contains('dead')) {
                card.classList.add('dead');
                hpBar.style.width = '0%';
                hpText.innerText = `0/${ent.maxHp}`;
            }
            return;
        }
        aliveCount++;
        hpBar.style.width = `${Math.max(0, (ent.hp / ent.maxHp) * 100)}%`;
        hpText.innerText = `${Math.floor(ent.hp)}/${ent.maxHp}`;
        cdBar.style.width = `${Math.max(0, 100 - (ent.currentCooldown / ent.abilityCooldown) * 100)}%`;
        if (ent.currentCooldown <= 0) {
            cdText.innerText = 'READY!';
            cdText.style.color = '#4ade80';
        } else {
            cdText.innerText = `CD: ${ent.currentCooldown.toFixed(1)}s`;
            cdText.style.color = '#94a3b8';
        }
    });
    aliveCountUI.innerText = `Alive: ${aliveCount}`;
}

function initGame(config) {
    cancelAnimationFrame(animationFrameId);
    entities = [];
    particles = [];
    visualEffects = [];
    projectiles = [];
    damageNumbers = [];
    trails = [];
    screenShake = { x: 0, y: 0, intensity: 0 };
    comboCounter = { A: 0, B: 0, lastHitTeam: null, timer: 0 };
    lastBattleConfig = structuredClone(config);

    let idCounter = 1;
    Object.entries(config.A).forEach(([className, amount]) => {
        for (let i = 0; i < amount; i++) entities.push(new Entity(idCounter++, className, 'A', 'left'));
    });
    Object.entries(config.B).forEach(([className, amount]) => {
        for (let i = 0; i < amount; i++) entities.push(new Entity(idCounter++, className, 'B', 'right'));
    });

    initUI();
    resultsOverlay.classList.add('hidden');
    setupOverlay.classList.add('hidden');
    gameRunning = true;
    matchStartTime = performance.now();
    lastTime = performance.now();
    gameLoop(lastTime);
}

function drawBackground() {
    const gradient = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 0, canvas.width / 2, canvas.height / 2, canvas.width * 0.7);
    gradient.addColorStop(0, '#1a1a2e');
    gradient.addColorStop(0.5, '#0f0f1a');
    gradient.addColorStop(1, '#0a0a0f');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(51, 65, 85, 0.3)';
    ctx.lineWidth = 1;
    for (let i = 0; i < canvas.width; i += 40) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, canvas.height);
        ctx.stroke();
    }
    for (let i = 0; i < canvas.height; i += 40) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(canvas.width, i);
        ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 0);
    ctx.lineTo(canvas.width / 2, canvas.height);
    ctx.stroke();
    ctx.setLineDash([]);

    if (comboCounter.timer > 0) {
        const maxCombo = Math.max(comboCounter.A, comboCounter.B);
        if (maxCombo >= 3) {
            const team = comboCounter.A > comboCounter.B ? 'A' : 'B';
            const style = TEAM_STYLES[team];
            ctx.save();
            ctx.globalAlpha = Math.min(1, comboCounter.timer / 2);
            ctx.fillStyle = style.accentColor;
            ctx.font = 'bold 24px Segoe UI';
            ctx.textAlign = 'center';
            ctx.shadowBlur = 15;
            ctx.shadowColor = style.accentColor;
            ctx.fillText(`COMBO x${maxCombo} - TIME ${team}`, canvas.width / 2, 35);
            ctx.restore();
        }
    }
}

function gameLoop(currentTime) {
    try {
        if (!gameRunning) return;
        const dt = Math.min(0.05, Math.max(0, (currentTime - lastTime) / 1000));
        lastTime = currentTime;

        if (comboCounter.timer > 0) {
            comboCounter.timer -= dt;
            if (comboCounter.timer <= 0) {
                comboCounter.A = 0;
                comboCounter.B = 0;
            }
        }

        if (screenShake.intensity > 0) {
            screenShake.x = (Math.random() - 0.5) * screenShake.intensity;
            screenShake.y = (Math.random() - 0.5) * screenShake.intensity;
            screenShake.intensity *= 0.9;
            if (screenShake.intensity < 0.5) screenShake.intensity = 0;
        }

        ctx.save();
        ctx.translate(screenShake.x, screenShake.y);

        drawBackground();

        trails = trails.filter(t => t.life > 0);
        trails.forEach(t => {
            t.life -= t.decay;
            ctx.globalAlpha = Math.max(0, t.life * 0.3);
            ctx.fillStyle = t.teamColor;
            ctx.beginPath();
            ctx.arc(t.x, t.y, Math.max(0, t.radius * t.life), 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1.0;
        });

        entities.forEach(ent => ent.update(dt));
        resolveWeaponHits();
        updateProjectiles();
        resolveCollisions();

        entities.forEach(ent => ent.draw(ctx));
        projectiles.forEach(proj => proj.draw(ctx));

        visualEffects = visualEffects.filter(eff => eff.life > 0);
        visualEffects.forEach(eff => {
            eff.update();
            eff.draw(ctx);
        });

        particles = particles.filter(p => p.life > 0);
        particles.forEach(p => {
            p.update();
            p.draw(ctx);
        });

        damageNumbers = damageNumbers.filter(dn => dn.life > 0);
        damageNumbers.forEach(dn => {
            dn.y += dn.vy;
            dn.life -= 0.025;
            ctx.globalAlpha = Math.max(0, dn.life);
            ctx.fillStyle = dn.color;
            ctx.font = `bold ${12 * dn.scale}px Segoe UI`;
            ctx.textAlign = 'center';
            ctx.shadowBlur = 4;
            ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
            ctx.fillText(dn.text, dn.x, dn.y);
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 1.0;
        });

        updateUI();
        const { aliveA, aliveB } = getAliveByTeam();
        ctx.restore();
        if (aliveA === 0 || aliveB === 0) {
            if (aliveA === aliveB) endBattle(null);
            else endBattle(aliveA > 0 ? 'A' : 'B');
            return;
        }
        animationFrameId = requestAnimationFrame(gameLoop);
    } catch (err) {
        console.error('Game loop error:', err);
        gameRunning = false;
        openBattleHub();
    }
}

export function initApp() {
    startBattleBtn.addEventListener('click', () => {
        if (!updateHubSummary()) return;
        initGame(getBattleConfig());
    });

    restartBtn.addEventListener('click', openBattleHub);

    rematchBtn.addEventListener('click', () => {
        if (!lastBattleConfig) return;
        initGame(structuredClone(lastBattleConfig));
    });

    backToSetupBtn.addEventListener('click', () => {
        resultsOverlay.classList.add('hidden');
        openBattleHub();
    });

    buildSetupHub();
    openBattleHub();
}
