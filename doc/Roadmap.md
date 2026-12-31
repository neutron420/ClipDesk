# Clipdesk roadmap

Clipdesk brings useful controls and live work status into the Windows notch. This roadmap focuses on making that command center more dependable, easier to understand, and useful across more of the workday.

These are proposed directions, not release dates or promises. Work can change as we learn from real use and agent or Windows behavior.

## The product idea

**One small place to see what is happening and take the next action.** Clipdesk should let people keep their normal apps and terminals while the notch makes active work glanceable and gives them fast, safe controls.

## Next: dependable agent handoff

Make messages sent from the notch behave predictably across supported agents and terminal types.

- Show a clear delivery state: queued, sent to the live terminal, resumed in the background, or needs attention.
- Keep a message available when delivery fails, with a clear retry or cancel action.
- Show the delivered prompt and the agent's reply in the notch's turn history when the agent's local session log provides them.
- Match each agent to the right terminal when more than one session is open; never guess between ambiguous terminals.
- Keep approvals and prompt delivery separate so a queued follow-up cannot approve or bypass a risky action.

## Then: a unified agent inbox

Help users move between active coding sessions without losing their place.

- Group sessions by project and agent, with working, waiting, and finished states.
- Surface pending approvals and failed deliveries first.
- Add search across locally available prompts, replies, and tool steps.
- Let users reopen a session or copy a handoff summary when they need to continue elsewhere.
- Make notification behavior configurable so users can choose which agent events open or badge the notch.

## Later: useful context at a glance

Make the notch more helpful during longer tasks without turning it into another full-size dashboard.

- Show a compact task plan with the current step and completed steps.
- Summarize files changed and lines added or removed for the current turn.
- Add a concise end-of-turn recap with links or actions to inspect the full session.
- Allow users to pin a project or session for quick access while keeping other sessions available.
- Offer quiet hours and per-agent notification controls.

## Broader Clipdesk improvements

- Add multi-monitor placement and per-display preferences.
- Add keyboard shortcuts for opening the notch and reaching common actions.
- Improve accessibility with clear keyboard navigation, screen-reader labels, and stronger contrast options.
- Keep background work lightweight, and explain which local data each feature reads and stores.

## Product principles

1. **Stay in the user's workflow.** Keep existing terminals and apps as the place where work happens.
2. **Make state visible.** Clearly distinguish a queued message from one delivered to a live terminal.
3. **Fail safely.** If Clipdesk cannot identify a session confidently, ask the user to choose instead of sending to the wrong one.
4. **Keep control local.** Prefer local session files and direct integrations; explain any feature that needs a network service.
5. **Fit the notch.** Show the next useful action first and let users open details when they need them.
