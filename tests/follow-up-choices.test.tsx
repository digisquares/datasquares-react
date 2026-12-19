/**
 * @vitest-environment jsdom
 *
 * 0.16: the follow-ups an answer offers as their chips read (`followUpChoices`) and the words on the chip pressed
 * (`label`), as the chat page sends them.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { DataSquaresChat } from '../src/DataSquaresChat.js'
import { simulateChat } from '../src/testing.js'
import { boundedFollowUpChoices, isEmbedOutMessage } from '../src/protocol.js'

const BASE = 'https://app.datasquares.test'
const getToken = async () => 'token'
const frame = () => document.querySelector('iframe') as HTMLIFrameElement

afterEach(cleanup)

describe('0.16: a follow-up as its chip reads', () => {
  it('onAnswer carries each follow-up as its chip reads beside the text it sends', () => {
    const onAnswer = vi.fn()
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} defaultMode="inline" onAnswer={onAnswer} />)
    const chat = simulateChat(frame())
    const followUpChoices = [{ label: 'As a chart', question: 'Show it as a chart.' }]
    chat.answer({ question: 'Who leads?', answer: 'North.', conversationId: 'c-1', followUps: ['Show it as a chart.'], followUpChoices, answerIndex: 0 })
    expect(onAnswer).toHaveBeenCalledWith({ question: 'Who leads?', answer: 'North.', conversationId: 'c-1', blocked: false, followUps: ['Show it as a chart.'], followUpChoices, answerIndex: 0 })
  })

  it('onFollowUp carries the words on the chip the person pressed', () => {
    const onFollowUp = vi.fn()
    render(<DataSquaresChat baseUrl={BASE} getToken={getToken} defaultMode="inline" onFollowUp={onFollowUp} />)
    const chat = simulateChat(frame())
    chat.followUp({ question: 'Show it as a chart.', label: 'As a chart', conversationId: 'c-1' })
    chat.followUp({ question: 'What stands out?', source: 'suggestion' })
    expect(onFollowUp.mock.calls.map((c) => c[0])).toEqual([
      { conversationId: 'c-1', question: 'Show it as a chart.', label: 'As a chart', source: 'follow-up' },
      { conversationId: null, question: 'What stands out?', source: 'suggestion' },
    ])
  })

  it('keeps only well-formed choices, and none when none is left', () => {
    expect(boundedFollowUpChoices(undefined)).toBeUndefined()
    expect(boundedFollowUpChoices([{ label: 1, question: 'q' }, 'x'])).toBeUndefined()
    expect(boundedFollowUpChoices([{ label: 'A', question: 'a?' }, { label: '', question: 'b?' }, { label: 'C', question: 'c?', extra: 1 }])).toEqual([
      { label: 'A', question: 'a?' },
      { label: 'C', question: 'c?' },
    ])
  })

  it('the guard takes a follow-up with or without a label, never a label that is not text', () => {
    const pick = { type: 'ds:chat-follow-up', version: 1, conversationId: null, question: 'q', source: 'follow-up' }
    expect(isEmbedOutMessage(pick)).toBe(true)
    expect(isEmbedOutMessage({ ...pick, label: 'Q' })).toBe(true)
    expect(isEmbedOutMessage({ ...pick, label: 3 })).toBe(false)
  })
})
