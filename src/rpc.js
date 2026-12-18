// Live confirmation channel for the TUI preview: one ephemeral RPC event per
// settled cut, keyed by the rewind/send tool call that produced it. The server
// registers this definition and emits after a projection settles a cut; the TUI
// subscribes by id. Rpc.define is an identity transform, so a plain object is
// the whole contract. Emission is read-only and best-effort: a failed emit can
// never alter projection, state or rewind behavior.
export const confirmed = {
  id: 'chrono-rewinder',
  methods: {},
  events: {
    confirmed: {
      schema: {
        type: 'object',
        properties: {
          sessionID: { type: 'string' },
          toolCallID: { type: 'string' },
          number: { type: 'integer' },
        },
        required: ['sessionID', 'toolCallID', 'number'],
        additionalProperties: false,
      },
    },
  },
}