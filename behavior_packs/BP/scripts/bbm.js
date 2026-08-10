import { world, system, Player, CustomCommandStatus, CommandPermissionLevel, ItemReleaseUseAfterEvent } from "@minecraft/server";
import { ActionFormData, ModalFormData, MessageFormData } from "@minecraft/server-ui";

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

const itemHandler = {
    "minecraft:book": handleNavigator,
    "minecraft:pink_dye": hub,
    "minecraft:red_dye": handleSettings,
    "minecraft:yellow_dye": toggleFlyMode,
    "minecraft:orange_dye": toggleGameMode,
}

const starterBlock = "test:starter";
const finisherBlock = "test:finisher";
const BLOCK_CHECK_OFFSETS = [0, 1];
const coords = {
    hub: {
        tpPos: {
            x: 0.5,
            y: 50,
            z: 0.5
        },
        facingPos: {
            x: 0.5,
            y: 50,
            z: 1.5
        }
    },
    map: {
        slot1: {
            pos: {
                x: 1000.5,
                y: 50,
                z: 1000.5
            },
            facingPos: {
                x: 1000.5,
                y: 50,
                z: 1001.5
            }
        },
        slot2: {
            pos: {
                x: 2000.5,
                y: 50,
                z: 2000.5
            },
            facingPos: {
                x: 2000.5,
                y: 50,
                z: 2001.5
            }
        },
        slot3: {
            pos: {
                x: 3000.5,
                y: 50,
                z: 3000.5
            },
            facingPos: {
                x: 3000.5,
                y: 50,
                z: 3001.5
            }
        },
        slot4: {
            pos: {
                x: 4000.5,
                y: 50,
                z: 4000.5
            },
            facingPos: {
                x: 4000.5,
                y: 50,
                z: 4001.5
            }
        },
        slot5: {
            pos: {
                x: 5000.5,
                y: 50,
                z: 5000.5
            },
            facingPos: {
                x: 5000.5,
                y: 50,
                z: 5001.5
            }
        }
    }
};

const state = new Map();
function getStateFor(player) {
    const key = player.name;
    if (!state.has(key)) {
        let savedMapNames = {
            worldName: "Bedrock Block Movement",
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
            voidLevel: 30
        };
        
        try {
            const storedMapNames = world.getDynamicProperty("bbm_mapNames");
            if (storedMapNames) {
                savedMapNames = JSON.parse(storedMapNames);
            }
            const storedSettings = world.getDynamicProperty("bbm_settings");
            if (storedSettings) {
                savedSettings = JSON.parse(storedSettings);
            }
        } catch (e) {
        }
        
        state.set(key, {
            gmc: false,
            flymode: false,
            hub: true,
            build: false,
            runState: {
                slot1: false,
                slot2: false,
                slot3: false,
                slot4: false,
                slot5: false
            },
            isResetting: {
                slot1: false,
                slot2: false,
                slot3: false,
                slot4: false,
                slot5: false
            },
            tickCount: {
                slot1: 0,
                slot2: 0,
                slot3: 0,
                slot4: 0,
                slot5: 0
            },
            timerId: {
                slot1: null,
                slot2: null,
                slot3: null,
                slot4: null,
                slot5: null
            },
            startTime: {  
                slot1: null,
                slot2: null,
                slot3: null,
                slot4: null,
                slot5: null
            },
            currentSlot: null,
            mapNames: savedMapNames,
            settings: savedSettings
        });
    }
    return state.get(key);
}

function hub(player) {
    player.teleport(coords.hub.tpPos, { facingLocation: coords.hub.facingPos });
    const state = getStateFor(player);
    state.hub = true;
    state.gmc = false;
    state.build = false;
    player.setGameMode("Survival");
    state.flymode = false;
    player.runCommand(`ability @s mayfly false`);
    state.runState = {
        slot1: false,
        slot2: false,
        slot3: false,
        slot4: false,
        slot5: false
    };
    state.isResetting = {
        slot1: false,
        slot2: false,
        slot3: false,
        slot4: false,
        slot5: false
    };
    state.timerId = {
        slot1: null,
        slot2: null,
        slot3: null,
        slot4: null,
        slot5: null
    };
    state.startTime = {
        slot1: null,
        slot2: null,
        slot3: null,
        slot4: null,
        slot5: null
    };
    state.tickCount = {
        slot1: 0,
        slot2: 0,
        slot3: 0,
        slot4: 0,
        slot5: 0
    };
    state.currentSlot = null;
    player.runCommand("clear @s");
    system.runTimeout(() => {
        player.runCommand('replaceitem entity @s slot.hotbar 4 book');
    }, 5);
}

// Get placed blocks for current map slot
function getPlayerPlacedBlocks(player, slot) {
    const s = getStateFor(player);
    if (s.build === true) return [];
    try {
        const propKey = `bbm_placedBlocks_slot${slot}`;
        const placedBlocksStr = player.getDynamicProperty?.(propKey);
        if (typeof placedBlocksStr === 'string') {
            return JSON.parse(placedBlocksStr);
        }
        return [];
    } catch (err) {
        return [];
    }
}

// Save placed blocks for current map slot
function setPlayerPlacedBlocks(player, slot, arr) {
    const s = getStateFor(player);
    if (s.build === true) return;
    try {
        const propKey = `bbm_placedBlocks_slot${slot}`;
        const jsonStr = JSON.stringify(Array.isArray(arr) ? arr : []);
        player.setDynamicProperty?.(propKey, jsonStr);
    } catch (err) {
        console.warn(`Failed to save placed blocks for ${player.name}:`, err);
    }
}

// Add single block to placed blocks list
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

// Clear all placed blocks for slot
function clearPlacedBlocksForPlayer(player, slot) {
    const s = getStateFor(player);
    if (s.build === true) return;
    const list = getPlayerPlacedBlocks(player, slot);
    if (!Array.isArray(list) || list.length === 0) return;
    
    system.runTimeout(() => {
        for (const loc of list) {
            try {
                player.runCommand(`setblock ${Math.floor(loc.x)} ${Math.floor(loc.y)} ${Math.floor(loc.z)} air`);
            } catch (err) {
                // ignore failures
            }
        }
        setPlayerPlacedBlocks(player, slot, []);
    }, 5);
}

// Get main block type for slot (what player last placed)
function getPlayerMainBlock(player, slot) {
    try {
        const savedBlock = player.getDynamicProperty?.(`bbm_mainBlock_slot${slot}`);
        if (savedBlock && typeof savedBlock === 'string') {
            return savedBlock;
        }
        return 'sandstone';  // fallback
    } catch (e) {
        return 'sandstone';  // fallback on error
    }
}

// Save main block type for slot
function setPlayerMainBlock(player, slot, blockType) {
    try {
        player.setDynamicProperty?.(`bbm_mainBlock_slot${slot}`, blockType);
    } catch (err) {
        console.warn(`Failed to save main block for ${player.name}:`, err);
    }
}

function startRun(player, slot) {
    const s = getStateFor(player);
    if (s.build === true) return;
    const slotKey = `slot${slot}`;
    
    if (s.runState[slotKey] || s.isResetting[slotKey]) return;
    
    s.startTime[slotKey] = Date.now();
    s.runState[slotKey] = true;
    s.tickCount[slotKey] = 0;  // ← RESET TICK COUNT
    
    player.playSound("random.click");
    player.runCommand('clear @s orange_dye');
    player.runCommand('clear @s yellow_dye');
    player.runCommand('clear @s red_dye');
    player.runCommand('clear @s pink_dye');
    
    // Start timer display based on timerType setting
    const timerType = s.settings.timerType;
    
    s.timerId[slotKey] = system.runInterval(() => {
        let elapsed;
        
        if (timerType === 'tick based') {
            s.tickCount[slotKey]++;  // ← INCREMENT TICK COUNT
            elapsed = (s.tickCount[slotKey] / 20).toFixed(2);
        } else {
            // realtime
            elapsed = ((Date.now() - s.startTime[slotKey]) / 1000).toFixed(2);
        }
        
        player.onScreenDisplay.setActionBar(`§6Time: §r${elapsed}`);
    });
}

function stopRun(player, slot) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;
    
    if (!s.runState[slotKey] && !s.isResetting[slotKey]) return;
    
    // STOP TIMER
    if (s.timerId[slotKey]) {
        system.clearRun(s.timerId[slotKey]);
        s.timerId[slotKey] = null;
    }
    
    // Calculate elapsed time based on timerType
    let elapsed;
    const timerType = s.settings.timerType;
    
    if (timerType === 'tick based') {
        elapsed = (s.tickCount[slotKey] / 20).toFixed(2);
    } else {
        const elapsedMs = Date.now() - (s.startTime[slotKey] || Date.now());
        elapsed = (elapsedMs / 1000).toFixed(2);
    }

    // SET STATE TO FALSE 
    s.runState[slotKey] = false;
    s.isResetting[slotKey] = true;
    
    // Get course name
    const mapName = s.mapNames[`map${slot}`];
    
    // Display finish message
    player.playSound("random.levelup");
    player.onScreenDisplay.setTitle(`§6Time: §r${elapsed}`);
    system.runTimeout(() => {
        player.onScreenDisplay.setActionBar(`§6Time: §r${elapsed}`);
    }, 1)
    
    // Chat message with course name and timer type info
    player.sendMessage(`§8-------------------------------`);
    player.sendMessage(`§6${player.name} §rfinished §6${mapName}`);
    player.sendMessage(`§6Time: §r${elapsed}s §7(${timerType})`);
    player.sendMessage(`§8-------------------------------`);
    
    // Clear inventory
    player.runCommand('clear @s');
    
    // Get placed blocks list BEFORE clearing
    const placedBlocks = getPlayerPlacedBlocks(player, slot);
    
    
    
    // THEN TELEPORT BACK (tick 60)
    system.runTimeout(() => {
        const mapCoords = coords.map[`slot${slot}`];
        player.teleport(mapCoords.pos, { facingLocation: mapCoords.facingPos });
        
        // Give main block
        const mainBlock = getPlayerMainBlock(player, slot);
        // Clear placed blocks
        clearPlacedBlocksForPlayer(player, slot);
        player.runCommand(`give @s ${mainBlock} 64`);
        player.runCommand('replaceitem entity @s slot.hotbar 5 red_dye');
        player.runCommand('replaceitem entity @s slot.hotbar 6 yellow_dye');
        player.runCommand('replaceitem entity @s slot.hotbar 7 orange_dye');
        player.runCommand('replaceitem entity @s slot.hotbar 8 pink_dye');
        s.isResetting[slotKey] = false;
    }, 60);
    
    s.startTime[slotKey] = null;
    s.tickCount[slotKey] = 0;
}

function respawnRun(player, slot) {
    const s = getStateFor(player);
    const slotKey = `slot${slot}`;
    
    if (s.timerId[slotKey]) {
        system.clearRun(s.timerId[slotKey]);
        s.timerId[slotKey] = null;
    }
    
    s.runState[slotKey] = false;
    s.startTime[slotKey] = null;
    s.tickCount[slotKey] = 0;
    
    player.playSound("random.click");
    
    // Teleport back to map start
    const mapCoords = coords.map[`slot${slot}`];
    player.teleport(mapCoords.pos, { facingLocation: mapCoords.facingPos });
    
    // Clear placed blocks
    clearPlacedBlocksForPlayer(player, slot);
    
    // CLEAR INVENTORY FIRST
    player.runCommand('clear @s');
    
    // THEN give items back
    system.runTimeout(() => {
        s.isResetting[slotKey] = false;
        const mainBlock = getPlayerMainBlock(player, slot);
        player.runCommand(`give @s ${mainBlock} 64`);
        player.runCommand('replaceitem entity @s slot.hotbar 5 red_dye');
        player.runCommand('replaceitem entity @s slot.hotbar 6 yellow_dye');
        player.runCommand('replaceitem entity @s slot.hotbar 7 orange_dye');
        player.runCommand('replaceitem entity @s slot.hotbar 8 pink_dye');
        system.runTimeout(() => {
            player.onScreenDisplay.setActionBar(`§6Reset!`);
        }, 1);
    }, 1);
}

world.afterEvents.playerSpawn.subscribe(evd=>{
    if (!evd.initialSpawn) return;
    const player = evd.player;
    const playerState = getStateFor(player);
    hub(player);
    player.sendMessage('§8-------------------------------');
    player.sendMessage(`§6${playerState.mapNames.worldName}`);  
    player.sendMessage(`§6  - Creator: §r${playerState.mapNames.creator}`);  
    player.sendMessage('§6  - Owner: §rOinkster');
    player.sendMessage('§6  - Developer: §rhippox1');
    player.sendMessage('§6  - Server: §rdiscord.gg/RJmRsRAPMZ');
    player.sendMessage('§8-------------------------------');
});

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
    const state = getStateFor(player);
    if (state.flymode === false) {
        player.runCommand(`ability @s mayfly true`);
        player.sendMessage("§6Fly mode: §rEnabled");
        state.flymode = true;
    } else {
        player.runCommand(`ability @s mayfly false`);
        player.sendMessage("§6Fly mode: §rDisabled");
        state.flymode = false;
    }
}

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
            case 0:
                handlePlay(player);
                break;
            case 1:
                handleEditMap(player);
                break;
            case 2:
                handleSettings(player);
                break;
            case 3:
                handleSign(player);
                break;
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
        
        const slotMap = {
            0: "slot1",
            1: "slot2",
            2: "slot3",
            3: "slot4",
            4: "slot5"
        };
        
        const selectedSlot = slotMap[res.selection];
        const slotNumber = res.selection + 1;
        const mapCoords = coords.map[selectedSlot];
        
        playerState.currentSlot = slotNumber;
        playerState.runState[selectedSlot] = false;
        playerState.startTime[selectedSlot] = null;
        
        player.teleport(mapCoords.pos, { facingLocation: mapCoords.facingPos });
        
        player.runCommand("clear @s");
        player.runCommand(`replaceitem entity @s slot.hotbar 5 red_dye`);
        player.runCommand(`replaceitem entity @s slot.hotbar 6 yellow_dye`);
        player.runCommand(`replaceitem entity @s slot.hotbar 7 orange_dye`);
        player.runCommand(`replaceitem entity @s slot.hotbar 8 pink_dye`);
        
        // Give main block (custom or sandstone fallback)
        const mainBlock = getPlayerMainBlock(player, slotNumber);
        player.runCommand(`give @s ${mainBlock} 64`);
        
        // Clear placed blocks from last run
        clearPlacedBlocksForPlayer(player, slotNumber);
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
        
        const slotMap = {
            0: "slot1",
            1: "slot2",
            2: "slot3",
            3: "slot4",
            4: "slot5"
        };
        
        const selectedSlot = slotMap[res.selection];
        const slotNumber = res.selection + 1;
        const mapCoords = coords.map[selectedSlot];
        
        playerState.currentSlot = slotNumber;
        playerState.hub = false;
        playerState.build = true;
        
        // Teleport to map
        player.teleport(mapCoords.pos, { facingLocation: mapCoords.facingPos });
        
        // Set creative mode
        player.setGameMode("Creative");
        playerState.gmc = true;
        
        // Enable fly mode
        player.runCommand(`ability @s mayfly true`);
        playerState.flymode = true;
        
        // Clear inventory and give items
        player.runCommand("clear @s");
        system.runTimeout(() => {
            player.runCommand(`give @s ${starterBlock} 64`);
            player.runCommand(`give @s ${finisherBlock} 64`);
            player.runCommand('replaceitem entity @s slot.hotbar 8 pink_dye');
            player.sendMessage(`§6Editing: §r${mapNames[`map${slotNumber}`]}`);
            player.sendMessage("§6Instructions:");
            player.sendMessage("   - Place the Starter block for the start line (Optional)");
            player.sendMessage("   - Place the Finisher block for the finish line");
        }, 5);
    });
}

function handleSettings(player) {
    const playerState = getStateFor(player);
    const settings = playerState.settings;
    
    const settingsForm = new ModalFormData();
    settingsForm.title("dui_modal_form;Settings");
    
    const timeOptions = ["day", "noon", "sunset", "night", "midnight"];
    settingsForm.dropdown("Select Time", timeOptions);
    
    const weatherOptions = ["clear", "rain"];
    settingsForm.dropdown("Weather", weatherOptions);
    
    const timerOptions = ["realtime", "tick based"];
    settingsForm.dropdown("Timer Type", timerOptions);
    
    settingsForm.slider("Void Level", 0, 30, {
        defaultValue: settings.voidLevel,
        valueStep: 5
    });
    
    settingsForm.show(player).then(res => {
        if (res.canceled) return;
        
        const newTime = timeOptions[res.formValues[0]];
        const newWeather = weatherOptions[res.formValues[1]];
        const newTimerType = timerOptions[res.formValues[2]];
        const newVoidLevel = res.formValues[3];
        
        settings.time = newTime;
        settings.weather = newWeather;
        settings.timerType = newTimerType;
        settings.voidLevel = newVoidLevel;
        
        world.setDynamicProperty("bbm_settings", JSON.stringify(settings));
        
        const timeCommands = {
            "day": "time set day",
            "noon": "time set noon",
            "sunset": "time set sunset",
            "night": "time set night",
            "midnight": "time set midnight"
        };
        
        const weatherCommands = {
            "clear": "weather clear",
            "rain": "weather rain"
        };
        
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
    
    signForm.textField("World Name", "Enter world name");
    signForm.textField("Creator Name", "Enter creator name");
    signForm.textField("Map 1 Name", "Course 1");
    signForm.textField("Map 2 Name", "Course 2");
    signForm.textField("Map 3 Name", "Course 3");
    signForm.textField("Map 4 Name", "Course 4");
    signForm.textField("Map 5 Name", "Course 5");
    
    signForm.show(player).then(res => {
        if (res.canceled) return;
        
        mapNames.worldName = res.formValues[0] || "Bedrock Block Movement";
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

world.beforeEvents.playerBreakBlock.subscribe(evd=>{
    const player = evd.player;
    const block = evd.block;
    const blockType = block.typeId;
    const s = getStateFor(player);
    if (s.build === false) {
        evd.cancel = true;
    }
});

world.afterEvents.playerPlaceBlock.subscribe(event => {
    const block = event.block;
    const blockType = block?.typeId;
    const player = event.player;
    
    if (!block || !player) return;
    
    const s = getStateFor(player);
    if (s.build === true) return;
    const currentSlot = s.currentSlot;
    
    if (currentSlot && s.hub === false) {
        // Track placed block
        addPlacedBlockForPlayer(player, currentSlot, block.location, blockType);
        
        // Remember this as main block
        setPlayerMainBlock(player, currentSlot, blockType);

        const slotKey = `slot${currentSlot}`;
        if (!s.runState[slotKey]) {
            startRun(player, currentSlot);
        }
        
        // Check and refill main block
        const mainBlock = getPlayerMainBlock(player, currentSlot);
        try {
            const inventory = player.getComponent("minecraft:inventory")?.container;
            if (inventory) {
                let blockCount = 0;
                for (let i = 0; i < inventory.size; i++) {
                    const item = inventory.getItem(i);
                    if (item && item.typeId === mainBlock) {
                        blockCount += item.amount;
                    }
                }
                
                if (blockCount < 15) {
                    const amountToGive = 64 - blockCount;
                    player.runCommand(`give @s ${mainBlock} ${amountToGive}`);
                }
            }
        } catch (err) {
            // Silently ignore errors
        }
    }
});

world.afterEvents.itemUse.subscribe(evd=>{
    const player = evd.source;
    const item = evd.itemStack;
    const handler = itemHandler[item.typeId];
    if (handler) handler(player, item, evd);
});

system.runInterval(() => {
    for (const player of world.getPlayers()) {
        const s = getStateFor(player);
        if (s.build === true) return;  // Skip checks if in build mode
        const currentSlot = s.currentSlot;
        const slotKey = currentSlot ? `slot${currentSlot}` : null;
        
        // Only check blocks if player is on a map (not hub)
        if (s.hub === false && currentSlot && slotKey) {
            const baseX = Math.floor(player.location.x);
            const baseY = Math.floor(player.location.y);  // Eye level
            const baseZ = Math.floor(player.location.z);
            const dim = world.getDimension("overworld");
            
            const starterBlock0 = dim.getBlock({ x: baseX, y: baseY - 1, z: baseZ });
            const starterBlock1 = dim.getBlock({ x: baseX, y: baseY, z: baseZ });
            const starterBlock2 = dim.getBlock({ x: baseX, y: baseY + 1, z: baseZ });
            
            if ((starterBlock0?.typeId === starterBlock || starterBlock1?.typeId === starterBlock || starterBlock2?.typeId === starterBlock) && !s.runState[slotKey]) {
                startRun(player, currentSlot);
            }
            
            const finisherBlock0 = dim.getBlock({ x: baseX, y: baseY - 1, z: baseZ });
            const finisherBlock1 = dim.getBlock({ x: baseX, y: baseY, z: baseZ });
            const finisherBlock2 = dim.getBlock({ x: baseX, y: baseY + 1, z: baseZ });
            
            if ((finisherBlock0?.typeId === finisherBlock || finisherBlock1?.typeId === finisherBlock || finisherBlock2?.typeId === finisherBlock) && s.runState[slotKey]) {
                stopRun(player, currentSlot);
            }
            // // CHECK AND REFILL MAIN BLOCK IF BELOW 15
            // if (s.runState[slotKey]) {
            //     const mainBlock = getPlayerMainBlock(player, currentSlot);
            //     try {
            //         const inventory = player.getComponent("minecraft:inventory")?.container;
            //         if (inventory) {
            //             let blockCount = 0;
            //             for (let i = 0; i < inventory.size; i++) {
            //                 const item = inventory.getItem(i);
            //                 if (item && item.typeId === mainBlock) {
            //                     blockCount += item.amount;
            //                 }
            //             }
                        
            //             if (blockCount < 15) {
            //                 const amountToGive = 64 - blockCount;
            //                 player.runCommand(`give @s ${mainBlock} ${amountToGive}`);
            //             }
            //         }
            //     } catch (err) {
            //         // Silently ignore errors
            //     }
            // }
        }
        
        // Check void level (skip if already resetting from stopRun)
        if (player.location.y < s.settings.voidLevel) {
            const slotKey = currentSlot ? `slot${currentSlot}` : null;
            if (!slotKey || !s.isResetting[slotKey]) {
                if (s.hub === true) {
                    hub(player);
                } else if (currentSlot) {
                    respawnRun(player, currentSlot);
                }
            }
        }
    }
});
