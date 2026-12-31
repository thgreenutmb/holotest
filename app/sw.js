"use strict";
importScripts("./catalog.js", "./trivia-images.js");

const CACHE = "holotest-v64";
const AVATAR_IDS = ["jake01", "jake02", "lauren01", "lauren02", "tim01", "tim02", "gaylynn01", "gaylynn02", "hazel01", "hazel02"];
const AVATAR_VIDEO_IDS = ["jake01", "jake02", "lauren01", "lauren02", "tim01", "tim02", "gaylynn01", "gaylynn02", "hazel01", "hazel02"];
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./celebrations.css",
  "./legibility.css",
  "./catalog.js",
  "./trivia.js",
  "./trivia-images.js",
  "./app.js",
  "./celebrations.js",
  "./sandbox.html",
  "./sandbox.css",
  "./sandbox.js",
  "./production-media-queue.html",
  "./production-media-queue.css",
  "./production-media-queue.js",
  "./media-production-prompts/speeder04.txt",
  "./media-production-prompts/speeder05.txt",
  "./media-production-prompts/starfighter04.txt",
  "./media-production-prompts/starfighter05.txt",
  "./media-production-prompts/saber04.txt",
  "./media-production-prompts/saber05.txt",
  "./media-production-prompts/helmet04.txt",
  "./media-production-prompts/helmet05.txt",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./media/cantina/veyruun-portrait.png",
  "./media/cantina/cantina-search.png",
  "./media/cantina/cantina-balcony.png",
  "./media/cantina/cantina-alcove.png",
  "./media/cantina/spaceport-customs.png",
  "./media/cantina/underground-food-market.png",
  "./media/cantina/orbital-lounge.png",
  "./media/cantina/desert-festival.png",
  "./media/cantina/droid-repair-bazaar.png",
  "./media/cantina/rainy-transit-station.png",
  "./media/contestant-title.png",
  "./media/scoreboard/standard.png",
  "./media/scoreboard/close-contest.png",
  "./media/scoreboard/champion.png",
  "./media/completions/identification.png",
  "./media/completions/cantina.png",
  "./media/completions/intelligence.png",
  "./media/completions/serenity.png",
  "./media/completions/emotion.png",
  "./media/starfighters/realistic/starfighter01-carbon-chrome-integrated-pad.png",
  "./media/starfighters/realistic/starfighter03-carbon-chrome-integrated-pad.png",
  "./media/starfighters/realistic/starfighter05-gold-chrome-integrated-pad.png",
  "./media/transitions/transition01-landing-terrace.png",
  "./media/transitions/transition02-archive-chamber.png",
  "./media/transitions/transition03-observation-deck.png",
  "./media/transitions/transition04-desert-waystation.png",
  "./media/transitions/transition05-forest-sanctuary.png",
  "./media/transitions/transition06-orbital-shipyard.png",
  "./media/serenity/serene-lake-dawn.png",
  "./media/serenity/serene-forest-sanctuary.png",
  "./media/serenity/serene-desert-oasis.png",
  "./media/serenity/alien-city-canal-market.png",
  "./media/serenity/alien-city-cliffside.png",
  "./media/serenity/alien-city-night-market.png",
  "./media/serenity/alien-city-orbital-concourse.png",
  "./media/trivia/e03.jpg",
  ...Object.keys(self.TRIVIA_IMAGE_PLACEMENT || {}).map(id => "./media/trivia/" + id + ".jpg"),
  ...AVATAR_IDS.map(id => "./media/avatars/" + id + ".png"),
  ...AVATAR_IDS.map(id => "./media/avatar-fullbody/" + id + ".png"),
  ...AVATAR_IDS.map(id => "./media/avatar-fullbody-poses/observation/" + id + ".png"),
  ...AVATAR_IDS.map(id => "./media/avatar-fullbody-poses/archive/" + id + ".png"),
  ...AVATAR_IDS.map(id => "./media/avatar-fullbody-poses/forest/" + id + ".png"),
  ...self.HOLO_CATALOG.ids.map(id => "./media/stills/" + id + ".png")
];
const VIDEO_ASSETS = [
  ...self.HOLO_CATALOG.videos.map(id => "./media/videos/" + id + ".mp4"),
  ...AVATAR_VIDEO_IDS.map(id => "./media/avatar-videos/" + id + ".mp4"),
  "./media/serenity/alien-city-canal-market.mp4",
  "./media/serenity/alien-city-cliffside.mp4",
  "./media/serenity/alien-city-night-market.mp4",
  "./media/serenity/alien-city-orbital-concourse.mp4"
  ,"./media/cantina/veyruun-portrait.mp4"
  ,"./media/transitions/transition06-orbital-shipyard.mp4"
  ,"./media/transitions/transition04-desert-waystation.mp4"
  ,"./media/transitions/transition05-forest-sanctuary.mp4"
  ,"./media/scoreboard/champion.mp4"
  ,"./media/starfighters/realistic/starfighter01-carbon-chrome-integrated-pad.mp4"
  ,"./media/starfighters/realistic/starfighter03-carbon-chrome-integrated-pad.mp4"
  ,"./media/starfighters/realistic/starfighter05-gold-chrome-integrated-pad.mp4"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE).then(async cache => {
      await cache.addAll(CORE_ASSETS);
      await Promise.allSettled(
        VIDEO_ASSETS.map(async url => {
          const response = await fetch(url);
          if (response.ok && response.status === 200) {
            await cache.put(url, response);
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k.startsWith("holotest-")).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function handleRangeRequest(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request.url, { ignoreVary: true });
  if (!cached) {
    return fetch(request);
  }
  const buffer = await cached.arrayBuffer();
  const total = buffer.byteLength;
  const match = /bytes=(\d*)-(\d*)/.exec(request.headers.get("range") || "");
  if (!match) {
    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": cached.headers.get("Content-Type") || "video/mp4",
        "Content-Length": String(total),
        "Accept-Ranges": "bytes"
      }
    });
  }
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + total }
    });
  }
  const chunk = buffer.slice(start, end + 1);
  return new Response(chunk, {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": cached.headers.get("Content-Type") || "video/mp4",
      "Content-Range": "bytes " + start + "-" + end + "/" + total,
      "Accept-Ranges": "bytes",
      "Content-Length": String(chunk.byteLength)
    }
  });
}

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/sandbox-api/")) return;

  if (event.request.headers.has("range")) {
    const isAppCode =
    event.request.mode === "navigate" ||
    url.pathname.endsWith("/") ||
    /\.(html|js|css|webmanifest)$/i.test(url.pathname);

  if (isAppCode) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then(response => {
          if (response.ok && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put(event.request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches.match(event.request).then(
            cached => cached || (event.request.mode === "navigate" ? caches.match("./index.html") : Response.error())
          )
        )
    );
    return;
  }

  event.respondWith(handleRangeRequest(event.request));
    return;
  }

  const isAppCode =
    event.request.mode === "navigate" ||
    url.pathname.endsWith("/") ||
    /\.(html|js|css|webmanifest)$/i.test(url.pathname);

  if (isAppCode) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then(response => {
          if (response.ok && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put(event.request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches.match(event.request).then(
            cached => cached || (event.request.mode === "navigate" ? caches.match("./index.html") : Response.error())
          )
        )
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request)
        .then(response => {
          if (response.ok && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put(event.request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => (event.request.mode === "navigate" ? caches.match("./index.html") : Response.error()));
    })
  );
});
