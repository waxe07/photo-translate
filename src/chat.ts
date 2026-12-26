/**
 * The conversation for the prototype. The people and the shoot are made up.
 * One line: who (t - the other person, w - waxe), time, then text. @name - photo, the words after it are its caption.
 */
export type Message = { mine: boolean; time: string; minute: number; day: string; text?: string; photo?: string };

const talk = (days: [string, string][]): Message[] => days.flatMap(([day, lines]) => lines.trim().split('\n').map((line) => {
  const [, who, time, rest] = /^(\S) (\d\d:\d\d) (.+)$/.exec(line.trim())!, [h, m] = time.split(':').map(Number);
  const base = { mine: who === 'w', time, minute: h * 60 + m, day }, photo = /^@(\w+) ?(.*)$/.exec(rest);
  return photo ? { ...base, photo: photo[1], text: photo[2] || undefined } : { ...base, text: rest };
}));

export const CHAT = {
  name: 'Leo Marten', avatar: 'leo', status: 'online', messages: talk([
    ['Yesterday', `
      w 16:10 The client picked Okinawa. Can you check the beach before we bring the whole crew?
      t 16:14 Sure, I fly tonight
      w 16:15 Look at the light and the parking. And the water, two swimmers will be in it
      t 16:20 Got it`],
    ['Today', `
      t 09:40 Landed
      w 09:42 How was the flight?
      t 09:43 Short. I'm on my way to the beach
      t 10:31 It's empty and the light is great until noon
      w 10:33 Perfect. And the water?
      t 10:36 Looks calm to me
      t 10:38 @sign What does this sign say?`]]),
};
