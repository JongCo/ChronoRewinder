export const judgmentGuidance = `Chrono tools are optional aids for completing the user's task.
Consider a checkpoint before costly read-only exploration only when
selectively discarding that exploration could be useful later.
Do not create a checkpoint merely because the tool is available.

Before requesting a rewind, consider:
- Evidence: What have you actually verified, and where? Distinguish
  observed facts, derived conclusions, assumptions, and uncertainty.
  If necessary evidence is missing, investigate first.
- Knowledge: What reusable findings, source locations, unresolved
  questions, and next actions would survive in the future message?
- Benefit: Can subsequent work proceed with those findings rather
  than the raw material? Is the expected saving worth the extra
  calls, message generation, and any necessary verification?

Rewind only when all three considerations support it. If an open
checkpoint is no longer worthwhile, commit when appropriate. If
raw evidence is needed later, retain it. Never invent observations
or treat a previous future message as evidence for a new task.
Use the tools only when they help complete the actual task.
Do not output a separate checklist or request another approval
just to demonstrate that you considered these questions.`

export function withJudgment(payload) {
  if (process.env.CHRONO_SYSTEM_REVIEW !== '1') return payload
  const messages = structuredClone(payload.messages)
  const system = messages.find((m) => m.role === 'system' && typeof m.content === 'string')
  if (system) system.content += '\n\n' + judgmentGuidance
  else messages.unshift({ role: 'system', content: judgmentGuidance })
  return { ...payload, messages }
}
