# name.lix outcomes

## [x] Secure text-only AI conversation
- The app provides a ChatGPT-style text conversation between the user and name.lix.
- User and assistant messages render as distinct message bubbles in a readable conversation column.
- Each submitted turn is sent through a secure server-side LLM route; no provider credential is exposed in frontend code, browser storage, or the repository.
- The server validates message shape and bounds the conversation payload before invoking the LLM.

## [x] Responsive Paper Console interface
- The app is branded `name.lix` and uses the approved Paper Console direction: ivory canvas, ink-black typography, and vermilion accent.
- The interface is usable on desktop and mobile screens, with a compact mobile header and a full-height composer.
- The empty state explains the product and offers prompt suggestions without inventing extra product features.

## [x] Conversation persistence and controls
- The current conversation persists in browser localStorage and restores after refresh.
- A clear-chat control removes the current conversation and returns to the empty state.
- The user can submit with Enter and insert a newline with Shift+Enter.

## [x] Loading, errors, and retry
- Submitting immediately shows a loading/thinking state and prevents duplicate sends.
- Failed requests preserve the user's draft/message context and show a clear error with a retry action.
- Successful requests remove the pending state and append the assistant response.

## [x] Delivery and runtime
- `GET /manus-routes.json` declares the single `/` route.
- TypeScript diagnostics pass and the configured development server listens on the project runtime port.
- The project is saved as a managed checkpoint after the implementation is verified.


## [x] Voice input and spoken output
- The assistant can speak each new response using the connected ElevenLabs voice `Bella - Professional, Bright, Warm`.
- ElevenLabs credentials remain server-side in the protected project environment and are never sent to the browser.
- The user can replay or stop any assistant response with a per-message Listen/Stop control.
- A global Voice on/Voice off control persists the preference in browser storage.
- The user can press the microphone control, grant browser permission, speak a message, and see the transcript appear in the composer.
- The interface shows clear loading, listening, unsupported-browser, permission, and playback-error feedback.

## [x] Live voice conversation mode
- A separate Live voice control starts a turn-taking voice conversation without removing text chat or the original microphone-to-composer dictation flow.
- Browser speech recognition captures one spoken turn, submits it automatically, and displays the transcript as a normal user message.
- The connected ElevenLabs Bella voice speaks the assistant response, then the microphone automatically resumes listening for the next turn.
- The live mode shows Listening, Thinking, and Speaking states and can be stopped at any time.
