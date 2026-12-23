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

## Firebase setup

1. In Firebase Console, open **Authentication → Sign-in method** and enable **Anonymous**.
2. Create or open a **Realtime Database** in the same Firebase project.
3. Confirm `databaseURL` in `firebase-config.js` matches the Realtime Database URL shown in Firebase Console.
4. Database rules must allow authenticated room members to read/write the relevant room data. Broad prototype rules are not suitable for a public launch.

**Fairness note:** Web Crypto provides unbiased client-side dice randomness. Because this prototype still generates rolls in the browser and trusts client game updates, it is not cheat-proof against a modified client. A public competitive release should move dice generation and move validation to trusted server-side code and enforce per-room membership in database rules.

## Publish on GitHub Pages

Upload or replace the five files in the repository root, then enable **Settings → Pages → Deploy from a branch → main → / (root)**. Refresh the published website after deployment.
