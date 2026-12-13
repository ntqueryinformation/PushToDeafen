<div align="center">

# 🎧 PushToDeafen

**Hold a key. Hear nothing. Let go. You're back.**

A [Vencord](https://vencord.dev) plugin that adds the one voice keybind Discord forgot: **push to deafen**.

[![Vencord](https://img.shields.io/badge/Vencord-user%20plugin-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://vencord.dev)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-2ea043?style=for-the-badge)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows-0078D6?style=for-the-badge&logo=windows&logoColor=white)](#-requirements)

</div>

---

## ✨ Features

| | |
|---|---|
| ⌨️ **Any hotkey** | Record a single key, a combo like `Ctrl + Shift + D`, or a mouse side button, all from the plugin's settings. |
| 🎮 **Works in-game** | Uses Discord's native global keybind hook, so it fires even when Discord isn't focused. |
| 🔁 **Hold or toggle** | Hold to deafen and release to undeafen, or tap once to toggle. |
| 🔇 **Silent mode** | Skips the deafen/undeafen sound when you use the hotkey. The button in Discord still makes its normal sounds. |
| 🧠 **Smart release** | If you were already deafened before pressing the key, letting go won't undeafen you. |

---

## 📦 Requirements

- Discord desktop app
- [Git](https://git-scm.com/download) and [Node.js](https://nodejs.org) **22 or newer**
- A **source build** of Vencord. User plugins can't be added to the one-click installer version, so you build Vencord yourself (the steps below cover it).

---

## 🚀 Installation

### 1. Get the Vencord source

```sh
git clone https://github.com/Vendicated/Vencord.git
cd Vencord
npm i -g pnpm
pnpm install --frozen-lockfile
```

> [!TIP]
> If `pnpm install` fails with `ERR_PNPM_BROKEN_LOCKFILE`, your pnpm is too old for Vencord's lockfile. Run it through the pinned version instead: `npx pnpm@latest install --frozen-lockfile`.

### 2. Add the plugin

From inside the `Vencord` folder:

```sh
git clone https://github.com/ntqueryinformation/PushToDeafen.git src/userplugins/pushToDeafen
```

### 3. Build and inject

```sh
pnpm build
pnpm inject
```

When the installer asks, pick your Discord install. Discord restarts with your build loaded.

### 4. Turn it on

**User Settings → Vencord → Plugins**, search for **PushToDeafen**, enable it, then open its ⚙️ settings to set your hotkey.

---

## ⚙️ Settings

| Setting | Default | What it does |
|---|---|---|
| **Hotkey** | *not set* | Click **Record**, then press your key, combo, or mouse side button. `Esc` cancels. |
| **Mode** | Hold | **Hold**: deafened while the key is down. **Toggle**: each press flips deafen. |
| **Work while Discord is not focused** | ✅ On | Registers a global hotkey so it works in games. If you turn it off, the hotkey only works while Discord is focused. |
| **Don't play the deafen/undeafen sound** | ✅ On | Silences Discord's deafen sounds when the hotkey triggers them. |

---

## 🔄 Updating

```sh
cd Vencord/src/userplugins/pushToDeafen && git pull
cd ../../.. && git pull && pnpm build
```

Then restart Discord. If a Discord update ever drops Vencord, run `pnpm inject` again.

---

## 🛠️ How it works

<details>
<summary>For the curious</summary>

- **Hotkey:** registered through Discord's own native input hook (`discord_utils.inputEventRegister`), the same one push-to-talk uses. That's what lets it see keys while you're in a game. If the hook isn't available, the plugin falls back to listening for keys inside the Discord window.
- **Deafen:** calls Discord's `toggleSelfDeaf` action, so server sync and the UI behave exactly as if you'd clicked the headphones button.
- **Silent mode:** Discord picks the deafen sound by comparing your old and new voice state. The plugin patches that one comparison to stay quiet for a moment after a hotkey toggle.

</details>

---

## ❓ Troubleshooting

<details>
<summary><b>The plugin isn't in my plugin list</b></summary>

Check that the folder is exactly `src/userplugins/pushToDeafen` and contains `index.tsx`, then run `pnpm build` again and restart Discord.
</details>

<details>
<summary><b>The hotkey doesn't work in a game</b></summary>

Make sure **Work while Discord is not focused** is on. Some games running as administrator block input hooks from normal apps. If so, run Discord as administrator too.
</details>

<details>
<summary><b>The deafen sound still plays</b></summary>

Discord may have changed the code this patch targets. Open an issue with your Discord version.
</details>

---

<div align="center">

Made for [Vencord](https://github.com/Vendicated/Vencord) · Licensed under [GPL-3.0](LICENSE)

<sub>Not affiliated with Discord or Vencord.</sub>

</div>
