import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { hexian } from './core/controller'

const store = createStore(() => ({ state: hexian.getState() }))
hexian.subscribe(() => store.setState({ state: hexian.getState() }))

export function useHexian() {
  return useStore(store).state
}

export { hexian }
