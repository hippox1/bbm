import { world, system, Player, CustomCommandStatus, CommandPermissionLevel } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

/* ============================================================
   CUSTOM COMMANDS (unchanged)
   ============================================================ */
system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerCommand(
        {
            name: "bbm:hub",
            description: "Teleports you to the hub",
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: true,
        },
        ({ sourceEntity: player }) => {
            if (!(player instanceof Player)) {
                return { status: CustomCommandStatus.Failure, message: "§cOnly players can use this command" };
            }
            system.run(() => hub(player));
            return { status: CustomCommandStatus.Success };
        }
    );
    customCommandRegistry.registerCommand(
        {
            name: "bbm:build",
            description: "Build Mode",
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: true,
        },
        ({ sourceEntity: player }) => {
            if (!(player instanceof Player)) {
                return { status: CustomCommandStatus.Failure, message: "§cOnly players can use this command" };
            }
            system.run(() => {
                const state = getStateFor(player);
                if (state.build === false) {
                    state.build = true;
                    player.sendMessage("§6Build Mode: §rEnabled");
                } else {
                    state.build = false;
                    player.sendMessage("§6Build Mode: §rDisabled");
                }
            });
            return { status: CustomCommandStatus.Success };
        }
    );
    customCommandRegistry.registerCommand(
        {
            name: "bbm:gm",
            description: "Quick Gamemode Change",
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: true,
        },
        ({ sourceEntity: player }) => {
            if (!(player instanceof Player)) {
                return { status: CustomCommandStatus.Failure, message: "§cOnly players can use this command" };
            }
            system.run(() => toggleGameMode(player));
            return { status: CustomCommandStatus.Success };
        }
    );
    customCommandRegistry.registerCommand(
        {
            name: "bbm:fly",
            description: "Toggle Fly Mode",
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: true,
        },
        ({ sourceEntity: player }) => {
            if (!(player instanceof Player)) {
                return { status: CustomCommandStatus.Failure, message: "§cOnly players can use this command" };
            }
            system.run(() => toggleFlyMode(player));
            return { status: CustomCommandStatus.Success };
        }
    );
});

/* ============================================================
   ITEM -> HANDLER MAP
   (lime_dye added for Manual Reset - new item, not a new form/button)
   ============================================================ */
const itemHandler = {
    "minecraft:book": handleNavigator,
    "minecraft:pink_dye": hub,
    "minecraft:red_dye": handleSettings,
    "minecraft:yellow_dye": toggleFlyMode,
    "minecraft:orange_dye": toggleGameMode,
    "minecraft:lime_dye": (player) => manualReset(player),
};

const starterBlock = "test:starter";
const finisherBlock = "test:finisher";
const CHECKPOINT_BLOCK = "minecraft:heavy_weighted_pressure_plate";
const TARGET_BLOCK = "test:restriction"; // fixed block type used by the placement-restriction system

const coords = {
    hub: {
        tpPos: { x: 0.5, y: 50, z: 0.5 },
        facingPos: { x: 0.5, y: 50, z: 1.5 }
    },
    map: {
        slot1: { pos: { x: 1000.5, y: 50, z: 1000.5 }, facingPos: { x: 1000.5, y: 50, z: 1001.5 } },
        slot2: { pos: { x: 2000.5, y: 50, z: 2000.5 }, facingPos: { x: 2000.5, y: 50, z: 2001.5 } },
        slot3: { pos: { x: 3000.5, y: 50, z: 3000.5 }, facingPos: { x: 3000.5, y: 50, z: 3001.5 } },
        slot4: { pos: { x: 4000.5, y: 50, z: 4000.5 }, facingPos: { x: 4000.5, y: 50, z: 4001.5 } },
        slot5: { pos: { x: 5000.5, y: 50, z: 5000.5 }, facingPos: { x: 5000.5, y: 50, z: 5001.5 } }
    }
};

const SLOT_KEYS = ["slot1", "slot2", "slot3", "slot4", "slot5"];
const FACE_OFFSETS = [
    { x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 },
    { x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 },
    { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }
];

/* ============================================================
   STATE
   ============================================================ */
const state = new Map();

function emptySlotMap(defaultValue) {
    const obj = {};
    for (const k of SLOT_KEYS) obj[k] = typeof defaultValue === "function" ? defaultValue() : defaultValue;
    return obj;
}

function getStateFor(player) {
    const key = player.name;
    if (!state.has(key)) {
        let savedMapNames = {
            worldName: "Bedrock Parkour Community",
            creator: "Unknown",
            map1: "Course 1",
            map2: "Course 2",
            map3: "Course 3",
            map4: "Course 4",
            map5: "Course 5"
        };

        let savedSettings = {
            time: "noon",
            weather: "clear",
            timerType: "realtime",
            voidLevel: 30,
            runTimeLimit: 0,
            timerStartMode: "first block placement",
            checkpointTimeLimit: 0,
            placementRestrictionEnabled: false,
            bridgeClutchLimit: 0
        };

        try {
            const storedMapNames = world.getDynamicProperty("bbm_mapNames");
            if (storedMapNames) savedMapNames = { ...savedMapNames, ...JSON.parse(storedMapNames) };
            const storedSettings = world.getDynamicProperty("bbm_settings");
            if (storedSettings) savedSettings = { ...savedSettings, ...JSON.parse(storedSettings) };
        } catch (e) {
            // ignore corrupt data, fall back to defaults
        }

        state.set(key, {
            gmc: false,
            flymode: false,
            hub: true,
            build: false,
            runState: emptySlotMap(false),
            isResetting: emptySlotMap(false),
            tickCount: emptySlotMap(0),
            timerId: emptySlotMap(null),
            startTime: emptySlotMap(null),
            mainLimitTimeoutId: emptySlotMap(null),
            checkpointLimitTimeoutId: emptySlotMap(null),
            mainLimitDeadline: emptySlotMap(null),
            checkpointLimitDeadline: emptySlotMap(null),
            checkpointTickCount: emptySlotMap(0),
            checkpoints: emptySlotMap(() => ({ activated: new Set(), latest: null })),
            bridgeSeq: emptySlotMap(null), // Bridge/Clutch block-pattern tracker per slot
            lastLocation: emptySlotMap(null),
            currentSlot: null,
            mapNames: savedMapNames,
            settings: savedSettings
        });
    }
    return state.get(key);
}

/* ============================================================
   HUB
   ============================================================ */
function hub(player) {
    player.teleport(coords.hub.tpPos, { facingLocation: coords.hub.facingPos });
    const s = getStateFor(player);

    s.hub = true;
    s.gmc = false;
    s.build = false;
    player.setGameMode("Survival");
    s.flymode = false;
    player.runCommand(`ability @s mayfly false`);

    for (const slotKey of SLOT_KEYS) {
        clearMainTimer(s, slotKey);
        clearCheckpointTimer(s, slotKey);
        if (s.timerId[slotKey]) {
            system.clearRun(s.timerId[slotKey]);
            s.timerId[slotKey] = null;
        }
        s.runState[slotKey] = false;
        s.isResetting[slotKey] = false;
        s.startTime[slotKey] = null;
        s.tickCount[slotKey] = 0;
        s.checkpoints[slotKey] = { activated: new Set(), latest: null };
        s.bridgeSeq[slotKey] = null;
        s.lastLocation[slotKey] = null;
    }

    s.currentSlot = null;
    player.runCommand("clear @s");
    system.runTimeout(() => {
        player.runCommand('replaceitem entity @s slot.hotbar 4 book');
    }, 5);
}

/* ============================================================
   PLACED-BLOCK TRACKING
   ============================================================ */
function getPlayerPlacedBlocks(player, slot) {
    const s = getStateFor(player);
    if (s.build === true) return [];
    try {
        const propKey = `bbm_placedBlocks_slot${slot}`;
        const placedBlocksStr = player.getDynamicProperty?.(propKey);
        if (typeof placedBlocksStr === 'string') return JSON.parse(placedBlocksStr);
        return [];
    } catch (err) {
        return [];
    }
}

function setPlayerPlacedBlocks(player, slot, arr) {
    const s = getStateFor(player);
    if (s.build === true) return;
    try {
        const propKey = `bbm_placedBlocks_slot${slot}`;
        player.setDynamicProperty?.(propKey, JSON.stringify(Array.isArray(arr) ? arr : []));
    } catch (err) {
        console.warn(`Failed to save placed blocks for ${player.name}:`, err);
    }
}

function addPlacedBlockForPlayer(player, slot, blockLocation, blockType) {
    const s = getStateFor(player);
    if (s.build === true) return;
    const list = getPlayerPlacedBlocks(player, slot);
    list.push({
        x: Math.floor(blockLocation.x),
        y: Math.floor(blockLocation.y),
        z: Math.floor(blockLocation.z),
        type: blockType
    });
    setPlayerPlacedBlocks(player, slot, list);
}

/**
 * Clears all player-placed blocks for a slot.
 * Uses a generator run through system.runJob so large lists don't
 * cause lag spikes, and reuses a single ticking area for consecutive
 * blocks that fall within the same local radius instead of creating
 * a brand-new ticking area per block.
 */
function clearPlacedBlocksForPlayer(player, slot) {
    const s = getStateFor(player);
    if (s.build === true) return;
    const list = getPlayerPlacedBlocks(player, slot);
    if (!Array.isArray(list) || list.length === 0) return;

    setPlayerPlacedBlocks(player, slot, []);

    const dimension = player.dimension;
    const RADIUS = 8;

    function* clearJob() {
        let activeId = null;
        let min = null, max = null;

        for (const loc of list) {
            const { x, y, z } = loc;
            const inside = min && x >= min.x && x <= max.x && y >= min.y && y <= max.y && z >= min.z && z <= max.z;

            if (!inside) {
                if (activeId) {
                    try { dimension.runCommand(`tickingarea remove ${activeId}`); } catch (e) { /* ignore */ }
                }
                activeId = `bbm_clr_${slot}_${x}_${y}_${z}`;
                min = { x: x - RADIUS, y: Math.max(y - RADIUS, -64), z: z - RADIUS };
                max = { x: x + RADIUS, y: y + RADIUS, z: z + RADIUS };
                try {
                    dimension.runCommand(`tickingarea add ${min.x} ${min.y} ${min.z} ${max.x} ${max.y} ${max.z} ${activeId}`);
                } catch (e) { /* ignore */ }
            }

            try { dimension.runCommand(`setblock ${x} ${y} ${z} air`); } catch (e) { /* ignore */ }
            yield;
        }

        if (activeId) {
            try { dimension.runCommand(`tickingarea remove ${activeId}`); } catch (e) { /* ignore */ }
        }
    }

    system.runJob(clearJob());
}

/* ============================================================
   MAIN / TARGET BLOCK CONFIG
   ============================================================ */
function getPlayerMainBlock(player, slot) {
    try {
        const saved = player.getDynamicProperty?.(`bbm_mainBlock_slot${slot}`);
        if (saved && typeof saved === 'string') return saved;
    } catch (e) { /* ignore */ }
    return 'minecraft:sandstone'; // fallback until the player has placed a block on this course
}

function setPlayerMainBlock(player, slot, blockType) {
    try {
        player.setDynamicProperty?.(`bbm_mainBlock_slot${slot}`, blockType);
    } catch (err) {
        console.warn(`Failed to save main block for ${player.name}:`, err);
    }
}

function checkAdjacentToBlockType(dimension, loc, typeId) {
    for (const off of FACE_OFFSETS) {
        try {
            const b = dimension.getBlock({ x: loc.x + off.x, y: loc.y + off.y, z: loc.z + off.z });
            if (b && b.typeId === typeId) return true;
        } catch (e) { /* ignore */ }
    }
    return false;
}

/* ============================================================
   ITEM GIVING HELPER
   ============================================================ */
function giveRunItems(player, slot) {
    const mainBlock = getPlayerMainBlock(player, slot);
    player.runCommand(`give @s ${mainBlock} 64`);
    player.runCommand('replaceitem entity @s slot.hotbar 3 lime_dye');
    player.runCommand('replaceitem entity @s slot.hotbar 5 red_dye');
    player.runCommand('replaceitem entity @s slot.hotbar 6 yellow_dye');
    player.runCommand('replaceitem entity @s slot.hotbar 7 orange_dye');
    player.runCommand('replaceitem entity @s slot.hotbar 8 pink_dye');
}

/** Used on checkpoint respawn - only the build block and the reset item, no utility dyes. */
function giveCheckpointItems(player, slot) {
    const mainBlock = getPlayerMainBlock(player, slot);
    player.runCommand(`give @s ${mainBlock} 64`);
    player.runCommand('replaceitem entity @s slot.hotbar 3 lime_dye');
}

/* ============================================================
   MAIN / CHECKPOINT TIME LIMIT TIMERS
   ============================================================ */
function clearMainTimer(s, slotKey) {
    if (s.mainLimitTimeoutId[slotKey]) {
        system.clearRun(s.mainLimitTimeoutId[slotKey]);
        s.mainLimitTimeoutId[slotKey] = null;
    }
    s.mainLimitDeadline[slotKey] = null;
}

function clearCheckpointTimer(s, slotKey) {
    if (s.checkpointLimitTimeoutId[slotKey]) {
        system.clearRun(s.checkpointLimitTimeoutId[slotKey]);
        s.checkpointLimitTimeoutId[slotKey] = null;
    }
    s.checkpointLimitDeadline[slotKey] = null;
    s.checkpointTickCount[slotKey] = 0;
}

function scheduleMainTimeLimit(player, slot) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;
    const limit = s.settings.runTimeLimit;
    clearMainTimer(s, slotKey);
    if (!limit || limit <= 0) return;
    s.mainLimitDeadline[slotKey] = Date.now() + limit * 1000;
    s.mainLimitTimeoutId[slotKey] = system.runTimeout(() => {
        if (s.runState[slotKey] && !s.isResetting[slotKey]) {
            triggerDelayedReset(
                player,
                slot,
                "§cTime Limit Reached!",
                `§cYou did not complete the course in time! (Limit: ${limit}s)`
            );
        }
    }, limit * 20);
}

function scheduleCheckpointTimeLimit(player, slot) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;
    const limit = s.settings.checkpointTimeLimit;
    clearCheckpointTimer(s, slotKey);
    if (!limit || limit <= 0) return;
    s.checkpointLimitDeadline[slotKey] = Date.now() + limit * 1000;
    s.checkpointLimitTimeoutId[slotKey] = system.runTimeout(() => {
        if (s.runState[slotKey] && !s.isResetting[slotKey]) {
            triggerDelayedReset(
                player,
                slot,
                "§cCheckpoint Limit Reached!",
                `§cYou did not reach the next checkpoint in time! (Limit: ${limit}s)`
            );
        }
    }, limit * 20);
}

/**
 * Shared "soft reset" helper for the run/checkpoint time-limit expiry
 * and the Bridge/Clutch block-limit trip.
 *
 * Instead of resetting the player instantly, this:
 *   1. Immediately locks the slot (reuses the isResetting gate so the
 *      void check, checkpoint pressure plates, and the finisher block
 *      are all ignored while we wait).
 *   2. Shows a title to the player (edit the strings passed in above
 *      to change the wording) and keeps the existing chat message.
 *   3. Clears the player's inventory right away.
 *   4. Waits 60 ticks (3 seconds).
 *   5. Runs the normal full restartRun() - teleport back to the start
 *      of the course and give the run items back.
 */
function triggerDelayedReset(player, slot, titleText, chatMessage) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;

    if (s.isResetting[slotKey]) return; // already mid reset/lockout, ignore

    clearMainTimer(s, slotKey);
    clearCheckpointTimer(s, slotKey);
    if (s.timerId[slotKey]) {
        system.clearRun(s.timerId[slotKey]);
        s.timerId[slotKey] = null;
    }

    // Lock the slot: void handling, checkpoint plates, and the finisher
    // block all check this flag and no-op while it is true.
    s.isResetting[slotKey] = true;
    s.bridgeSeq[slotKey] = null;

    player.playSound("random.anvil_land");
    player.onScreenDisplay.setTitle(titleText);
    if (chatMessage) player.sendMessage(chatMessage);

    player.runCommand('clear @s');

    system.runTimeout(() => {
        s.isResetting[slotKey] = false;
        restartRun(player, slot, null);
    }, 60);
}

/* ============================================================
   RUN LIFECYCLE
   ============================================================ */
function startRun(player, slot) {
    const s = getStateFor(player);
    if (s.build === true) return;
    const slotKey = `slot${slot}`;

    if (s.runState[slotKey] || s.isResetting[slotKey]) return;

    s.startTime[slotKey] = Date.now();
    s.runState[slotKey] = true;
    s.tickCount[slotKey] = 0;

    player.playSound("random.click");
    player.runCommand('clear @s orange_dye');
    player.runCommand('clear @s yellow_dye');
    player.runCommand('clear @s red_dye');
    player.runCommand('clear @s pink_dye');

    const timerType = s.settings.timerType;

    s.timerId[slotKey] = system.runInterval(() => {
        let elapsed;
        if (timerType === 'tick based') {
            s.tickCount[slotKey]++;
            s.checkpointTickCount[slotKey]++;
            elapsed = (s.tickCount[slotKey] / 20).toFixed(2);
        } else {
            elapsed = ((Date.now() - s.startTime[slotKey]) / 1000).toFixed(2);
        }

        let text = `§6Time: §r${elapsed}`;

        const mainDeadline = s.mainLimitDeadline[slotKey];
        if (mainDeadline) {
            let remain;
            if (timerType === 'tick based') {
                const limitTicks = s.settings.runTimeLimit * 20;
                remain = Math.max(0, (limitTicks - s.tickCount[slotKey]) / 20).toFixed(2);
            } else {
                remain = Math.max(0, (mainDeadline - Date.now()) / 1000).toFixed(2);
            }
            text += ` §7| §cRun Limit: §r${remain}`;
        }

        const cpDeadline = s.checkpointLimitDeadline[slotKey];
        if (cpDeadline) {
            let remain;
            if (timerType === 'tick based') {
                const limitTicks = s.settings.checkpointTimeLimit * 20;
                remain = Math.max(0, (limitTicks - s.checkpointTickCount[slotKey]) / 20).toFixed(2);
            } else {
                remain = Math.max(0, (cpDeadline - Date.now()) / 1000).toFixed(2);
            }
            text += ` §7| §eCheckpoint: §r${remain}`;
        }

        player.onScreenDisplay.setActionBar(text);
    });

    scheduleMainTimeLimit(player, slot);
}

function stopRun(player, slot) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;

    if (!s.runState[slotKey] && !s.isResetting[slotKey]) return;

    clearMainTimer(s, slotKey);
    clearCheckpointTimer(s, slotKey);

    if (s.timerId[slotKey]) {
        system.clearRun(s.timerId[slotKey]);
        s.timerId[slotKey] = null;
    }

    let elapsed;
    const timerType = s.settings.timerType;
    if (timerType === 'tick based') {
        elapsed = (s.tickCount[slotKey] / 20).toFixed(2);
    } else {
        const elapsedMs = Date.now() - (s.startTime[slotKey] || Date.now());
        elapsed = (elapsedMs / 1000).toFixed(2);
    }

    s.runState[slotKey] = false;
    s.isResetting[slotKey] = true;
    s.checkpoints[slotKey] = { activated: new Set(), latest: null }; // NEW: clear immediately
    s.bridgeSeq[slotKey] = null;

    const mapName = s.mapNames[`map${slot}`];

    player.playSound("random.levelup");
    player.onScreenDisplay.setTitle(`§6Time: §r${elapsed}`);
    system.runTimeout(() => {
        player.onScreenDisplay.setActionBar(`§6Time: §r${elapsed}`);
    }, 1);

    player.sendMessage(`§8--------------------------`);
    player.sendMessage(`§6${player.name} §rfinished §6${mapName}`);
    player.sendMessage(`§6Time: §r${elapsed}s §7(${timerType})`);
    player.sendMessage(`§8--------------------------`);

    player.runCommand('clear @s');

    system.runTimeout(() => {
        const mapCoords = coords.map[`slot${slot}`];
        player.teleport(mapCoords.pos, { facingLocation: mapCoords.facingPos });
        clearPlacedBlocksForPlayer(player, slot);
        giveRunItems(player, slot);
        s.isResetting[slotKey] = false;
        s.lastLocation[slotKey] = { x: mapCoords.pos.x, y: mapCoords.pos.y, z: mapCoords.pos.z };
    }, 60);

    s.startTime[slotKey] = null;
    s.tickCount[slotKey] = 0;
}

/**
 * Respawn used when the player falls into the void WITHOUT an
 * active checkpoint (existing behaviour, kept for that case).
 */
function respawnRun(player, slot) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;

    clearMainTimer(s, slotKey);
    clearCheckpointTimer(s, slotKey);
    if (s.timerId[slotKey]) {
        system.clearRun(s.timerId[slotKey]);
        s.timerId[slotKey] = null;
    }

    s.runState[slotKey] = false;
    s.startTime[slotKey] = null;
    s.tickCount[slotKey] = 0;
    s.checkpoints[slotKey] = { activated: new Set(), latest: null };
    s.bridgeSeq[slotKey] = null;
    s.isResetting[slotKey] = true;

    player.playSound("random.click");

    const mapCoords = coords.map[`slot${slot}`];
    player.teleport(mapCoords.pos, { facingLocation: mapCoords.facingPos });

    clearPlacedBlocksForPlayer(player, slot);
    player.runCommand('clear @s');

    system.runTimeout(() => {
        s.isResetting[slotKey] = false;
        s.lastLocation[slotKey] = { x: mapCoords.pos.x, y: mapCoords.pos.y, z: mapCoords.pos.z };
        giveRunItems(player, slot);
        system.runTimeout(() => {
            player.onScreenDisplay.setActionBar(`§6Reset!`);
        }, 1);
    }, 1);
}

/**
 * Teleport the player back to their latest activated checkpoint
 * without touching the run/checkpoint timers or clearing placed
 * blocks - the run continues.
 */
function checkpointRespawn(player, slot) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;
    const cp = s.checkpoints[slotKey];
    if (!cp || !cp.latest) return;

    s.isResetting[slotKey] = true;
    s.bridgeSeq[slotKey] = null;
    player.playSound("random.click");
    player.teleport(cp.latest);
    clearPlacedBlocksForPlayer(player, slot);
    player.runCommand('clear @s');

    system.runTimeout(() => {
        s.isResetting[slotKey] = false;
        giveCheckpointItems(player, slot);
    }, 1);
}

/**
 * Full run restart: used for main-time-limit expiry, checkpoint-time-limit
 * expiry, and manual reset. Resets everything about the current attempt
 * and starts a fresh one from the beginning of the course.
 */
function restartRun(player, slot, message) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;

    clearMainTimer(s, slotKey);
    clearCheckpointTimer(s, slotKey);
    if (s.timerId[slotKey]) {
        system.clearRun(s.timerId[slotKey]);
        s.timerId[slotKey] = null;
    }

    s.runState[slotKey] = false;
    s.startTime[slotKey] = null;
    s.tickCount[slotKey] = 0;
    s.checkpoints[slotKey] = { activated: new Set(), latest: null };
    s.bridgeSeq[slotKey] = null;
    s.isResetting[slotKey] = true;

    if (message) player.sendMessage(message);
    player.playSound("random.click");

    const mapCoords = coords.map[slotKey];
    player.teleport(mapCoords.pos, { facingLocation: mapCoords.facingPos });

    clearPlacedBlocksForPlayer(player, slot);
    player.runCommand('clear @s');

    system.runTimeout(() => {
        s.isResetting[slotKey] = false;
        s.lastLocation[slotKey] = { x: mapCoords.pos.x, y: mapCoords.pos.y, z: mapCoords.pos.z };
        giveRunItems(player, slot);
        player.onScreenDisplay.setActionBar(`§6Reset!`);
    }, 5);
}

/** Item-triggered manual reset (lime_dye). */
function manualReset(player) {
    const s = getStateFor(player);
    if (s.hub === true || !s.currentSlot) {
        player.sendMessage(`§cYou must be on a course to reset.`);
        return;
    }
    restartRun(player, s.currentSlot, `§6Course reset!`);
}

/* ============================================================
   PLAYER SPAWN
   ============================================================ */
world.afterEvents.playerSpawn.subscribe(evd => {
    if (!evd.initialSpawn) return;
    const player = evd.player;
    const playerState = getStateFor(player);
    hub(player);
    player.sendMessage('§8--------------------------');
    player.sendMessage(`§6${playerState.mapNames.worldName}`);
    player.sendMessage(`§6  - Creator: §r${playerState.mapNames.creator}`);
    player.sendMessage('§6  - Manager: §rOinkster');
    player.sendMessage('§6  - Developer: §rhippox1');
    player.sendMessage('§6  - Server: §rdiscord.gg/RJmRsRAPMZ');
    player.sendMessage('§8--------------------------');
});

/* ============================================================
   GAMEMODE / FLY TOGGLES
   ============================================================ */
function toggleGameMode(player) {
    const s = getStateFor(player);
    if (!s.gmc) {
        player.setGameMode("Creative");
        s.gmc = true;
        player.sendMessage("§6Gamemode: §rCreative");
    } else {
        player.setGameMode("Survival");
        s.gmc = false;
        player.sendMessage("§6Gamemode: §rSurvival");
    }
}

function toggleFlyMode(player) {
    const s = getStateFor(player);
    if (s.flymode === false) {
        player.runCommand(`ability @s mayfly true`);
        player.sendMessage("§6Fly mode: §rEnabled");
        s.flymode = true;
    } else {
        player.runCommand(`ability @s mayfly false`);
        player.sendMessage("§6Fly mode: §rDisabled");
        s.flymode = false;
    }
}

/* ============================================================
   FORMS (Navigator / Play / Edit unchanged in structure & naming)
   ============================================================ */
function handleNavigator(player) {
    const navForm = new ActionFormData();
    navForm.title("dui_navigation_form;Navigator");
    navForm.button("Play Courses", "textures/dui/images/navigator/play.png");
    navForm.button("Edit Courses", "textures/dui/images/navigator/edit.png");
    navForm.button("Settings", "textures/dui/images/navigator/settings.png");
    navForm.button("Sign", "textures/dui/images/navigator/sign.png");
    navForm.show(player).then(res => {
        if (res.canceled) return;
        switch (res.selection) {
            case 0: handlePlay(player); break;
            case 1: handleEditMap(player); break;
            case 2: handleSettings(player); break;
            case 3: handleSign(player); break;
        }
    });
}

function handlePlay(player) {
    const playerState = getStateFor(player);
    const mapNames = playerState.mapNames;

    const playForm = new ActionFormData();
    playForm.title("dui_gamemodes_form;Select a Course");
    playForm.button(mapNames.map1, "textures/dui/images/maps/map1.png");
    playForm.button(mapNames.map2, "textures/dui/images/maps/map2.png");
    playForm.button(mapNames.map3, "textures/dui/images/maps/map3.png");
    playForm.button(mapNames.map4, "textures/dui/images/maps/map4.png");
    playForm.button(mapNames.map5, "textures/dui/images/maps/map5.png");
    playForm.show(player).then(res => {
        if (res.canceled) return;

        playerState.hub = false;

        const slotMap = { 0: "slot1", 1: "slot2", 2: "slot3", 3: "slot4", 4: "slot5" };
        const selectedSlot = slotMap[res.selection];
        const slotNumber = res.selection + 1;
        const mapCoords = coords.map[selectedSlot];

        playerState.currentSlot = slotNumber;
        playerState.runState[selectedSlot] = false;
        playerState.startTime[selectedSlot] = null;
        playerState.checkpoints[selectedSlot] = { activated: new Set(), latest: null };
        playerState.bridgeSeq[selectedSlot] = null;
        playerState.lastLocation[selectedSlot] = { ...mapCoords.pos };
        clearMainTimer(playerState, selectedSlot);
        clearCheckpointTimer(playerState, selectedSlot);

        player.teleport(mapCoords.pos, { facingLocation: mapCoords.facingPos });

        player.runCommand("clear @s");
        clearPlacedBlocksForPlayer(player, slotNumber);
        giveRunItems(player, slotNumber);
    });
}

function handleEditMap(player) {
    const playerState = getStateFor(player);
    const mapNames = playerState.mapNames;

    const editForm = new ActionFormData();
    editForm.title("dui_gamemodes_form;Select a Course to Edit");
    editForm.button(mapNames.map1, "textures/dui/images/maps/map1.png");
    editForm.button(mapNames.map2, "textures/dui/images/maps/map2.png");
    editForm.button(mapNames.map3, "textures/dui/images/maps/map3.png");
    editForm.button(mapNames.map4, "textures/dui/images/maps/map4.png");
    editForm.button(mapNames.map5, "textures/dui/images/maps/map5.png");
    editForm.show(player).then(res => {
        if (res.canceled) return;

        const slotMap = { 0: "slot1", 1: "slot2", 2: "slot3", 3: "slot4", 4: "slot5" };
        const selectedSlot = slotMap[res.selection];
        const slotNumber = res.selection + 1;
        const mapCoords = coords.map[selectedSlot];

        playerState.currentSlot = slotNumber;
        playerState.hub = false;
        playerState.build = true;

        player.teleport(mapCoords.pos, { facingLocation: mapCoords.facingPos });

        player.setGameMode("Creative");
        playerState.gmc = true;

        player.runCommand(`ability @s mayfly true`);
        playerState.flymode = true;

        player.runCommand("clear @s");
        system.runTimeout(() => {
            player.runCommand(`give @s ${starterBlock} 64`);
            player.runCommand(`give @s ${finisherBlock} 64`);
            player.runCommand(`give @s ${CHECKPOINT_BLOCK} 64`);
            player.runCommand(`give @s ${TARGET_BLOCK} 64`);
            player.runCommand('replaceitem entity @s slot.hotbar 8 pink_dye');
            player.sendMessage(`§6Editing: §r${mapNames[`map${slotNumber}`]}`);
            player.sendMessage("§6Instructions:");
            player.sendMessage("   - Place the Starter block for the start line (Optional)");
            player.sendMessage("   - Place the Finisher block for the finish line");
            player.sendMessage(`   - Place Restriction blocks for the placement-restriction system (Optional)`);
            player.sendMessage("   - Place Checkpoint (Plate) for checkpoints");
        }, 5);
    });
}

function handleSettings(player) {
    const playerState = getStateFor(player);
    const settings = playerState.settings;

    const settingsForm = new ModalFormData();
    settingsForm.title("dui_modal_form;Settings");

    const timeOptions = ["day", "noon", "sunset", "night", "midnight"];
    settingsForm.dropdown("Select Time", timeOptions, { defaultValueIndex: Math.max(0, timeOptions.indexOf(settings.time)) });

    const weatherOptions = ["clear", "rain"];
    settingsForm.dropdown("Weather", weatherOptions, { defaultValueIndex: Math.max(0, weatherOptions.indexOf(settings.weather)) });

    const timerOptions = ["realtime", "tick based"];
    settingsForm.dropdown("Timer Type", timerOptions, { defaultValueIndex: Math.max(0, timerOptions.indexOf(settings.timerType)) });

    settingsForm.slider("Void Level", 0, 30, { defaultValue: settings.voidLevel, valueStep: 5 });

    // --- New settings ---
    settingsForm.slider("Run Time Limit (0 = off)", 0, 120, { defaultValue: settings.runTimeLimit ?? 0, valueStep: 5 });

    const timerStartOptions = ["first block placement", "first player movement"];
    settingsForm.dropdown("Run Timer Starts On", timerStartOptions, {
        defaultValueIndex: Math.max(0, timerStartOptions.indexOf(settings.timerStartMode))
    });

    settingsForm.slider("Checkpoint Time Limit (0 = off)", 0, 120, { defaultValue: settings.checkpointTimeLimit ?? 0, valueStep: 5 });

    settingsForm.toggle("Enable Block Placement Restrictions", { defaultValue: settings.placementRestrictionEnabled ?? false });

    settingsForm.slider("Bridge/Clutch Block Limit (0 = off)", 0, 10, { defaultValue: settings.bridgeClutchLimit ?? 0, valueStep: 1 });

    settingsForm.show(player).then(res => {
        if (res.canceled) return;

        const newTime = timeOptions[res.formValues[0]];
        const newWeather = weatherOptions[res.formValues[1]];
        const newTimerType = timerOptions[res.formValues[2]];
        const newVoidLevel = res.formValues[3];
        const newRunTimeLimit = res.formValues[4];
        const newTimerStartMode = timerStartOptions[res.formValues[5]];
        const newCheckpointTimeLimit = res.formValues[6];
        const newPlacementRestrictionEnabled = !!res.formValues[7];
        const newBridgeClutchLimit = res.formValues[8];

        settings.time = newTime;
        settings.weather = newWeather;
        settings.timerType = newTimerType;
        settings.voidLevel = newVoidLevel;
        settings.runTimeLimit = newRunTimeLimit;
        settings.timerStartMode = newTimerStartMode;
        settings.checkpointTimeLimit = newCheckpointTimeLimit;
        settings.placementRestrictionEnabled = newPlacementRestrictionEnabled;
        settings.bridgeClutchLimit = newBridgeClutchLimit;

        world.setDynamicProperty("bbm_settings", JSON.stringify(settings));

        const timeCommands = {
            "day": "time set day", "noon": "time set noon", "sunset": "time set sunset",
            "night": "time set night", "midnight": "time set midnight"
        };
        const weatherCommands = { "clear": "weather clear", "rain": "weather rain" };

        player.runCommand(timeCommands[newTime]);
        player.runCommand(weatherCommands[newWeather]);

        player.sendMessage("§6Settings updated successfully!");
    });
}

function handleSign(player) {
    const playerState = getStateFor(player);
    const mapNames = playerState.mapNames;

    const signForm = new ModalFormData();
    signForm.title("dui_modal_form;Signing Names");

    signForm.textField("World Name", "Enter world name", { defaultValue: mapNames.worldName });
    signForm.textField("Creator Name", "Enter creator name", { defaultValue: mapNames.creator });
    signForm.textField("Map 1 Name", "Course 1", { defaultValue: mapNames.map1 });
    signForm.textField("Map 2 Name", "Course 2", { defaultValue: mapNames.map2 });
    signForm.textField("Map 3 Name", "Course 3", { defaultValue: mapNames.map3 });
    signForm.textField("Map 4 Name", "Course 4", { defaultValue: mapNames.map4 });
    signForm.textField("Map 5 Name", "Course 5", { defaultValue: mapNames.map5 });

    signForm.show(player).then(res => {
        if (res.canceled) return;

        mapNames.worldName = res.formValues[0] || "Bedrock Parkour Community";
        mapNames.creator = res.formValues[1] || "Unknown";
        mapNames.map1 = res.formValues[2] || "Course 1";
        mapNames.map2 = res.formValues[3] || "Course 2";
        mapNames.map3 = res.formValues[4] || "Course 3";
        mapNames.map4 = res.formValues[5] || "Course 4";
        mapNames.map5 = res.formValues[6] || "Course 5";

        world.setDynamicProperty("bbm_mapNames", JSON.stringify(mapNames));

        player.sendMessage("§6Map names updated successfully!");
    });
}

/* ============================================================
   BLOCK BREAK - unchanged (blocked outside build mode)
   ============================================================ */
world.beforeEvents.playerBreakBlock.subscribe(evd => {
    const player = evd.player;
    const s = getStateFor(player);
    if (s.build === false) evd.cancel = true;
});

/* ============================================================
   BRIDGE / CLUTCH BLOCK LIMIT
   Tracks a running sequence of the player's own placed (main)
   blocks per slot. The first placed block starts the sequence at
   1. The 2nd placement records a direction. The 3rd placement
   locks in whether the pattern is "straight" (same direction every
   time) or "zigzag" (alternating between the two directions seen
   so far). Every following block must match the locked pattern to
   keep incrementing the counter; anything else breaks the sequence
   back to 1, with the new block becoming the new starting block.
   Exceeding the player's slider setting triggers triggerDelayedReset.
   ============================================================ */
function checkBridgeClutch(player, slot, loc) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;
    const limit = s.settings.bridgeClutchLimit;
    if (!limit || limit <= 0) return;

    const cur = { x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z) };
    let seq = s.bridgeSeq[slotKey];

    // No active sequence yet - this block starts a new one.
    if (!seq) {
        s.bridgeSeq[slotKey] = { last: cur, prevDir: null, pattern: null, zigDirs: null, zigIndex: 0, count: 1 };
        return;
    }

    const dx = cur.x - seq.last.x;
    const dy = cur.y - seq.last.y;
    const dz = cur.z - seq.last.z;
    const isAdjacent = FACE_OFFSETS.some(o => o.x === dx && o.y === dy && o.z === dz);

    // Not placed directly next to the previous block in the sequence -
    // pattern breaks, this block becomes the new starting block.
    if (!isAdjacent) {
        s.bridgeSeq[slotKey] = { last: cur, prevDir: null, pattern: null, zigDirs: null, zigIndex: 0, count: 1 };
        return;
    }

    const dirKey = `${dx},${dy},${dz}`;

    if (seq.count === 1) {
        // Second block in the sequence: just record the direction taken.
        seq.last = cur;
        seq.prevDir = dirKey;
        seq.count = 2;
    } else if (!seq.pattern) {
        // Third block: this determines whether the pattern is straight
        // (same direction again) or zigzag (a different direction, which
        // then becomes the alternate direction to expect going forward).
        if (dirKey === seq.prevDir) {
            seq.pattern = "straight";
        } else {
            seq.pattern = "zigzag";
            seq.zigDirs = [seq.prevDir, dirKey];
            seq.zigIndex = 0; // next expected direction is zigDirs[0]
        }
        seq.last = cur;
        seq.prevDir = dirKey;
        seq.count += 1;
    } else {
        // Pattern already locked - the new block must follow it.
        let follows;
        if (seq.pattern === "straight") {
            follows = dirKey === seq.prevDir;
        } else {
            const expected = seq.zigDirs[seq.zigIndex % 2];
            follows = dirKey === expected;
        }

        if (!follows) {
            s.bridgeSeq[slotKey] = { last: cur, prevDir: null, pattern: null, zigDirs: null, zigIndex: 0, count: 1 };
            return;
        }

        seq.last = cur;
        seq.prevDir = dirKey;
        seq.count += 1;
        if (seq.pattern === "zigzag") seq.zigIndex += 1;
    }

    if (seq.count > limit) {
        triggerDelayedReset(
            player,
            slot,
            "§cBridge/Clutch Limit Reached!",
            `§cBridge/Clutch limit exceeded! (Max: ${limit})`
        );
    }
}

/* ============================================================
   BLOCK PLACE - stable after-event validation
   (No reliance on beforeEvents.playerPlaceBlock for cancelling.
   Invalid placements are allowed to occur and are then reverted
   to air using the stable API.)
   ============================================================ */
world.afterEvents.playerPlaceBlock.subscribe(event => {
    const block = event.block;
    const player = event.player;
    if (!block || !player) return;

    const s = getStateFor(player);
    if (s.build === true) return; // unrestricted while editing

    const currentSlot = s.currentSlot;
    if (!currentSlot || s.hub !== false) return;

    const slotKey = `slot${currentSlot}`;
    const placedType = block.typeId;
    const mainType = getPlayerMainBlock(player, currentSlot);
    const restrictionsEnabled = !!s.settings.placementRestrictionEnabled;

    if (restrictionsEnabled) {
    let valid = false;
    if (placedType === TARGET_BLOCK) {
        valid = true;
    } else if (placedType === mainType) {
        valid = checkAdjacentToBlockType(player.dimension, block.location, TARGET_BLOCK)
             || checkAdjacentToBlockType(player.dimension, block.location, mainType);
    }

    if (!valid) {
        try {
            player.dimension.setBlockType(block.location, "minecraft:air");
        } catch (e) { /* ignore */ }
        return;
    }
}

    addPlacedBlockForPlayer(player, currentSlot, block.location, placedType);
    if (placedType === mainType) setPlayerMainBlock(player, currentSlot, placedType);

    if (!s.runState[slotKey] && !s.isResetting[slotKey]) {
        startRun(player, currentSlot);
    }

    // Bridge/Clutch block limit - only tracks the player's own building
    // block, and only while actively running (not mid reset/lockout).
    if (placedType === mainType && s.runState[slotKey] && !s.isResetting[slotKey]) {
        checkBridgeClutch(player, currentSlot, block.location);
    }

    // Refill main block if running low
    // (skip while locked out - e.g. the Bridge/Clutch limit just tripped
    // and cleared the inventory on purpose; refilling here would undo that)
    if (!s.isResetting[slotKey]) {
        try {
            const inventory = player.getComponent("minecraft:inventory")?.container;
            if (inventory) {
                let blockCount = 0;
                for (let i = 0; i < inventory.size; i++) {
                    const item = inventory.getItem(i);
                    if (item && item.typeId === mainType) blockCount += item.amount;
                }
                if (blockCount < 15) {
                    player.runCommand(`give @s ${mainType} ${64 - blockCount}`);
                }
            }
        } catch (err) { /* ignore */ }
    }
});

/* ============================================================
   CHECKPOINTS - heavy weighted pressure plates via stable pressurePlatePush
   ============================================================ */
world.afterEvents.pressurePlatePush.subscribe(evd => {
    const player = evd.source;
    if (!(player instanceof Player)) return;

    const block = evd.block;
    if (!block || block.typeId !== CHECKPOINT_BLOCK) return;

    const s = getStateFor(player);
    if (s.build === true || s.hub !== false || !s.currentSlot) return;

    const slot = s.currentSlot;
    const slotKey = `slot${slot}`;

    // NEW: ignore plate hits while the player is being reset/teleported
    // back after finishing (or during any other resetting transition)
    if (s.isResetting[slotKey]) return;

    const cp = s.checkpoints[slotKey];
    const key = `${block.location.x},${block.location.y},${block.location.z}`;

    if (cp.activated.has(key)) return;

    cp.activated.add(key);
    cp.latest = {
        x: block.location.x + 0.5,
        y: block.location.y,
        z: block.location.z + 0.5
    };

    if (!s.runState[slotKey] && !s.isResetting[slotKey]) {
        startRun(player, slot);
    }

    player.playSound("random.orb");
    player.sendMessage(`§6Checkpoint reached!`);
    scheduleCheckpointTimeLimit(player, slot);
});

/* ============================================================
   ITEM USE
   ============================================================ */
world.afterEvents.itemUse.subscribe(evd => {
    const player = evd.source;
    const item = evd.itemStack;
    const handler = itemHandler[item.typeId];
    if (handler) handler(player, item, evd);
});

/* ============================================================
   MAIN TICK LOOP
   - starter/finisher block detection
   - "first player movement" run-start detection
   - void handling (checkpoint-aware)
   ============================================================ */
system.runInterval(() => {
    for (const player of world.getPlayers()) {
        const s = getStateFor(player);
        if (s.build === true) continue; // skip checks while editing

        const currentSlot = s.currentSlot;
        const slotKey = currentSlot ? `slot${currentSlot}` : null;

        if (s.hub === false && currentSlot && slotKey) {
            const baseX = Math.floor(player.location.x);
            const baseY = Math.floor(player.location.y);
            const baseZ = Math.floor(player.location.z);
            const dim = player.dimension;

            const s0 = dim.getBlock({ x: baseX, y: baseY - 1, z: baseZ });
            const s1 = dim.getBlock({ x: baseX, y: baseY, z: baseZ });
            const s2 = dim.getBlock({ x: baseX, y: baseY + 1, z: baseZ });

            if ((s0?.typeId === starterBlock || s1?.typeId === starterBlock || s2?.typeId === starterBlock) && !s.runState[slotKey] && !s.isResetting[slotKey]) {
                startRun(player, currentSlot);
            }

            if ((s0?.typeId === finisherBlock || s1?.typeId === finisherBlock || s2?.typeId === finisherBlock) && s.runState[slotKey] && !s.isResetting[slotKey]) {
                stopRun(player, currentSlot);
            }

            // "first player movement" run-start trigger
            if (!s.runState[slotKey] && !s.isResetting[slotKey] && s.settings.timerStartMode === 'first player movement') {
                const last = s.lastLocation[slotKey];
                if (last) {
                    const dx = player.location.x - last.x;
                    const dy = player.location.y - last.y;
                    const dz = player.location.z - last.z;
                    if ((dx * dx + dy * dy + dz * dz) > 0.01) { // moved more than ~0.1 blocks
                        startRun(player, currentSlot);
                    }
                }
                s.lastLocation[slotKey] = { x: player.location.x, y: player.location.y, z: player.location.z };
            }
        }

        // Void handling
        if (player.location.y < s.settings.voidLevel) {
            const isResetting = slotKey ? s.isResetting[slotKey] : false;
            if (!isResetting) {
                if (s.hub === true) {
                    hub(player);
                } else if (currentSlot) {
                    const cp = s.checkpoints[slotKey];
                    if (s.runState[slotKey] && cp && cp.latest) {
                        checkpointRespawn(player, currentSlot);
                    } else {
                        respawnRun(player, currentSlot);
                    }
                }
            }
        }
    }
});
