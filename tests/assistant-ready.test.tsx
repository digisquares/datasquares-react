/** @vitest-environment jsdom */
/**
 * 0.13.0: the assistant as the chat page says it in `ds:ready` (`assistant`: `{ name, named, face, faceUrl }`), where
 * the package names or shows the assistant: the launcher's words and icon, the loading and error states, the frame's
 * accessible name. Kept per DataSquares address like the look; your words always win; before the first ready, and
 * from a page that says none, the words are the package's own.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DataSquaresChat, DataSquaresEmbed, type ChatAssistant } from '../src/index.js'
import { assistantTexts, chatAssistantOf, frameTitleOf, launcherLabelOf, recallChatAssistant, rememberChatAssistant } from '../src/chat-assistant.js'
import { defineDataSquaresElements } from '../src/element.js'
import { simulateChat, simulateEmbed } from '../src/testing.js'

const BASE = 'https://app.datasquares.test'
const PICTURE = 'https://api.datasquares.test/api/ai/assistant/face/w1/3'
const ASHA: ChatAssistant = { name: 'Asha', named: true, face: { kind: 'picture' }, faceUrl: PICTURE }
const UNNAMED: ChatAssistant = { name: 'DataSquares AI', named: false, face: { kind: 'sparkle' }, faceUrl: null }
const getToken = async () => 'signed.token'
const frame = () => document.querySelector('iframe')!
const launcherButton = () => document.querySelector('[data-ds-chat-launcher]') as HTMLButtonElement | null
const remember = (a: ChatAssistant) => window.localStorage.setItem(`ds-chat-assistant:${BASE}`, JSON.stringify(a))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.localStorage.clear()
  document.body.innerHTML = ''
})

describe('the assistant a ds:ready carries, read again', () => {
  it('keeps a name, `named` only when true, a face it knows, and a picture only for a picture face (http(s), absolute)', () => {
    expect(chatAssistantOf({ ...ASHA, name: '  Asha  ' })).toEqual(ASHA)
    expect(chatAssistantOf({ name: 'Asha', named: 'yes', face: { kind: 'character', character: 'owl' }, faceUrl: PICTURE })).toEqual({
      name: 'Asha', named: false, face: { kind: 'character', character: 'owl' }, faceUrl: null,
    })
    expect(chatAssistantOf({ name: 'Asha', named: true, face: { kind: 'hologram' } })?.face).toEqual({ kind: 'sparkle' })
    expect(chatAssistantOf({ name: 'Asha', named: true, face: { kind: 'letter', letter: 'A', color: '#2f7d74' } })?.face).toEqual({ kind: 'letter', letter: 'A', color: '#2f7d74' })
    for (const bad of ['javascript:alert(1)', '/api/ai/assistant/face/w1/3', 'data:image/png;base64,AAAA', 42]) {
      expect(chatAssistantOf({ ...ASHA, faceUrl: bad })?.faceUrl, String(bad)).toBeNull()
    }
    // The badge: only `true`, and never on the sparkle.
    expect(chatAssistantOf({ ...ASHA, badge: true })?.badge).toBe(true)
    expect(chatAssistantOf({ ...ASHA, badge: 'yes' })).not.toHaveProperty('badge')
    expect(chatAssistantOf({ ...UNNAMED, badge: true })).not.toHaveProperty('badge')
    for (const none of [undefined, null, 'Asha', [], { named: true }, { name: '   ' }, { name: 'x'.repeat(41) }]) expect(chatAssistantOf(none)).toBeNull()
  })

  it('the words: named, its name; unnamed (or none), the package’s own', () => {
    expect(launcherLabelOf(ASHA)).toBe('Ask Asha')
    expect(frameTitleOf(ASHA)).toBe('Asha chat')
    expect(assistantTexts(ASHA)).toMatchObject({ loading: 'Opening Asha…', forbidden: "Asha isn't available here.", tryAgain: 'Try again' })
    for (const a of [UNNAMED, null]) {
      expect(launcherLabelOf(a)).toBe('Ask AI')
      expect(frameTitleOf(a)).toBe('DataSquares AI chat')
      expect(assistantTexts(a).loading).toBe('Opening Ask AI…')
    }
  })
})

describe('kept per DataSquares address and person (`identity`)', () => {
  it('two people on one host each keep their own; with no identity, the address’s', () => {
    rememberChatAssistant(BASE, ASHA, 'person-1')
    rememberChatAssistant(BASE, { ...ASHA, name: 'Mira' }, 'person-2')
    expect(recallChatAssistant(BASE, 'person-1')?.name).toBe('Asha')
    expect(recallChatAssistant(BASE, 'person-2')?.name).toBe('Mira')
    expect(recallChatAssistant(BASE)).toBeNull()
    expect(recallChatAssistant('https://other.datasquares.test', 'person-1')).toBeNull()
    // The person's id is not written into the browser's storage as it is.
    expect(Object.keys(window.localStorage).join(' ')).not.toContain('person-1')
  })

  it('React: two people on one host; a change of identity drops the last person’s and reads the next one’s', () => {
    rememberChatAssistant(BASE, ASHA, 'person-1')
    rememberChatAssistant(BASE, { ...ASHA, name: 'Mira' }, 'person-2')
    const { rerender } = render(<DataSquaresChat baseUrl={BASE} getToken={getToken} identity="person-1" />)
    expect(launcherButton()!.textContent).toBe('Ask Asha')
    rerender(<DataSquaresChat baseUrl={BASE} getToken={getToken} identity="person-2" />)
    expect(launcherButton()!.textContent).toBe('Ask Mira')
    // person-1's is dropped from this browser.
    expect(recallChatAssistant(BASE, 'person-1')).toBeNull()
    rerender(<DataSquaresChat baseUrl={BASE} getToken={getToken} identity="person-3" />)
    expect(launcherButton()!.textContent).toBe('Ask AI')
  })

  it('React: what the chat says is kept for the person it said it to', () => {
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} defaultOpen identity="person-1" />)
    simulateChat(frame()).ready({ assistant: ASHA })
    expect(recallChatAssistant(BASE, 'person-1')?.name).toBe('Asha')
    expect(recallChatAssistant(BASE)).toBeNull()
  })

  it('React: another base URL reads that address’s', () => {
    rememberChatAssistant(BASE, ASHA)
    const { rerender } = render(<DataSquaresChat baseUrl={BASE} getToken={getToken} />)
    expect(launcherButton()!.textContent).toBe('Ask Asha')
    rerender(<DataSquaresChat baseUrl="https://other.datasquares.test" getToken={getToken} />)
    expect(launcherButton()!.textContent).toBe('Ask AI')
  })
})

describe('DataSquaresChat', () => {
  it('starts with "Ask AI", then names the assistant the chat said, and starts with it the next time', () => {
    const onReady = vi.fn()
    const first = render(<DataSquaresChat baseUrl={BASE} getToken={getToken} onReady={onReady} />)
    expect(launcherButton()).toHaveProperty('textContent', 'Ask AI')
    expect(launcherButton()!.querySelector('svg')).not.toBeNull()
    fireEvent.click(launcherButton()!)
    expect(screen.getByRole('status').textContent).toBe('Opening Ask AI…')
    expect(frame().title).toBe('DataSquares AI chat')
    const chat = simulateChat(frame())
    chat.ready({ assistant: ASHA })
    expect(onReady).toHaveBeenCalledWith({ items: [], assistant: ASHA })
    expect(frame().title).toBe('Asha chat')
    expect(frame().closest('[role="dialog"]')!.getAttribute('aria-label')).toBe('Asha chat')
    chat.requestMode('minimized')
    expect(launcherButton()!.textContent).toBe('Ask Asha')
    expect(launcherButton()!.querySelector('img')!.getAttribute('src')).toBe(PICTURE)
    first.unmount()

    // The next time: the assistant from the start, before the chat says anything.
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} />)
    expect(launcherButton()!.textContent).toBe('Ask Asha')
    fireEvent.click(launcherButton()!)
    expect(screen.getByRole('status').textContent).toBe('Opening Asha…')
    expect(frame().title).toBe('Asha chat')
    cleanup()
    // Kept per address: another DataSquares address starts with the package's words.
    render(<DataSquaresChat baseUrl="https://other.datasquares.test" getToken={getToken} />)
    expect(launcherButton()!.textContent).toBe('Ask AI')
  })

  it('a picture that does not load: the sparkle', () => {
    remember(ASHA)
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} />)
    fireEvent.error(launcherButton()!.querySelector('img')!)
    expect(launcherButton()!.querySelector('img')).toBeNull()
    expect(launcherButton()!.querySelector('svg')).not.toBeNull()
    expect(launcherButton()!.textContent).toBe('Ask Asha')
  })

  it('the app’s sparkle badge on the face picture when the chat says so; none when false, absent, or on the sparkle', () => {
    remember({ ...ASHA, badge: true })
    const first = render(<DataSquaresChat baseUrl={BASE} getToken={getToken} />)
    const badge = launcherButton()!.querySelector('[data-ds-chat-launcher-badge]') as HTMLElement
    expect(badge).not.toBeNull()
    // As the app's: 10 px on a 20 px face, 3 px outside its lower right corner, a 7 px sparkle.
    expect([badge.style.width, badge.style.right, badge.style.bottom]).toEqual(['10px', '-3px', '-3px'])
    expect(badge.querySelector('svg')!.getAttribute('width')).toBe('7')
    first.unmount()
    for (const a of [ASHA, { ...ASHA, badge: false }]) {
      remember(a)
      const { unmount } = render(<DataSquaresChat baseUrl={BASE} getToken={getToken} />)
      expect(launcherButton()!.querySelector('img')).not.toBeNull()
      expect(launcherButton()!.querySelector('[data-ds-chat-launcher-badge]')).toBeNull()
      unmount()
    }
    // A picture that does not load: the plain sparkle, no badge.
    remember({ ...ASHA, badge: true })
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} />)
    fireEvent.error(launcherButton()!.querySelector('img')!)
    expect(launcherButton()!.querySelector('[data-ds-chat-launcher-badge]')).toBeNull()
  })

  it('your words win: launcherLabel, frameTitle and each of texts (the rest say its name)', () => {
    remember(ASHA)
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} defaultMode="inline" frameTitle="Support" texts={{ loading: 'Hang on' }} />)
    expect(frame().title).toBe('Support')
    expect(screen.getByRole('status').textContent).toBe('Hang on')
    act(() => simulateChat(frame()).error('forbidden'))
    expect(screen.getByRole('alert').textContent).toContain("Asha isn't available here.")
    cleanup()
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} launcherLabel="Help" />)
    expect(launcherButton()!.textContent).toBe('Help')
    // The icon is the assistant's still: your label is words only.
    expect(launcherButton()!.querySelector('img')).not.toBeNull()
  })

  it('an unnamed assistant, and a chat page that says none, keep "Ask AI"', () => {
    const onReady = vi.fn()
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} defaultOpen onReady={onReady} />)
    const chat = simulateChat(frame())
    chat.ready({ assistant: UNNAMED })
    expect(frame().title).toBe('DataSquares AI chat')
    chat.requestMode('minimized')
    expect(launcherButton()!.textContent).toBe('Ask AI')
    expect(launcherButton()!.querySelector('img')).toBeNull()
    cleanup()
    remember(ASHA)
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} defaultOpen onReady={onReady} />)
    simulateChat(frame()).ready()
    // A page before 0.13.0 says none: what was kept stays, and onReady hears no assistant.
    expect(onReady).toHaveBeenLastCalledWith({ items: [] })
    expect(frame().title).toBe('Asha chat')
  })
})

describe('<datasquares-chat>', () => {
  const chatElement = (attrs: Record<string, string> = {}) => {
    defineDataSquaresElements()
    const el = document.createElement('datasquares-chat')
    el.setAttribute('base-url', BASE)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    document.body.append(el)
    return el
  }
  const launcherOf = (el: HTMLElement) => el.shadowRoot!.querySelector('[part="launcher"]') as HTMLButtonElement

  it('names the assistant the chat said, kept for the next time; launcher-label and frame-title win', () => {
    const el = chatElement({ mode: 'inline' })
    const iframe = el.shadowRoot!.querySelector('iframe')!
    expect(iframe.title).toBe('DataSquares AI chat')
    expect(el.shadowRoot!.querySelector('[part="state"]')!.textContent).toContain('Opening Ask AI…')
    const ready = vi.fn()
    el.addEventListener('ds-ready', (e) => ready((e as CustomEvent).detail))
    simulateChat(iframe).ready({ assistant: ASHA })
    expect(ready).toHaveBeenCalledWith({ items: [], assistant: ASHA })
    expect(iframe.title).toBe('Asha chat')
    el.remove()

    const panel = chatElement()
    expect(launcherOf(panel).textContent).toBe('Ask Asha')
    expect(launcherOf(panel).querySelector('img')!.getAttribute('src')).toBe(PICTURE)
    launcherOf(panel).querySelector('img')!.dispatchEvent(new Event('error'))
    expect(launcherOf(panel).querySelector('img')).toBeNull()
    expect(launcherOf(panel).querySelector('svg')).not.toBeNull()
    panel.remove()

    const own = chatElement({ 'launcher-label': 'Help', 'frame-title': 'Support', texts: JSON.stringify({ loading: 'Hang on' }) })
    expect(launcherOf(own).textContent).toBe('Help')
    launcherOf(own).click()
    expect(own.shadowRoot!.querySelector('iframe')!.title).toBe('Support')
    expect(own.shadowRoot!.querySelector('[part="state"]')!.textContent).toContain('Hang on')
    simulateChat(own.shadowRoot!.querySelector('iframe')!).ready({ assistant: { ...ASHA, name: 'Mira' } })
    expect(own.shadowRoot!.querySelector('iframe')!.title).toBe('Support')
  })

  it('the badge on the launcher’s picture when the chat says so, none otherwise', () => {
    remember({ ...ASHA, badge: true })
    const el = chatElement()
    const badge = launcherOf(el).querySelector('[part="launcher-badge"]') as HTMLElement
    expect(badge.style.width).toBe('10px')
    expect(badge.style.right).toBe('-3px')
    el.remove()
    remember(ASHA)
    expect(launcherOf(chatElement()).querySelector('[part="launcher-badge"]')).toBeNull()
  })

  it('reads the kept assistant again when base-url or identity changes, and drops the last person’s', () => {
    rememberChatAssistant(BASE, ASHA, 'person-1')
    rememberChatAssistant(BASE, { ...ASHA, name: 'Mira' }, 'person-2')
    rememberChatAssistant('https://other.datasquares.test', { ...ASHA, name: 'Ravi' }, 'person-2')
    const el = chatElement({ identity: 'person-1' })
    expect(launcherOf(el).textContent).toBe('Ask Asha')
    el.setAttribute('identity', 'person-2')
    expect(launcherOf(el).textContent).toBe('Ask Mira')
    expect(recallChatAssistant(BASE, 'person-1')).toBeNull()
    el.setAttribute('base-url', 'https://other.datasquares.test')
    expect(launcherOf(el).textContent).toBe('Ask Ravi')
  })

  it('the states say a named assistant’s name', () => {
    remember(ASHA)
    const el = chatElement({ mode: 'inline' })
    expect(el.shadowRoot!.querySelector('[part="state"]')!.textContent).toContain('Opening Asha…')
  })
})

describe('the embed', () => {
  it('onReady and ds-ready hear the assistant its Ask AI shows', () => {
    const onReady = vi.fn()
    render(<DataSquaresEmbed baseUrl={BASE} getToken={getToken} onReady={onReady} />)
    const embed = simulateEmbed(frame())
    embed.ready({ assistant: ASHA })
    expect(onReady).toHaveBeenCalledWith({ contentType: 'dashboard', pages: [], item: null, items: [], assistant: ASHA })
    embed.ready()
    expect(onReady).toHaveBeenLastCalledWith({ contentType: 'dashboard', pages: [], item: null, items: [] })
  })
})
