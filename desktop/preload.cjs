// (2026-12-12, ch.77) The only bridge from the page to the desktop main process: four account calls.
// The sign-in token never crosses it; the page receives the user only.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('levelStudioDesktop', {
  auth: {
    me: () => ipcRenderer.invoke('account:me'),
    signIn: () => ipcRenderer.invoke('account:sign-in'),
    cancel: () => ipcRenderer.invoke('account:cancel'),
    signOut: () => ipcRenderer.invoke('account:sign-out'),
  },
});
