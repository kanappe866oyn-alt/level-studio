// (2026-12-12, ch.77) The only bridge from the page to the desktop main process: four account calls, the five stage calls and the two AI calls.
// The sign-in token never crosses it; the page receives the user only.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('levelStudioDesktop', {
  auth: {
    me: () => ipcRenderer.invoke('account:me'),
    signIn: () => ipcRenderer.invoke('account:sign-in'),
    cancel: () => ipcRenderer.invoke('account:cancel'),
    signOut: () => ipcRenderer.invoke('account:sign-out'),
  },
  // (ch.78) Saved stages: the main process holds the token and talks to the server; the page passes only data.
  stages: {
    list: () => ipcRenderer.invoke('stages:list'),
    save: request => ipcRenderer.invoke('stages:save', request),
    open: id => ipcRenderer.invoke('stages:open', id),
    rename: (id, title) => ipcRenderer.invoke('stages:rename', id, title),
    remove: id => ipcRenderer.invoke('stages:remove', id),
  },
  // (2026-12-14, ch.79) AI proxy: the page passes only data; the main process holds the token and the deadline.
  ai: {
    ask: request => ipcRenderer.invoke('ai:ask', request),
    usage: () => ipcRenderer.invoke('ai:usage'),
  },
});
