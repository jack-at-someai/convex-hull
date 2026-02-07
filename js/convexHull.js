// convexHull.js — 3D Convex Hull Visualizer
// Implements Brute Force (O(n^4)) and QuickHull 3D with step-by-step animation.
// Uses global THREE from CDN script tags (no ES modules, works on file://).

(function () {
  "use strict";

  // ============================================================
  //  STATE
  // ============================================================
  var scene, camera, renderer, controls;
  var pointsGroup, hullGroup;
  var allPoints = []; // THREE.Vector3[]

  // Animation / stepping state
  var steps = [];
  var currentStep = -1;
  var animTimer = null;
  var isPlaying = false;
  var activeColor = 0x3b82f6;

  var BOUNDS = 100;
  var EPS = 1e-10;

  // ============================================================
  //  THREE.JS SETUP
  // ============================================================
  function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1117);
    scene.fog = new THREE.FogExp2(0x0d1117, 0.0015);

    camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      2000
    );
    camera.position.set(180, 140, 200);
    camera.lookAt(0, 0, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    document.getElementById("canvas-container").appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;

    // Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    var dir = new THREE.DirectionalLight(0xffffff, 0.8);
    dir.position.set(120, 200, 100);
    scene.add(dir);
    var dir2 = new THREE.DirectionalLight(0x8888ff, 0.3);
    dir2.position.set(-100, -50, -80);
    scene.add(dir2);

    // Grid
    var grid = new THREE.GridHelper(300, 20, 0x222244, 0x191933);
    grid.position.y = -BOUNDS;
    scene.add(grid);

    // Axes
    var axes = new THREE.AxesHelper(BOUNDS + 15);
    scene.add(axes);

    // Groups
    pointsGroup = new THREE.Group();
    hullGroup = new THREE.Group();
    scene.add(pointsGroup);
    scene.add(hullGroup);

    window.addEventListener("resize", onResize);
    animate();
  }

  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ============================================================
  //  POINT MANAGEMENT
  // ============================================================
  var pointGeo = new THREE.SphereGeometry(1.8, 12, 12);
  var pointMat = new THREE.MeshPhongMaterial({
    color: 0x06b6d4,
    emissive: 0x0e7490,
    emissiveIntensity: 0.4,
  });

  function addPoint(x, y, z) {
    var v = new THREE.Vector3(x, y, z);
    allPoints.push(v);
    var mesh = new THREE.Mesh(pointGeo, pointMat);
    mesh.position.copy(v);
    pointsGroup.add(mesh);
  }

  function addRandomPoints(n) {
    for (var i = 0; i < n; i++) {
      addPoint(
        (Math.random() - 0.5) * 2 * BOUNDS,
        (Math.random() - 0.5) * 2 * BOUNDS,
        (Math.random() - 0.5) * 2 * BOUNDS
      );
    }
    ui("pointCount", allPoints.length);
  }

  function addOnSphere(n) {
    var r = BOUNDS * 0.85;
    for (var i = 0; i < n; i++) {
      var u = Math.random();
      var v = Math.random();
      var theta = 2 * Math.PI * u;
      var phi = Math.acos(2 * v - 1);
      addPoint(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.sin(phi) * Math.sin(theta),
        r * Math.cos(phi)
      );
    }
    ui("pointCount", allPoints.length);
  }

  function addGaussian(n) {
    var std = BOUNDS * 0.4;
    for (var i = 0; i < n; i++) {
      var u1 = Math.random(), u2 = Math.random();
      var mag = std * Math.sqrt(-2 * Math.log(u1));
      var x = mag * Math.cos(2 * Math.PI * u2);
      var y = mag * Math.sin(2 * Math.PI * u2);
      var u3 = Math.random(), u4 = Math.random();
      var z = std * Math.sqrt(-2 * Math.log(u3)) * Math.cos(2 * Math.PI * u4);
      addPoint(x, y, z);
    }
    ui("pointCount", allPoints.length);
  }

  function clearAll() {
    stopAnimation();
    allPoints = [];
    disposeGroup(pointsGroup);
    disposeGroup(hullGroup);
    ui("pointCount", 0);
    ui("status", "");
    ui("timerBf", "");
    ui("timerQuick", "");
    updateLegend("clear");
    hideStepControls();
  }

  // ============================================================
  //  HULL VISUALIZATION
  // ============================================================
  function displayHull(faces, color, opacity) {
    disposeGroup(hullGroup);
    if (!faces || faces.length === 0) return;

    opacity = opacity || 0.35;

    var positions = [];
    for (var fi = 0; fi < faces.length; fi++) {
      var a = allPoints[faces[fi][0]];
      var b = allPoints[faces[fi][1]];
      var c = allPoints[faces[fi][2]];
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();

    var mat = new THREE.MeshPhongMaterial({
      color: color,
      transparent: true,
      opacity: opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      flatShading: true,
    });
    hullGroup.add(new THREE.Mesh(geo, mat));

    var edgeGeo = new THREE.EdgesGeometry(geo);
    var edgeMat = new THREE.LineBasicMaterial({ color: color, linewidth: 1 });
    hullGroup.add(new THREE.LineSegments(edgeGeo, edgeMat));

    // Highlight hull vertices
    var hullVerts = {};
    for (var fi = 0; fi < faces.length; fi++) {
      for (var vi = 0; vi < 3; vi++) {
        hullVerts[faces[fi][vi]] = true;
      }
    }

    var hlGeo = new THREE.SphereGeometry(2.8, 12, 12);
    var hlMat = new THREE.MeshPhongMaterial({
      color: color,
      emissive: color,
      emissiveIntensity: 0.5,
    });
    for (var idx in hullVerts) {
      var m = new THREE.Mesh(hlGeo, hlMat);
      m.position.copy(allPoints[parseInt(idx)]);
      hullGroup.add(m);
    }
  }

  // ============================================================
  //  VECTOR MATH HELPERS
  // ============================================================
  function sub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  }
  function cross(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x,
    };
  }
  function dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }
  function vlen(a) {
    return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
  }
  function normalize(a) {
    var l = vlen(a);
    if (l < EPS) return { x: 0, y: 0, z: 0 };
    return { x: a.x / l, y: a.y / l, z: a.z / l };
  }

  // ============================================================
  //  BRUTE FORCE 3D  — O(n^4)
  //  For every triplet of points, check if all remaining points
  //  lie on the same side of the plane through the triplet.
  // ============================================================
  function bruteForce3D(pts) {
    var n = pts.length;
    var faces = [];
    var faceSteps = [];

    // Centroid for face orientation
    var cx = 0, cy = 0, cz = 0;
    for (var i = 0; i < n; i++) { cx += pts[i].x; cy += pts[i].y; cz += pts[i].z; }
    cx /= n; cy /= n; cz /= n;
    var centroid = { x: cx, y: cy, z: cz };

    for (var i = 0; i < n - 2; i++) {
      for (var j = i + 1; j < n - 1; j++) {
        for (var k = j + 1; k < n; k++) {
          var ab = sub(pts[j], pts[i]);
          var ac = sub(pts[k], pts[i]);
          var normal = cross(ab, ac);
          if (vlen(normal) < EPS) continue;

          var d = dot(normal, pts[i]);
          var allPos = true, allNeg = true;

          for (var l = 0; l < n; l++) {
            if (l === i || l === j || l === k) continue;
            var val = dot(normal, pts[l]) - d;
            if (val > EPS) allNeg = false;
            if (val < -EPS) allPos = false;
            if (!allPos && !allNeg) break;
          }

          if (allPos || allNeg) {
            var face = [i, j, k];
            var faceCenter = {
              x: (pts[i].x + pts[j].x + pts[k].x) / 3,
              y: (pts[i].y + pts[j].y + pts[k].y) / 3,
              z: (pts[i].z + pts[j].z + pts[k].z) / 3,
            };
            var outward = sub(faceCenter, centroid);
            if (dot(normal, outward) < 0) {
              face = [i, k, j];
            }
            faces.push(face);
            faceSteps.push({
              faces: faces.map(function (f) { return [f[0], f[1], f[2]]; }),
              label: "Found face " + faces.length + ": (" + face.join(", ") + ")",
            });
          }
        }
      }
    }

    return { faces: faces, steps: faceSteps };
  }

  // ============================================================
  //  QUICKHULL 3D
  //  Divide-and-conquer: build initial tetrahedron, then
  //  iteratively expand by finding the farthest outside point
  //  and replacing visible faces.
  // ============================================================
  function quickHull3D(pts) {
    var n = pts.length;
    var qhSteps = [];

    // ---- 1. Find initial tetrahedron ----
    var minX = 0, maxX = 0, minY = 0, maxY = 0, minZ = 0, maxZ = 0;
    for (var i = 1; i < n; i++) {
      if (pts[i].x < pts[minX].x) minX = i;
      if (pts[i].x > pts[maxX].x) maxX = i;
      if (pts[i].y < pts[minY].y) minY = i;
      if (pts[i].y > pts[maxY].y) maxY = i;
      if (pts[i].z < pts[minZ].z) minZ = i;
      if (pts[i].z > pts[maxZ].z) maxZ = i;
    }
    var extremeSet = {};
    [minX, maxX, minY, maxY, minZ, maxZ].forEach(function (v) { extremeSet[v] = true; });
    var extremes = Object.keys(extremeSet).map(Number);

    // Most distant pair among extremes
    var bestDist = -1, a = 0, b = 1;
    for (var i = 0; i < extremes.length; i++) {
      for (var j = i + 1; j < extremes.length; j++) {
        var d = pts[extremes[i]].distanceToSquared(pts[extremes[j]]);
        if (d > bestDist) {
          bestDist = d;
          a = extremes[i];
          b = extremes[j];
        }
      }
    }

    // Point farthest from line AB
    var abDir = sub(pts[b], pts[a]);
    var bestLineDist = -1, c = -1;
    for (var i = 0; i < n; i++) {
      if (i === a || i === b) continue;
      var ai = sub(pts[i], pts[a]);
      var cr = cross(abDir, ai);
      var d = vlen(cr);
      if (d > bestLineDist) { bestLineDist = d; c = i; }
    }

    // Point farthest from plane ABC
    var abcNorm = normalize(cross(sub(pts[b], pts[a]), sub(pts[c], pts[a])));
    var abcD = dot(abcNorm, pts[a]);
    var bestPlaneDist = -1, d_idx = -1;
    for (var i = 0; i < n; i++) {
      if (i === a || i === b || i === c) continue;
      var dist = Math.abs(dot(abcNorm, pts[i]) - abcD);
      if (dist > bestPlaneDist) { bestPlaneDist = dist; d_idx = i; }
    }

    if (d_idx === -1) return { faces: [], steps: [], iterations: 0 };

    // ---- 2. Build initial tetrahedron with outward normals ----
    var tetraFaces = [
      [a, b, c],
      [a, b, d_idx],
      [a, c, d_idx],
      [b, c, d_idx],
    ];

    var tetraVerts = [a, b, c, d_idx];
    for (var fi = 0; fi < 4; fi++) {
      var v0 = tetraFaces[fi][0], v1 = tetraFaces[fi][1], v2 = tetraFaces[fi][2];
      var opposite = -1;
      for (var ti = 0; ti < 4; ti++) {
        var tv = tetraVerts[ti];
        if (tv !== v0 && tv !== v1 && tv !== v2) { opposite = tv; break; }
      }
      var normal = cross(sub(pts[v1], pts[v0]), sub(pts[v2], pts[v0]));
      var toOpp = sub(pts[opposite], pts[v0]);
      if (dot(normal, toOpp) > 0) {
        tetraFaces[fi] = [v0, v2, v1];
      }
    }

    // Convert to Face objects
    var faces = tetraFaces.map(function (f) { return makeFace(f[0], f[1], f[2], pts); });

    qhSteps.push({
      faces: faces.map(function (f) { return [f.vertices[0], f.vertices[1], f.vertices[2]]; }),
      label: "Initial tetrahedron (4 faces)",
    });

    // ---- 3. Assign points to faces ----
    var tetraSet = {};
    tetraVerts.forEach(function (v) { tetraSet[v] = true; });
    for (var i = 0; i < n; i++) {
      if (tetraSet[i]) continue;
      assignPoint(i, faces, pts);
    }

    // ---- 4. Iteratively expand hull ----
    var safety = 0;
    var maxIter = n * 10;

    while (safety++ < maxIter) {
      var fi = -1;
      for (var i = 0; i < faces.length; i++) {
        if (faces[i].outside.length > 0) { fi = i; break; }
      }
      if (fi === -1) break;

      var face = faces[fi];

      var farthestDist = -1, farthestIdx = -1;
      for (var oi = 0; oi < face.outside.length; oi++) {
        var pi = face.outside[oi];
        var dist = faceDist(face, pts[pi]);
        if (dist > farthestDist) { farthestDist = dist; farthestIdx = pi; }
      }

      var visible = [];
      for (var i = 0; i < faces.length; i++) {
        if (faceDist(faces[i], pts[farthestIdx]) > EPS) {
          visible.push(i);
        }
      }

      // Horizon edges
      var edgeCount = {};
      var edgeDir = {};
      for (var vi = 0; vi < visible.length; vi++) {
        var v = faces[visible[vi]].vertices;
        var edges = [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]];
        for (var ei = 0; ei < 3; ei++) {
          var ea = edges[ei][0], eb = edges[ei][1];
          var key = Math.min(ea, eb) + "," + Math.max(ea, eb);
          edgeCount[key] = (edgeCount[key] || 0) + 1;
          if (!edgeDir[key]) edgeDir[key] = [ea, eb];
        }
      }

      var horizon = [];
      for (var key in edgeCount) {
        if (edgeCount[key] === 1) horizon.push(edgeDir[key]);
      }

      // Collect orphaned points
      var orphans = [];
      var visSet = {};
      visible.forEach(function (v) { visSet[v] = true; });
      for (var vi = 0; vi < visible.length; vi++) {
        var outsidePts = faces[visible[vi]].outside;
        for (var oi = 0; oi < outsidePts.length; oi++) {
          if (outsidePts[oi] !== farthestIdx) orphans.push(outsidePts[oi]);
        }
      }

      // Remove visible faces
      var newFaces = [];
      for (var i = 0; i < faces.length; i++) {
        if (!visSet[i]) newFaces.push(faces[i]);
      }

      // Create new faces from horizon edges
      var addedFaces = [];
      for (var hi = 0; hi < horizon.length; hi++) {
        var nf = makeFace(horizon[hi][1], horizon[hi][0], farthestIdx, pts);
        addedFaces.push(nf);
        newFaces.push(nf);
      }

      // Reassign orphans to ALL faces in the updated hull
      // (not just addedFaces — orphans can be outside retained faces too)
      for (var oi = 0; oi < orphans.length; oi++) {
        assignPoint(orphans[oi], newFaces, pts);
      }

      faces = newFaces;

      qhSteps.push({
        faces: faces.map(function (f) { return [f.vertices[0], f.vertices[1], f.vertices[2]]; }),
        label: "Added point " + farthestIdx + " (" + faces.length + " faces)",
        highlight: farthestIdx,
      });
    }

    var result = faces.map(function (f) { return [f.vertices[0], f.vertices[1], f.vertices[2]]; });
    qhSteps.push({
      faces: result,
      label: "Complete! " + result.length + " faces",
    });

    return { faces: result, steps: qhSteps, iterations: safety - 1 };
  }

  function makeFace(i, j, k, pts) {
    var normal = normalize(cross(sub(pts[j], pts[i]), sub(pts[k], pts[i])));
    var d = dot(normal, pts[i]);
    return { vertices: [i, j, k], normal: normal, d: d, outside: [] };
  }

  function faceDist(face, point) {
    return dot(face.normal, point) - face.d;
  }

  function assignPoint(idx, faces, pts) {
    var best = -Infinity, bestFi = -1;
    for (var i = 0; i < faces.length; i++) {
      var d = faceDist(faces[i], pts[idx]);
      if (d > best) { best = d; bestFi = i; }
    }
    if (best > EPS && bestFi >= 0) {
      faces[bestFi].outside.push(idx);
    }
  }

  // ============================================================
  //  ANIMATION / STEP-THROUGH
  // ============================================================
  function showStep(idx) {
    if (idx < 0 || idx >= steps.length) return;
    currentStep = idx;
    var step = steps[idx];
    displayHull(step.faces, activeColor, 0.35);

    if (step.highlight !== undefined) {
      var hlGeo = new THREE.SphereGeometry(4, 16, 16);
      var hlMat = new THREE.MeshPhongMaterial({
        color: 0xfbbf24,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.7,
      });
      var sph = new THREE.Mesh(hlGeo, hlMat);
      sph.position.copy(allPoints[step.highlight]);
      hullGroup.add(sph);
    }

    ui("stepLabel", "Step " + (idx + 1) + " / " + steps.length);
  }

  function getDelay() {
    var speed = parseInt(document.getElementById("speedSlider").value) || 8;
    return 1000 / speed;
  }

  function startAnimation(color) {
    activeColor = color;
    currentStep = -1;
    isPlaying = true;
    document.getElementById("playBtn").textContent = "Pause";
    showStepControls();
    advanceAnimation();
  }

  function advanceAnimation() {
    if (!isPlaying) return;
    if (currentStep + 1 >= steps.length) {
      isPlaying = false;
      document.getElementById("playBtn").textContent = "Play";
      return;
    }
    currentStep++;
    showStep(currentStep);
    animTimer = setTimeout(advanceAnimation, getDelay());
  }

  function stopAnimation() {
    isPlaying = false;
    if (animTimer) { clearTimeout(animTimer); animTimer = null; }
    document.getElementById("playBtn").textContent = "Play";
  }

  function stepPrev() {
    stopAnimation();
    if (currentStep > 0) showStep(currentStep - 1);
  }

  function stepNext() {
    stopAnimation();
    if (currentStep + 1 < steps.length) showStep(currentStep + 1);
  }

  function stepPlayPause() {
    if (isPlaying) {
      stopAnimation();
    } else {
      isPlaying = true;
      document.getElementById("playBtn").textContent = "Pause";
      if (currentStep + 1 >= steps.length) currentStep = -1;
      advanceAnimation();
    }
  }

  function showStepControls() {
    document.getElementById("step-controls").classList.add("visible");
  }

  function hideStepControls() {
    document.getElementById("step-controls").classList.remove("visible");
    stopAnimation();
  }

  // ============================================================
  //  UI HANDLERS
  // ============================================================
  function ui(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function updateLegend(algo, data) {
    // algo: "bf" | "qh" | "clear"
    var bfDetail = document.getElementById("legend-bf-detail");
    var qhDetail = document.getElementById("legend-qh-detail");
    var legendN = document.getElementById("legend-n");

    if (algo === "clear") {
      bfDetail.textContent = "--";
      bfDetail.className = "legend-detail";
      qhDetail.textContent = "--";
      qhDetail.className = "legend-detail";
      legendN.textContent = "";
      return;
    }

    var n = allPoints.length;
    legendN.textContent = "n = " + n + " points";

    if (algo === "bf") {
      var triplets = n * (n - 1) * (n - 2) / 6;
      bfDetail.innerHTML =
        data.time + "ms &middot; " + data.faces + " faces" +
        "<br>" + triplets.toLocaleString() + " triplets checked";
      bfDetail.className = "legend-detail active-bf";
    }

    if (algo === "qh") {
      qhDetail.innerHTML =
        data.time + "ms &middot; " + data.faces + " faces" +
        "<br>" + data.iterations + " expansion steps";
      qhDetail.className = "legend-detail active-qh";
    }
  }

  function runBruteForce() {
    if (allPoints.length < 4) {
      ui("status", "Need at least 4 non-coplanar points.");
      return;
    }
    if (allPoints.length > 100) {
      ui("status", "Warning: Brute force is O(n^4), may be slow for >100 pts.");
    }

    ui("status", "Running Brute Force...");
    stopAnimation();

    setTimeout(function () {
      var t0 = performance.now();
      var result = bruteForce3D(allPoints);
      var elapsed = performance.now() - t0;

      ui("timerBf", "Brute Force: " + elapsed.toFixed(1) + "ms | " + result.faces.length + " faces");
      updateLegend("bf", {
        time: elapsed.toFixed(1),
        faces: result.faces.length,
      });

      var shouldAnimate = document.getElementById("animateCheck").checked;
      if (shouldAnimate && result.steps.length > 0) {
        steps = result.steps;
        activeColor = 0xef4444;
        ui("status", "Brute Force — stepping through faces");
        startAnimation(0xef4444);
      } else {
        displayHull(result.faces, 0xef4444);
        hideStepControls();
        ui("status", "Brute Force complete — " + result.faces.length + " faces");
      }
    }, 30);
  }

  function runQuickHull() {
    if (allPoints.length < 4) {
      ui("status", "Need at least 4 non-coplanar points.");
      return;
    }

    ui("status", "Running QuickHull...");
    stopAnimation();

    setTimeout(function () {
      var t0 = performance.now();
      var result = quickHull3D(allPoints);
      var elapsed = performance.now() - t0;

      if (result.faces.length === 0) {
        ui("status", "Points may be coplanar — no 3D hull found.");
        ui("timerQuick", "");
        return;
      }

      ui("timerQuick", "QuickHull: " + elapsed.toFixed(1) + "ms | " + result.faces.length + " faces");
      updateLegend("qh", {
        time: elapsed.toFixed(1),
        faces: result.faces.length,
        iterations: result.iterations,
      });

      var shouldAnimate = document.getElementById("animateCheck").checked;
      if (shouldAnimate && result.steps.length > 0) {
        steps = result.steps;
        activeColor = 0x3b82f6;
        ui("status", "QuickHull — stepping through expansion");
        startAnimation(0x3b82f6);
      } else {
        displayHull(result.faces, 0x3b82f6);
        hideStepControls();
        ui("status", "QuickHull complete — " + result.faces.length + " faces");
      }
    }, 30);
  }

  // ============================================================
  //  UTILITIES
  // ============================================================
  function disposeGroup(group) {
    while (group.children.length > 0) {
      var child = group.children[0];
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach(function (m) { m.dispose(); });
        } else {
          child.material.dispose();
        }
      }
      group.remove(child);
    }
  }

  // ============================================================
  //  EXPORT & INIT
  // ============================================================
  window.app = {
    addRandom: addRandomPoints,
    addOnSphere: addOnSphere,
    addGaussian: addGaussian,
    runBruteForce: runBruteForce,
    runQuickHull: runQuickHull,
    clearAll: clearAll,
    stepPrev: stepPrev,
    stepNext: stepNext,
    stepPlayPause: stepPlayPause,
  };

  init();
})();
