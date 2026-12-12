/**
 * 0.13.0: the assistant's name and face, as the chat page says them in `ds:ready`, where the package names or shows
 * the assistant: the launcher's words ("Ask Asha") and its icon (the face's picture), the loading and error states
 * ("Opening Asha…") and the frame's accessible name ("Asha chat"). Like the chat's look, the package cannot know them
 * before the chat starts, so it keeps the last ones the page said, per DataSquares address and person (your `identity`),
 * in this browser: the next opening starts with them. Another `identity` drops the last person's. Before the first, and with a page that says none, the words are the package's own ("Ask
 * AI"). Your words always win: `launcherLabel`, `frameTitle` and `texts` (the element's `launcher-label`,
 * `frame-title` and `texts`).
 */
import { DEFAULT_TEXTS, type ChatTexts } from './chat-host.js'
import type { ChatAssistant, ChatAssistantFace, ChatHostTexts } from './protocol.js'

/** The longest name the package takes from the chat page (the app keeps 24 at most). */
export const MAX_ASSISTANT_NAME_CHARS = 40
const MAX_FACE_URL_CHARS = 2048

export const DEFAULT_LAUNCHER_LABEL = 'Ask AI'
export const DEFAULT_FRAME_TITLE = 'DataSquares AI chat'

const shortText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max

function faceOf(raw: unknown): ChatAssistantFace {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { kind: 'sparkle' }
  const f = raw as Record<string, unknown>
  if (f.kind === 'character' && shortText(f.character, 32)) return { kind: 'character', character: f.character.trim() }
  if (f.kind === 'letter' && shortText(f.letter, 8)) return { kind: 'letter', letter: f.letter.trim(), color: shortText(f.color, 32) ? f.color.trim() : 'ai' }
  if (f.kind === 'picture') return { kind: 'picture' }
  return { kind: 'sparkle' }
}

/** An absolute http(s) address of 2,048 characters at most; else null. */
function pictureAddress(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > MAX_FACE_URL_CHARS) return null
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

/**
 * The assistant a `ds:ready` carried, read again: a name of 1 to 40 characters (trimmed), `named` only when it is
 * `true`, a face this package knows (else the sparkle), and the picture's address only for a picture face (an absolute
 * http(s) address), and `badge` only when it is `true` on a face that is not the sparkle. Null when it carried none, or
 * no name.
 */
export function chatAssistantOf(raw: unknown): ChatAssistant | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const a = raw as Record<string, unknown>
  if (!shortText(a.name, MAX_ASSISTANT_NAME_CHARS)) return null
  const face = faceOf(a.face)
  const assistant: ChatAssistant = { name: a.name.trim(), named: a.named === true, faceUrl: face.kind === 'picture' ? pictureAddress(a.faceUrl) : null, face }
  if (a.badge === true && face.kind !== 'sparkle') assistant.badge = true
  return assistant
}

/** A short fingerprint of the person's id (FNV-1a), so the id itself is not written into the browser's storage. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36)
}

/** Per DataSquares address, and per person when your page says who (`identity`): apps and people do not share one. */
const assistantKey = (origin: string, identity?: string | null) =>
  identity ? `ds-chat-assistant:${origin}:${fingerprint(identity)}` : `ds-chat-assistant:${origin}`

/** The assistant the chat page last said, for this DataSquares origin and person (null: none kept, or storage closed to us). */
export function recallChatAssistant(origin: string, identity?: string | null): ChatAssistant | null {
  try {
    const raw = window.localStorage.getItem(assistantKey(origin, identity))
    return raw ? chatAssistantOf(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function rememberChatAssistant(origin: string, assistant: ChatAssistant, identity?: string | null): void {
  try {
    window.localStorage.setItem(assistantKey(origin, identity), JSON.stringify(assistant))
  } catch {
    // Storage closed (a private window, a sandbox): the next opening starts with the package's words.
  }
}

/** Drop what was kept for a person (another `identity` now: the last person's assistant does not stay behind). */
export function forgetChatAssistant(origin: string, identity?: string | null): void {
  try {
    window.localStorage.removeItem(assistantKey(origin, identity))
  } catch {
    // Storage closed: nothing was kept.
  }
}

/** The name the package's words say: a named assistant's; else none (the words stay "Ask AI"). */
const nameOf = (assistant: ChatAssistant | null | undefined) => (assistant?.named ? assistant.name : null)

/** The launcher's words: "Ask {name}" for a named assistant, else "Ask AI". */
export function launcherLabelOf(assistant: ChatAssistant | null | undefined): string {
  const name = nameOf(assistant)
  return name ? `Ask ${name}` : DEFAULT_LAUNCHER_LABEL
}

/** The frame's accessible name: "{name} chat" for a named assistant, else "DataSquares AI chat". */
export function frameTitleOf(assistant: ChatAssistant | null | undefined): string {
  const name = nameOf(assistant)
  return name ? `${name} chat` : DEFAULT_FRAME_TITLE
}

/** The loading and error states' own words, saying a named assistant's name where they say "Ask AI". */
export function assistantTexts(assistant: ChatAssistant | null | undefined): Required<Omit<ChatTexts, keyof ChatHostTexts>> {
  const name = nameOf(assistant)
  if (!name) return DEFAULT_TEXTS
  return {
    ...DEFAULT_TEXTS,
    loading: `Opening ${name}…`,
    error: `${name} could not start. Try again in a moment.`,
    timeout: `${name} did not answer. Check the connection and try again.`,
    forbidden: `${name} isn't available here.`,
  }
}

/** Your words over the assistant's: each of yours wins, the rest say its name. */
export function textsWithAssistant(texts: ChatTexts, assistant: ChatAssistant | null | undefined): ChatTexts {
  return { ...assistantTexts(assistant), ...texts }
}

/**
 * The sparkle badge on the launcher's picture, as the app draws it on a face: a little over a third of the face
 * (at least 10 px), sitting a third of itself outside the lower right corner, its sparkle two thirds of it.
 */
export function faceBadgeSize(face: number): { size: number; out: number; icon: number } {
  const size = Math.max(10, Math.round(face * 0.36))
  return { size, out: -Math.round(size * 0.34), icon: Math.round(size * 0.68) }
}

/** The launcher's picture: the face's picture when the assistant has one; else null (the sparkle). */
export function launcherPictureOf(assistant: ChatAssistant | null | undefined): string | null {
  return assistant?.face.kind === 'picture' ? assistant.faceUrl : null
}
