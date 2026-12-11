import type {
  PhotoAspect,
  PhotoLighting,
  PhotoTheme,
  VideoActorType,
  VideoCameraMotion,
  VideoMood,
  VideoPalette,
  VideoTimeOfDay,
  VideoTransition,
  VideoVisualStyle,
  VideoWeatherType,
} from '../types/edge.ts';

export type UniversalSubjectId =
  | 'supercar'
  | 'motorcycle'
  | 'airplane'
  | 'drone'
  | 'rocket'
  | 'astronaut'
  | 'train'
  | 'ship'
  | 'lion'
  | 'dog'
  | 'cat'
  | 'horse'
  | 'elephant'
  | 'eagle'
  | 'butterfly'
  | 'whale'
  | 'dragon'
  | 'robot'
  | 'samurai'
  | 'runner'
  | 'dancer'
  | 'portrait'
  | 'eiffel-tower'
  | 'pyramids'
  | 'taj-mahal'
  | 'pagoda'
  | 'cozy-cabin'
  | 'stadium'
  | 'coffee'
  | 'gourmet-food'
  | 'luxury-watch'
  | 'tech-device'
  | 'flower-rose'
  | 'volcano'
  | 'waterfall'
  | 'aurora'
  | 'coral-reef'
  | 'space-planet'
  | 'cyber-city'
  | 'modern-villa'
  | 'mountain-lake';

export type UniversalEnvironmentId =
  | 'space'
  | 'ocean'
  | 'underwater'
  | 'city'
  | 'desert'
  | 'snow'
  | 'forest'
  | 'savanna'
  | 'studio'
  | 'paris'
  | 'japan'
  | 'cafe'
  | 'mountain'
  | 'stadium'
  | 'volcano';

export interface AnalyzedMediaPrompt {
  cleanPrompt: string;
  titleCase: string;
  subject: UniversalSubjectId;
  subjectLabel: string;
  environment: UniversalEnvironmentId;
  environmentLabel: string;
  dominantHex?: string;
  photoTheme: PhotoTheme;
  lighting: PhotoLighting;
  aspectRatio: PhotoAspect;
  mood: VideoMood;
  timeOfDay: Exclude<VideoTimeOfDay, 'auto'>;
  weather: VideoWeatherType;
  videoActor: VideoActorType;
  requiresCustomActorSvg: boolean;
  cameraLens: string;
  palette: [string, string, string, string];
}

const COLOR_MAP: Array<[RegExp, string]> = [
  [/\b(red|crimson|scarlet|ferrari red|ruby|cherry)\b/i, '#ef4444'],
  [/\b(blue|cobalt|azure|sapphire|navy)\b/i, '#38bdf8'],
  [/\b(emerald|green|lime|jade|forest green)\b/i, '#10b981'],
  [/\b(gold|golden|amber|yellow|champagne)\b/i, '#f59e0b'],
  [/\b(purple|violet|amethyst|lavender|magenta)\b/i, '#a855f7'],
  [/\b(pink|rose|sakura|blossom|coral)\b/i, '#fb7185'],
  [/\b(orange|tangerine|sunset orange|lava)\b/i, '#f97316'],
  [/\b(cyan|teal|turquoise|aqua|neon blue)\b/i, '#22d3ee'],
  [/\b(silver|chrome|platinum|titanium|white)\b/i, '#e2e8f0'],
  [/\b(obsidian|stealth|matte black|dark knight)\b/i, '#475569'],
];

export function extractDominantPromptColor(prompt: string): string | undefined {
  for (const [rx, hex] of COLOR_MAP) {
    if (rx.test(prompt)) return hex;
  }
  return undefined;
}

export function detectUniversalSubject(prompt: string): {
  id: UniversalSubjectId;
  label: string;
  videoActor: VideoActorType;
  needsCustomSvg: boolean;
} {
  const lower = prompt.toLowerCase();

  // Landmarks & iconic architecture first so "Eiffel Tower at sunset" hits Eiffel Tower rather than sunset
  if (/\b(eiffel|paris|champ de mars)\b/.test(lower)) {
    return { id: 'eiffel-tower', label: 'Eiffel Tower Silhouette', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(pyramid|giza|sphinx|pharaoh|egypt\w*)\b/.test(lower)) {
    return { id: 'pyramids', label: 'Ancient Pyramids', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(taj mahal|mughal|dome palace|marble mausoleum)\b/.test(lower)) {
    return { id: 'taj-mahal', label: 'Taj Mahal Monument', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(pagoda|torii|shrine|kyoto|tokyo temple|bamboo temple|samurai temple|fuji)\b/.test(lower)) {
    return { id: 'pagoda', label: 'East Asian Pagoda', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(samurai|ronin|katana|ninja|knight|warrior|gladiator|spartan)\b/.test(lower)) {
    return { id: 'samurai', label: 'Armored Warrior', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(cabin|cottage|chalet|log house|winter hut)\b/.test(lower)) {
    return { id: 'cozy-cabin', label: 'Timber Alpine Cabin', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(stadium|arena|colosseum|football field|cricket ground|soccer match|world cup)\b/.test(lower)) {
    return { id: 'stadium', label: 'Floodlit Stadium Arena', videoActor: 'runner', needsCustomSvg: false };
  }

  // Vehicles & Craft
  if (/\b(motorcycle|motorbike|superbike|ducati|harley|chopper|vespa|scooter|biker)\b/.test(lower)) {
    return { id: 'motorcycle', label: 'High-Speed Superbike', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(cars?|supercars?|hypercars?|sports cars?|ferrari|lamborghini|porsche|bugatti|tesla|mustang|sedan|suv|racing|racecar|drift|formula 1|f1)\b/.test(lower)) {
    return { id: 'supercar', label: 'Aerodynamic Supercar', videoActor: 'car', needsCustomSvg: false };
  }
  if (/\b(rockets?|starships?|liftoff|falcon|boosters?|space shuttle)\b/.test(lower)) {
    return { id: 'rocket', label: 'Heavy Launch Rocket', videoActor: 'rocket', needsCustomSvg: false };
  }
  if (/\b(astronauts?|cosmonauts?|spacewalk)\b/.test(lower)) {
    return { id: 'astronaut', label: 'Deep-Space Astronaut', videoActor: 'astronaut', needsCustomSvg: false };
  }
  if (/\b(trains?|bullet trains?|shinkansen|locomotive|metro|railway)\b/.test(lower)) {
    return { id: 'train', label: 'Streamlined Express Train', videoActor: 'train', needsCustomSvg: false };
  }
  if (/\b(drones?|quadcopters?|uavs?|evtol|air taxi|helicopter)\b/.test(lower)) {
    return { id: 'drone', label: 'Cinema Aerial Craft', videoActor: 'drone', needsCustomSvg: false };
  }
  if (/\b(airplanes?|aircraft|fighter jets?|jets?|aviation|boeing|airbus|spitfire)\b/.test(lower)) {
    return { id: 'airplane', label: 'Supersonic Jet', videoActor: 'plane', needsCustomSvg: false };
  }
  if (/\b(ships?|yachts?|boats?|sailboat|pirate ship|cruise|galleon|vessel|titanic)\b/.test(lower)) {
    return { id: 'ship', label: 'Ocean Vessel', videoActor: 'custom-svg', needsCustomSvg: true };
  }

  // Animals & Mythical
  if (/\b(dragons?|wyvern|phoenix\w*|griffin)\b/.test(lower)) {
    return { id: 'dragon', label: 'Mythic Winged Dragon', videoActor: 'dragon', needsCustomSvg: false };
  }
  if (/\b(lions?|tigers?|cheetahs?|leopards?|panthers?|safari)\b/.test(lower)) {
    return { id: 'lion', label: 'Savanna Big Cat', videoActor: 'lion-cat', needsCustomSvg: false };
  }
  if (/\b(dogs?|pupp\w+|golden retriever|husky|german shepherd|corgi|wolves|wolf|fox\w*)\b/.test(lower)) {
    return { id: 'dog', label: 'Loyal Canine', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(cats?|kittens?|feline|tabby)\b/.test(lower)) {
    return { id: 'cat', label: 'Graceful Cat', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(horses?|stallion|mustang horse|pegasus|unicorn)\b/.test(lower)) {
    return { id: 'horse', label: 'Galloping Stallion', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(elephants?|mammoth|rhino)\b/.test(lower)) {
    return { id: 'elephant', label: 'Savanna Elephant', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(butterfly|butterflies|monarch|moth)\b/.test(lower)) {
    return { id: 'butterfly', label: 'Iridescent Butterfly', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(whales?|dolphins?|sharks?|orca|sea turtle|mermaid)\b/.test(lower)) {
    return { id: 'whale', label: 'Ocean Marine Giant', videoActor: 'whale', needsCustomSvg: false };
  }
  if (/\b(eagles?|hawks?|falcons?|owls?|birds?|peacock|swan|flamingos?)\b/.test(lower)) {
    return { id: 'eagle', label: 'Soaring Bird', videoActor: 'birds', needsCustomSvg: false };
  }

  // Food, Beverage & Lifestyle Products
  if (/\b(coffee|espresso|latte|cappuccino|mocha|tea cup|matcha|cafe)\b/.test(lower)) {
    return { id: 'coffee', label: 'Steaming Artisan Coffee', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(cake|pizza|ramen|burger|pasta|sushi|donut|croissant|steak|biryani|chocolate|dessert|gourmet|food|kitchen|chef)\b/.test(lower)) {
    return { id: 'gourmet-food', label: 'Gourmet Culinary Dish', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(watch|timepiece|rolex|chronograph|clock)\b/.test(lower)) {
    return { id: 'luxury-watch', label: 'Luxury Chronograph', videoActor: 'product-hero', needsCustomSvg: false };
  }
  if (/\b(earbuds?|headphones?|phone|smartphone|iphone|laptop|camera|macbook|sneaker|shoe|perfume|bottle|gadget|product)\b/.test(lower)) {
    return { id: 'tech-device', label: 'Flagship Hardware', videoActor: 'product-hero', needsCustomSvg: false };
  }
  if (/\b(rose|flower|tulip|lotus|bouquet|cherry blossom|sakura|orchid|sunflower|botanical)\b/.test(lower)) {
    return { id: 'flower-rose', label: 'Blooming Botanical', videoActor: 'custom-svg', needsCustomSvg: true };
  }

  // People, Robots & Action
  if (/\b(robots?|androids?|humanoids?|cyborgs?|mechs?|ai bot)\b/.test(lower)) {
    return { id: 'robot', label: 'Autonomous Humanoid', videoActor: 'robot', needsCustomSvg: false };
  }
  if (/\b(dancers?|ballet|singers?|concerts?|musicians?|guitar|piano|dj|party|stage)\b/.test(lower)) {
    return { id: 'dancer', label: 'Stage Performer', videoActor: 'dancer', needsCustomSvg: false };
  }
  if (/\b(runners?|sprinters?|athletes?|marathon|jogging|fitness|cyclist)\b/.test(lower)) {
    return { id: 'runner', label: 'Athletic Sprinter', videoActor: 'runner', needsCustomSvg: false };
  }
  if (/\b(portraits?|selfie|person|woman|man|girl|boy|king|queen|model|fashion|face)\b/.test(lower)) {
    return { id: 'portrait', label: 'Studio Portrait', videoActor: 'custom-svg', needsCustomSvg: true };
  }

  // Natural Wonders & Worlds
  if (/\b(volcano(?:es)?|magma|lava|eruption)\b/.test(lower)) {
    return { id: 'volcano', label: 'Active Volcanic Peak', videoActor: 'volcano', needsCustomSvg: false };
  }
  if (/\b(waterfalls?|cascades?|rapids|niagara)\b/.test(lower)) {
    return { id: 'waterfall', label: 'Cascading Waterfall', videoActor: 'waterfall', needsCustomSvg: false };
  }
  if (/\b(aurora|northern lights|borealis)\b/.test(lower)) {
    return { id: 'aurora', label: 'Aurora Borealis', videoActor: 'birds', needsCustomSvg: false };
  }
  if (/\b(coral|reef|underwater|aquarium|deep sea)\b/.test(lower)) {
    return { id: 'coral-reef', label: 'Living Coral Reef', videoActor: 'whale', needsCustomSvg: false };
  }
  if (/\b(fireworks?|diwali|new year|carnival|celebration|festival)\b/.test(lower)) {
    return { id: 'cyber-city', label: 'Skyline Fireworks', videoActor: 'fireworks', needsCustomSvg: false };
  }
  if (/\b(mars|moon|galaxy|nebula|planet|saturn|black hole|cosmos|universe|stars|space)\b/.test(lower)) {
    return { id: 'space-planet', label: 'Deep Cosmos & Planet', videoActor: 'earth-orbit', needsCustomSvg: false };
  }
  if (/\b(villa|house|mansion|interior|living room|penthouse|architecture)\b/.test(lower)) {
    return { id: 'modern-villa', label: 'Architectural Glass Villa', videoActor: 'custom-svg', needsCustomSvg: true };
  }
  if (/\b(city|skyline|tokyo|new york|cyberpunk|neon street|bridge|building|downtown)\b/.test(lower)) {
    return { id: 'cyber-city', label: 'Metropolis Skyline', videoActor: 'birds', needsCustomSvg: false };
  }
  if (/\b(neural|quantum|hologram|circuit|chip|ai core|brain|data matrix)\b/.test(lower)) {
    return { id: 'robot', label: 'Quantum Neural Core', videoActor: 'neural-core', needsCustomSvg: false };
  }

  return { id: 'mountain-lake', label: 'Alpine Horizon', videoActor: 'birds', needsCustomSvg: false };
}

export function detectUniversalEnvironment(
  prompt: string,
  subject: UniversalSubjectId
): { id: UniversalEnvironmentId; label: string } {
  const lower = prompt.toLowerCase();
  if (/\b(mars|moon|orbit|space|galaxy|nebula|cosmos)\b/.test(lower) || subject === 'space-planet' || subject === 'rocket' || subject === 'astronaut') {
    return { id: 'space', label: 'Deep Space Cosmos' };
  }
  if (/\b(underwater|coral|reef|deep sea|submarine)\b/.test(lower) || subject === 'coral-reef' || subject === 'whale') {
    return { id: 'underwater', label: 'Ocean Abyss & Reef' };
  }
  if (/\b(ocean|sea|beach|island|tropical|waves|coast|harbor)\b/.test(lower) || subject === 'ship') {
    return { id: 'ocean', label: 'Open Ocean Horizon' };
  }
  if (/\b(paris|eiffel|france|seine)\b/.test(lower) || subject === 'eiffel-tower') {
    return { id: 'paris', label: 'Parisian Boulevard' };
  }
  if (/\b(tokyo|kyoto|japan|sakura|cherry blossom)\b/.test(lower) || subject === 'pagoda' || subject === 'samurai') {
    return { id: 'japan', label: 'Kyoto Garden' };
  }
  if (/\b(desert|sahara|dunes|sand|egypt|pyramids?)\b/.test(lower) || subject === 'pyramids') {
    return { id: 'desert', label: 'Golden Desert Dunes' };
  }
  if (/\b(snow|winter|arctic|blizzard|alps|glacier|frost|cabin)\b/.test(lower) || subject === 'cozy-cabin') {
    return { id: 'snow', label: 'Snowy Alpine Pines' };
  }
  if (/\b(savanna|serengeti|safari|africa|acacia)\b/.test(lower) || subject === 'lion' || subject === 'elephant') {
    return { id: 'savanna', label: 'Golden Savanna' };
  }
  if (/\b(cafe|coffee|table|restaurant|bakery|kitchen|wooden)\b/.test(lower) || subject === 'coffee' || subject === 'gourmet-food') {
    return { id: 'cafe', label: 'Warm Studio Tabletop' };
  }
  if (/\b(stadium|arena|pitch|field)\b/.test(lower) || subject === 'stadium') {
    return { id: 'stadium', label: 'Floodlit Stadium' };
  }
  if (/\b(volcano|lava|crater)\b/.test(lower) || subject === 'volcano') {
    return { id: 'volcano', label: 'Volcanic Caldera' };
  }
  if (/\b(city|street|highway|neon|skyline|tokyo|downtown|bridge|night)\b/.test(lower) || subject === 'cyber-city' || subject === 'supercar' || subject === 'motorcycle' || subject === 'train') {
    return { id: 'city', label: 'Illuminated Skyline' };
  }
  if (/\b(forest|jungle|woods|rainforest|park|garden|meadow|trees)\b/.test(lower) || subject === 'waterfall' || subject === 'butterfly') {
    return { id: 'forest', label: 'Emerald Valley' };
  }
  if (/\b(studio|minimal|pedestal|luxury|runway)\b/.test(lower) || subject === 'portrait' || subject === 'luxury-watch' || subject === 'tech-device') {
    return { id: 'studio', label: 'Editorial Rim Studio' };
  }
  return { id: 'mountain', label: 'Alpine Ridge & Lake' };
}

export function detectAccuratePhotoIntent(promptText: string): boolean {
  const lower = promptText.toLowerCase().trim();
  if (!lower) return false;
  if (detectAccurateVideoIntent(lower)) return false;
  if (/\b(website|web app|webapp|store|shop|ecommerce|flowchart|diagram|schematic|whitepaper|executive report|market study)\b/.test(lower)) {
    return false;
  }

  const verb = /\b(make|create|build|generate|draw|render|design|produce|paint|shoot|craft|give|show|imagine|visualize|take|turn|animate)\b/.test(lower);
  const photoNoun = /\b(photo|photos|photograph|photographs|pic|pics|picture|pictures|image|images|live image|live photo|live picture|wallpaper|portrait|landscape|snapshot|artwork|art|illustration|selfie|thumbnail|cover|scenery|scene|headshot|avatar|4k|8k|hd|photorealistic|realistic)\b/i.test(lower);
  const explicitPhoto = /\b(ai photo|ai image|live image|live photo|live picture|realistic photo|realistic image|realistic picture|4k photo|hd photo|generate photo|create image|make image|make photo|make picture|create picture|photo of|picture of|image of|pic of|portrait of|wallpaper of|draw a|draw an|paint a|paint an)\b/.test(lower);

  if (/\b(explain|what is|who is|who built|who invented|when was|where is|why does|how does|tell me|calculate|convert|debug|write code|python code|c\+\+ code|java code)\b/.test(lower) && !explicitPhoto) {
    return false;
  }

  if (explicitPhoto || (verb && photoNoun)) return true;

  // Descriptive scene prompts with a concrete visual subject + atmosphere/color/lighting cues
  const strongVisualCue = /\b(photorealistic|hyperrealistic|cinematic|4k|8k|hd|golden hour|sunset|sunrise|neon|night|rain|wet|snow|steaming|glowing|macro shot|studio shot|dslr|bokeh|ultra detailed|vivid|reflection|wooden table|cyberpunk|aurora)\b/.test(lower);
  const subj = detectUniversalSubject(lower);
  const hasColor = Boolean(extractDominantPromptColor(lower));
  if (subj.id !== 'mountain-lake' && (strongVisualCue || hasColor)) return true;
  if (/^(an?|the)\s+(realistic|cinematic|cute|red|blue|golden|futuristic|ancient|luxury|beautiful|glowing)\s+/.test(lower)) {
    return true;
  }

  return false;
}

export function detectAccurateVideoIntent(promptText: string): boolean {
  const lower = promptText.toLowerCase().trim();
  if (!lower) return false;
  if (/\b(website|web app|webapp|store|shop|ecommerce|landing page|dashboard)\b/.test(lower) && !/\b(video|reel|trailer|commercial|promo)\b/.test(lower)) {
    return false;
  }
  const verb = /\b(make|create|build|generate|produce|render|animate|design|craft|direct|shoot|turn|convert|transform|show|give|want|need|do|compose|prepare|imagine|visualize)\b/.test(lower);
  const videoNoun = /\b(video|videos|vudeo|live video|live clip|live reel|reel|reels|short|shorts|trailer|commercial|promo|explainer|animation|animated|anime|cartoon|cartoonic|cartoonish|toon|storyboard|clip|clips|cinema|film|movie|motion|documentary|timelapse|music video|vlog|intro|outro)\b/.test(lower);
  const explicitVideo = /\b(ai video|live video|live clip|live reel|original video|text to video|image to video|image-to-video|cartoonic video|cartoon video|animate this|animate the|make a movie|realistic video|video of|video about|video for|movie of|film of|cartoon of|cartoonic of|animation of|anime of|clip of|reel of|short film|timelapse of|slow motion of)\b/.test(lower);
  if (/\b(explain|what is|who invented|how does|calculate|convert|debug)\b/.test(lower) && !explicitVideo) {
    return false;
  }
  return explicitVideo || (verb && videoNoun);
}

export function analyzeMediaPrompt(prompt: string): AnalyzedMediaPrompt {
  const cleanPrompt = prompt.trim() || 'Scenic Cinematic Horizon';
  const lower = cleanPrompt.toLowerCase();

  const subjectInfo = detectUniversalSubject(cleanPrompt);
  const envInfo = detectUniversalEnvironment(cleanPrompt, subjectInfo.id);
  const dominantHex = extractDominantPromptColor(cleanPrompt);

  const aspectRatio: PhotoAspect = /\b(9:16|vertical|phone|story|reel|reels|short|shorts|tiktok)\b/i.test(cleanPrompt)
    ? '9:16'
    : /\b(1:1|square|avatar|icon|instagram post|feed post)\b/i.test(cleanPrompt)
    ? '1:1'
    : /\b(4:3|classic)\b/i.test(cleanPrompt)
    ? '4:3'
    : '16:9';

  const lighting: PhotoLighting = /\b(sunset|sunrise|golden hour|golden|warm|amber|dawn|dusk)\b/.test(lower)
    ? 'golden-hour'
    : /\b(neon|night|dark|cyber|cyberpunk|rain|club|midnight|firework|eiffel|paris)\b/.test(lower)
    ? 'neon-night'
    : /\b(space|galaxy|nebula|cosmic|aurora|star|mars|moon|planet|black hole)\b/.test(lower)
    ? 'cosmic-glow'
    : /\b(studio|product|commercial|luxury|dramatic|watch|portrait|coffee|food|cake|pizza|ramen|earbud|phone)\b/.test(lower)
    ? 'studio-rim'
    : 'overcast-soft';

  const photoTheme: PhotoTheme =
    envInfo.id === 'space'
      ? 'space'
      : envInfo.id === 'ocean' || envInfo.id === 'underwater'
      ? 'ocean'
      : lighting === 'golden-hour' && subjectInfo.id === 'mountain-lake'
      ? 'sunset'
      : subjectInfo.id === 'portrait'
      ? 'portrait'
      : subjectInfo.id === 'luxury-watch' || subjectInfo.id === 'tech-device' || subjectInfo.id === 'coffee' || subjectInfo.id === 'gourmet-food'
      ? 'product'
      : subjectInfo.id === 'modern-villa' || subjectInfo.id === 'taj-mahal' || subjectInfo.id === 'eiffel-tower' || subjectInfo.id === 'pagoda' || subjectInfo.id === 'pyramids' || subjectInfo.id === 'cozy-cabin'
      ? 'architecture'
      : envInfo.id === 'city'
      ? 'city'
      : subjectInfo.id === 'robot'
      ? 'cyber'
      : 'nature';

  const mood: VideoMood = /\b(cyber|robot|ai|quantum|chip|tech|future|neon|hacker|motorcycle)\b/.test(lower)
    ? 'cyber'
    : /\b(upbeat|sale|discount|party|energy|launch|shop|store|fast|promo|dance|concert|fireworks|stadium)\b/.test(lower)
    ? 'upbeat'
    : /\b(calm|nature|ocean|forest|meditat|relax|sleep|ambient|peace|coffee|waterfall|rain|snow|aurora)\b/.test(lower)
    ? 'ambient'
    : /\b(hero|inspir|dream|mission|achieve|story|education|vision|mountain|eagle|lion|horse|astronaut)\b/.test(lower)
    ? 'inspiring'
    : 'cinematic';

  const timeOfDay: Exclude<VideoTimeOfDay, 'auto'> = /\b(sunrise|dawn|morning)\b/.test(lower)
    ? 'sunrise'
    : /\b(sunset|dusk|twilight|evening)\b/.test(lower)
    ? 'sunset'
    : /\b(golden hour|amber|warm|savanna|desert)\b/.test(lower)
    ? 'golden-hour'
    : /\b(night|midnight|neon|cyber|dark|cosmos|space|galaxy|moon|stars|aurora|fireworks|stadium)\b/.test(lower)
    ? 'night'
    : /\b(noon|bright day|afternoon|sunny|beach)\b/.test(lower)
    ? 'day'
    : lighting === 'golden-hour'
    ? 'golden-hour'
    : lighting === 'neon-night' || lighting === 'cosmic-glow'
    ? 'night'
    : 'day';

  const weather: VideoWeatherType = /\b(rain|storm|monsoon|thunder|wet|drizzle|downpour)\b/.test(lower)
    ? 'rain'
    : /\b(snow|winter|blizzard|arctic|glacier|frost|ice|cabin)\b/.test(lower)
    ? 'snow'
    : /\b(fire|flame|volcano|lava|ember|sparks|dragon|firework|rocket|launch|desert|mars)\b/.test(lower)
    ? 'embers'
    : /\b(speed|fast|race|racing|supercar|hypercar|motorcycle|drift|turbo|jet|bullet train|shinkansen)\b/.test(lower)
    ? 'speedlines'
    : timeOfDay === 'night'
    ? 'stars'
    : /\b(sunrise|sunset|golden|forest|meadow|spring|flower|sakura|cherry blossom|park|waterfall|garden)\b/.test(lower)
    ? 'pollen'
    : 'none';

  const paletteBase: [string, string, string, string] =
    lighting === 'golden-hour'
      ? ['#1e1b4b', '#c2410c', dominantHex || '#fb923c', '#fde68a']
      : lighting === 'neon-night'
      ? ['#020617', '#1e1b4b', dominantHex || '#06b6d4', '#f472b6']
      : lighting === 'cosmic-glow'
      ? ['#020617', '#172554', dominantHex || '#38bdf8', '#c084fc']
      : lighting === 'studio-rim'
      ? ['#09090b', '#18181b', dominantHex || '#22d3ee', '#f8fafc']
      : envInfo.id === 'ocean' || envInfo.id === 'underwater'
      ? ['#0c4a6e', '#0369a1', dominantHex || '#38bdf8', '#e0f2fe']
      : ['#0f172a', '#065f46', dominantHex || '#34d399', '#fef08a'];

  const shortTitle =
    cleanPrompt
      .replace(
        /^(make|create|build|generate|draw|render|design|produce|paint|shoot|craft|give|show|imagine|visualize|animate)\s+(me\s+)?(an?\s+)?(original\s+)?(realistic\s+)?(photorealistic\s+)?(hyperrealistic\s+)?(more\s+realistic\s+)?(advanced\s+)?(4k\s+)?(8k\s+)?(hd\s+)?(ai\s+)?(short\s+)?(cinematic\s+)?(photo|photograph|pic|picture|image|wallpaper|portrait|landscape|snapshot|shot|video|reel|promo|explainer|clip|film|movie|animation)?\s*(of|for|about|on|from|with|showing)?\s*/i,
        ''
      )
      .trim()
      .slice(0, 52) || `${subjectInfo.label}`;

  const titleCase = shortTitle.charAt(0).toUpperCase() + shortTitle.slice(1);

  const lensBySubject: Partial<Record<UniversalSubjectId, string>> = {
    portrait: '85mm f/1.2 Prime',
    'luxury-watch': '100mm f/2.8 Macro',
    'tech-device': '90mm Studio Macro',
    coffee: '50mm f/1.4 Macro',
    'gourmet-food': '50mm f/1.8 Culinary',
    'flower-rose': '105mm f/2.8 Macro',
    'butterfly': '105mm f/2.8 Macro',
    supercar: '35mm Anamorphic f/1.4',
    motorcycle: '35mm Tracking f/1.8',
    'space-planet': '14mm Deep-Field f/2.8',
    aurora: '14mm Astrophotography',
    'eiffel-tower': '24mm Wide Architecture',
    'taj-mahal': '24mm Tilt-Shift',
    pyramids: '24mm Landscape',
    'modern-villa': '16mm Tilt-Shift',
  };

  return {
    cleanPrompt,
    titleCase,
    subject: subjectInfo.id,
    subjectLabel: subjectInfo.label,
    environment: envInfo.id,
    environmentLabel: envInfo.label,
    dominantHex,
    photoTheme,
    lighting,
    aspectRatio,
    mood,
    timeOfDay,
    weather,
    videoActor: subjectInfo.videoActor,
    requiresCustomActorSvg: subjectInfo.needsCustomSvg,
    cameraLens: lensBySubject[subjectInfo.id] || '35mm f/1.4 Cinema Prime',
    palette: paletteBase,
  };
}

function buildEnvironmentBackdropSvg(
  env: UniversalEnvironmentId,
  lighting: PhotoLighting,
  palette: [string, string, string, string],
  uid: string,
  shift: number,
  transparentSky = false
): string {
  const [skyTop, skyBottom, accent, highlight] = palette;

  if (env === 'space') {
    return `
      <ellipse cx="${440 - shift}" cy="210" rx="520" ry="200" fill="${accent}" opacity="0.22" filter="url(#soft_${uid})" transform="rotate(-16 440 210)"/>
      <circle cx="${860 - shift}" cy="255" r="196" fill="url(#limb_${uid})"/>
      <ellipse cx="${860 - shift}" cy="264" rx="330" ry="56" fill="none" stroke="${highlight}" stroke-opacity="0.46" stroke-width="4.5" transform="rotate(-14 ${860 - shift} 264)"/>
      <path d="M0 570 L210 515 L440 555 L760 495 L1040 548 L1280 510 L1280 720 L0 720 Z" fill="#0f172a" opacity="0.72"/>
      <path d="M0 632 Q310 548 680 610 T1280 582 L1280 720 L0 720 Z" fill="url(#ground_${uid})"/>
      <path d="M0 636 Q310 552 680 614 T1280 586" fill="none" stroke="${highlight}" stroke-opacity="0.45" stroke-width="2.5"/>`;
  }

  if (env === 'underwater') {
    return `
      <polygon points="220,0 440,0 590,720 120,720" fill="${highlight}" opacity="0.12" filter="url(#soft_${uid})"/>
      <polygon points="720,0 960,0 1120,720 620,720" fill="${accent}" opacity="0.14" filter="url(#soft_${uid})"/>
      <path d="M0 580 Q240 530 480 585 T960 565 T1280 590 L1280 720 L0 720 Z" fill="#042f2e"/>
      <path d="M60 650 Q90 520 120 650 Q150 480 185 650 Q220 530 250 650" fill="none" stroke="#14b8a6" stroke-width="14" stroke-linecap="round" opacity="0.62"/>
      <path d="M1010 660 Q1040 510 1075 660 Q1115 470 1145 660 Q1185 520 1210 660" fill="none" stroke="#fb7185" stroke-width="12" stroke-linecap="round" opacity="0.6"/>`;
  }

  if (env === 'ocean') {
    const sunX = 640 - shift;
    return `
      ${transparentSky ? '' : `<circle cx="${sunX}" cy="340" r="260" fill="url(#sun_${uid})"/><circle cx="${sunX}" cy="340" r="64" fill="#fffbeb" opacity="0.96"/>`}
      <path d="M0 398 L190 345 L380 375 L510 398 L0 410 Z" fill="#090d1a" opacity="0.68"/>
      <path d="M1280 398 L1080 338 L890 374 L780 398 L1280 410 Z" fill="#090d1a" opacity="0.62"/>
      <rect x="0" y="398" width="1280" height="322" fill="url(#water_${uid})"/>
      <path d="M${sunX - 75} 402 L${sunX + 75} 402 L${sunX + 205} 720 L${sunX - 205} 720 Z" fill="${highlight}" opacity="0.24"/>
      <path d="M0 492 Q320 468 640 496 T1280 486 L1280 506 Q960 520 640 502 T0 508 Z" fill="${highlight}" opacity="0.18"/>`;
  }

  if (env === 'desert') {
    return `
      <circle cx="${860 - shift}" cy="245" r="180" fill="${highlight}" opacity="0.32" filter="url(#soft_${uid})"/>
      <path d="M0 515 Q260 405 560 485 T1280 445 L1280 720 L0 720 Z" fill="#92400e" opacity="0.68"/>
      <path d="M0 580 Q380 460 760 555 T1280 525 L1280 720 L0 720 Z" fill="#451a03"/>
      <path d="M0 582 Q380 462 760 557" fill="none" stroke="${highlight}" stroke-opacity="0.45" stroke-width="2.5"/>`;
  }

  if (env === 'savanna') {
    return `
      <circle cx="${680 - shift}" cy="310" r="240" fill="${highlight}" opacity="0.28" filter="url(#soft_${uid})"/>
      <path d="M0 510 L1280 510 L1280 720 L0 720 Z" fill="#291509"/>
      <ellipse cx="640" cy="512" rx="640" ry="26" fill="${highlight}" opacity="0.2"/>
      <g transform="translate(210, 495)" fill="#090d16">
        <path d="M-8 25 L-4 -95 L6 -95 L12 25 Z"/>
        <path d="M-4 -88 L-62 -128 L-58 -134 L0 -94 L58 -132 L62 -126 L6 -88 Z"/>
        <ellipse cx="0" cy="-136" rx="95" ry="22"/>
      </g>`;
  }

  if (env === 'snow') {
    return `
      <path d="M0 445 L210 270 L430 390 L680 215 L930 375 L1140 250 L1280 385 L1280 560 L0 560 Z" fill="#1e293b"/>
      <path d="M210 270 L265 322 L162 325 Z M680 215 L748 286 L615 278 Z M1140 250 L1195 312 L1095 304 Z" fill="#f8fafc" opacity="0.88"/>
      <path d="M0 535 Q360 485 740 530 T1280 505 L1280 720 L0 720 Z" fill="#e2e8f0" opacity="0.92"/>
      <path d="M0 570 Q380 530 780 575 T1280 555 L1280 720 L0 720 Z" fill="#0f172a" opacity="0.32"/>`;
  }

  if (env === 'city' || env === 'paris' || env === 'japan' || env === 'stadium') {
    const towers = [
      { x: 40, w: 96, h: 315 },
      { x: 152, w: 120, h: 410 },
      { x: 292, w: 92, h: 270 },
      { x: 408, w: 146, h: 455 },
      { x: 575, w: 112, h: 345 },
      { x: 708, w: 142, h: 430 },
      { x: 870, w: 105, h: 325 },
      { x: 995, w: 132, h: 395 },
      { x: 1148, w: 96, h: 285 },
    ];
    const bSvg = towers
      .map((b, i) => {
        const y = 515 - b.h;
        const win = Array.from({ length: 7 })
          .map((_, r) => `<rect x="${b.x + 12}" y="${y + 20 + r * 32}" width="${b.w - 24}" height="6" rx="1.5" fill="${i % 2 === 0 ? accent : highlight}" opacity="${r % 2 === 0 ? 0.5 : 0.22}"/>`)
          .join('');
        return `<rect x="${b.x}" y="${y}" width="${b.w}" height="${b.h}" rx="3" fill="#070b17" stroke="${accent}" stroke-opacity="0.3" stroke-width="1.2"/>${win}`;
      })
      .join('');
    return `
      <circle cx="${640 - shift}" cy="200" r="220" fill="${highlight}" opacity="0.16" filter="url(#soft_${uid})"/>
      ${env === 'paris' ? '' : bSvg}
      <rect x="0" y="515" width="1280" height="205" fill="#030712"/>
      <rect x="0" y="515" width="1280" height="3.5" fill="${accent}" opacity="0.72"/>
      <path d="M515 518 L180 720 M765 518 L1100 720" stroke="${highlight}" stroke-opacity="0.38" stroke-width="3"/>
      <ellipse cx="640" cy="605" rx="330" ry="34" fill="${accent}" opacity="0.16" filter="url(#soft_${uid})"/>`;
  }

  if (env === 'cafe' || env === 'studio') {
    return `
      <polygon points="360,0 920,0 800,520 480,520" fill="${highlight}" opacity="0.06" filter="url(#soft_${uid})"/>
      <rect x="0" y="495" width="1280" height="225" fill="${env === 'cafe' ? '#271710' : '#09090b'}"/>
      <line x1="0" y1="495" x2="1280" y2="495" stroke="${highlight}" stroke-opacity="0.35" stroke-width="2"/>
      <ellipse cx="640" cy="542" rx="340" ry="56" fill="${accent}" opacity="0.22" filter="url(#soft_${uid})"/>
      <ellipse cx="640" cy="528" rx="185" ry="22" fill="#020617" opacity="0.65"/>`;
  }

  // Mountain / forest / default natural vista
  return `
    ${transparentSky ? '' : `<circle cx="${760 - shift}" cy="228" r="250" fill="url(#sun_${uid})"/><circle cx="${760 - shift}" cy="228" r="52" fill="#fffbeb" opacity="0.96"/>`}
    <path d="M0 435 L190 282 L380 388 L610 232 L840 368 L1050 260 L1280 408 L1280 550 L0 550 Z" fill="url(#mtn1_${uid})"/>
    <path d="M0 500 L230 352 L465 458 L710 308 L960 442 L1170 335 L1280 435 L1280 585 L0 585 Z" fill="url(#mtn2_${uid})"/>
    <path d="M610 232 L660 288 L584 280 Z M710 308 L760 366 L682 356 Z" fill="${highlight}" opacity="0.44"/>
    <rect x="0" y="550" width="1280" height="170" fill="#04121f"/>
    <path d="M635 550 L885 550 L990 720 L530 720 Z" fill="${highlight}" opacity="0.16"/>`;
}

export function buildSubjectArtworkGroup(
  subject: UniversalSubjectId,
  accent: string,
  highlight: string,
  dominantHex: string | undefined,
  uid: string
): string {
  const heroColor = dominantHex || accent;

  switch (subject) {
    case 'supercar':
      return `<g transform="translate(640, 525)">
        <ellipse cx="0" cy="36" rx="260" ry="24" fill="#000000" opacity="0.72"/>
        <ellipse cx="0" cy="40" rx="220" ry="14" fill="${heroColor}" opacity="0.22" filter="url(#soft_${uid})"/>
        <polygon points="210,-16 620,-70 620,65 210,12" fill="#e0f2fe" opacity="0.24" filter="url(#soft_${uid})"/>
        <path d="M-245 -22 L-460 -18 L-460 -4 L-245 -10 Z" fill="#fb7185" opacity="0.45" filter="url(#soft_${uid})"/>
        <path d="M-240 14 L-230 -32 L-115 -42 L-35 -92 L85 -88 L215 -26 L236 14 Z" fill="url(#hero_${uid})" stroke="${highlight}" stroke-width="2.5"/>
        <path d="M-92 -42 L-26 -80 L76 -76 L132 -36 Z" fill="#020617" stroke="${heroColor}" stroke-opacity="0.55" stroke-width="2"/>
        <ellipse cx="-142" cy="18" rx="44" ry="44" fill="#09090b" stroke="#94a3b8" stroke-width="5"/>
        <ellipse cx="-142" cy="18" rx="24" ry="24" fill="none" stroke="${heroColor}" stroke-width="3"/>
        <ellipse cx="145" cy="18" rx="44" ry="44" fill="#09090b" stroke="#94a3b8" stroke-width="5"/>
        <ellipse cx="145" cy="18" rx="24" ry="24" fill="none" stroke="${heroColor}" stroke-width="3"/>
        <rect x="206" y="-20" width="24" height="9" rx="4" fill="#ffffff"/>
        <rect x="-236" y="-22" width="18" height="9" rx="4" fill="#fb7185"/>
      </g>`;

    case 'motorcycle':
      return `<g transform="translate(640, 520)">
        <ellipse cx="0" cy="42" rx="200" ry="18" fill="#000000" opacity="0.72"/>
        <circle cx="-118" cy="12" r="48" fill="none" stroke="#1e293b" stroke-width="18"/>
        <circle cx="-118" cy="12" r="34" fill="none" stroke="${heroColor}" stroke-width="3"/>
        <circle cx="122" cy="12" r="46" fill="none" stroke="#1e293b" stroke-width="18"/>
        <circle cx="122" cy="12" r="32" fill="none" stroke="${heroColor}" stroke-width="3"/>
        <path d="M-120 8 L-55 -52 L30 -44 L95 -74 L146 -22 L120 12 L48 14 L-45 14 Z" fill="url(#hero_${uid})" stroke="${highlight}" stroke-width="2.5"/>
        <path d="M12 -46 L82 -68 L112 -42 L34 -24 Z" fill="#020617" opacity="0.88"/>
        <polygon points="140,-44 480,-95 480,35 140,-20" fill="#e0f2fe" opacity="0.22" filter="url(#soft_${uid})"/>
      </g>`;

    case 'eiffel-tower':
      return `<g transform="translate(640, 520)">
        <circle cx="0" cy="-210" r="190" fill="${highlight}" opacity="0.2" filter="url(#soft_${uid})"/>
        <path d="M-15 0 L-68 0 C-95 -95, -135 -180, -162 -260 L-168 -260 L-145 -290 L-96 -290 L-82 -260 C-62 -175, -36 -95, -15 0 Z" fill="none"/>
        <path d="M-155 0 Q-95 -125 -52 -280 L-22 -440 L0 -485 L22 -440 L52 -280 Q95 -125 155 0 L95 0 Q55 -88 0 -92 Q-55 -88 -95 0 Z" fill="#0f172a" stroke="${highlight}" stroke-opacity="0.72" stroke-width="3"/>
        <rect x="-86" y="-145" width="172" height="14" rx="3" fill="#1e293b" stroke="${heroColor}" stroke-width="2"/>
        <rect x="-52" y="-275" width="104" height="12" rx="3" fill="#1e293b" stroke="${heroColor}" stroke-width="2"/>
        <circle cx="0" cy="-490" r="9" fill="#fffbeb" filter="url(#soft_${uid})"/>
        <line x1="0" y1="-485" x2="290" y2="-410" stroke="#fffbeb" stroke-opacity="0.22" stroke-width="26"/>
      </g>`;

    case 'pyramids':
      return `<g transform="translate(640, 535)">
        <polygon points="-410,45 -185,-225 45,45" fill="#b45309" stroke="${highlight}" stroke-opacity="0.5"/>
        <polygon points="-185,-225 -60,45 45,45" fill="#451a03" opacity="0.72"/>
        <polygon points="-120,45 145,-290 390,45" fill="#d97706" stroke="${highlight}" stroke-opacity="0.65" stroke-width="2"/>
        <polygon points="145,-290 250,45 390,45" fill="#78350f" opacity="0.82"/>
        <polygon points="190,45 340,-155 480,45" fill="#92400e"/>
      </g>`;

    case 'taj-mahal':
      return `<g transform="translate(640, 495)">
        <rect x="-250" y="15" width="500" height="24" rx="4" fill="#cbd5e1"/>
        <rect x="-150" y="-125" width="300" height="140" rx="8" fill="#f8fafc" stroke="${highlight}" stroke-width="2"/>
        <path d="M-85 -125 C-98 -225, -40 -265, 0 -295 C40 -265, 98 -225, 85 -125 Z" fill="#f1f5f9" stroke="${highlight}" stroke-width="2.5"/>
        <line x1="0" y1="-295" x2="0" y2="-325" stroke="${highlight}" stroke-width="3"/>
        <path d="M-55 15 L-55 -65 C-55 -105, 55 -105, 55 -65 L55 15 Z" fill="#1e293b"/>
        <rect x="-220" y="-155" width="22" height="170" rx="6" fill="#e2e8f0"/>
        <rect x="198" y="-155" width="22" height="170" rx="6" fill="#e2e8f0"/>
        <ellipse cx="0" cy="115" rx="220" ry="62" fill="#f8fafc" opacity="0.22" filter="url(#soft_${uid})"/>
      </g>`;

    case 'pagoda':
      return `<g transform="translate(640, 505)">
        <rect x="-140" y="-45" width="280" height="65" fill="#450a0a" stroke="${highlight}" stroke-width="2"/>
        <path d="M-195 -45 Q0 -75 195 -45 L165 -68 Q0 -95 -165 -68 Z" fill="#0f172a" stroke="${heroColor}" stroke-width="2.5"/>
        <rect x="-105" y="-125" width="210" height="60" fill="#7f1d1d"/>
        <path d="M-155 -125 Q0 -152 155 -125 L125 -148 Q0 -172 -125 -148 Z" fill="#0f172a" stroke="${heroColor}" stroke-width="2.5"/>
        <rect x="-70" y="-195" width="140" height="50" fill="#991b1b"/>
        <path d="M-115 -195 Q0 -230 115 -195 L85 -225 L0 -265 L-85 -225 Z" fill="#0f172a" stroke="${highlight}" stroke-width="2.5"/>
        <circle cx="-170" cy="0" r="14" fill="#f97316" filter="url(#soft_${uid})"/>
        <circle cx="170" cy="0" r="14" fill="#f97316" filter="url(#soft_${uid})"/>
      </g>`;

    case 'cozy-cabin':
      return `<g transform="translate(640, 505)">
        <ellipse cx="0" cy="52" rx="240" ry="24" fill="#000000" opacity="0.45"/>
        <rect x="-145" y="-65" width="290" height="115" rx="6" fill="#451a03" stroke="#78350f" stroke-width="3"/>
        <polygon points="-175,-60 0,-185 175,-60" fill="#f8fafc" stroke="#cbd5e1" stroke-width="3"/>
        <rect x="82" y="-160" width="32" height="72" fill="#334155"/>
        <circle cx="102" cy="-190" r="18" fill="#cbd5e1" opacity="0.32" filter="url(#soft_${uid})"/>
        <rect x="-98" y="-32" width="66" height="52" rx="4" fill="#fbbf24" stroke="#78350f" stroke-width="4"/>
        <rect x="34" y="-32" width="66" height="52" rx="4" fill="#fbbf24" stroke="#78350f" stroke-width="4"/>
        <rect x="-24" y="-18" width="48" height="68" rx="4" fill="#78350f"/>
        <ellipse cx="-65" cy="6" rx="85" ry="42" fill="#f59e0b" opacity="0.22" filter="url(#soft_${uid})"/>
      </g>`;

    case 'coffee':
      return `<g transform="translate(640, 465)">
        <ellipse cx="0" cy="112" rx="190" ry="34" fill="#0f172a" stroke="${highlight}" stroke-opacity="0.38" stroke-width="2"/>
        <path d="M126 -42 C188 -42, 188 46, 118 52" fill="none" stroke="#f8fafc" stroke-width="18" stroke-linecap="round"/>
        <path d="M-130 -68 L130 -68 C122 52, 84 96, 0 96 C-84 96, -122 52, -130 -68 Z" fill="url(#hero_${uid})" stroke="#f8fafc" stroke-width="3"/>
        <ellipse cx="0" cy="-68" rx="130" ry="34" fill="#451a03" stroke="#f8fafc" stroke-width="4"/>
        <ellipse cx="0" cy="-68" rx="112" ry="26" fill="#78350f"/>
        <path d="M0 -84 C-22 -84, -36 -66, 0 -48 C36 -66, 22 -84, 0 -84 Z" fill="#fef3c7" opacity="0.92"/>
        <path d="M-36 -112 Q-52 -165 -26 -215 M6 -118 Q26 -170 4 -225 M44 -108 Q64 -158 38 -205" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="8" stroke-linecap="round" filter="url(#soft_${uid})"/>
      </g>`;

    case 'gourmet-food':
      return `<g transform="translate(640, 475)">
        <ellipse cx="0" cy="48" rx="225" ry="72" fill="#f8fafc" stroke="${highlight}" stroke-width="3"/>
        <ellipse cx="0" cy="42" rx="175" ry="52" fill="#e2e8f0"/>
        <ellipse cx="0" cy="24" rx="132" ry="44" fill="${heroColor}" stroke="#fffbeb" stroke-width="2.5"/>
        <rect x="-112" y="-56" width="224" height="80" rx="28" fill="#451a03"/>
        <path d="M-112 -28 Q-75 2 -38 -22 T38 -22 T112 -28 L112 -56 Q0 -75 -112 -56 Z" fill="#fef3c7" opacity="0.94"/>
        <circle cx="0" cy="-68" r="18" fill="#ef4444"/>
        <circle cx="-48" cy="-58" r="10" fill="#fbbf24"/>
        <circle cx="48" cy="-58" r="10" fill="#34d399"/>
      </g>`;

    case 'luxury-watch':
      return `<g transform="translate(640, 385)">
        <rect x="-56" y="-210" width="112" height="120" rx="14" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/>
        <rect x="-56" y="90" width="112" height="120" rx="14" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/>
        <circle cx="0" cy="0" r="118" fill="url(#hero_${uid})" stroke="${highlight}" stroke-width="5"/>
        <circle cx="0" cy="0" r="96" fill="#020617" stroke="${heroColor}" stroke-width="2.5"/>
        <circle cx="0" cy="-42" r="20" fill="none" stroke="${highlight}" stroke-opacity="0.55" stroke-width="1.5"/>
        <circle cx="-38" cy="18" r="18" fill="none" stroke="${highlight}" stroke-opacity="0.55" stroke-width="1.5"/>
        <circle cx="38" cy="18" r="18" fill="none" stroke="${highlight}" stroke-opacity="0.55" stroke-width="1.5"/>
        <line x1="0" y1="0" x2="0" y2="-62" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="0" y1="0" x2="48" y2="28" stroke="${highlight}" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="0" cy="0" r="7" fill="${heroColor}"/>
      </g>`;

    case 'dog':
      return `<g transform="translate(650, 485)">
        <ellipse cx="0" cy="90" rx="115" ry="18" fill="#000000" opacity="0.52"/>
        <path d="M-76 82 L-62 10 L-88 -26 Q-96 -52 -66 -44 L-40 -26 L38 -22 Q68 -24 76 -62 L98 -72 Q128 -68 134 -38 L108 -14 L92 18 L92 82 L70 82 L64 26 L-28 26 L-44 82 Z" fill="url(#hero_${uid})" stroke="${highlight}" stroke-width="2.5"/>
        <path d="M84 -68 Q62 -46 72 -24 Q88 -34 94 -58 Z" fill="#92400e"/>
        <circle cx="112" cy="-54" r="4" fill="#020617"/>
        <circle cx="132" cy="-42" r="6" fill="#020617"/>
      </g>`;

    case 'cat':
      return `<g transform="translate(640, 470)">
        <ellipse cx="0" cy="96" rx="96" ry="16" fill="#000000" opacity="0.52"/>
        <path d="M-58 92 C-66 28, -44 -20, -24 -42 L-36 -96 L-6 -72 L18 -72 L46 -96 L36 -42 C58 -16, 62 34, 52 92 Z" fill="url(#hero_${uid})" stroke="${highlight}" stroke-width="2.5"/>
        <path d="M52 72 Q108 62 114 8 Q116 -22 92 -12" fill="none" stroke="${heroColor}" stroke-width="14" stroke-linecap="round"/>
        <circle cx="-12" cy="-52" r="5" fill="#fde047"/>
        <circle cx="18" cy="-52" r="5" fill="#fde047"/>
      </g>`;

    case 'horse':
      return `<g transform="translate(640, 480)">
        <ellipse cx="0" cy="96" rx="145" ry="18" fill="#000000" opacity="0.55"/>
        <path d="M-95 90 L-72 18 L-108 -20 L-62 -24 L42 -36 L82 -102 L126 -88 L112 -46 L74 -42 L68 18 L114 90 L92 90 L48 24 L-38 24 L-68 90 Z" fill="url(#hero_${uid})" stroke="${highlight}" stroke-width="2.5"/>
      </g>`;

    case 'elephant':
      return `<g transform="translate(640, 470)">
        <ellipse cx="0" cy="112" rx="150" ry="20" fill="#000000" opacity="0.55"/>
        <path d="M-95 104 L-95 14 Q-112 -65 -18 -78 Q62 -86 98 -32 Q128 8 118 74 Q112 96 86 92 Q98 62 92 24 L62 18 L66 104 L34 104 L30 34 L-45 34 L-52 104 Z" fill="#475569" stroke="${highlight}" stroke-width="2.5"/>
        <path d="M42 -58 Q-10 -56 -8 10 Q38 14 54 -28 Z" fill="#334155"/>
        <path d="M98 4 Q138 26 146 4" fill="none" stroke="#fffbeb" stroke-width="7" stroke-linecap="round"/>
      </g>`;

    case 'ship':
      return `<g transform="translate(640, 395)">
        <path d="M-195 45 L195 45 L145 108 L-155 108 Z" fill="#1e293b" stroke="${highlight}" stroke-width="2.5"/>
        <line x1="-25" y1="45" x2="-25" y2="-195" stroke="#cbd5e1" stroke-width="6"/>
        <line x1="65" y1="45" x2="65" y2="-155" stroke="#cbd5e1" stroke-width="5"/>
        <path d="M-25 -185 Q45 -95 -25 25 L-135 15 Q-75 -85 -25 -185 Z" fill="#f8fafc" opacity="0.92"/>
        <path d="M65 -145 Q125 -75 65 25 L10 18 Q40 -65 65 -145 Z" fill="${highlight}" opacity="0.88"/>
      </g>`;

    case 'samurai':
      return `<g transform="translate(640, 445)">
        <circle cx="0" cy="-75" r="145" fill="${heroColor}" opacity="0.24" filter="url(#soft_${uid})"/>
        <path d="M-110 215 L-72 45 L-115 -18 L-42 -58 L42 -58 L115 -18 L72 45 L110 215 Z" fill="#0f172a" stroke="${highlight}" stroke-width="2.5"/>
        <circle cx="0" cy="-98" r="38" fill="#1e293b"/>
        <path d="M-64 -104 Q0 -152 64 -104 L52 -74 L-52 -74 Z" fill="#090d1a" stroke="${heroColor}" stroke-width="2"/>
        <path d="M-38 -134 L0 -186 L38 -134" fill="none" stroke="#fbbf24" stroke-width="7" stroke-linecap="round"/>
        <line x1="-135" y1="125" x2="145" y2="-88" stroke="#e2e8f0" stroke-width="5" stroke-linecap="round"/>
      </g>`;

    case 'flower-rose':
      return `<g transform="translate(640, 415)">
        <circle cx="0" cy="-35" r="155" fill="${heroColor}" opacity="0.22" filter="url(#soft_${uid})"/>
        <path d="M0 45 L0 235" stroke="#10b981" stroke-width="10" stroke-linecap="round"/>
        <ellipse cx="-42" cy="145" rx="46" ry="18" fill="#059669" transform="rotate(-24 -42 145)"/>
        <ellipse cx="44" cy="125" rx="46" ry="18" fill="#10b981" transform="rotate(24 44 125)"/>
        <circle cx="-38" cy="-42" r="56" fill="${heroColor}" opacity="0.85"/>
        <circle cx="38" cy="-42" r="56" fill="${heroColor}" opacity="0.85"/>
        <circle cx="0" cy="-68" r="62" fill="${heroColor}"/>
        <circle cx="0" cy="-38" r="44" fill="${highlight}" opacity="0.72"/>
        <circle cx="0" cy="-38" r="22" fill="#fffbeb" opacity="0.65"/>
      </g>`;

    case 'butterfly':
      return `<g transform="translate(640, 350)">
        <circle cx="0" cy="0" r="165" fill="${heroColor}" opacity="0.22" filter="url(#soft_${uid})"/>
        <path d="M-8 -18 C-125 -145, -210 -35, -145 42 C-95 95, -15 35, -8 -18 Z" fill="url(#hero_${uid})" stroke="${highlight}" stroke-width="3"/>
        <path d="M8 -18 C125 -145, 210 -35, 145 42 C95 95, 15 35, 8 -18 Z" fill="url(#hero_${uid})" stroke="${highlight}" stroke-width="3"/>
        <path d="M-8 14 C-115 28, -135 125, -45 125 C-12 125, -8 45, -8 14 Z" fill="${heroColor}" opacity="0.88" stroke="${highlight}" stroke-width="2"/>
        <path d="M8 14 C115 28, 135 125, 45 125 C12 125, 8 45, 8 14 Z" fill="${heroColor}" opacity="0.88" stroke="${highlight}" stroke-width="2"/>
        <rect x="-6" y="-48" width="12" height="105" rx="6" fill="#0f172a"/>
      </g>`;

    case 'aurora':
      return `<g>
        <path d="M0 240 Q280 95 620 220 T1280 140 L1280 340 Q880 280 540 370 T0 330 Z" fill="#10b981" opacity="0.38" filter="url(#soft_${uid})"/>
        <path d="M120 185 Q460 75 820 205 T1280 175 L1280 295 Q840 245 480 315 Z" fill="#38bdf8" opacity="0.34" filter="url(#soft_${uid})"/>
        <path d="M240 215 Q580 120 980 235 L980 315 Q600 225 240 295 Z" fill="#a855f7" opacity="0.26" filter="url(#soft_${uid})"/>
      </g>`;

    case 'lion':
      return `<g transform="translate(810, 495)">
        <ellipse cx="0" cy="52" rx="84" ry="12" fill="#020617" opacity="0.6"/>
        <path d="M-52 50 L-40 10 L-62 -6 Q-70 -26 -46 -32 L-28 -28 Q-18 -54 10 -52 Q34 -50 38 -26 L54 -18 Q68 -10 58 4 L40 12 L46 50 L28 50 L18 16 L-20 16 L-32 50 Z" fill="#090d1a" stroke="${highlight}" stroke-opacity="0.78" stroke-width="2.5"/>
        <circle cx="22" cy="-32" r="22" fill="none" stroke="${highlight}" stroke-opacity="0.32" stroke-width="3"/>
      </g>`;

    default:
      return `<g transform="translate(640, 395)">
        <circle cx="0" cy="0" r="155" fill="${heroColor}" opacity="0.24" filter="url(#soft_${uid})"/>
        <ellipse cx="0" cy="145" rx="170" ry="22" fill="#020617" opacity="0.58"/>
        <polygon points="0,-138 118,-36 74,108 -74,108 -118,-36" fill="url(#hero_${uid})" stroke="${highlight}" stroke-width="2.5" opacity="0.92"/>
        <polygon points="0,-96 74,-22 46,68 -46,68 -74,-22" fill="#090d1a" stroke="${heroColor}" stroke-width="2" opacity="0.88"/>
        <circle cx="0" cy="-12" r="34" fill="${highlight}" opacity="0.82" filter="url(#soft_${uid})"/>
        <circle cx="0" cy="-12" r="18" fill="#fffbeb" opacity="0.95"/>
      </g>`;
  }
}

export function composeFullPhotoSvg(
  prompt: string,
  lightingOverride?: PhotoLighting,
  paletteOverride?: [string, string, string, string],
  seed = 1
): string {
  const analyzed = analyzeMediaPrompt(prompt);
  const lighting = lightingOverride || analyzed.lighting;
  const palette = paletteOverride || analyzed.palette;
  const [, skyBottom, accent, highlight] = palette;
  const uid = `${analyzed.subject}_${seed}`;
  const shift = ((seed - 1) % 4) * 34;
  const heroColor = analyzed.dominantHex || accent;

  const backdrop = buildEnvironmentBackdropSvg(analyzed.environment, lighting, palette, uid, shift, false);
  const heroGroup = buildSubjectArtworkGroup(analyzed.subject, accent, highlight, analyzed.dominantHex, uid);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
    <defs>
      <radialGradient id="sun_${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="30%" stop-color="${highlight}" stop-opacity="0.94"/>
        <stop offset="70%" stop-color="${accent}" stop-opacity="0.38"/>
        <stop offset="100%" stop-color="${skyBottom}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="limb_${uid}" cx="30%" cy="28%" r="68%">
        <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.98"/>
        <stop offset="32%" stop-color="${heroColor}" stop-opacity="0.92"/>
        <stop offset="84%" stop-color="#090d26" stop-opacity="0.98"/>
        <stop offset="100%" stop-color="#020617" stop-opacity="1"/>
      </radialGradient>
      <linearGradient id="ground_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e293b"/>
        <stop offset="100%" stop-color="#020617"/>
      </linearGradient>
      <linearGradient id="water_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${highlight}" stop-opacity="0.45"/>
        <stop offset="28%" stop-color="${accent}" stop-opacity="0.48"/>
        <stop offset="100%" stop-color="#020617" stop-opacity="0.96"/>
      </linearGradient>
      <linearGradient id="mtn1_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.46"/>
        <stop offset="100%" stop-color="#0f172a" stop-opacity="0.94"/>
      </linearGradient>
      <linearGradient id="mtn2_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e293b"/>
        <stop offset="100%" stop-color="#020617"/>
      </linearGradient>
      <linearGradient id="hero_${uid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${highlight}"/>
        <stop offset="48%" stop-color="${heroColor}"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </linearGradient>
      <filter id="soft_${uid}" x="-25%" y="-25%" width="150%" height="150%">
        <feGaussianBlur stdDeviation="16"/>
      </filter>
    </defs>
    ${backdrop}
    ${heroGroup}
  </svg>`;
}

export function composeVideoBackgroundSvg(
  prompt: string,
  accent = '#22d3ee',
  seed = 1
): string {
  const analyzed = analyzeMediaPrompt(prompt);
  const uid = `vb_${analyzed.subject}_${seed}`;
  const shift = (seed % 4) * 24;
  const palette: [string, string, string, string] = [
    analyzed.palette[0],
    analyzed.palette[1],
    analyzed.dominantHex || accent,
    '#fde68a',
  ];

  // Video backgrounds use transparent skies so the real-time animated sky dome & stars shine behind them
  const backdrop = buildEnvironmentBackdropSvg(analyzed.environment, analyzed.lighting, palette, uid, shift, true);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
    <defs>
      <radialGradient id="limb_${uid}" cx="30%" cy="28%" r="68%">
        <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.96"/>
        <stop offset="34%" stop-color="${palette[2]}" stop-opacity="0.9"/>
        <stop offset="86%" stop-color="#090d26" stop-opacity="0.96"/>
      </radialGradient>
      <linearGradient id="ground_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e293b"/>
        <stop offset="100%" stop-color="#020617"/>
      </linearGradient>
      <linearGradient id="water_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${palette[3]}" stop-opacity="0.38"/>
        <stop offset="100%" stop-color="#020617" stop-opacity="0.92"/>
      </linearGradient>
      <linearGradient id="mtn1_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${palette[2]}" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="#0f172a" stop-opacity="0.92"/>
      </linearGradient>
      <linearGradient id="mtn2_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e293b"/>
        <stop offset="100%" stop-color="#020617"/>
      </linearGradient>
      <filter id="soft_${uid}" x="-25%" y="-25%" width="150%" height="150%">
        <feGaussianBlur stdDeviation="16"/>
      </filter>
    </defs>
    ${backdrop}
  </svg>`;
}

export function composeVideoCustomActorSvg(
  prompt: string,
  accent = '#22d3ee',
  seed = 1
): string | undefined {
  const analyzed = analyzeMediaPrompt(prompt);
  if (!analyzed.requiresCustomActorSvg) return undefined;

  const uid = `act_${analyzed.subject}_${seed}`;
  const heroColor = analyzed.dominantHex || accent;
  const highlight = '#fde68a';
  const group = buildSubjectArtworkGroup(analyzed.subject, accent, highlight, analyzed.dominantHex, uid);
  if (!group) return undefined;

  // Tightly frame hero subject centered horizontally around x=640 for crisp 60fps canvas animation
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="240 20 800 620">
    <defs>
      <linearGradient id="hero_${uid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${highlight}"/>
        <stop offset="50%" stop-color="${heroColor}"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </linearGradient>
      <filter id="soft_${uid}" x="-25%" y="-25%" width="150%" height="150%">
        <feGaussianBlur stdDeviation="14"/>
      </filter>
    </defs>
    ${group}
  </svg>`;
}

export function buildStoryAccurateVideoScenes(
  prompt: string,
  sourceImage?: string
): Array<{
  title: string;
  headline: string;
  caption: string;
  metricBadge: string;
  voiceover: string;
  subtitle: string;
  durationSec: number;
  palette: VideoPalette;
  visualStyle: VideoVisualStyle;
  cameraMotion: VideoCameraMotion;
  motionIntensity: number;
  parallaxDepth: number;
  animatedSubject: VideoActorType;
  actorSvg?: string;
  weatherFx: VideoWeatherType;
  timeOfDay: Exclude<VideoTimeOfDay, 'auto'>;
  transition: VideoTransition;
  transitionSec: number;
  sceneArtworkSvg?: string;
}> {
  const a = analyzeMediaPrompt(prompt);
  const actor: VideoActorType = sourceImage ? 'none' : a.videoActor;
  const baseStyle: VideoVisualStyle =
    a.environment === 'space'
      ? 'cosmos'
      : a.environment === 'city' || a.environment === 'paris'
      ? 'cityscape'
      : a.environment === 'ocean' || a.environment === 'underwater'
      ? 'wave'
      : a.mood === 'cyber'
      ? 'neural'
      : 'aurora';

  const palPool: VideoPalette[] =
    a.timeOfDay === 'night'
      ? ['cyan', 'violet', 'rose', 'amber']
      : a.timeOfDay === 'sunrise' || a.timeOfDay === 'sunset' || a.timeOfDay === 'golden-hour'
      ? ['amber', 'gold', 'rose', 'cyan']
      : ['emerald', 'cyan', 'amber', 'violet'];

  const accPool: Record<VideoPalette, string> = {
    cyan: '#22d3ee',
    emerald: '#34d399',
    amber: '#fbbf24',
    violet: '#a78bfa',
    rose: '#fb7185',
    gold: '#facc15',
  };

  const subjShort = a.subjectLabel.slice(0, 26);
  const envShort = a.environmentLabel.slice(0, 26);

  return [
    {
      title: 'Scene 01 · Establishing',
      headline: a.titleCase,
      caption: `${subjShort} revealed across ${envShort.toLowerCase()}.`,
      metricBadge: a.subjectLabel.toUpperCase().slice(0, 18),
      voiceover: `${a.titleCase}. Opening wide frame set across ${envShort.toLowerCase()}.`,
      subtitle: `${a.titleCase} — Wide establishing view`,
      durationSec: 4,
      palette: palPool[0],
      visualStyle: baseStyle,
      cameraMotion: 'zoom-in',
      motionIntensity: 1.05,
      parallaxDepth: 1.2,
      animatedSubject: actor,
      actorSvg: sourceImage ? undefined : composeVideoCustomActorSvg(prompt, accPool[palPool[0]], 1),
      weatherFx: a.weather,
      timeOfDay: a.timeOfDay,
      transition: 'dissolve',
      transitionSec: 0.55,
      sceneArtworkSvg: sourceImage ? undefined : composeVideoBackgroundSvg(prompt, accPool[palPool[0]], 1),
    },
    {
      title: `Scene 02 · ${subjShort}`,
      headline: `${subjShort} In Motion`,
      caption: `Dynamic tracking shot highlighting ${a.titleCase.slice(0, 42)}.`,
      metricBadge: 'TRACKING SHOT',
      voiceover: `Moving closer as ${a.titleCase.toLowerCase()} comes alive in motion.`,
      subtitle: `Tracking ${a.titleCase.slice(0, 44)}`,
      durationSec: 4,
      palette: palPool[1],
      visualStyle: baseStyle,
      cameraMotion: 'pan-right',
      motionIntensity: 1.22,
      parallaxDepth: 1.35,
      animatedSubject: actor,
      actorSvg: sourceImage ? undefined : composeVideoCustomActorSvg(prompt, accPool[palPool[1]], 2),
      weatherFx: a.weather,
      timeOfDay: a.timeOfDay,
      transition: 'slide-left',
      transitionSec: 0.5,
      sceneArtworkSvg: sourceImage ? undefined : composeVideoBackgroundSvg(prompt, accPool[palPool[1]], 2),
    },
    {
      title: `Scene 03 · ${envShort}`,
      headline: `${envShort} Atmosphere`,
      caption: `Volumetric light rays sweeping over ${subjShort.toLowerCase()}.`,
      metricBadge: a.timeOfDay.toUpperCase(),
      voiceover: `Light, depth, and ${a.weather === 'none' ? 'atmosphere' : a.weather} frame the scene at full scale.`,
      subtitle: `${envShort} & volumetric lighting`,
      durationSec: 4,
      palette: palPool[2],
      visualStyle: baseStyle,
      cameraMotion: 'ken-burns',
      motionIntensity: 1.35,
      parallaxDepth: 1.45,
      animatedSubject: actor,
      actorSvg: sourceImage ? undefined : composeVideoCustomActorSvg(prompt, accPool[palPool[2]], 3),
      weatherFx: a.weather,
      timeOfDay: a.timeOfDay,
      transition: 'zoom-blur',
      transitionSec: 0.45,
      sceneArtworkSvg: sourceImage ? undefined : composeVideoBackgroundSvg(prompt, accPool[palPool[2]], 3),
    },
    {
      title: 'Scene 04 · Finale Horizon',
      headline: `${a.titleCase.split(' ').slice(0, 3).join(' ')} · Finale`,
      caption: `Sweeping pull-back reveal across ${envShort.toLowerCase()}.`,
      metricBadge: 'FINALE',
      voiceover: `Closing wide view of ${a.titleCase.toLowerCase()} across the glowing horizon.`,
      subtitle: `${a.titleCase} — Closing finale`,
      durationSec: 4,
      palette: palPool[3],
      visualStyle: baseStyle,
      cameraMotion: 'zoom-out',
      motionIntensity: 1.0,
      parallaxDepth: 1.15,
      animatedSubject: actor,
      actorSvg: sourceImage ? undefined : composeVideoCustomActorSvg(prompt, accPool[palPool[3]], 4),
      weatherFx: a.weather,
      timeOfDay: a.timeOfDay === 'sunrise' ? 'golden-hour' : a.timeOfDay,
      transition: 'fade-black',
      transitionSec: 0.65,
      sceneArtworkSvg: sourceImage ? undefined : composeVideoBackgroundSvg(prompt, accPool[palPool[3]], 4),
    },
  ];
}
