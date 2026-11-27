import { contextBridge, ipcRenderer } from 'electron';

// 透過安全的 contextBridge 將主進程能力暴露給 React 前端
contextBridge.exposeInMainWorld('electronAPI', {
  windowMinimize: () => ipcRenderer.invoke('window-minimize'),
  windowMaximize: () => ipcRenderer.invoke('window-maximize'),
  windowClose: () => ipcRenderer.invoke('window-close'),
  windowToggleFullscreen: () => ipcRenderer.invoke('window-toggle-fullscreen'),
  windowHideToTray: () => ipcRenderer.invoke('window-hide-to-tray'),
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
  readBookFile: (filePath: string) => ipcRenderer.invoke('read-book-file', filePath),
  loadAppData: () => ipcRenderer.invoke('load-app-data'),
  saveAppData: (data: unknown) => ipcRenderer.invoke('save-app-data', data),
  getSystemFonts: () => ipcRenderer.invoke('get-system-fonts'),
  setBossKey: (accelerator: string) => ipcRenderer.invoke('set-boss-key', accelerator),
  getSampleBookPath: () => ipcRenderer.invoke('get-sample-book-path'),
  onBossKeyTriggered: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('boss-key-triggered', listener);
    return () => ipcRenderer.removeListener('boss-key-triggered', listener);
  },
});
