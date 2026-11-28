'use strict';

const packManifestUrls = {
  pixel_legacy: new URL('demos/javlight-2d-v1/manifest.json?v=javlight-pixel-3', document.baseURI),
  topdown_hd: new URL('demos/cecille-hd-v080/manifest.json?v=hd-brazos-1', document.baseURI),
  topdown_pixel: new URL('demos/lory-pixel-v1/manifest.json?v=lory-pixel-suave-2', document.baseURI),
  topdown_token: new URL('demos/troll-tdt-v1/manifest.json?v=grid-size-1', document.baseURI),
  topdown_token_generation: new URL('profiles/tdt-full.json', document.baseURI),
};
const packManifestRequests = new Map();

function loadProfileManifest(profile) {
  if (!packManifestRequests.has(profile)) packManifestRequests.set(profile, fetch(packManifestUrls[profile]).then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }).catch(error => {
    packManifestRequests.delete(profile);
    throw error;
  }));
  return packManifestRequests.get(profile);
}

function mountSpriteDemos() {
  const examples = {
    pixel_legacy: { id: 'javlight', name: 'Javlight' },
    topdown_pixel: { id: 'lory', name: 'Lory Kzoa' },
    topdown_hd: { id: 'cecille', name: 'Cecille Von Trotesch' },
    topdown_token: { id: 'troll', name: 'Troll' },
  };
  const canvas = document.querySelector('#demo-stage');
  const ctx = canvas.getContext('2d');
  const idleCanvas = document.querySelector('#demo-idle');
  const idleContext = idleCanvas?.getContext('2d');
  // A cached GitHub Pages document can still have the previous static preview.
  const cachedStill = document.querySelector('#demo-still');
  const status = document.querySelector('#demo-status');
  const play = document.querySelector('#demo-play');
  const replay = document.querySelector('#demo-replay');
  const buttons = [...document.querySelectorAll('[data-demo]')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const cache = new Map();
  for (const selector of ['#demo-title','#profile-note','#demo-manifest']) {
    const obsolete = document.querySelector(selector);
    if (obsolete) obsolete.hidden = true;
  }

  let selection;
  let pack;
  let scenes;
  let sceneDuration;
  let elapsed = 0;
  let lastTick;
  let animationId;
  let paused;

  function makeScenes(clips) {
    const moving = [
      { clip: 'idle', seconds: .45, from: .24, to: .24, fadeIn: true },
      { clip: 'run', seconds: 1.35, from: .24, to: .46 },
      { clip: clips.stop_e ? 'stop_e' : 'run', seconds: .42, from: .46, to: .5, slowdown: true },
      { clip: 'idle', seconds: .85 },
    ];
    const rest = clips.idle_scratch ? [{ clip: 'idle_scratch' }] : [];
    return [
      [
        ...moving, { clip: 'fall' }, { clip: 'down', seconds: 1.1 },
        { clip: 'rise' }, { clip: 'idle', seconds: .9, fadeOut: true },
      ],
      [
        ...moving, ...rest, { clip: 'idle', seconds: 1.3, fadeOut: true },
      ],
      [
        ...moving, { clip: 'hurt' }, { clip: 'idle', seconds: 1.25, fadeOut: true },
      ],
    ].flat().map(step => ({
      ...step,
      seconds: step.seconds ?? clips[step.clip].frames.length / clips[step.clip].fps,
    }));
  }

  function makeHDScenes(clips) {
    return [
      { clip: 'idle', seconds: .55, from: .24, to: .24, fadeIn: true },
      { clip: 'run_e', seconds: 1.2, from: .24, to: .5, slowdown: true },
      { clip: 'idle', seconds: .65 },
      { clip: 'hurt_guard' }, { clip: 'fall' }, { clip: 'down', seconds: 1.2 }, { clip: 'rise' },
      { clip: 'posture_dodge', seconds: 1.9 }, { clip: 'posture_dodge_back' },
      { clip: 'posture_dodge', seconds: 1.25 },
      { clip: 'posture_hide_ne', seconds: 1.2 },
      { clip: 'posture_sneak_ne', seconds: 1.1, from: .5, to: .64, lift: .07 },
      { clip: 'posture_sneak_n', seconds: .8, from: .64, to: .64, lift: .07, elevation: .07 },
      { clip: 'posture_hide_n', seconds: 1.2, from: .64, to: .64, elevation: .14, fadeOut: true },
      { clip: 'posture_rage', seconds: 1.8, fadeIn: true },
      { clip: 'dnd_weapon_heavy' }, { clip: 'dnd_cast_cone' }, { clip: 'dnd_summon_arcane' },
      { clip: 'condition_poisoned', seconds: 1.8 },
      { clip: 'condition_prone_trip' }, { clip: 'condition_prone', seconds: 1.2 },
      { clip: 'rise' }, { clip: 'idle', seconds: .9, fadeOut: true },
    ].map(step => ({
      ...step,
      seconds: step.seconds ?? clips[step.clip].frames.length / clips[step.clip].fps,
    }));
  }

  function makeTrollScenes(clips) {
    return [
      { clip: 'idle', seconds: .55, from: .22, to: .22, fadeIn: true },
      { clip: 'run', seconds: 1.1, from: .22, to: .43 },
      { clip: 'run_ne', seconds: .65, from: .43, to: .5, lift: .09, slowdown: true },
      { clip: 'stop_e', seconds: .55, elevation: .09 },
      { clip: 'idle_look', elevation: .09 },
      { clip: 'dnd_weapon_heavy', elevation: .09 },
      { clip: 'dnd_cast_cone', elevation: .09 },
      { clip: 'dnd_summon_fire', elevation: .09 },
      { clip: 'hurt', elevation: .09 },
      { clip: 'fall', elevation: .09 },
      { clip: 'down', seconds: 1.25, elevation: .09 },
      { clip: 'rise', elevation: .09 },
      { clip: 'idle', seconds: .85, elevation: .09, fadeOut: true },
    ].map(step => ({
      ...step,
      seconds: step.seconds ?? clips[step.clip].frames.length / clips[step.clip].fps,
    }));
  }

  function makeLoryScenes(clips) {
    return [
      { clip: 'idle', seconds: .7, from: .24, to: .24, fadeIn: true },
      { clip: 'run', seconds: 1.2, from: .24, to: .45 },
      { clip: 'stop_e', seconds: .6, from: .45, to: .5, slowdown: true },
      { clip: 'posture_dodge', seconds: 2 },
      { clip: 'posture_dodge_back' },
      { clip: 'posture_dodge', seconds: .9 },
      { clip: 'posture_hide_ne', seconds: .9 },
      { clip: 'posture_sneak_ne', seconds: 1.15, from: .5, to: .64, lift: .06 },
      { clip: 'posture_sneak_n', seconds: .85, from: .64, to: .64, lift: .04, elevation: .06 },
      { clip: 'posture_hide_n', seconds: 1, from: .64, to: .64, elevation: .10, fadeOut: true },
      { clip: 'posture_rage', seconds: 1.35, fadeIn: true },
      { clip: 'dnd_weapon_heavy' },
      { clip: 'dnd_cast_cone' },
      { clip: 'dnd_cast_c' },
      { clip: 'dnd_summon_nature' },
      { clip: 'hurt_guard' },
      { clip: 'idle_exhausted', seconds: .8 },
      { clip: 'idle_exhausted_sigh' },
      { clip: 'condition_prone_trip' },
      { clip: 'condition_prone', seconds: 1.25 },
      { clip: 'rise' },
      { clip: 'idle', seconds: .9, fadeOut: true },
    ].map(step => ({
      ...step,
      seconds: step.seconds ?? clips[step.clip].frames.length / clips[step.clip].fps,
    }));
  }

  function makeJavlightScenes(clips) {
    return [
      { clip: 'idle', seconds: .7, from: .23, to: .23, fadeIn: true },
      { clip: 'run', seconds: 1.25, from: .23, to: .46 },
      { clip: 'stop_e', seconds: .6, from: .46, to: .5, slowdown: true },
      { clip: 'run_ne', seconds: .9, from: .5, to: .6, lift: .04 },
      { clip: 'run_n', seconds: .85, from: .6, to: .6, elevation: .04, lift: .05 },
      { clip: 'idle_n_look', from: .6, to: .6, elevation: .09, fadeOut: true },
      { clip: 'posture_dodge', seconds: 1.7, fadeIn: true },
      { clip: 'posture_dodge_back' },
      { clip: 'posture_dodge', seconds: .8 },
      { clip: 'posture_hide_e', seconds: .7 },
      { clip: 'posture_sneak_e', seconds: 1.05, from: .5, to: .64 },
      { clip: 'posture_sneak_ne', seconds: 1, from: .64, to: .71, lift: .08, fadeOut: true },
      { clip: 'posture_rage', seconds: 1.25, fadeIn: true },
      { clip: 'dnd_weapon_finesse' },
      { clip: 'dnd_cast_cone' },
      { clip: 'dnd_cast_b' },
      { clip: 'dnd_summon_arcane' },
      { clip: 'hurt_guard' },
      { clip: 'fall' },
      { clip: 'condition_down_b', seconds: 1.25 },
      { clip: 'rise' },
      { clip: 'idle', seconds: .9, fadeOut: true },
    ].map(step => ({
      ...step,
      seconds: step.seconds ?? clips[step.clip].frames.length / clips[step.clip].fps,
    }));
  }

  function combatFrameAt(index, count, timing) {
    const ratios = timing.kind === 'attack' ? [.24, .78] : [.25, .5, .78];
    const portions = timing.kind === 'attack' ? [.55, .45] : [.18, .66, .16];
    let spent = 0;
    for (const [i, ratio] of ratios.entries()) {
      const frame = Math.round((count - 1) * ratio);
      const hold = i === ratios.length - 1 ? timing.addedFrames - spent : Math.round(timing.addedFrames * portions[i]);
      if (index < frame + spent) return index - spent;
      if (index < frame + spent + hold) return frame;
      spent += hold;
    }
    return Math.min(count - 1, index - spent);
  }

  const spellPositions = {
    pixel_legacy: { cone:[.81,.51], cast:[.80,.42], hands:[[.21,.43],[.92,.18]], ground:[.53,.88] },
    topdown_pixel: { cone:[.81,.57], cast:[.78,.41], hands:[[.24,.33],[.85,.31]], ground:[.52,.84] },
    topdown_hd: { cone:[.87,.34], cast:[.87,.33], hands:[[.30,.41],[.77,.41]], ground:[.53,.86] },
    topdown_token: { cone:[.85,.24], cast:[.85,.24], hands:[[.85,.13]], ground:[.50,.52] },
  };
  const spellColors = {
    fire:'#ffb760', frost:'#95e5ff', nature:'#a8f38d', radiant:'#ffec9d',
    shadow:'#d4a5ff', storm:'#a6bcff', arcane:'#b9a4ff',
  };
  let effectsCanvas;

  function drawSpell(context, left, top, width, height, effect, layer, alpha) {
    const { name, phase, seconds } = effect;
    const summon = name.startsWith('dnd_summon_');
    if (layer === 'ground' && !summon) return;
    const energy = Math.max(0, Math.min(1, (phase - .13) / .22, (1 - phase) / .21));
    if (!energy) return;
    const coords = spellPositions[selection.profile];
    const overhead = selection.profile === 'topdown_token';
    const color = summon ? spellColors[name.slice(11)] ?? spellColors.arcane
      : name === 'dnd_cast_cone' ? '#8aeaff' : spellColors.arcane;
    effectsCanvas ??= document.createElement('canvas');
    const dim = pack.frame.width;
    if (effectsCanvas.width !== dim || effectsCanvas.height !== dim) effectsCanvas.width = effectsCanvas.height = dim;
    const pen = effectsCanvas.getContext('2d');
    pen.clearRect(0, 0, dim, dim);
    pen.save();
    pen.scale(dim, dim);
    pen.globalAlpha = energy;

    const runeCount = { dnd_cast_b:6, dnd_cast_c:8, dnd_cast_d:10 }[name] ?? 8;
    const spin = seconds * Math.PI * .7;
    function ring(x, y, rx, ry, small = false) {
      const scale = (.67 + energy * .33) * (1 + .025 * Math.sin(seconds * 8));
      rx *= scale;
      ry *= scale;
      const ellipse = (portion, stroke, line) => {
        pen.beginPath();
        pen.ellipse(x, y, rx * portion, ry * portion, 0, 0, Math.PI * 2);
        pen.strokeStyle = stroke;
        pen.lineWidth = line;
        pen.stroke();
      };
      ellipse(1, '#252747', .034);
      ellipse(1, color, .021);
      ellipse(.76, '#f4f8ff', .011);
      if (small) return;
      pen.strokeStyle = color;
      pen.lineWidth = .014;
      for (let i = 0; i < runeCount; i++) {
        const angle = spin + i * (Math.PI * 2 / runeCount);
        pen.beginPath();
        pen.moveTo(x + rx * .57 * Math.cos(angle), y + ry * .57 * Math.sin(angle));
        pen.lineTo(x + rx * .89 * Math.cos(angle + .09), y + ry * .89 * Math.sin(angle + .09));
        pen.stroke();
      }
    }

    if (layer === 'ground') {
      const [x,y] = coords.ground;
      ring(x, y, .42, overhead ? .42 : .102);
    } else if (summon) {
      for (const [x, y] of coords.hands) {
        ring(x, y, .051, .064, true);
        const dx = coords.ground[0] - x;
        const dy = coords.ground[1] - y;
        pen.fillStyle = color;
        for (let i = 0; i < 4; i++) {
          const t = (i / 5 + seconds * .85) % .66;
          pen.fillRect(x + t * dx, y + t * dy, .013, .013);
        }
      }
    } else {
      const cone = name === 'dnd_cast_cone';
      const [centerX, y] = cone ? coords.cone : coords.cast;
      const x = centerX - (1 - energy) * .048;
      const handX = centerX - .084;
      pen.fillStyle = '#f4f8ff';
      for (let i = 0; i < 4; i++) {
        const t = (i / 4 + seconds * 2) % 1;
        pen.fillRect(handX + t * (x - handX), y - .02 * Math.sin(t * Math.PI), .014, .014);
      }
      pen.fillRect(handX - .012, y - .01, .022, .022);
      ring(x, y, cone ? .098 : .096, cone && !overhead ? .175 : .101);
    }
    pen.restore();
    context.globalAlpha = alpha;
    context.drawImage(effectsCanvas, left, top, width, height);
  }

  function drawPose(surface, context, pose, position, alpha, fitWidth, clip, elevation = 0, effect) {
    const { frame, pixelArt } = pack;
    const image = clip?.image ?? pack.image;
    const columns = clip?.columns ?? pack.columns;
    if (!image) return;
    const bounds = surface.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(bounds.width * dpr);
    const height = Math.round(bounds.height * dpr);
    if (surface.width !== width) surface.width = width;
    if (surface.height !== height) surface.height = height;
    context.clearRect(0, 0, width, height);
    const verticalFit = pixelArt && !pack.sheetClips ? .76 : fitWidth === .44 ? .70 : .79;
    const size = Math.min(height * verticalFit / frame.height, width * fitWidth / frame.width);
    const align = pixelArt ? Math.round : value => value;
    const drawWidth = align(frame.width * size);
    const drawHeight = align(frame.height * size);
    const left = align(width * position - drawWidth / 2);
    const top = align(height * (.83 - elevation) - frame.baseline * size);
    context.imageSmoothingEnabled = !pixelArt;
    context.globalAlpha = alpha;
    if (effect) drawSpell(context, left, top, drawWidth, drawHeight, effect, 'ground', alpha);
    context.drawImage(image,
      pose % columns * frame.width, Math.floor(pose / columns) * frame.height, frame.width, frame.height,
      left, top, drawWidth, drawHeight);
    if (effect) drawSpell(context, left, top, drawWidth, drawHeight, effect, 'hands', alpha);
    context.globalAlpha = 1;
  }

  function render() {
    if (!pack) return;
    const { clips } = pack;
    let time = elapsed % sceneDuration;
    const step = scenes.find(candidate => {
      if (time < candidate.seconds) return true;
      time -= candidate.seconds;
      return false;
    }) ?? scenes[0];
    const progress = time / step.seconds;
    const clip = clips[step.clip].failed ? clips.idle : clips[step.clip];
    if (pack.sheetClips) {
      const next = scenes[(scenes.indexOf(step) + 1) % scenes.length];
      requestClip(clips[next.clip]);
      if (!clip.failed && !clip.image) {
        requestClip(clip);
        return false;
      }
    }
    const index = Math.floor(time * clip.fps);
    const frameIndex = step.combat && !clip.failed
      ? combatFrameAt(index, clip.frames.length, step.combat)
      : step.clip === 'stop_e' ? Math.floor(progress * clip.frames.length) : index;
    const pose = clip.frames[frameIndex % clip.frames.length];
    const distance = step.slowdown ? 1 - (1 - progress) ** 2 : progress;
    const position = step.from === undefined ? .5 : step.from + (step.to - step.from) * distance;
    const showStatic = paused && elapsed === 0;
    const alpha = showStatic ? 1 : step.fadeIn ? Math.min(1, time / .18) :
      step.fadeOut ? Math.min(1, (step.seconds - time) / .24) : 1;
    const elevation = (step.elevation ?? 0) + (step.lift ?? 0) * distance;
    const effect = step.combat && step.combat.kind !== 'attack' && !clips[step.clip].failed
      ? { name:step.clip, phase:progress, seconds:time } : undefined;
    drawPose(canvas, ctx, pose, showStatic ? .5 : position, alpha, .44, clip, elevation, effect);

    if (idleContext && pack.sheetClips) {
      const { gestures } = pack;
      let gestureTime = elapsed % gestures.reduce((sum, gesture) => sum + gesture.wait + gesture.duration, 0);
      const gesture = gestures.find(candidate => {
        if (gestureTime < candidate.wait + candidate.duration) return true;
        gestureTime -= candidate.wait + candidate.duration;
        return false;
      });
      if (gesture) requestClip(gesture.clip);
      const showGesture = gesture?.clip.image && gestureTime >= gesture.wait;
      const restingClip = showGesture ? gesture.clip : clips.idle;
      const restingTime = showGesture ? gestureTime - gesture.wait : elapsed;
      const restingPose = restingClip.frames[Math.floor(restingTime * restingClip.fps) % restingClip.frames.length];
      drawPose(idleCanvas, idleContext, restingPose, .5, 1, .92, restingClip);
    } else if (idleContext) {
      const gesture = clips.idle_scratch;
      const wait = 6;
      const idleTime = gesture ? elapsed % (wait + gesture.frames.length / gesture.fps) : elapsed;
      const restingClip = gesture && idleTime >= wait ? gesture : clips.idle;
      const restingTime = restingClip === gesture ? idleTime - wait : idleTime;
      const restingPose = restingClip.frames[Math.floor(restingTime * restingClip.fps) % restingClip.frames.length];
      drawPose(idleCanvas, idleContext, restingPose, .5, 1, .92);
    }
  }

  function animate(timestamp) {
    if (paused || !pack) return;
    const nextElapsed = elapsed + (lastTick === undefined ? 0 : Math.min((timestamp - lastTick) / 1000, .1));
    lastTick = timestamp;
    const previousElapsed = elapsed;
    elapsed = nextElapsed;
    if (render() === false) elapsed = previousElapsed;
    animationId = requestAnimationFrame(animate);
  }

  function setPaused(value) {
    cancelAnimationFrame(animationId);
    paused = value;
    lastTick = undefined;
    play.textContent = paused ? 'Reproducir' : 'Pausar';
    if (paused) render();
    else animationId = requestAnimationFrame(animate);
  }

  function requestClip(clip) {
    return clip.promise ??= new Promise((resolve, reject) => {
      const sheet = new Image();
      sheet.onload = () => {
        if (sheet.naturalWidth !== clip.width || sheet.naturalHeight !== clip.height) {
          reject(new Error(`Las dimensiones de ${clip.url} no coinciden con el manifiesto.`));
          return;
        }
        clip.image = sheet;
        resolve();
      };
      sheet.onerror = () => reject(new Error(`No se pudo cargar ${clip.url}.`));
      sheet.src = clip.url;
    }).catch(error => {
      clip.failed = true;
      return error;
    });
  }

  async function loadAnimationPack(profile) {
    const manifest = await loadProfileManifest(profile);
    const manifestUrl = packManifestUrls[profile];
    const { frame } = manifest;
    const clips = Object.fromEntries(Object.entries(manifest.animations).map(([name, animation]) => {
      const { frames, columns = frames } = animation;
      const url = new URL(animation.sheet, manifestUrl);
      url.search = manifestUrl.search;
      return [name, {
        ...animation,
        columns,
        frames: Array.from({ length: frames }, (_, index) => index),
        url: url.href,
        width: frame.width * columns,
        height: frame.height * Math.ceil(frames / columns),
      }];
    }));
    if (profile === 'topdown_token') {
      // The troll's open free-hand pose supplies the body for these web-only previews.
      clips.dnd_cast_cone = clips.dnd_summon_fire = clips.hurt;
    }
    const failure = await requestClip(clips.idle);
    if (failure) throw failure;
    const [minDelay, maxDelay] = manifest.idleGestures.delaySeconds;
    const gestures = manifest.idleGestures.variants.map((name, index, variants) => {
      const clip = clips[name];
      return {
        clip,
        wait: minDelay + (maxDelay - minDelay) * index / Math.max(1, variants.length - 1),
        duration: clip.frames.length / clip.fps,
      };
    });
    return { frame, clips, gestures, sheetClips: true, pixelArt: manifest.textureSampling !== 'linear' };
  }

  async function loadPack(url) {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const manifest = await response.json();
    const image = await new Promise((resolve, reject) => {
      const atlas = new Image();
      atlas.onload = () => resolve(atlas);
      atlas.onerror = () => reject(new Error('La hoja de sprites no está disponible.'));
      atlas.src = new URL(manifest.atlas, url);
    });
    if (image.naturalWidth !== manifest.frame.width * manifest.columns ||
        image.naturalHeight !== manifest.frame.height * manifest.rows) {
      throw new Error('Las dimensiones de la hoja no coinciden con el manifiesto.');
    }
    return { ...manifest, image };
  }

  async function select(profile) {
    cancelAnimationFrame(animationId);
    const { id, name } = examples[profile];
    const curated = packManifestUrls[profile];
    const manifestUrl = curated ?? new URL(`demos/${id}.json`, document.baseURI);
    const still = new URL(curated ? 'native-idle.webp' : `${id}-reposo.webp`, manifestUrl);
    if (profile === 'topdown_token') still.search = manifestUrl.search;
    const stillUrl = still.href;
    const current = { profile, stillUrl };
    selection = current;
    pack = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (idleContext) {
      idleContext.clearRect(0, 0, idleCanvas.width, idleCanvas.height);
      idleCanvas.setAttribute('aria-label', `Animación de ${name} en reposo`);
      idleCanvas.style.backgroundImage = `url("${stillUrl}")`;
    }
    if (cachedStill) {
      cachedStill.alt = `Sprite de ${name} en reposo`;
      cachedStill.src = stillUrl;
      cachedStill.classList.toggle('pixel', profile === 'pixel_legacy' || profile === 'topdown_pixel');
    }
    status.hidden = false;
    status.textContent = 'Cargando animación…';
    canvas.setAttribute('aria-label', `Animación de ${name} sobre una cuadrícula`);
    play.disabled = replay.disabled = true;
    buttons.forEach(button => button.setAttribute('aria-pressed', button.dataset.demo === profile));

    if (!cache.has(profile)) cache.set(profile, curated ? loadAnimationPack(profile) : loadPack(manifestUrl));
    try {
      const loaded = await cache.get(profile);
      if (selection !== current) return;
      pack = loaded;
      const makeProfileScenes = {
        topdown_hd: makeHDScenes,
        topdown_token: makeTrollScenes,
        topdown_pixel: makeLoryScenes,
        pixel_legacy: makeJavlightScenes,
      }[profile] ?? makeScenes;
      scenes = makeProfileScenes(pack.clips).map(step => {
        const combat = combatTimingFor(step.clip, pack.clips[step.clip].fps);
        return combat ? { ...step, combat, seconds:step.seconds + combat.addedSeconds } : step;
      });
      sceneDuration = scenes.reduce((sum, step) => sum + step.seconds, 0);
      elapsed = 0;
      status.hidden = true;
      if (idleCanvas) idleCanvas.style.backgroundImage = 'none';
      play.disabled = replay.disabled = false;
      setPaused(reducedMotion.matches);
    } catch (error) {
      cache.delete(profile);
      if (selection === current) status.textContent = 'No se pudo cargar la animación. Vuelve a seleccionar el perfil.';
    }
  }

  const resize = new ResizeObserver(render);
  resize.observe(canvas);
  if (idleCanvas) resize.observe(idleCanvas);
  buttons.forEach(button => button.addEventListener('click', () => select(button.dataset.demo)));
  play.addEventListener('click', () => setPaused(!paused));
  replay.addEventListener('click', () => {
    elapsed = 0;
    setPaused(false);
  });
  select('topdown_hd');
  return { get selection() { return selection; } };
}

