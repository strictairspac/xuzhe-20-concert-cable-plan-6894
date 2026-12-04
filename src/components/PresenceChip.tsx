import { useEffect, useState } from 'react'
import { hexian, useHexian } from '../store'
import { readPresence, startPresence, PRESENCE_KEY } from '../core/storage'
import { tabShort } from '../core/workspace'

/** 显示本标签页编号与当前在线的其他标签页数（跨标签页心跳） */
export default function PresenceChip() {
  useHexian() // 状态变化时重渲染（rev 不影响心跳，但确认后计数无妨）
  const [others, setOthers] = useState(0)

  useEffect(() => {
    const stop = startPresence(hexian.tabId)
    const refresh = () => {
      const map = readPresence()
      const now = Date.now()
      const count = Object.entries(map).filter(
        ([id, entry]) => id !== hexian.tabId && now - entry.at < 10000,
      ).length
      setOthers(count)
    }
    refresh()
    const timer = window.setInterval(refresh, 2000)
    const onStorage = (event: StorageEvent) => {
      if (event.key === PRESENCE_KEY) refresh()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      stop()
      window.clearInterval(timer)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return (
    <div className="presence-chip" data-testid="presence-chip" title="每个浏览器标签页有独立编号；两个标签页同时认线时，同一回报以先确认者为准">
      <span className="presence-dot" aria-hidden="true" />
      <span>
        本页 <code>{tabShort(hexian.tabId)}</code>
        {others > 0 && <strong className="presence-others"> · {others} 个其他标签页在线</strong>}
      </span>
    </div>
  )
}
