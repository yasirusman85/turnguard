<div align="center">

# 🛡️ TurnGuard

### Your voice agent heard "yes". Did your caller hear the question?

![Blood 0.0.28](https://img.shields.io/badge/Blood-0.0.28-d90429?style=for-the-badge)
![WebAssembly](https://img.shields.io/badge/WebAssembly-ready-654ff0?style=for-the-badge&logo=webassembly&logoColor=white)
![Model checked](https://img.shields.io/badge/turn_logic-model_checked-2a9d8f?style=for-the-badge)
![API keys](https://img.shields.io/badge/API_keys-none-ffb703?style=for-the-badge)

[The problem](#the-problem) · [Try it](#try-it) · [How it works](#how-it-works) · [The proof](#what-the-model-checker-proves) · [Audit your agent](#audit-your-own-agent) · [Limits](#limits)

<img src="docs/comic.svg" alt="Comic: a caller says yes before hearing the time. Without TurnGuard the robot books 3 A.M. With TurnGuard it waits for a yes after the details." width="100%">

</div>

**TurnGuard is a voice booking agent with one stubborn rule: it only acts on a
"yes" to something the caller actually heard.** It is written in
[Blood](https://github.com/anomalyco/blood), Anomaly's new language, and the
same engine runs natively, in the browser as WebAssembly, and inside Blood's
model checker.

<details>
<summary><b>📸 See the browser demo</b></summary>
<br>

![The browser demo](docs/demo.png)

</details>

## The problem

Speech recognition, the model, playback and tool calls all run at once. So a
caller can say "yes" before the agent has read the details back, a late playback
callback from a cancelled reply can mark the new one as heard, and a booking
goes through that nobody agreed to. A spoken conversation has no undo button.

## The market gap

What already exists (checked December 2026):

- **Simulated-call testing** is crowded: Hamming, Coval, Cekura, Roark and
  Bluejay all sell it ([comparison](https://stork.ai/blog/voice-agent-testing-tools-compared)).
  It samples calls; it does not try every ordering of events.
- **Frameworks** handle part of the runtime problem. LiveKit Agents has
  [adaptive interruption handling](https://docs.livekit.io/agents/logic/turns/adaptive-interruption-handling)
  for backchannels and truncates history to what was heard. Those are **not** new here.

What is still rough:

- Actions and interruptions still interact badly, for example
  [an action's result being lost when the caller cuts in](https://github.com/livekit/agents/issues/8827).
- A [2026 survey of voice agent evaluation](https://arxiv.org/abs/2609.30798)
  found only 13 of 91 evaluation works check external state or action traces.

TurnGuard aims at that spot. I did not find a product that offers these three
together, but that is a search result, not proof that none exists:

1. **A commit gate tied to played audio.** An action runs only after a "yes"
   given once its details were heard.
2. **Exhaustively checked turn logic**, not sampled test calls.
3. **A vendor-neutral log audit** that flags unsafe turns in any agent's calls.

## Try it

> 🎧 Headphones on, or the agent may end up interrupting itself.

The compiled WebAssembly is included, so the demo needs no install and no API key:

```bash
python3 -m http.server -d web 8000
```

Open <http://localhost:8000> in Chrome or Edge. Say "Tuesday at 3 pm", then say
"yes" while the agent is still reading it back. Untick **Guards on** and do it
again. You can also type instead of speaking.

Speech recognition and voice come from the browser. Chrome may send microphone
audio to Google for recognition.

## How it works

```mermaid
flowchart LR
    mic([🎙️ Caller speaks]) --> stt[Browser speech recognition]
    stt --> engine{{🛡️ TurnGuard engine<br/>Blood to WebAssembly}}
    engine -->|speak or stop| tts[🔊 Browser voice]
    tts -->|how much was played| engine
    engine -->|yes after the details were heard| book[(📅 Booking)]
```

| The caller does this | A naive loop | TurnGuard |
|---|---|---|
| Says "mm hmm" | 🛑 Stops talking | 🗣️ Carries on |
| Says "yes" before the details | 📅 Books it | ✋ Waits |
| A cancelled reply reports "done" | 😵 Believes it | 🗑️ Drops it |

## Build and test

Install [Blood](https://github.com/anomalyco/blood#get-started) 0.0.28, Clang 16+,
`wasm-ld` and Node 20+, then:

```bash
./build.sh
```

```bash
./turnguard demo                              # the same call, naive vs guarded
./turnguard audit samples/bad_call.jsonl      # audit a call log
./turnguard bench                             # time per engine event
```

## What the model checker proves

`model_tests.blood` explores every ordering of up to 8 caller turns (from five
phrases), playback progress, playback end and late callbacks: 3,058 states and
17,601 transitions. In all of them:

- nothing is booked that the caller had not heard read back,
- the same booking is never committed twice in a row,
- "mm hmm" never stops the agent.

Turning off the commit gate, the stale-callback guard or the backchannel guard
makes the checker find a violation. With the gate off, the shortest one is:

```text
caller: tuesday at 3 pm
caller: no
audio: finished
caller: yes          <- books what the caller just refused
```

This is a proof about that model, not about speech recognition: it assumes the
transcript is right and that playback callbacks report what was audible.

## Audit your own agent

Convert a call to one JSON object per line and run `turnguard audit`:

| `kind` | Fields |
|---|---|
| `speak` | `gen`, `text`, `details_end` (byte where the details end, 0 if none) |
| `progress` | `gen`, `at` (bytes played) |
| `done`, `stop` | `gen` |
| `user` | `text` |
| `commit` | `text` |

It reports `unheard_commit`, `double_commit`, `false_barge_in`, `talked_over`
and `stale_audio`, and exits 1 if it finds any.

## Layout

| File | What it is |
|---|---|
| `engine.blood` | The turn engine: `(state, event) -> (state, commands)` |
| `words.blood` | Rule-based understanding for the booking demo |
| `audit.blood` | Call log auditor |
| `web.blood` | JSON boundary exported to WebAssembly |
| `web/` | Browser voice demo |

## Limits

- English only, with a rule-based brain. To use an LLM, send its answer as a
  `reply` event with the turn number; late answers are dropped. The commit gate
  covers the built-in booking flow, not actions an LLM takes on its own.
- "Heard" comes from the browser's word-boundary events. Voices that send none
  count as heard only when the sentence ends.
- The echo filter is basic (three or more words matching the agent's sentence).
  Use headphones or real echo cancellation.
- The voice page was tested with simulated speech APIs, not a real microphone.
- Blood is pre-alpha and may break between releases.
