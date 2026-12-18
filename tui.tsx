// TUI-only entry: a compact one-line status above the session composer plus the
// full Knowledge Note Preview in a host-managed session panel (/chrono toggles).
// It subscribes to the native tool input events (session.tool.input.*) and the
// RPC confirmation channel, and renders what the model is actually streaming —
// no replay, no timers, no extra LLM calls. All state transitions live in
// src/preview.js (pure, tested); this file is JSX and subscriptions only.
// Every subscription is keyed by the tool-call id, so consecutive rewinds never
// cross-contaminate. Failures stay inside this file: the preview is display-only
// and cannot affect rewind behavior. On hosts without the panel API the legacy
// full preview stays above the composer. Types are erased by the Solid
// transform, so no runtime imports beyond solid-js are needed here.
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
    // The shell always renders so the panel never looks empty/black; entries
    // stream in when the model drafts a checkpoint.
    <box
      flexDirection="column"
      border={['left']}
      borderColor={props.colors.accent}
      paddingRight={1}
      flexShrink={0}
    >
      <box flexDirection="row" gap={1} paddingLeft={1}>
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

// Panel-scoped keys, registered from inside the panel contribution so they
// dispatch only while the preview panel owns input: Escape closes it and f
// toggles fullscreen. They cannot clash with session keys elsewhere.
function PanelBody(props) {
  try {
    props.context.keymap.layer(() => ({
      mode: 'global',
      commands: [
        {
          id: 'chrono.preview.close',
          title: 'Close Chrono preview',
          group: 'Chrono',
          bind: 'escape',
          run: () => props.panel.close(),
        },
        {
          id: 'chrono.preview.fullscreen',
          title: 'Toggle Chrono preview fullscreen',
          group: 'Chrono',
          bind: 'f',
          run: () => props.panel.toggleFullscreen(),
        },
      ],
    }))
  } catch {
    // No panel-scoped keymap support: close the panel with /chrono from the
    // composer after regaining focus, or restart the TUI.
  }
  return (
    <Preview
      store={props.store}
      sessionID={props.panel.sessionID}
      colors={props.colors}
      hint="Esc close · f fullscreen"
      width={Math.min(LIMITS.wrapWidth, Math.max(20, (props.panel.width ?? LIMITS.wrapWidth) - 4))}
    />
  )
}

// One-line composer status: checkpoint purpose plus the newest cut state. The
// full preview lives in the session panel; this line never blocks the composer.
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
    // Panel support: hosts without ui.panel keep the legacy full preview above
    // the composer. Everything below is display-only; failures stay silent.
    const panels =
      context.ui && typeof context.ui.panel?.open === 'function' ? context.ui.panel : null
    if (panels) {
      try {
        context.keymap.layer(() => ({
          mode: 'global',
          commands: [
            {
              id: 'chrono.preview',
              title: 'Chrono preview panel',
              description: 'Toggle the Knowledge Note preview panel for this session',
              group: 'Chrono',
              bind: false,
              palette: true,
              slash: { name: 'chrono' },
              run: () => {
                const current = panels.current()
                if (current && current.name === 'chrono.preview') {
                  panels.close()
                  return
                }
                if (!panels.open('chrono.preview')) {
                  context.ui.toast.show({
                    message: 'Chrono preview needs an open session',
                    variant: 'info',
                  })
                }
              },
            },
          ],
        }))
      } catch {
        // No keymap support: the panel stays closed; the status line still shows.
      }
    }
    if (panels) {
      offs.push(
        context.ui.slot({
          append: 'session.panel',
          render: (panel) => (
            <Show when={panel.name === 'chrono.preview'}>
              <PanelBody panel={panel} store={store} colors={colors} context={context} />
            </Show>
          ),
        }),
      )
    }
    // Placement: one-line status above the composer when panels exist; the
    // legacy full preview stays there otherwise.
    offs.push(
      context.ui.slot({
        prepend: 'session.composer.top',
        render: (input) =>
          panels ? (
            <StatusLine store={store} sessionID={input.sessionID} colors={colors} />
          ) : (
            <Preview store={store} sessionID={input.sessionID} colors={colors} />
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