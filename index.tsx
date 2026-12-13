/*
 * PushToDeafen — a Vencord user plugin.
 * Hold (or tap) a hotkey to deafen yourself; release to undeafen.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Paragraph } from "@components/Paragraph";
import { SettingsSection } from "@components/settings/tabs/plugins/components/Common";
import { Logger } from "@utils/Logger";
import definePlugin, { defineDefault, OptionType } from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { FluxDispatcher, MediaEngineStore, useEffect, useState } from "@webpack/common";

const logger = new Logger("PushToDeafen");

// Discord's native keybind combo entry types.
const enum KeyType {
    KEYBOARD_KEY = 0,
    MOUSE_BUTTON = 1,
    KEYBOARD_MODIFIER_KEY = 2,
}

interface ComboKey {
    type: KeyType;
    code: number;
    name: string;
}

const AudioActions = findByPropsLazy("toggleSelfDeaf", "toggleSelfMute");

// Random but stable id so we don't collide with Discord's own keybind ids.
const NATIVE_KEYBIND_ID = 1_337_420;

// ---------- deafen control ----------

let deafenedByUs = false;
let keyHeld = false;

function isDeafened() {
    try {
        return MediaEngineStore.isSelfDeaf();
    } catch {
        return false;
    }
}

// While this timestamp is in the future, Discord's deafen/undeafen sound is suppressed (see patches).
let silentUntil = 0;

function toggleDeaf() {
    if (settings.store.silent) silentUntil = Date.now() + 1000;
    try {
        AudioActions.toggleSelfDeaf();
    } catch (e) {
        logger.warn("toggleSelfDeaf failed, falling back to dispatch", e);
        FluxDispatcher.dispatch({ type: "AUDIO_TOGGLE_SELF_DEAF", context: "default", syncRemote: true } as any);
    }
}

function setDeafened(want: boolean) {
    if (isDeafened() !== want) toggleDeaf();
}

function onPress() {
    if (keyHeld) return; // ignore auto-repeat
    keyHeld = true;

    if (settings.store.mode === "toggle") {
        toggleDeaf();
        return;
    }
    if (!isDeafened()) {
        setDeafened(true);
        deafenedByUs = true;
    }
}

function onRelease() {
    if (!keyHeld) return;
    keyHeld = false;

    if (settings.store.mode === "toggle") return;
    if (deafenedByUs) {
        deafenedByUs = false;
        setDeafened(false);
    }
}

// ---------- key helpers ----------

// Map a DOM KeyboardEvent to a Windows virtual-key code (what Discord's native hook uses).
function vkFromKeyboardEvent(e: KeyboardEvent): { type: KeyType; code: number; } {
    const right = e.location === 2;
    switch (e.key) {
        case "Control": return { type: KeyType.KEYBOARD_MODIFIER_KEY, code: right ? 163 : 162 };
        case "Shift": return { type: KeyType.KEYBOARD_MODIFIER_KEY, code: right ? 161 : 160 };
        case "Alt": return { type: KeyType.KEYBOARD_MODIFIER_KEY, code: right ? 165 : 164 };
        case "Meta": return { type: KeyType.KEYBOARD_MODIFIER_KEY, code: right ? 92 : 91 };
    }
    return { type: KeyType.KEYBOARD_KEY, code: e.keyCode };
}

// DOM mouse button index -> Discord native mouse button number.
const MOUSE_DOM_TO_NATIVE: Record<number, number> = { 0: 1, 2: 2, 1: 3, 3: 4, 4: 5 };
const MOUSE_NAMES: Record<number, string> = { 1: "Mouse 1", 2: "Mouse 2", 3: "Middle Mouse", 4: "Mouse 4", 5: "Mouse 5" };

function keyName(e: KeyboardEvent) {
    const side = e.location === 1 ? "Left " : e.location === 2 ? "Right " : "";
    if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return side + (e.key === "Control" ? "Ctrl" : e.key);
    if (e.code.startsWith("Numpad")) return "Num " + e.code.slice(6);
    if (e.key === " ") return "Space";
    return e.key.length === 1 ? e.key.toUpperCase() : e.key;
}

function comboToString(combo: ComboKey[]) {
    return combo.length ? combo.map(k => k.name).join(" + ") : "Not set";
}

// ---------- hotkey registration ----------

let nativeRegistered = false;
const domDown = new Set<string>();

function getNativeUtils(): any {
    try {
        const utils = (window as any).DiscordNative?.nativeModules?.requireModule("discord_utils");
        return typeof utils?.inputEventRegister === "function" ? utils : null;
    } catch {
        return null;
    }
}

function comboKeyId(k: { type: KeyType; code: number; }) {
    // Modifiers and normal keys both live in the keyboard space for matching.
    return (k.type === KeyType.MOUSE_BUTTON ? "m" : "k") + k.code;
}

function domMatches(): boolean {
    const combo = settings.store.keybind;
    return combo.length > 0 && combo.every(k => domDown.has(comboKeyId(k)));
}

function handleDomChange() {
    if (domMatches()) onPress();
    else onRelease();
}

function onKeyDown(e: KeyboardEvent) {
    domDown.add(comboKeyId(vkFromKeyboardEvent(e)));
    handleDomChange();
}
function onKeyUp(e: KeyboardEvent) {
    domDown.delete(comboKeyId(vkFromKeyboardEvent(e)));
    handleDomChange();
}
function onMouseDown(e: MouseEvent) {
    const code = MOUSE_DOM_TO_NATIVE[e.button];
    if (code == null) return;
    domDown.add(comboKeyId({ type: KeyType.MOUSE_BUTTON, code }));
    handleDomChange();
}
function onMouseUp(e: MouseEvent) {
    const code = MOUSE_DOM_TO_NATIVE[e.button];
    if (code == null) return;
    domDown.delete(comboKeyId({ type: KeyType.MOUSE_BUTTON, code }));
    handleDomChange();
}
function onBlur() {
    domDown.clear();
    if (!nativeRegistered) onRelease();
}

function unregister() {
    if (nativeRegistered) {
        try { getNativeUtils()?.inputEventUnregister(NATIVE_KEYBIND_ID); } catch { }
        nativeRegistered = false;
    }
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("keyup", onKeyUp, true);
    window.removeEventListener("mousedown", onMouseDown, true);
    window.removeEventListener("mouseup", onMouseUp, true);
    window.removeEventListener("blur", onBlur);
    domDown.clear();
    onRelease();
}

function register() {
    unregister();
    const combo = settings.store.keybind;
    if (!combo.length) return;

    const native = settings.store.global ? getNativeUtils() : null;
    if (native) {
        try {
            native.inputEventRegister(
                NATIVE_KEYBIND_ID,
                combo.map(k => [k.type, k.code]),
                (isDown: boolean) => isDown ? onPress() : onRelease(),
                { blurred: true, focused: true, keydown: true, keyup: true }
            );
            nativeRegistered = true;
            logger.info("Registered global hotkey", comboToString(combo));
            return;
        } catch (e) {
            logger.error("Native hotkey registration failed, using in-window hotkey instead", e);
        }
    }

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("mousedown", onMouseDown, true);
    window.addEventListener("mouseup", onMouseUp, true);
    window.addEventListener("blur", onBlur);
    logger.info("Registered in-window hotkey", comboToString(combo));
}

// ---------- settings UI ----------

let recording = false;

function KeybindRecorder() {
    const { keybind } = settings.use(["keybind"]);
    const [isRecording, setRecording] = useState(false);
    const [preview, setPreview] = useState<ComboKey[]>([]);

    useEffect(() => {
        if (!isRecording) return;
        recording = true;
        unregister(); // don't fire deafen while recording

        const pressed = new Map<string, ComboKey>();
        const held = new Set<string>();

        const finish = () => {
            const combo = [...pressed.values()];
            if (combo.length) settings.store.keybind = combo;
            setRecording(false);
        };

        const kd = (e: KeyboardEvent) => {
            e.preventDefault(); e.stopPropagation();
            if (e.key === "Escape" && pressed.size === 0) { setRecording(false); return; }
            const k = vkFromKeyboardEvent(e);
            const id = comboKeyId(k);
            held.add(id);
            if (!pressed.has(id) && pressed.size < 4) pressed.set(id, { ...k, name: keyName(e) });
            setPreview([...pressed.values()]);
        };
        const ku = (e: KeyboardEvent) => {
            e.preventDefault(); e.stopPropagation();
            held.delete(comboKeyId(vkFromKeyboardEvent(e)));
            if (held.size === 0 && pressed.size) finish();
        };
        const md = (e: MouseEvent) => {
            const code = MOUSE_DOM_TO_NATIVE[e.button];
            // Ignore left/right click so you can still click the UI; allow middle + side buttons.
            if (code == null || code === 1 || code === 2) return;
            e.preventDefault(); e.stopPropagation();
            const k = { type: KeyType.MOUSE_BUTTON, code, name: MOUSE_NAMES[code] };
            const id = comboKeyId(k);
            held.add(id);
            if (!pressed.has(id) && pressed.size < 4) pressed.set(id, k);
            setPreview([...pressed.values()]);
        };
        const mu = (e: MouseEvent) => {
            const code = MOUSE_DOM_TO_NATIVE[e.button];
            if (code == null || code === 1 || code === 2) return;
            e.preventDefault(); e.stopPropagation();
            held.delete(comboKeyId({ type: KeyType.MOUSE_BUTTON, code }));
            if (held.size === 0 && pressed.size) finish();
        };

        window.addEventListener("keydown", kd, true);
        window.addEventListener("keyup", ku, true);
        window.addEventListener("mousedown", md, true);
        window.addEventListener("mouseup", mu, true);
        return () => {
            window.removeEventListener("keydown", kd, true);
            window.removeEventListener("keyup", ku, true);
            window.removeEventListener("mousedown", md, true);
            window.removeEventListener("mouseup", mu, true);
            recording = false;
            setPreview([]);
            if (pluginRunning) register();
        };
    }, [isRecording]);

    return (
        <SettingsSection
            name="Hotkey"
            id="keybind"
            description="Click Record, then press the key, key combo, or mouse side button you want. Esc cancels."
        >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
                <code style={{
                    flex: 1,
                    padding: "8px 10px",
                    borderRadius: 6,
                    background: "var(--background-base-lowest, rgba(0,0,0,.25))",
                    color: isRecording ? "var(--text-feedback-critical, #f23f43)" : "var(--text-default, inherit)",
                    fontSize: 14
                }}>
                    {isRecording ? (preview.length ? comboToString(preview) : "Press a key…") : comboToString(keybind)}
                </code>
                <Button
                    size="small"
                    variant={isRecording ? "dangerPrimary" : "primary"}
                    onClick={() => setRecording(r => !r)}
                >
                    {isRecording ? "Cancel" : "Record"}
                </Button>
                <Button
                    size="small"
                    variant="secondary"
                    disabled={isRecording || !keybind.length}
                    onClick={() => settings.store.keybind = []}
                >
                    Clear
                </Button>
            </div>
            {!isRecording && !keybind.length && (
                <Paragraph style={{ marginTop: 6 }}>No hotkey set yet, so the plugin does nothing.</Paragraph>
            )}
        </SettingsSection>
    );
}

const settings = definePluginSettings({
    keybind: {
        type: OptionType.COMPONENT,
        component: ErrorBoundary.wrap(KeybindRecorder, { noop: true }),
        default: defineDefault<ComboKey[]>([]),
        onChange: () => { if (pluginRunning && !recording) register(); }
    },
    mode: {
        type: OptionType.SELECT,
        description: "How the hotkey behaves",
        options: [
            { label: "Hold to deafen (release to undeafen)", value: "hold", default: true },
            { label: "Toggle deafen on each press", value: "toggle" }
        ],
        onChange: () => { if (pluginRunning) register(); }
    },
    global: {
        type: OptionType.BOOLEAN,
        description: "Work while Discord is not focused (e.g. in a game)",
        default: true,
        onChange: () => { if (pluginRunning) register(); }
    },
    silent: {
        type: OptionType.BOOLEAN,
        description: "Don't play the deafen/undeafen sound when the hotkey is used",
        default: true
    }
});

let pluginRunning = false;

export default definePlugin({
    name: "PushToDeafen",
    description: "Hold a hotkey to deafen yourself, release to undeafen. Set the hotkey in this plugin's settings.",
    authors: [{ name: "ntqueryinformation", id: 0n }],
    settings,

    patches: [
        {
            // Discord picks the voice-state sound by diffing old vs new state:
            // if(prev.selfDeaf!==selfDeaf)return selfDeaf?"deafen":"undeafen";
            find: '?"deafen":"undeafen"',
            replacement: {
                match: /if\((\i)\.selfDeaf!==(\i)\)return \2\?"deafen":"undeafen";/,
                replace: 'if($1.selfDeaf!==$2)return $self.shouldSilence()?void 0:$2?"deafen":"undeafen";'
            }
        }
    ],

    shouldSilence() {
        return Date.now() < silentUntil;
    },

    start() {
        pluginRunning = true;
        register();
    },

    stop() {
        pluginRunning = false;
        unregister();
    }
});
