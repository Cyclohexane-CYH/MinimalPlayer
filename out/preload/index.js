let electron = require("electron");
// src/preload/index.ts
var toMediaUrl = (p) => "media://local/?path=" + encodeURIComponent(p);
var api = {
	library: {
		pickAndScan: () => electron.ipcRenderer.invoke("library:pickAndScan"),
		query: (q) => electron.ipcRenderer.invoke("library:query", q)
	},
	playlist: {
		list: () => electron.ipcRenderer.invoke("playlist:list"),
		create: (name) => electron.ipcRenderer.invoke("playlist:create", name),
		remove: (id) => electron.ipcRenderer.invoke("playlist:remove", id),
		tracks: (id) => electron.ipcRenderer.invoke("playlist:tracks", id),
		addTracks: (id, trackIds) => electron.ipcRenderer.invoke("playlist:addTracks", id, trackIds),
		removeTrack: (id, trackId) => electron.ipcRenderer.invoke("playlist:removeTrack", id, trackId),
		reorder: (id, orderedIds) => electron.ipcRenderer.invoke("playlist:reorder", id, orderedIds),
		exportM3u: (id) => electron.ipcRenderer.invoke("playlist:exportM3u", id),
		importM3u: () => electron.ipcRenderer.invoke("playlist:importM3u")
	},
	lyrics: {
		get: (trackId) => electron.ipcRenderer.invoke("lyrics:get", trackId),
		setTrack: (trackId) => electron.ipcRenderer.send("lyrics:track", trackId),
		pushTime: (ms) => electron.ipcRenderer.send("lyrics:time", ms),
		pushDuration: (ms) => electron.ipcRenderer.send("lyrics:duration", ms),
		onTrack: (cb) => {
			electron.ipcRenderer.removeAllListeners("lyrics:track");
			electron.ipcRenderer.on("lyrics:track", (_e, id) => cb(id));
		},
		onTime: (cb) => {
			electron.ipcRenderer.removeAllListeners("lyrics:time");
			electron.ipcRenderer.on("lyrics:time", (_e, ms) => cb(ms));
		},
		onDuration: (cb) => {
			electron.ipcRenderer.removeAllListeners("lyrics:duration");
			electron.ipcRenderer.on("lyrics:duration", (_e, ms) => cb(ms));
		},
		onWindowReady: (cb) => {
			electron.ipcRenderer.removeAllListeners("lyrics:window-ready");
			electron.ipcRenderer.on("lyrics:window-ready", () => cb());
		}
	},
	lyricsConfig: {
		get: () => electron.ipcRenderer.invoke("lyrics:getConfig"),
		set: (patch) => electron.ipcRenderer.invoke("lyrics:setConfig", patch),
		onConfig: (cb) => {
			electron.ipcRenderer.removeAllListeners("lyrics:config");
			electron.ipcRenderer.on("lyrics:config", (_e, cfg) => cb(cfg));
		}
	},
	desktopLyrics: {
		toggle: (show) => electron.ipcRenderer.invoke("window:toggleLyrics", show),
		setLocked: (locked) => electron.ipcRenderer.invoke("window:setLyricsLocked", locked),
		isOpen: () => electron.ipcRenderer.invoke("window:isLyricsOpen"),
		onState: (cb) => {
			electron.ipcRenderer.removeAllListeners("desktopLyrics:state");
			electron.ipcRenderer.on("desktopLyrics:state", (_e, open) => cb(open));
		}
	},
	toMediaUrl
};
electron.contextBridge.exposeInMainWorld("api", api);
electron.contextBridge.exposeInMainWorld("electron", { process: { versions: process.versions } });
