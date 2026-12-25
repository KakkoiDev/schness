import { lineThrough } from './puzzle.js';

/** Finds out whether an unlisted action still mates in time. Off the page's thread: five actions deep it takes seconds. */
self.onmessage = ({ data: { position, action, moves } }) => self.postMessage(lineThrough(position, action, moves));
