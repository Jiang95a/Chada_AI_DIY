import * as T from 'three'

// A single vertex-colour mesh for the shore, pines, cottages and lighthouse.
// Orthographic projection keeps the landmarks aligned with keyboard-accessible HTML links.
export function mountIsland(canvas: HTMLCanvasElement, onFrame: (points: number[][]) => void) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  const scene = new T.Scene(),
    world = new T.Group()
  scene.add(world)
  const camera = new T.OrthographicCamera(-6, 6, 5, -5, 0.1, 80)
  camera.position.set(0, 10, 21)
  camera.lookAt(0, 1.35, 0)
  camera.updateMatrixWorld()
  const light = new T.DirectionalLight(0xfff4da, 2.25)
  light.position.set(-6, 10, 4)
  const sky = new T.HemisphereLight(0xf2fbff, 0xa1c4c6, 1.85)
  const lantern = new T.PointLight(0xffb64d, 0, 4, 1.7)
  lantern.position.set(1.02, 4.38, 0.22)
  world.add(lantern)
  scene.add(light, sky)
  let seed = 832
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = (colors: string[]) => colors[Math.floor(rand() * colors.length)]!
  const panes: number[] = []
  const pos: number[] = [],
    rgb: number[] = []
  function shape(g: T.BufferGeometry, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z)
    g.applyMatrix4(m)
    const c = new T.Color(color),
      v = g.getAttribute('position')
    for (let i = 0; i < (g.index?.count ?? v.count); i++) {
      const j = g.index?.getX(i) ?? i
      pos.push(v.getX(j), v.getY(j), v.getZ(j))
      if (color === glass || color === '#ffc561') panes.push(rgb.length / 3)
      rgb.push(c.r, c.g, c.b)
    }
    g.dispose()
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, rz = 0, ry = 0) {
    shape(new T.BoxGeometry(w, h, d), color, x, y, z, 0, ry, rz)
  }
  function cone(x: number, y: number, z: number, t: number, b: number, h: number, color: string, n = 12) {
    shape(new T.CylinderGeometry(t, b, h, n), color, x, y, z)
  }
  function stone(x: number, y: number, z: number, s: number, c: string, sy = 1, sz = 1) {
    shape(new T.DodecahedronGeometry(s).scale(1, sy, sz), c, x, y, z, 0, rand() * 6)
  }
  const bark = '#744131',
    white = '#fff5d8',
    red = '#ea5033',
    iron = '#18364a',
    glass = '#27738a'
  const radius = (a: number) => 1 + 0.056 * Math.sin(5 * a) + 0.028 * Math.cos(9 * a)
  function shelf(w: number, d: number, y: number, h: number, x: number, z: number, c: string) {
    const g = new T.CylinderGeometry(1, 1.1, h, 42),
      v = g.getAttribute('position')
    for (let i = 0; i < v.count; i++) {
      const k = radius(Math.atan2(v.getZ(i), v.getX(i)))
      v.setXYZ(i, v.getX(i) * w * k, v.getY(i), v.getZ(i) * d * k)
    }
    shape(g, c, x, y - h / 2, z)
  }
  shelf(4.78, 3.66, -0.27, 0.04, 0, 0, '#66b9b6')
  shelf(4.48, 3.44, -0.235, 0.05, 0, 0, '#92d8c6')
  shelf(4.13, 3.1, -0.19, 0.045, 0, 0, '#e3f9e6')
  shelf(3.92, 2.95, 0.13, 0.33, 0, 0, '#f5d49a')
  shelf(3.55, 2.63, 0.39, 0.27, 0, 0, '#9cb85d')
  shelf(3.5, 2.6, 0.43, 0.06, 0, 0, '#afce6e')
  shelf(2.04, 1.63, 0.86, 0.44, 0.89, -0.65, '#7e9569')
  shelf(2, 1.6, 0.96, 0.11, 0.89, -0.65, '#a2c765')
  for (let i = 0; i < 76; i++) {
    const a = i * 0.47,
      x = Math.cos(a),
      z = Math.sin(a),
      r = 3.46 + rand() * 0.59
    if (z > 0.6 && Math.abs(x) < 0.54) continue
    stone(
      x * r,
      rand() * 0.22 - 0.02,
      z * r * 0.74,
      0.13 + rand() * 0.35,
      pick(['#557483', '#79959b', '#a0b1a6', '#38596b']),
      0.7
    )
  }
  function pine(x: number, y: number, z: number, h: number) {
    cone(x, y + h * 0.26, z, 0.035, 0.06, h * 0.55, bark, 7)
    const cs = rand() > 0.55 ? ['#125c55', '#17766a', '#3b9973'] : ['#164658', '#17635d', '#258371']
    for (let i = 0; i < 3; i++) cone(x, y + h * (0.44 + i * 0.205), z, 0, h * (0.25 - i * 0.041), h * 0.52, cs[i]!, 8)
  }
  for (let i = 0; i < 18; i++) {
    const a = 3.04 + i * 0.18,
      x = 3.05 * Math.cos(a),
      z = 2.08 * Math.sin(a)
    pine(x, x > -0.82 && z < 0.8 ? 0.89 : 0.42, z, 1.1 + rand() * 1.25)
  }
  for (const [x, y, z, h] of [
    [-2.95, 0.4, 0.5, 1.7],
    [-2.48, 0.4, 1.2, 1.22],
    [2.8, 0.38, 0.7, 1.25],
    [2.02, 0.4, 1.5, 0.93],
    [-0.56, 0.96, -0.59, 1.64],
  ] as const)
    pine(x, y, z, h)
  for (let i = 0; i < 68; i++) {
    const a = i * 2.399,
      r = 2.78 + rand() * 0.55,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r * 0.73
    if (z > 1 && Math.abs(x) < 0.9) continue
    stone(x, 0.48, z, 0.12 + rand() * 0.32, pick(['#739f42', '#4a9460', '#307658', '#cfda61']), 0.8)
  }
  // lighthouse, keeper's balcony, lantern room and weather vane
  const x = 1.02,
    z = -0.42
  cone(x, 1.04, z, 0.67, 0.77, 0.18, '#60767b')
  for (let i = 0; i < 5; i++)
    cone(x, 1.4 + i * 0.54, z, 0.58 - i * 0.057, 0.637 - i * 0.057, 0.54, i % 2 ? red : white, 20)
  for (const y of [1.7, 2.65, 3.43]) box(x, y, z + 0.63 - (y - 1.14) * 0.104, 0.14, 0.25, 0.055, iron)
  cone(x, 3.86, z, 0.61, 0.44, 0.15, iron, 20)
  cone(x, 3.98, z, 0.6, 0.6, 0.12, '#ffe8ba', 20)
  for (let i = 0; i < 12; i++)
    cone(
      x + 0.555 * Math.cos((i * Math.PI) / 6),
      4.14,
      z + 0.555 * Math.sin((i * Math.PI) / 6),
      0.018,
      0.018,
      0.25,
      iron,
      5
    )
  shape(new T.TorusGeometry(0.56, 0.025, 5, 24), iron, x, 4.27, z, Math.PI / 2)
  cone(x, 4.38, z, 0.34, 0.34, 0.67, '#ffc561', 10)
  for (let i = 0; i < 8; i++)
    cone(x + 0.352 * Math.cos(i * 0.785), 4.38, z + 0.352 * Math.sin(i * 0.785), 0.02, 0.023, 0.7, iron, 5)
  cone(x, 4.75, z, 0.49, 0.49, 0.09, iron, 20)
  cone(x, 4.98, z, 0.06, 0.52, 0.4, red, 16)
  cone(x, 5.39, z, 0.018, 0.026, 0.5, iron, 6)
  box(x + 0.2, 5.55, z, 0.4, 0.18, 0.04, red, 0.09)
  // cabin and eaves
  function hut(x: number, y: number, z: number, s: number) {
    const b = (u: number, v: number, w: number, l: number, h: number, d: number, c: string, r = 0) =>
      box(x + u * s, y + v * s, z + w * s, l * s, h * s, d * s, c, r)
    b(0, 0.47, 0, 1.54, 0.94, 1.15, white)
    for (const side of [-1, 1]) {
      b(side * 0.43, 1.25, 0, 1.2, 0.13, 1.48, side === 1 ? '#c44526' : '#fc7140', -side * 0.695)
      b(side * 0.52, 0.48, 0.58, 0.31, 0.39, 0.04, glass)
      b(side * 0.52, 0.48, 0.61, 0.028, 0.41, 0.04, white)
      b(side * 0.52, 0.48, 0.61, 0.31, 0.035, 0.04, white)
    }
    b(0, 1, 0, 0.94, 0.94, 1.14, white, Math.PI / 4)
    b(0, 0.35, 0.59, 0.38, 0.7, 0.05, bark)
    b(0, 1.2, 0.58, 0.22, 0.22, 0.04, glass)
    b(0.57, 1.33, -0.2, 0.21, 0.82, 0.25, bark)
    b(0.57, 1.75, -0.2, 0.26, 0.12, 0.3, iron)
  }
  hut(-1.61, 0.46, 0.3, 1.03)
  hut(2.07, 0.98, -0.14, 0.62)
  for (let i = 0; i < 18; i++) {
    const v = i / 17
    stone(
      -1.6 + 1.78 * v,
      0.445,
      0.98 + 1.2 * v + 0.25 * Math.sin(v * Math.PI),
      0.14 + rand() * 0.055,
      '#f5d9ad',
      0.16,
      0.69
    )
  }
  for (let i = 0; i < 17; i++) {
    box(0.23, 0.39, 2.12 + i * 0.168, 0.94 + rand() * 0.04, 0.13, 0.15, i % 3 ? '#ba7545' : '#d29159')
    if (i % 5 === 1) for (const j of [-0.24, 0.7]) cone(j, 0.15, 2.12 + i * 0.168, 0.075, 0.085, 0.91, bark, 7)
  }
  for (let i = 0; i < 75; i++) {
    const u = rand() * 4.6 - 2.3,
      v = rand() * 1.25 + 1.02
    if (Math.abs(u) < 0.6 || Math.hypot(u, v) > 2.53 || (u < 0 && v < 1.73)) continue
    stone(u, 0.55, v, 0.058 + rand() * 0.04, pick(['#fff1a9', '#fff7dc', '#f78542']))
  }
  // sailing dinghy
  cone(-3.39, 0.09, 3.06, 0.4, 0.27, 0.28, red, 8)
  box(-3.39, 0.2, 3.06, 1.19, 0.15, 0.49, white)
  cone(-3.39, 0.85, 3.06, 0.018, 0.022, 1.46, bark)
  const sail = new T.BufferGeometry()
  sail.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0.4, 0, 0.61, 0.4, 0, 0, 1.53, 0, -0.08, 0.4, 0, -0.08, 1.29, 0, -0.58, 0.4, 0], 3)
  )
  shape(sail, white, -3.39, 0, 3.06)
  for (let i = 0; i < 88; i++) {
    const a = i * 0.71,
      r = 4.45 + rand() * 1.52
    box(Math.cos(a) * r, -0.215, Math.sin(a) * r * 0.85, 0.12 + rand() * 0.53, 0.018, 0.052, '#fcffef')
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geometry.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide })
  const model = new T.Mesh(geometry, mat)
  world.add(model)
  const anchors = [
    new T.Vector3(-1.62, 2.35, 0.38),
    new T.Vector3(1.1, 5.8, -0.42),
    new T.Vector3(0.23, 0.39, 4.9),
    new T.Vector3(x, 4.38, z),
  ]
  const target = new T.Vector3(0, 1.35, 0)
  const offset = camera.position.clone().sub(target)
  // Keep the geometry batched. Only update the window vertices on a lighting change.
  let dark = false
  function setLighting(night: boolean) {
    if (dark === night) return
    dark = night
    light.color.set(night ? 0x91bfff : 0xfff4da)
    light.intensity = night ? 1.45 : 2.25
    sky.color.set(night ? 0x7996ed : 0xf2fbff)
    sky.groundColor.set(night ? 0x58569a : 0xa1c4c6)
    sky.intensity = night ? 1.2 : 1.85
    lantern.intensity = night ? 2.5 : 0
    const colors = geometry.getAttribute('color')
    for (const i of panes) {
      if (night) colors.setXYZ(i, 14, 3.8, 0.44)
      else colors.setXYZ(i, rgb[i * 3]!, rgb[i * 3 + 1]!, rgb[i * 3 + 2]!)
    }
    colors.needsUpdate = true
  }
  function draw(angle: number, focus = -1, blend = 0, night = false) {
    setLighting(night)
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const dpr = Math.min(window.devicePixelRatio || 1, 1.8, 1650 / w)
    const dw = Math.round(w * dpr),
      dh = Math.round(h * dpr)
    if (canvas.width !== dw || canvas.height !== dh) renderer.setSize(dw, dh, false)
    const half = Math.max(4.97, (4.35 * w) / h)
    Object.assign(camera, { left: -half, right: half, top: (half * h) / w, bottom: (-half * h) / w })
    world.rotation.y = angle
    world.updateMatrixWorld()
    const landmark = anchors[focus]
    camera.position.copy(target)
    if (landmark) camera.position.lerp(landmark.clone().applyMatrix4(world.matrixWorld), blend * 0.8)
    camera.position.add(offset)
    camera.zoom = 1 + blend * 0.56
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    onFrame(
      anchors.map((pt) => {
        const p = pt.clone().applyMatrix4(world.matrixWorld).project(camera)
        return [50 + p.x * 50, 50 - p.y * 50]
      })
    )
  }
  return {
    draw,
    dispose() {
      geometry.dispose()
      mat.dispose()
      renderer.dispose()
    },
  }
}
