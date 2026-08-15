import React, { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  applyAppUpdate,
  dismissUpdatePrompt,
  isUpdateBannerVisible,
  subscribeAppUpdate,
} from '../../../pwa/initAppUpdate'
import styles from './AppUpdateBanner.module.css'

const AppUpdateBanner: React.FC = () => {
  const location = useLocation()
  const [visible, setVisible] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)

  useEffect(() => {
    const sync = () => setVisible(isUpdateBannerVisible(location.pathname))
    sync()
    const unsubscribe = subscribeAppUpdate(() => sync())

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sync()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [location.pathname])

  if (!visible) return null

  const handleUpdate = () => {
    if (isUpdating) return
    setIsUpdating(true)
    void applyAppUpdate()
  }

  return (
    <div className={styles.banner} role="status" aria-live="polite">
      <span className={styles.text}>A new version of the app is available</span>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primary}
          onClick={handleUpdate}
          disabled={isUpdating}
        >
          {isUpdating ? 'Updating…' : 'Update'}
        </button>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => dismissUpdatePrompt(30)}
          disabled={isUpdating}
        >
          Later
        </button>
      </div>
    </div>
  )
}

export default AppUpdateBanner
