import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('launcher', {
  getLauncherConfig: () => ipcRenderer.invoke('get-launcher-config'),
  getAuth: () => ipcRenderer.invoke('get-auth'),
  microsoftLogin: () => ipcRenderer.invoke('microsoft-login'),
  logout: () => ipcRenderer.invoke('logout'),
  getInstances: () => ipcRenderer.invoke('get-instances'),
  syncInstance: (instanceId: string) => ipcRenderer.invoke('sync-instance', instanceId),
  launch: (instanceId: string) => ipcRenderer.invoke('launch', instanceId),
  onLaunchLog: (callback: (log: string) => void) => {
    ipcRenderer.on('launch-log', (_event, log) => callback(log));
  },
  onLaunchExit: (callback: (code: number) => void) => {
    ipcRenderer.on('launch-exit', (_event, code) => callback(code));
  },
});
