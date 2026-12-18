// TUI-only entry: a compact one-line status above the session composer plus
// the full Knowledge Note Preview in a bottom strip under the composer
// (/chrono toggles). It subscribes to the native tool input events
// (session.tool.input.*) and the RPC confirmation channel, and renders what
// the model is actually streaming — no replay, no timers, no extra LLM calls.
// All state transitions live in src/preview.js (pure, tested); this file is
// JSX and subscriptions only. Every subscription is keyed by the tool-call id,
// so consecutive rewinds never cross-contaminate. Failures stay inside this
// file: the preview is display-only and cannot affect rewind behavior. Types
// are erased by the Solid transform, so no runtime imports beyond solid-js are
// needed here.
import { createEffect, For, Show } from 'solid-js'
import { createStore } from 'solid-js/store'
import type { Context } from '@opencode/plugin/tui'
import { confirmed } from './src/rpc.js'
import { apply, initial, wrap, LIMITS } from './src/preview.js'

function outcomeMark(outcome, colors) {
  if (outcome === 'done') return { text: '✓', color: colors.accent }
  if (outcome === 'refused') return { text: 'refused', color: colors.muted }
  if (outcome === 'failed') return { text: '✗', color: colors.bad }
  return null
}

function clip(text, width) {
  const value = String(text ?? '')
  return value.length > width ? value.slice(0, width - 1) + '…' : value
}

// Latest rewind/send entry for one session, newest first; null when there is none.
function latestCut(store, sessionID) {
  for (let i = store.order.length - 1; i >= 0; i--) {
    const id = store.order[i]
    const entry = store.calls[id]
    if (!entry || entry.sessionID !== sessionID) continue
    if (entry.name === 'chrono_rewind' || entry.name === 'chrono_send') return { id, entry }
  }
  return null
}

function Entry(props) {
  const entry = () => props.store.calls[props.id]
  const latest = () => props.latest
  const mark = () => outcomeMark(entry()?.outcome, props.colors)
  const number = () => props.store.numbers[props.id]
  const isCut = () => entry()?.name === 'chrono_rewind' || entry()?.name === 'chrono_send'
  const lines = () => wrap(entry()?.text, props.width ?? LIMITS.wrapWidth)
  let scroll
  // Follow the stream while drafting; release sticky when the user scrolls
  // away, and re-attach only when they are back at the bottom.
  const syncSticky = () => {
    if (!scroll || entry()?.status !== 'Drafting') return
    const atBottom = scroll.scrollTop >= scroll.scrollHeight - scroll.viewport.height
    scroll.stickyScroll = atBottom
  }
  createEffect(() => {
    entry()?.text
    syncSticky()
  })
  return (
    <box flexDirection="column" paddingLeft={1}>
      <box flexDirection="row" gap={1}>
        <text fg={props.colors.accent}>
          {isCut() ? `Cut ${number() ?? '—'}` : 'Checkpoint'}
        </text>
        <text fg={entry()?.status === 'Rewind Confirmed' ? props.colors.accent : props.colors.muted}>
          {entry()?.status}
        </text>
        <Show when={mark()}>
          <text fg={mark().color}>{mark().text}</text>
        </Show>
      </box>
      <Show when={entry()?.text && latest()}>
        <scrollbox
          ref={(r) => {
            scroll = r
            r?.verticalScrollBar?.on?.('change', syncSticky)
          }}
          height={Math.min(LIMITS.noteHeight, Math.max(1, lines().length))}
          stickyScroll={false}
          flexShrink={0}
        >
          <For each={lines()}>
            {(line) => <text fg={props.colors.text}>{line}</text>}
          </For>
        </scrollbox>
      </Show>
    </box>
  )
}

function Preview(props) {
  const ids = () =>
    props.store.order
      .filter((id) => props.store.calls[id]?.sessionID === props.sessionID)
      .slice(-LIMITS.preview)
  const purpose = () => props.store.purposes[props.sessionID] ?? ''
  return (
    // The shell always renders so the strip never looks empty; entries stream
    // in when the model drafts a checkpoint.
    <box
      flexDirection="column"
      border={['top']}
      borderColor={props.colors.accent}
      paddingLeft={1}
      flexShrink={0}
    >
      <box flexDirection="row" gap={1}>
        <text fg={props.colors.accent}>Chrono Rewinder</text>
        <Show when={purpose()}>
          <text fg={props.colors.muted}>{purpose()}</text>
        </Show>
        <Show when={props.hint}>
          <text fg={props.colors.muted}>{props.hint}</text>
        </Show>
      </box>
      <Show when={ids().length}>
        <For each={ids()}>
          {(id, index) => (
            <Entry
              id={id}
              latest={index() === ids().length - 1}
              store={props.store}
              colors={props.colors}
              width={props.width}
            />
          )}
        </For>
      </Show>
      <Show when={!ids().length}>
        <text fg={props.colors.muted}>No checkpoint activity in this session yet.</text>
        <text fg={props.colors.muted}>
          Ask the model to call chrono_checkpoint — the note streams here while it drafts.
        </text>
      </Show>
    </box>
  )
}

// One-line composer status: checkpoint purpose plus the newest cut state. The
// full preview lives in the bottom strip; this line never blocks the composer.
function StatusLine(props) {
  const purpose = () => props.store.purposes[props.sessionID] ?? ''
  const cut = () => latestCut(props.store, props.sessionID)
  const mark = () => outcomeMark(cut()?.entry.outcome, props.colors)
  const number = () => (cut() ? props.store.numbers[cut().id] : null)
  return (
    <Show when={purpose() || cut()}>
      <box flexDirection="row" gap={1} paddingLeft={1} flexShrink={0}>
        <text fg={props.colors.accent}>Chrono</text>
        <Show when={purpose()}>
          <text fg={props.colors.muted}>Checkpoint: {clip(purpose(), 100)}</text>
        </Show>
        <Show when={cut()}>
          <text fg={cut().entry.status === 'Rewind Confirmed' ? props.colors.accent : props.colors.muted}>
            Cut {number() ?? '—'} {cut().entry.status}
          </text>
        </Show>
        <Show when={mark()}>
          <text fg={mark().color}>{mark().text}</text>
        </Show>
      </box>
    </Show>
  )
}

export default {
  id: 'chrono-rewinder',
  async setup(context) {
    const theme = context.theme ?? {}
    const colors = {
      accent: theme.text?.feedback?.info?.base ?? 'cyan',
      muted: theme.text?.muted ?? 'gray',
      bad: theme.text?.feedback?.error?.base ?? 'red',
      text: theme.text?.base ?? 'white',
    }
    const [store, setStore] = createStore(initial())
    // Client-local open/closed flag for the bottom strip. Pure display state
    // owned by this file, so the tested state machine stays untouched.
    const [ui, setUi] = createStore({ previewOpen: false })
    const offs = []
    // One subscription per native event type; apply() is pure and ignores
    // anything the preview does not track.
    for (const type of ['session.tool.input.started', 'session.tool.input.delta', 'session.tool.input.ended', 'session.tool.success', 'session.tool.failed']) {
      offs.push(context.data.on(type, (event) => setStore(apply(event, store))))
    }
    // Rewind Confirmed: the server announces each settled cut by tool-call id.
    // Live-only channel: without it the preview still streams and ends Ready.
    try {
      offs.push(
        context.client.rpc(confirmed).events.on('confirmed', (event) =>
          setStore(apply({ type: 'rpc.chrono-rewinder.confirmed', data: event.data }, store)),
        ),
      )
    } catch {
      // Subscription failures stay silent.
    }
    // Toggle: /chrono (command palette included) opens/closes the bottom strip.
    // No global keybind is claimed, so session keys never clash.
    try {
      context.keymap.layer(() => ({
        mode: 'global',
        commands: [
          {
            id: 'chrono.preview',
            title: 'Chrono preview',
            description: 'Toggle the Knowledge Note preview strip under the composer',
            group: 'Chrono',
            bind: false,
            palette: true,
            slash: { name: 'chrono' },
            run: () => setUi('previewOpen', !ui.previewOpen),
          },
        ],
      }))
    } catch {
      // No keymap support: the strip stays closed; the status line still shows.
    }
    // Bottom strip: appended to the prompt footer, under the composer, only
    // while toggled open and a session is selected.
    offs.push(
      context.ui.slot({
        append: 'prompt.footer',
        render: (input) => (
          <Show when={ui.previewOpen && input.sessionID}>
            <Preview
              store={store}
              sessionID={input.sessionID}
              colors={colors}
              hint="/chrono to close"
            />
          </Show>
        ),
      }),
    )
    // One-line status above the composer; it never blocks input.
    offs.push(
      context.ui.slot({
        prepend: 'session.composer.top',
        render: (input) => (
          <StatusLine store={store} sessionID={input.sessionID} colors={colors} />
        ),
      }),
    )
    return () => {
      for (const off of offs) {
        try {
          off()
        } catch {
          // Cleanup is best-effort.
        }
      }
    }
  },
}