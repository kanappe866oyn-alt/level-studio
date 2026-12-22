// (2026-12-12, ch.77) The only bridge from the page to the desktop main process: four sign-in calls, the five stage calls, the two AI calls and the four my page calls.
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
  // (2026-12-22) School gallery: the page passes only data; the main process holds the token.
  gallery: {
    list: request => ipcRenderer.invoke('gallery:list', request),
    open: id => ipcRenderer.invoke('gallery:open', id),
    thumb: id => ipcRenderer.invoke('gallery:thumb', id),
    publish: request => ipcRenderer.invoke('gallery:publish', request),
    remove: id => ipcRenderer.invoke('gallery:remove', id),
    profile: () => ipcRenderer.invoke('gallery:profile'),
    setProfile: nickname => ipcRenderer.invoke('gallery:set-profile', nickname),
    count: (kind, target) => ipcRenderer.invoke('gallery:count', kind, target),
    schools: () => ipcRenderer.invoke('gallery:schools'),
  },
  // (2026-12-14, ch.79) AI proxy: the page passes only data; the main process holds the token and the deadline.
  ai: {
    ask: request => ipcRenderer.invoke('ai:ask', request),
    usage: () => ipcRenderer.invoke('ai:usage'),
  },
  // (2026-12-15, ch.80) My page: the page passes only the key text or the confirm word; the main process holds the token.
  account: {
    get: () => ipcRenderer.invoke('account-page:get'),
    setKey: key => ipcRenderer.invoke('account-page:set-key', key),
    deleteKey: () => ipcRenderer.invoke('account-page:delete-key'),
    deleteAccount: confirm => ipcRenderer.invoke('account-page:delete-account', confirm),
    // (2026-12-22) remove a linked sign-in (joining one needs the browser)
    unlink: sub => ipcRenderer.invoke('account-page:unlink', sub),
  },
});
