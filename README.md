# Photo translate: read a sign in a photo in your language

Hold a finger on a sign in a photo, and a glass comes out from under it. Everything in the glass is already in your language.
Let go, and the whole photo is translated.

[![A Japanese sign in a chat is read in English through a glass](Media/preview.jpg)](Media/demo.mp4)

* [Media/demo.mp4](Media/demo.mp4): the concept (1080×1080, 60 fps, loops)
* [Media/calm.mp4](Media/calm.mp4): the same story with an almost still camera
* [Media/interface.mp4](Media/interface.mp4): a plain screen recording, without the 3D phone

## Why

People send photos of menus, signs, labels and papers in a language the other one cannot read. Telegram can already read the text in a
photo and translate it, but you have to open the photo, select the text and look at the translation in another window, away from the picture.
Here the translation stands where the text was, right in the chat.

* **Hold the text** in the photo. The glass stands above the finger, so the finger does not cover the words.
* **Slide** to read another line.
* **Let go**, and the glass opens over the whole photo.
* **The round button** in the corner translates everything at once. After that it says "Show Original" and brings the photo back.

Scrolling and the swipe to reply work as usual: the glass comes only to a finger that waits for a moment or goes to the right.

The translation is painted, not pasted. It takes the colour, the size and the slope of the old line, the light and the stains of the
board, and small chips. The photo itself is not changed.

## Try it

Download [prototype.html](prototype.html) and open it in a browser, on a computer or on a phone. One file, works offline.

Build it yourself (Node 18+):

```sh
npm install
node build.mjs      # dist/photo-translate.html
```

## Status

This is a **working standalone prototype** in TypeScript: every gesture and animation in the videos runs from this code.
It is not wired into a Telegram client yet, that would be the next step.

The recognised text and its translation are prepared in `src/text.ts`. Everything after that is live: the letters are taken off the photo
and the new ones are painted when the page opens, and nothing in that code is tuned for this picture.

## How it could plug into Telegram iOS

The prototype follows the metrics and behaviour of the official sources (`4334a025cfdf`, 30 Nov 2026).

| Step | What is already there |
|---|---|
| Text in a photo | `recognizedContent()` in `ImageContentAnalysis` gives every line and the box of every word, and keeps the result for the message. The gallery calls it for an opened photo |
| Translation | `messages.translateText` takes several texts at once, so the lines of one photo are one request |
| The photo in the chat | `ChatMessageInteractiveMediaNode` |

**What is open.** The recogniser is called without a list of languages, so other scripts have to be switched on in the Vision request.
Text over a busy picture needs a better fill than the smooth one here. A long translation gets smaller to fit the line, and very small
text is easier to read in the opened photo.

## Repository

| Path | What |
|---|---|
| `src/translate.ts` | The glass: how it grows, follows the finger and opens over the photo |
| `src/paint.ts` | Takes the old letters off the photo and paints the new ones |
| `src/text.ts` | What the recogniser and the translator give |
| `src/label.ts` | The button in the corner of the photo |
| `src/main.ts` | Gestures |
| `src/feed.ts`, `src/screen.ts` | Chat history, title bar, input field |
| `src/motion.ts` | Exact springs, finger velocity, scrolling with inertia |
| `src/chat.ts` | The conversation in the prototype |

## Good to know

* No libraries. The render loop sleeps when nothing moves.
* The glass and the photo are one WebGL picture, so it looks the same in every browser with WebGL 2.
* With "Reduce Motion" on there is no glass: the letters softly blur into the new ones.
* The conversation and the people are made up. The authors of the photos are in [PHOTOS.md](PHOTOS.md).
* The bubble shape is ported from Telegram iOS, the icons and the chat pattern come from its resources, so the code is under
  [GPL-2.0](LICENSE).

Concept and design: [@waxe07](https://t.me/waxe07)
