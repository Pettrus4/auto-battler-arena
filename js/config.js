export const TEAM_STYLES = {
    A: { accentColor: '#38bdf8', glowColor: '#93c5fd' },
    B: { accentColor: '#fb7185', glowColor: '#fca5a5' }
};

export const CLASSES = {
    Tank: {
        color: '#f97316',
        maxHp: 175,
        damage: 13,
        speed: 1.55,
        mass: 2.0,
        radius: 22,
        cooldown: 4.8,
        abilityName: 'Fortress Guard',
        weaponReach: 18,
        weaponRadius: 8,
        weaponCooldown: 0.55
    },
    Assassin: {
        color: '#a855f7',
        maxHp: 82,
        damage: 18,
        speed: 3.35,
        mass: 0.8,
        radius: 14,
        cooldown: 3.4,
        abilityName: 'Phase Dash',
        weaponReach: 14,
        weaponRadius: 6,
        weaponCooldown: 0.31
    },
    Mage: {
        color: '#0ea5e9',
        maxHp: 100,
        damage: 15,
        speed: 2.2,
        mass: 1.0,
        radius: 16,
        cooldown: 4.5,
        abilityName: 'Fireball Volley',
        weaponReach: 17,
        weaponRadius: 7,
        weaponCooldown: 0.47
    },
    Witch: {
        color: '#7c3aed',
        maxHp: 96,
        damage: 11,
        speed: 2.35,
        mass: 0.95,
        radius: 15,
        cooldown: 5.3,
        abilityName: 'Shadow Ritual',
        weaponReach: 16,
        weaponRadius: 6,
        weaponCooldown: 0.42
    },
    Skeleton: {
        color: '#d1d5db',
        maxHp: 10,
        damage: 6,
        speed: 2.75,
        mass: 0.55,
        radius: 10,
        cooldown: 999,
        abilityName: 'Undead Rush',
        weaponReach: 11,
        weaponRadius: 4,
        weaponCooldown: 0.45,
        summonOnly: true
    },
    Healer: {
        color: '#22c55e',
        maxHp: 110,
        damage: 8,
        speed: 2.45,
        mass: 1.0,
        radius: 16,
        cooldown: 5.8,
        abilityName: 'Vitality Pulse',
        weaponReach: 15,
        weaponRadius: 7,
        weaponCooldown: 0.5
    },
    Ranger: {
        color: '#facc15',
        maxHp: 92,
        damage: 12,
        speed: 2.8,
        mass: 0.9,
        radius: 15,
        cooldown: 4.7,
        abilityName: 'Piercing Shot',
        weaponReach: 18,
        weaponRadius: 6,
        weaponCooldown: 0.38
    },
    Berserker: {
        color: '#ef4444',
        maxHp: 135,
        damage: 15,
        speed: 2.3,
        mass: 1.3,
        radius: 18,
        cooldown: 6.2,
        abilityName: 'Blood Fury',
        weaponReach: 16,
        weaponRadius: 8,
        weaponCooldown: 0.4
    }
};
