# NEXORA LUDO

A responsive browser Ludo game with offline play against computer players and Firebase Realtime Database rooms.

## Files

Keep these five files together in the published folder: `index.html`, `style.css`, `app.js`, `firebase-config.js`, and `README.md`.

## Included improvements

- Two-player matches place the players on opposite sides of the board.
- Tokens move square-by-square with a short movement animation, including moves received from online opponents.
- Online room chat displays a short-lived speech bubble beside each player's home area; offline chat is local to the current game.
- Dice rolls use the browser Web Crypto random generator with unbiased range selection. There is no intentional player advantage or forced six.
- Repeated taps during the dice animation are blocked.
- Online room voice chat uses WebRTC audio with separate MIC (send audio) and SOUND (listen to other players) controls. The microphone is requested only after the player turns MIC on. Voice connections are closed when leaving the room; no audio recording is implemented.

## Firebase setup

1. In Firebase Console, open **Authentication → Sign-in method** and enable **Anonymous**.
2. Create or open a **Realtime Database** in the same Firebase project.
3. Confirm `databaseURL` in `firebase-config.js` matches the Realtime Database URL shown in Firebase Console.
4. Database rules must allow authenticated room members to read/write the relevant room data, including the `rooms/{roomId}/voice` signaling paths. Broad prototype rules are not suitable for a public launch.
5. Voice Chat requires a modern browser, HTTPS (GitHub Pages already uses HTTPS), and microphone permission. Offline-vs-computer games do not use Voice Chat.
6. This starter uses public STUN servers for peer discovery. Some mobile networks, carrier NATs, school/work Wi-Fi, or strict firewalls may require a TURN relay server for reliable voice connections. Add a private TURN service before a public launch; do not put TURN credentials in public source code.

**Fairness note:** Web Crypto provides unbiased client-side dice randomness. Because this prototype still generates rolls in the browser and trusts client game updates, it is not cheat-proof against a modified client. A public competitive release should move dice generation and move validation to trusted server-side code and enforce per-room membership in database rules.

## Publish on GitHub Pages

Upload or replace the five files in the repository root, then enable **Settings → Pages → Deploy from a branch → main → / (root)**. Refresh the published website after deployment.
