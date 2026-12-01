// Default effect layout for studio.html. It loads for the Perih Vashai art and clips
// (any image or clip whose name matches "match") until you place your own effects with E;
// your saved per-image layout always wins. "Clear" in the panel goes back to an empty layout,
// and deleting the saved layout (localStorage key "wn-fx:<name>") brings these defaults back.
//
// Positions are fractions of art/perih-treehouse.png (1672x941, same framing as the Kling loop).
// emit: t = steam | flame | glow, s = size, a = strength (1 = normal).
// No rain: it's a clear night and the round window is open. "Embers" are drawn as fireflies.
window.DEFAULT_FX = {
  match: /perih-/i,
  aspect: 1672 / 941,
  fx: {
    emit: [
      { t: "steam", x: .481, y: .448, s: .6, a: .5 },   // tea cup (thin wisp on top of Kling's steam)
      { t: "glow",  x: .605, y: .120, s: .9, a: .55 },  // hanging lantern
      { t: "glow",  x: .036, y: .720, s: .9, a: .55 },  // floor lantern, left
      { t: "glow",  x: .914, y: .074, s: .5, a: .3 },   // moon
    ],
    rain: [],
  },
  settings: { dust: 30, embers: 24, snow: 0 },
  // Starwood Folk albums: the studio adds 80 more fireflies and a soft starlight glow from above.
  metal: { settings: { dust: 35, embers: 40 }, glow: 1.2 },
  // Windurst Moonlit Dreams albums: softer and calmer, with more fireflies.
  dreams: { settings: { dust: 16, embers: 60 }, glow: .8 },
};
