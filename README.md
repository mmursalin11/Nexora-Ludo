# NEXORA LUDO

A responsive browser Ludo game with offline play against computer players and Firebase Realtime Database rooms.

## Files

Keep these five files together in the published folder: `index.html`, `style.css`, `app.js`, `firebase-config.js`, and `README.md`.

## Included features

- Two-player matches place players on opposite sides of the board.
- Tokens move square-by-square with movement animation, including online opponent moves.
- Online room chat displays short-lived speech bubbles beside each player's home area.
- Dice use browser Web Crypto for unbiased client-side rolls.
- Online room voice chat uses WebRTC with separate MIC (send audio) and SOUND (listen only) controls.
- Voice negotiation uses one deterministic offerer per player pair to avoid simultaneous-offer collisions. A bidirectional audio transceiver is created before negotiation, so either player can turn MIC on later without renegotiating.
- Old outgoing signaling data is cleared when a peer connection is initialized; incoming ICE candidates are queued until a remote description is available.
- Voice connections and microphone tracks are closed when leaving the room. No audio recording is implemented.

## Firebase setup

1. In Firebase Console, open **Authentication → Sign-in method** and enable **Anonymous**.
2. Use the same Firebase project for Authentication and Realtime Database.
3. Confirm `databaseURL` in `firebase-config.js` matches the database URL in Firebase Console.
4. Database rules must allow authenticated room members to read/write the relevant room data, including `rooms/{roomId}/voice` signaling paths. Do not make the database publicly writable for a public launch.
5. Voice Chat requires a modern browser, HTTPS (GitHub Pages provides HTTPS), and microphone permission. Offline-vs-computer games do not use Voice Chat.
6. This version includes public STUN servers. STUN does not guarantee connectivity on every mobile carrier or Wi-Fi network. If two devices still cannot connect, configure a TURN relay service and add its URL/username/credential to the `iceServers` array in `app.js`. Keep TURN credentials private; do not publish permanent secrets in a public repository. A production app should issue short-lived TURN credentials from a trusted backend.

## MIC and SOUND behavior

- MIC ON + SOUND ON: speak and hear other players.
- MIC ON + SOUND OFF: speak, but do not hear other players.
- MIC OFF + SOUND ON: listen only.
- MIC OFF + SOUND OFF: voice audio is disabled.

## Publish

Upload/replace the five files in the repository root and wait for GitHub Pages to deploy. Test with two separate devices in the same online room. Allow microphone permission on the device speaking and tap SOUND on the listening device to unlock browser audio.

## Limitations

The source has been syntax-checked and the signaling logic has been statically reviewed. It has not been validated in a live two-device call in this environment. Some networks require TURN. Browser-side dice and game updates are not cheat-proof against a modified client; a competitive public release needs server-authoritative game logic and strict per-room membership rules.
