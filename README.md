# NEXORA LUDO

A responsive browser Ludo game with offline play against computer players and Firebase Realtime Database rooms.

## Files

Keep all five files together in the same published folder: `index.html`, `style.css`, `app.js`, `firebase-config.js`, and `README.md`.

## Firebase setup for online rooms

1. In Firebase Console, open **Authentication → Sign-in method** and enable **Anonymous**.
2. Create or open a **Realtime Database** in the same Firebase project.
3. Confirm `databaseURL` in `firebase-config.js` matches the Realtime Database URL shown in Firebase Console.
4. For a private prototype test, rules can require sign-in:

```json
{
  "rules": {
    "rooms": {
      ".read": "auth != null",
      ".write": "auth != null"
    }
  }
}
```

These are prototype rules, not production security. They allow any anonymously authenticated visitor to read and write room data. Before a public launch, use per-room membership validation and trusted server-side validation for dice and moves. Never publish database rules that allow unauthenticated public writes.

## Publish on GitHub Pages

Upload or replace the project files in the repository root, then enable **Settings → Pages → Deploy from a branch → main → / (root)**. After deployment, refresh the website.

## Notes

Offline play does not require Firebase. Online play requires a valid Firebase configuration, Anonymous Authentication, and Realtime Database rules. This is a playable prototype; additional testing is recommended for all Ludo edge cases before public competitive use.
