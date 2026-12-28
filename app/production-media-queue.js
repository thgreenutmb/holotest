"use strict";

const originalStyle = `Create an original cinematic science-fantasy environment in landscape 16:9. It must not depict, name, copy, or closely imitate any existing film, television, game, franchise, celebrity, logo, costume, vehicle, character, or protected location. Use photorealistic materials, restrained teal-and-amber lighting, deep blacks, fine atmospheric depth, and an understated ceremonial mood. No text, lettering, interface graphics, watermarks, or recognizable symbols.`;
const loopRules = `Create one silent 8-second seamless 16:9 image-to-video loop from the uploaded still. Preserve the still's exact architecture, composition, palette, lighting, props, and original character-free science-fantasy design. Use a completely locked camera: no pan, tilt, roll, dolly, zoom, shake, reframing, cuts, focus pulls, or perspective changes. Do not add people, creatures, vehicles, text, logos, symbols, or new story action. First and final frames must match without a pause, fade, exposure jump, or visible reset. No audio track.`;

const jobs = [
  {type:"briefing",priority:"Priority 1",title:"Landing Terrace",file:"transition01-landing-terrace",image:`A broad rain-dark landing terrace at blue hour, viewed from a sheltered architectural threshold. Low bronze guide lights reflect in the wet black floor; a distant original needle-like citadel rises beyond layered mountains; a small wholly original shuttle rests far in the background and never dominates. Leave the central foreground open for overlaid briefing copy. ${originalStyle}`,motion:"Animate only faint low haze over the mountains, tiny distant navigation lights, very slow cloud drift, and subtle wet-floor reflections. Keep the distant shuttle completely parked."},
  {type:"briefing",priority:"Priority 1",title:"Archive Chamber",file:"transition02-archive-chamber",image:`A vast empty ceremonial archive chamber with dark stone and bronze walls, two symmetrical recessed alcoves, shallow reflective water across the floor, and thin cyan geometric guide lines beneath the surface. Warm practical lamps punctuate the distance. Centered one-point perspective, generous dark negative space for briefing copy, no shelves of readable books. ${originalStyle}`,motion:"Animate only slow water ripples, soft lamp shimmer in the reflection, and a trace of low atmospheric haze. The architecture and cyan floor geometry must remain rigid and unchanged."},
  {type:"briefing",priority:"Priority 1",title:"Observation Deck",file:"transition03-observation-deck",image:`An empty orbital observation deck framed by a huge faceted window. A majestic ringed planet fills the right half of space while the left half remains dark and uncluttered for briefing copy. Black metal rail, restrained bronze practical lights, polished dark floor, exact symmetrical architectural framing, no spacecraft nearby. ${originalStyle}`,motion:"Animate only extremely slow cloud motion on the planet, a nearly imperceptible starfield drift, and restrained practical-light reflections. The planet, rings, window, rail, and camera must not shift scale or position."},
  {type:"briefing",priority:"Priority 1",title:"Desert Waystation",file:"transition04-desert-waystation",image:`A wholly original remote desert waystation at sunset: weathered sandstone shelter with a curved shade canopy on the right, a small low-profile utility skimmer parked beneath it, layered mesas and wind-cut ravines receding to the horizon, sparse dry grass, and two small suns low in a dusty violet-orange sky. Wide empty foreground and left-side negative space for briefing copy. No people, famous buildings, recognizable vehicles, franchise styling, or copyrighted characters. ${originalStyle}`,motion:"Animate only fine windblown dust close to the ground, slight dry-grass movement, gentle heat shimmer at the horizon, and a slow change in thin high clouds. The two suns, shelter, and parked original skimmer remain fixed."},
  {type:"briefing",priority:"Priority 1",title:"Forest Sanctuary",file:"transition05-forest-sanctuary",image:`An ancient empty bioluminescent forest sanctuary at night. Massive twisting tree roots form a natural corridor toward a small warm-lit stone doorway in the far distance. Wet dark stones, restrained cyan-green moss and tiny luminous ground plants, deep blue mist, no statues, people, creatures, or readable markings. Leave the center path visually calm for briefing copy. ${originalStyle}`,motion:"Animate only slow ground mist, a few restrained pulses in existing bioluminescent plants, tiny leaf movement, and gentle warm doorway-light shimmer. Nothing may enter the path."},
  {type:"scoreboard",priority:"Optional",title:"Standard Standings",file:"standard",image:`An empty monumental archive hall designed as a quiet background for a live scoreboard: tall dark shelves and bronze ribs, a centered sealed doorway glowing dim cyan, polished black floor, subtle green status lights, strict symmetry, low contrast through the center so foreground names and scores remain legible. ${originalStyle}`,motion:"Animate only faint dust motes, restrained cyan doorway breathing, tiny practical-light variation, and subtle floor reflections. Keep the center low-contrast and all surfaces abstract and unreadable."},
  {type:"scoreboard",priority:"Optional",title:"Close Contest",file:"close-contest",image:`An empty orbital gallery overlooking a blue planet through one immense curved window. Dark bronze arches, glossy black floor, a few warm edge lights, balanced left-right composition, and a broad uncluttered center reserved for live standings. No consoles, labels, or readable displays. ${originalStyle}`,motion:"Animate only extremely slow planet-cloud movement, sparse distant orbital lights, and gentle reflections from existing warm fixtures. The window framing and horizon stay perfectly fixed."},
  {type:"scoreboard",priority:"Optional",title:"Champion Standings",file:"champion",image:`An empty ceremonial victory terrace above a sea of clouds at sunrise. Slender dark-and-gold arches frame the view, two small braziers sit far to either side, green fabric banners hang motionless near the edges, and the center is open and low-detail for a champion scoreboard. Elegant, calm, prestigious, never bombastic. ${originalStyle}`,motion:"Animate only slow cloud drift below the terrace, tiny restrained brazier flames, barely perceptible banner movement, and a gentle sunrise reflection on the floor. Keep the open center stable and readable."}
].map(job=>({...job,poster:job.type==="briefing"?`media/transitions/${job.file}.png`:`media/scoreboard/${job.file}.png`,video:job.type==="briefing"?`media/transitions/${job.file}.mp4`:`media/scoreboard/${job.file}.mp4`,videoPrompt:`${loopRules}\n\nSCENE-SPECIFIC MOTION\n${job.motion}`}));

const root=document.querySelector("#jobs");
const template=document.querySelector("#job-template");
const requestedFilter=new URLSearchParams(location.search).get("filter");
let filter=document.querySelector(`[data-filter="${requestedFilter}"]`)?requestedFilter:"all";

function setActiveFilter(){document.querySelectorAll("[data-filter]").forEach(item=>item.classList.toggle("active",item.dataset.filter===filter));}
async function isImported(url){try{return(await fetch(url,{method:"HEAD",cache:"no-store"})).ok;}catch{return false;}}
function wireCopy(button,prompt,idleLabel){button.addEventListener("click",async()=>{await navigator.clipboard.writeText(prompt);button.textContent="Copied";setTimeout(()=>{button.textContent=idleLabel;},1400);});}

async function render(){
  const candidates=jobs.filter(job=>filter==="all"||job.type===filter);
  const checked=await Promise.all(candidates.map(async job=>({job,imported:await isImported(job.video)})));
  const remaining=checked.filter(item=>!item.imported);
  const nodes=remaining.map(({job})=>{
    const node=template.content.firstElementChild.cloneNode(true);
    node.querySelector(".poster").src=job.poster;
    node.querySelector(".poster").alt=`${job.title} reference still`;
    node.querySelector(".category").textContent=`${job.priority} · ${job.type}`;
    node.querySelector("h2").textContent=job.title;
    node.querySelector("code").textContent=job.video;
    node.querySelector(".intent").textContent=job.type==="briefing"?"Core briefing atmosphere; generate this before optional polish.":"Optional atmosphere; the static scoreboard already works.";
    node.querySelector(".image-prompt").textContent=job.image;
    node.querySelector(".video-prompt").textContent=job.videoPrompt;
    wireCopy(node.querySelector(".copy-image"),job.image,"Copy image prompt");
    wireCopy(node.querySelector(".copy-video"),job.videoPrompt,"Copy video prompt");
    return node;
  });
  root.replaceChildren(...nodes);
  document.querySelector("#job-count").textContent=`${remaining.length} remaining`;
  const priorityRemaining=remaining.filter(({job})=>job.priority==="Priority 1").length;
  const optionalRemaining=remaining.length-priorityRemaining;
  document.querySelector("#import-count").textContent=filter==="all"?`${priorityRemaining} priority · ${optionalRemaining} optional`:`${checked.length-remaining.length} finished clips hidden`;
}

document.querySelectorAll("[data-filter]").forEach(button=>button.addEventListener("click",()=>{filter=button.dataset.filter;history.replaceState(null,"",filter==="all"?location.pathname:`${location.pathname}?filter=${encodeURIComponent(filter)}`);setActiveFilter();render();}));
setActiveFilter();
render();
