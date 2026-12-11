import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('launcher', {
  getLauncherConfig: () => ipcRenderer.invoke('get-launcher-config'),
  getAuth: () => ipcRenderer.invoke('get-auth'),
  microsoftLogin: () => ipcRenderer.invoke('microsoft-login'),
  logout: () => ipcRenderer.invoke('logout'),
  ensurePlayerSession: () => ipcRenderer.invoke('ensure-player-session'),
  getInstances: () => ipcRenderer.invoke('get-instances'),
  syncInstance: (instanceId: string) => ipcRenderer.invoke('sync-instance', instanceId),
  launch: (instanceId: string) => ipcRenderer.invoke('launch', instanceId),
  pingServer: (host: string, port: number) => ipcRenderer.invoke('ping-server', host, port),
  getInstanceSettings: (instanceId: string) => ipcRenderer.invoke('get-instance-settings', instanceId),
  saveInstanceSettings: (instanceId: string, settings: unknown) =>
    ipcRenderer.invoke('save-instance-settings', instanceId, settings),
  resetInstanceSettings: (instanceId: string) => ipcRenderer.invoke('reset-instance-settings', instanceId),
  setContentOverride: (instanceId: string, kind: string, contentId: string, enabled: boolean) =>
    ipcRenderer.invoke('set-content-override', instanceId, kind, contentId, enabled),
  listInstanceContent: (instanceId: string) => ipcRenderer.invoke('list-instance-content', instanceId),
  addLocalContent: (instanceId: string, kind: 'packs' | 'shaders') =>
    ipcRenderer.invoke('add-local-content', instanceId, kind),
  removeLocalContent: (instanceId: string, kind: 'packs' | 'shaders', filename: string) =>
    ipcRenderer.invoke('remove-local-content', instanceId, kind, filename),
  pickJavaPath: () => ipcRenderer.invoke('pick-java-path'),
  friendsSnapshot: () => ipcRenderer.invoke('friends-snapshot'),
  friendsRequest: (username: string) => ipcRenderer.invoke('friends-request', username),
  friendsAccept: (id: string) => ipcRenderer.invoke('friends-accept', id),
  friendsDecline: (id: string) => ipcRenderer.invoke('friends-decline', id),
  friendsRemove: (uuid: string) => ipcRenderer.invoke('friends-remove', uuid),
  friendsMessages: (uuid: string, after?: string) => ipcRenderer.invoke('friends-messages', uuid, after),
  friendsSendMessage: (uuid: string, body: string) => ipcRenderer.invoke('friends-send-message', uuid, body),
  friendsInvite: (friendUuid: string, instanceId: string) =>
    ipcRenderer.invoke('friends-invite', friendUuid, instanceId),
  friendsAcceptInvite: (inviteId: string, instanceId: string) =>
    ipcRenderer.invoke('friends-accept-invite', inviteId, instanceId),
  friendsDeclineInvite: (inviteId: string) => ipcRenderer.invoke('friends-decline-invite', inviteId),
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  checkLauncherUpdate: () => ipcRenderer.invoke('check-launcher-update'),
  installLauncherUpdate: (update: unknown) => ipcRenderer.invoke('install-launcher-update', update),
  getNews: () => ipcRenderer.invoke('get-news'),
  openExternal: (url: string) => ipcRenderer.invoke('open-external', url),
  onLaunchLog: (callback: (log: string) => void) => {
    ipcRenderer.on('launch-log', (_event, log) => callback(log));
  },
  onLaunchProgress: (callback: (info: { step: string; label: string; percent: number }) => void) => {
    ipcRenderer.on('launch-progress', (_event, info) => callback(info));
  },
  onLaunchExit: (callback: (code: number) => void) => {
    ipcRenderer.on('launch-exit', (_event, code) => callback(code));
  },
  onUpdateProgress: (callback: (info: { phase: string; percent: number }) => void) => {
    ipcRenderer.on('update-progress', (_event, info) => callback(info));
  },
});
