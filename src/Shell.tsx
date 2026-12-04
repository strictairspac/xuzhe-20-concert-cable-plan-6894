import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import type { Role } from './core/types'
import { meta, moduleNames, roles, routes } from './core/workspace'
import { useHexian, hexian } from './store'
import WorkspaceRoutes from './router'

export default function Shell() {
  const state = useHexian()
  const [error, setError] = useState('')

  async function changeRole(value: string) {
    const message = await hexian.setRole(value as Role)
    setError(message)
  }

  return (
    <div className="shell">
      <header className="masthead">
        <Link className="brand" to="/">
          <span className="brand-mark" aria-hidden="true">
            {meta.brand.slice(0, 1)}
          </span>
          <span className="brand-text">
            {meta.brand}
            <small>{meta.title}</small>
          </span>
        </Link>
        <nav aria-label="业务模块">
          {routes.map((path, index) => (
            <NavLink key={path} to={path} end={path === '/'}>
              {moduleNames[index]}
            </NavLink>
          ))}
        </nav>
        <label className="switch-role">
          演示身份
          <select value={state.role} onChange={event => changeRole(event.target.value)} aria-label="切换演示身份">
            {roles.map(item => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </header>
      {error && <p className="feedback shell-error" role="alert">{error}</p>}
      <WorkspaceRoutes />
      <footer className="site-footer">
        <span>{meta.title}</span>
        <span>核线规则：最大配法 · 共有建议 · 一报一线 · 先确认者为准 · 重试幂等 · 补报保留 · 整批放行</span>
      </footer>
    </div>
  )
}
