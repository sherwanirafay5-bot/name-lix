# name.lix implementation plan

## Product approach

name.lix is a focused, text-only ChatGPT-style conversation workspace. The browser owns the current conversation state so the app remains quick to use without requiring an account or a database. Each message turn is sent to a public tRPC mutation that calls the managed server-side LLM helper; no provider credential is placed in browser code, local storage, or the repository.

The frontend is a single responsive route with an editorial workspace layout: a narrow brand rail on desktop, a centered paper-like conversation surface, and a composer anchored at the bottom. It includes an empty state, user/assistant message bubbles, loading feedback, retry behavior, clear-chat, and localStorage persistence.

## Design direction

Three candidate styles were considered:

- Midnight Signal — cinematic dark command-center interface with cyan accents. Probability: 0.07.
- Paper Console — warm editorial workspace with ivory canvas, ink-black text, and vermilion accent. Probability: 0.06.
- Ultraviolet Relay — near-black experimental interface with ultraviolet and mint highlights. Probability: 0.05.

Selected: **Paper Console**.

### Design Movement
A warm editorial writing desk translated into a modern AI console: tactile paper tones, ink-like text, and one decisive vermilion mark.

### Core Principles
1. Conversation first: the reading column stays visually dominant and calm.
2. Human warmth: ivory surfaces and rounded paper panels soften the technical product.
3. Intentional restraint: one accent color carries actions, status, and the logo mark.
4. Clear authorship: user and assistant turns have distinct rhythm, alignment, and labels.

### Color Philosophy
The base uses a lightly speckled ivory canvas rather than sterile white. Ink-black gives strong, literary readability. Vermilion is reserved for send, focus, status, and the brand mark so every important action feels deliberate. Muted sage-gray supports system metadata without competing with conversation content.

### Layout Paradigm
A split workspace rather than a centered marketing hero: a compact left brand rail frames a wide conversation surface, while the composer is visually attached to the reading column. On small screens the rail becomes a compact top bar and the conversation fills the viewport.

### Signature Elements
- A two-part name.lix wordmark with a vermilion square dot.
- Small uppercase metadata labels that feel like an editor's margin notes.
- Paper cards with a fine keyline and subtle physical depth instead of generic dashboard shadows.

### Interaction Philosophy
Every interaction should preserve the user's draft and context. Enter sends; Shift+Enter creates a new line. Loading is shown immediately. Failed turns leave the input available and expose a retry action. Clear chat asks for no extra friction but only resets the browser-stored conversation.

### Animation
Use short 160–220ms opacity/translate transitions for message insertion and button states. Avoid looping decoration. The typing indicator uses three small staggered dots and stops on success or error.

### Typography System
Use DM Sans for the interface and message body, with tight uppercase tracking for metadata labels. Headline/wordmark weight is 700; body is 400/500; buttons are 600. Message line length is capped for reading comfort.

### Brand Essence
A quiet, personal AI writing desk for useful conversations without visual noise. Personality: thoughtful, crisp, dependable.

### Brand Voice
Headlines and microcopy are direct, warm, and lightly editorial. Examples: “A clear place to think.” and “Ask anything. Keep the useful parts.”

### Wordmark & Logo
The wordmark is set as `name.lix` with a vermilion micro-square separating “name” and “lix”; the same square becomes the favicon/brand mark.

### Signature Brand Color
Vermilion `#E4572E` — a warm red-orange that feels like a pencil mark on paper and is distinct from the default SaaS blue palette.

## Project structure

- `client/src/pages/Home.tsx` — responsive chat workspace, local conversation state, persistence, and interaction states.
- `client/src/index.css` — Paper Console visual system, responsive layout, motion, and accessible focus states.
- `server/routers.ts` — validated public chat mutation and server-side LLM call.
- `public/manus-routes.json` — route manifest for the single-page route.
- `plan.md` / `TODO.md` — approved implementation decisions and outcome criteria.

## Backend and serving

The existing Express/tRPC server remains the application server. `chat.complete` accepts a bounded list of text-only messages, strips unsupported roles, applies the name.lix system prompt, calls the managed LLM helper server-side, and returns a non-empty assistant response or a useful error. The project stays server-only with no database because browser history is the requested persistence layer.


## Voice extension

ElevenLabs provides assistant speech through `POST /api/speech/synthesize`. The Express server validates and bounds the text, calls the ElevenLabs text-to-speech endpoint with the fixed Bella voice, and returns `audio/mpeg`. The ElevenLabs API key is a protected project secret and never enters client code. The browser creates a temporary object URL, plays it through an HTMLAudioElement, and revokes the URL on completion or stop.

Listening uses the browser Web Speech API so microphone audio remains in the browser. The UI handles permission errors and unsupported browsers, places interim/final transcript text in the existing composer, and preserves the normal Enter-to-send flow. Voice playback can be enabled or disabled globally and overridden per assistant message.

Live voice mode builds on the same two services without replacing the original controls. A user starts a separate Live voice session, browser speech recognition captures one turn, the transcript is submitted automatically, ElevenLabs speaks the answer, and listening resumes after playback. The UI exposes Listening, Thinking, Speaking, and stopped states, while the latest conversation is kept in a ref so every follow-up turn includes the full chat context.
