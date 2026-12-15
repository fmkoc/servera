import { expect, test, vi } from 'vitest'
import { ProblemNote } from './ChannelDialog'

const hooks = vi.hoisted(() => ({ scrollIntoView: vi.fn(), effects: [] as (() => unknown)[] }))

// These tests have no DOM: the note's ref points at a stub, and its effects are kept to run by hand.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useRef: () => ({ current: { scrollIntoView: hooks.scrollIntoView } }),
  useEffect: (effect: () => unknown) => hooks.effects.push(effect),
}))

test('the problem note scrolls into view and leaves React nothing to clean up', () => {
  // Recent Chrome returns a promise here. React calls whatever an effect returns when the note
  // changes or goes away, and a promise cannot be called.
  hooks.scrollIntoView.mockReturnValue(Promise.resolve())
  ProblemNote({ problem: { summary: 'the receiver answered 500' } })

  expect(hooks.effects).toHaveLength(1)
  expect(hooks.effects[0]()).toBeUndefined()
  expect(hooks.scrollIntoView).toHaveBeenCalledOnce()
})
