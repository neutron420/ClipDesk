/** Every IPC handler the app registers, in one call. */
import { registerStoreIpc } from './store'
import { registerPhotoIpc } from './photo'
import { registerSystemIpc } from './system'
import { registerSettingsIpc } from './settings'
import { registerLimitsIpc } from './limits'
import { registerMediaIpc } from './media'
import { registerFilesIpc } from './files'
import { registerPrivacyIpc } from './privacy'
import { registerAppsIpc } from './apps'
import { registerUsageIpc } from './usage'
import { registerBatteryIpc } from './battery'
import { registerDisplayIpc } from './display'
import { registerAudioIpc } from './audio'
import { registerLyricsIpc } from './lyrics'
import { registerAgentActivityIpc } from './agentActivity'
import { registerBookmarksIpc } from './bookmarks'
import { registerNotificationsIpc } from './notifications'

export function registerIpc() {
  registerStoreIpc()
  registerPhotoIpc()
  registerSystemIpc()
  registerSettingsIpc()
  registerLimitsIpc()
  registerMediaIpc()
  registerFilesIpc()
  registerPrivacyIpc()
  registerAppsIpc()
  registerUsageIpc()
  registerBatteryIpc()
  registerDisplayIpc()
  registerAudioIpc()
  registerLyricsIpc()
  registerAgentActivityIpc()
  registerBookmarksIpc()
  registerNotificationsIpc()
}

