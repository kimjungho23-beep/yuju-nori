// 기존 그림의 질감을 그대로 쓰면서 얼굴과 몸의 위치를 따로 움직여요.
window.FriendMotion = (() => {
  const faces = {
    shark: [[.231,.392,.098,.115],[.612,.483,.104,.113],[.403,.588,.127,.093]],
    dolphin: [[.187,.40,.071,.092],[.518,.431,.099,.102],[.331,.553,.112,.102]],
    deer: [[.448,.506,.074,.074],[.727,.449,.060,.075],[.615,.566,.066,.056]],
    rabbit: [[.397,.516,.094,.084],[0,0,0,0],[.557,.580,.061,.067]],
    crab: [[.393,.455,.091,.093],[.630,.414,.086,.093],[.537,.563,.076,.076]],
    octo: [[.325,.335,.094,.111],[.629,.418,.106,.104],[.453,.476,.075,.081]],
    penguin: [[.327,.385,.104,.106],[.628,.452,.104,.104],[.456,.528,.063,.069]],
    turtle: [[.254,.362,.076,.083],[.554,.434,.083,.085],[.372,.508,.080,.058]]
  };
  const size = 224;
  const paddedFaces = Object.fromEntries(Object.entries(faces).map(([id, parts]) => [
    id, parts.map(([x,y,w,h]) => [.03+x*.94,.03+y*.94,w*.94,h*.94])
  ]));
  const actors = new Map();
  const textures = new Map();
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const sourceBox = [0,0,0,0];
  let engine, unavailable = false, frame = 0, previous = -Infinity;

  const fragment = `
    precision mediump float;
    varying vec2 uv;
    uniform sampler2D sprite;
    uniform vec4 eyeLeft, eyeRight, mouth;
    uniform vec3 pose;
    uniform vec2 expression;

    vec2 squashFeature(vec2 p, vec4 box, float amount) {
      if (box.z <= 0.0 || amount <= 0.001) return p;
      vec2 q = (p - box.xy) / box.zw;
      float influence = (1.0-smoothstep(.74, 1.26, abs(q.x))) * amount;
      float y = abs(q.y);
      if (y >= 1.52) return p;
      float split = mix(.98, .115, influence);
      float original = y < split ? y * .98 / split
        : .98 + (y - split) * .54 / (1.52 - split);
      p.y += box.w * (sign(q.y) * original - q.y);
      return p;
    }

    void main() {
      vec2 p = uv;
      float head = 1.0-smoothstep(.18, .95, p.y);
      float torso = sin(p.y * 3.14159);
      p.x -= pose.x * head * head;
      p.x = .5 + (p.x-.5) * (1.0 - pose.y * torso);
      p.y += (pose.z + pose.y*.65) * torso;
      p = squashFeature(p, eyeLeft, expression.x);
      p = squashFeature(p, eyeRight, expression.x);
      p = squashFeature(p, mouth, expression.y);
      gl_FragColor = texture2D(sprite, p);
    }`;

  function makeEngine() {
    const surface = document.createElement('canvas');
    surface.width = surface.height = size;
    const gl = surface.getContext('webgl', { alpha:true, premultipliedAlpha:false, antialias:false });
    if (!gl) throw new Error('WebGL unavailable');
    function shader(type, code) {
      const value = gl.createShader(type);
      gl.shaderSource(value, code);
      gl.compileShader(value);
      if (!gl.getShaderParameter(value, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(value));
      return value;
    }
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, `
      attribute vec2 position;
      varying vec2 uv;
      void main() { gl_Position=vec4(position,0.,1.); uv=vec2(position.x+1.,1.-position.y)*.5; }
    `));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer = gl.createBuffer(), position = gl.getAttribLocation(program, 'position');
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniforms = {};
    for (const name of ['eyeLeft','eyeRight','mouth','pose','expression']) uniforms[name] = gl.getUniformLocation(program, name);
    surface.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      unavailable = true;
      for (const actor of actors.values()) unmount(actor);
      textures.clear();
    });
    return { surface, gl, uniforms };
  }

  function texture(img) {
    const { gl } = engine, src = img.currentSrc || img.src;
    if (textures.has(src)) return textures.get(src);
    const atlas = document.createElement('canvas');
    atlas.width = atlas.height = size;
    const scale = size / Math.max(img.naturalWidth, img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    atlas.getContext('2d').drawImage(img, (size-w)/2, (size-h)/2, w, h);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    if (textures.size >= 32) {
      const oldest = textures.keys().next().value;
      gl.deleteTexture(textures.get(oldest));
      textures.delete(oldest);
    }
    textures.set(src, tex);
    return tex;
  }

  function unmount(actor) {
    actor.img.classList.remove('motion-source');
    actor.canvas.remove();
    actors.delete(actor.img);
  }

  function draw(actor, now) {
    const { img, canvas, ctx, id } = actor;
    if (!img.complete || !img.naturalWidth) return;
    const src = img.currentSrc;
    const parts = /(?:\/|^)(?:zz|cr)_/.test(src) ? null : (src.startsWith('data:image/svg') ? paddedFaces : faces)[id];
    const seconds = (now - actor.created) / 1000;
    const breath = Math.sin(seconds*2.38 + actor.phase);
    const look = Math.sin(seconds*1.45 + actor.phase);
    const blinkTime = (seconds + actor.phase) % actor.blinkPeriod;
    const blink = blinkTime < .19 ? Math.sin(Math.PI*blinkTime/.19) : 0;
    const age = (now - actor.actionAt) / 1000;
    const pulse = age < 1.1 ? Math.sin(Math.PI*age/1.1) : 0;
    let lean = look*.02, expand = breath*.027, lift = breath*.011, mouth = 0;
    if (actor.mode === 'ride' && img.closest('.train.go')) {
      lean += Math.sin(seconds*8)*.01; lift += Math.sin(seconds*9)*.008;
    }
    if (actor.action === 'chew') {
      const chew = (.5+.5*Math.sin(age*24)) * pulse;
      mouth = chew*.88; expand += chew*.035; lift -= chew*.026;
    } else if (actor.action === 'sing') {
      mouth = (.5+.5*Math.sin(age*16)) * pulse*.57; lean += pulse*.035; lift += pulse*.035;
    } else {
      lean += pulse*.045; expand += pulse*.04; lift += pulse*.045;
      mouth = pulse*.25;
    }
    const { gl, surface, uniforms } = engine;
    gl.bindTexture(gl.TEXTURE_2D, texture(img));
    gl.uniform4fv(uniforms.eyeLeft, parts?.[0] || sourceBox);
    gl.uniform4fv(uniforms.eyeRight, parts?.[1] || sourceBox);
    gl.uniform4fv(uniforms.mouth, parts?.[2] || sourceBox);
    gl.uniform3f(uniforms.pose, lean, expand, lift);
    gl.uniform2f(uniforms.expression, blink, mouth);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ctx.clearRect(0,0,size,size);
    ctx.drawImage(surface,0,0);
    const classes = [...img.classList].filter(name => name !== 'motion-source').join(' ');
    if (actor.classes !== classes) {
      actor.classes = classes;
      canvas.className = classes + ' friend-motion';
    }
    if (!img.classList.contains('motion-source')) {
      canvas.hidden = false;
      img.classList.add('motion-source');
    }
  }

  function tick(now) {
    frame = 0;
    const screen = document.querySelector('.screen.on');
    let active = false;
    for (const actor of actors.values()) {
      if (!actor.img.isConnected) { unmount(actor); continue; }
      if (still.matches) { unmount(actor); continue; }
      if (actor.screen !== screen) continue;
      active = true;
      if (now - previous < 32) continue;
      try { draw(actor, now); } catch { unmount(actor); }
    }
    if (now - previous >= 32) previous = now;
    if (active && actors.size) wake();
  }

  function wake() {
    if (!frame && actors.size && !unavailable) frame = requestAnimationFrame(tick);
  }

  function mount(img, character, mode = 'idle') {
    if (!img || actors.has(img) || still.matches || unavailable) return;
    if (!engine) {
      try { engine = makeEngine(); } catch { unavailable = true; return; }
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.hidden = true;
    canvas.setAttribute('aria-hidden','true');
    canvas.style.cssText = img.style.cssText;
    canvas.className = img.className + ' friend-motion';
    img.after(canvas);
    actors.set(img, { img, canvas, ctx:canvas.getContext('2d'), screen:img.closest('.screen'),
      id:character?.id, mode, created:performance.now(), phase:Math.random()*2.5,
      blinkPeriod:3.4+Math.random()*2, action:'', actionAt:-Infinity });
    wake();
  }

  function act(img, action) {
    const actor = actors.get(img);
    if (actor) { actor.action = action; actor.actionAt = performance.now(); }
  }

  function visual(img) {
    const actor = actors.get(img);
    return actor && !actor.canvas.hidden ? actor.canvas : img;
  }

  return { mount, act, visual, wake };
})();
