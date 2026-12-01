// Character skins for studio.html. The music and albums are the same for every skin.
// No URL parameter = the default skin (clips.js + effects.js, unchanged).
// ?skin=alt = the alternate character: its own still (or clips), default effects and name.
//   still  = painted key art, shown with a slow "breathing" zoom when there are no clips
//   clips  = optional Kling clips (same format as clips.js); if set, they replace the still
//   fx     = default effect layout for the still (same format as effects.js, positions are
//            fractions of the art); "match" must match the still's file name
window.SKINS = {
  default: { name: "Perih Vashai" },
  alt: {
    name: "Shantotto",
    still: "art/shantotto-treehouse.jpg",
    clips: [],
    fx: {
      match: /shantotto-treehouse/i,
      aspect: 1672 / 941,
      fx: {
        emit: [
          { t: "steam", x: .470, y: .505, s: .7, a: .8 },   // tea cup (the still has no steam motion)
          { t: "glow",  x: .605, y: .120, s: .9, a: .55 },  // hanging lantern
          { t: "glow",  x: .036, y: .720, s: .9, a: .55 },  // floor lantern, left
          { t: "glow",  x: .914, y: .074, s: .5, a: .3 },   // moon
        ],
        rain: [],
      },
      settings: { dust: 30, embers: 28, snow: 0 },
      metal: { settings: { dust: 35, embers: 40 }, glow: 1.2 },
      dreams: { settings: { dust: 16, embers: 60 }, glow: .8 },
    },
  },
};

// Pick the skin from ?skin=, then add a small Character switch at the top of the panel.
(() => {
  const params = new URLSearchParams(location.search);
  const key = window.SKINS[params.get("skin")] && params.get("skin") !== "default" ? params.get("skin") : "default";
  const skin = window.SKINS[key];
  window.SKIN = key;
  if (key !== "default") {
    if (skin.clips && skin.clips.length) window.CLIPS = skin.clips;
    else { window.CLIPS = []; window.SKIN_STILL = skin.still; }
    if (skin.fx) window.DEFAULT_FX = skin.fx;
  }
  const panel = document.querySelector(".panel");
  if (!panel) return;
  const row = document.createElement("div");
  row.className = "row"; row.style.marginBottom = "8px";
  const label = document.createElement("span"); label.textContent = "Character"; row.append(label);
  for (const k of Object.keys(window.SKINS)) {
    const b = document.createElement("button");
    b.textContent = window.SKINS[k].name;
    if (k === key) b.className = "on";
    b.onclick = () => {
      if (k === key) return;
      const p = new URLSearchParams(location.search);
      if (k === "default") p.delete("skin"); else p.set("skin", k);
      const q = p.toString();
      location.href = location.pathname + (q ? "?" + q : "") + location.hash;
    };
    row.append(b);
  }
  panel.prepend(row);
})();
