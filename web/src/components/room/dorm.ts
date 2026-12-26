import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { createWhale } from '@/world/whale'
import { fabrics, type Decor } from './memory'

type Point = [number, number, number]
export type Pins = Record<'desk' | 'journal' | 'island' | 'lamp', { left: string; top: string }>

export function mountDorm(canvas: HTMLCanvasElement, locate: (points: Pins) => void) {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-5, 5, 4, -4, 0.1, 80)
  camera.position.set(6, 8, 13)
  camera.lookAt(0, 1.88, 0)
  const materials = new Map<string, T.MeshStandardMaterial>()
  const cube = new T.BoxGeometry(),
    sphere = new T.SphereGeometry(1, 24, 16)
  const wood = '#bb7246',
    walnut = '#794737',
    oak = '#e2a36a',
    cream = '#ffebc9',
    navy = '#263950',
    gold = '#eeae4d'
  function paint(color: string) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color }))
    return materials.get(color)!
  }
  const textile = new T.MeshStandardMaterial()
  const glow = new T.MeshStandardMaterial({ color: cream, emissive: '#ffb54e' })
  const moon = new T.MeshBasicMaterial({ color: '#fff1ba' })
  type Finish = string | T.Material
  function shape(geo: T.BufferGeometry, finish: Finish, pos: Point, size: Point = [1, 1, 1]) {
    const mesh = new T.Mesh(geo, typeof finish === 'string' ? paint(finish) : finish)
    mesh.position.set(...pos)
    mesh.scale.set(...size)
    mesh.receiveShadow = true
    mesh.castShadow = true
    scene.add(mesh)
    return mesh
  }
  function box(color: Finish, pos: Point, size: Point, radius = 0) {
    return radius ? shape(new RoundedBoxGeometry(...size, 2, radius), color, pos) : shape(cube, color, pos, size)
  }
  function drum(color: Finish, pos: Point, radius: number, height: number, bottom = radius) {
    return shape(new T.CylinderGeometry(radius, bottom, height, 36), color, pos)
  }
  function plant(x: number, y: number, z: number, s: number) {
    drum(cream, [x, y + 0.2 * s, z], 0.26 * s, 0.4 * s, 0.19 * s)
    drum(walnut, [x, y + 0.405 * s, z], 0.23 * s, 0.02)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      const leaf = shape(
        sphere,
        i % 2 ? '#478568' : '#82ae68',
        [x + 0.18 * s * Math.cos(a), y + s * (0.62 + i * 0.025), z + 0.18 * s * Math.sin(a)],
        [0.115 * s, 0.36 * s, 0.09 * s]
      )
      leaf.rotation.set(0, -a, -0.95 + i * 0.1, 'YXZ')
    }
  }
  // A cutaway room: staggered maple planks, skirting, oak rails and a moonlit window.
  box(walnut, [0, -0.24, 0], [8.2, 0.4, 6.2], 0.11)
  for (let i = 0; i < 12; i++) {
    const seam = 2 + (i % 3) * 2
    const z = -2.75 + i * 0.5
    box([oak, '#dda16f', '#d5945f'][i % 3]!, [-4 + seam / 2, -0.05, z], [seam - 0.014, 0.1, 0.49])
    box(i % 2 ? oak : '#d19062', [seam / 2, -0.05, z], [8 - seam - 0.014, 0.1, 0.49])
  }
  box('#f1c99d', [0, 2.1, -3], [8.18, 4.2, 0.18])
  box('#e4b689', [-4, 2.1, 0], [0.18, 4.2, 6])
  for (const y of [0.14, 4.2]) {
    box(wood, [0, y, -2.97], [8.2, 0.21, 0.25], 0.035)
    box(wood, [-3.97, y, 0], [0.25, 0.21, 6.15], 0.035)
  }
  for (const [x, z] of [
    [-3.94, 2.96],
    [-3.94, -2.94],
    [4, -2.94],
  ] as const)
    box(wood, [x, 2.1, z], [0.22, 4.22, 0.22], 0.035)
  box(navy, [-3.87, 2.52, 0.3], [0.1, 2.36, 3.35])
  shape(sphere, moon, [-3.8, 3.02, 1.14], [0.04, 0.32, 0.32])
  for (let i = 0; i < 25; i++)
    shape(sphere, moon, [-3.8, 1.58 + ((i * 29) % 17) * 0.115, -1 + ((i * 13) % 31) * 0.093], [0.02, 0.021, 0.021])
  for (const y of [1.29, 2.52, 3.75]) box(oak, [-3.75, y, 0.3], [y === 1.29 ? 0.48 : 0.19, 0.1, 3.52])
  for (const z of [-1.4, 0.3, 2]) box(oak, [-3.75, 2.52, z], [0.19, 2.56, 0.11])
  plant(-3.66, 1.35, -0.79, 0.7)
  // Bedding and the island mascot as a soft toy.
  box(wood, [2.48, 0.42, -0.34], [2.47, 0.77, 4.61], 0.1)
  box(walnut, [2.48, 1.04, -2.65], [2.55, 2.06, 0.18], 0.1)
  box(cream, [2.48, 0.98, -0.34], [2.4, 0.43, 4.5], 0.2)
  box(cream, [2.48, 1.34, -1.96], [1.86, 0.38, 0.86], 0.18).rotation.x = 0.16
  box(textile, [2.48, 1.16, 0.51], [2.5, 0.43, 3.03], 0.2)
  box('#fff0d2', [2.48, 1.35, -0.82], [2.47, 0.19, 0.43], 0.09)
  for (const z of [1.45, 1.62]) box(cream, [2.48, 1.38, z], [2.26, 0.012, 0.055])
  const whale = createWhale().group
  whale.scale.setScalar(0.69)
  whale.position.set(2.6, 1.84, -0.2)
  whale.rotation.y = -0.34
  scene.add(whale)
  // Framed sunset and a string of fairy lights above the headboard.
  box(walnut, [2.44, 3, -2.85], [1.47, 1.42, 0.11])
  box(cream, [2.44, 3, -2.78], [1.33, 1.28, 0.05])
  box('#64899c', [2.44, 3, -2.74], [1.12, 1.07, 0.05])
  shape(sphere, moon, [2.62, 3.19, -2.7], [0.21, 0.21, 0.03])
  for (const x of [2.24, 2.65]) shape(sphere, x < 2.5 ? '#40756d' : navy, [x, 2.69, -2.67], [0.36, 0.21, 0.035])
  for (let i = 0; i < 10; i++) {
    const h = 0.17 + Math.sin(i * 0.84) * 0.11
    drum(walnut, [0.1 + i * 0.4, 4.07 - h / 2, -2.72], 0.012, h)
    shape(sphere, glow, [0.1 + i * 0.4, 4.07 - h, -2.72], [0.074, 0.095, 0.074])
  }
  // Reading desk, drawers, laptop, journal and stool.
  box(oak, [-1.46, 1.41, -1.83], [4.34, 0.19, 1.78], 0.07)
  box(wood, [-3, 0.68, -1.83], [1.08, 1.32, 1.54], 0.05)
  for (const y of [0.29, 0.7, 1.11]) {
    box(oak, [-3, y, -1.04], [0.97, 0.36, 0.08], 0.025)
    shape(sphere, gold, [-3, y, -0.97], [0.08, 0.06, 0.06])
  }
  for (const z of [-2.49, -1.21]) box(walnut, [0.47, 0.68, z], [0.15, 1.35, 0.15])
  box(navy, [-1.83, 1.56, -1.88], [1.44, 0.09, 0.86], 0.04)
  box(navy, [-1.83, 2.04, -2.32], [1.44, 0.98, 0.09], 0.045)
  box('#5c9bb1', [-1.83, 2.04, -2.26], [1.31, 0.84, 0.025])
  shape(sphere, moon, [-1.83, 2.04, -2.22], [0.17, 0.17, 0.025])
  for (let i = 0; i < 4; i++) box('#859096', [-1.83, 1.61, -2.17 + i * 0.11], [1.18, 0.02, 0.074])
  box(textile, [-0.37, 1.55, -1.59], [0.83, 0.09, 0.91], 0.035)
  for (const x of [-0.56, -0.18]) box(cream, [x, 1.61, -1.59], [0.36, 0.04, 0.84], 0.018)
  box(navy, [-0.11, 1.65, -1.57], [0.035, 0.035, 0.65]).rotation.y = 0.2
  drum(navy, [-3.06, 1.56, -2.02], 0.31, 0.11)
  drum(gold, [-3.06, 2.03, -2.02], 0.045, 1)
  drum(glow, [-3.06, 2.56, -2.02], 0.23, 0.48, 0.46)
  const light = new T.PointLight('#ffb345', 7, 4, 1.5)
  light.position.set(-2.95, 2.27, -1.76)
  scene.add(light)
  for (const x of [-2.08, -1.46]) for (const z of [-0.58, 0.04]) drum(walnut, [x, 0.41, z], 0.06, 0.82)
  box(textile, [-1.77, 0.84, -0.27], [1, 0.2, 1], 0.09)
  box(wood, [-1.77, 1.19, 0.17], [1, 0.81, 0.12], 0.06)
  box(wood, [-1.56, 3.07, -2.6], [3.86, 0.12, 0.58], 0.04)
  for (let i = 0; i < 9; i++) {
    const h = 0.49 + (i % 3) * 0.09
    box([navy, cream, '#ab5240', '#589485'][i % 4]!, [-3.19 + i * 0.18, 3.13 + h / 2, -2.58], [0.17, h, 0.38])
    box(gold, [-3.19 + i * 0.18, 3.26, -2.38], [0.135, 0.036, 0.02])
  }
  plant(-0.28, 3.13, -2.55, 0.8)
  // Braided rug and miniature growth island. A new blossom for each of the first twelve tickets.
  drum(textile, [-0.32, 0.036, 1.23], 1.54, 0.06)
  for (const r of [1.29, 1.39])
    shape(new T.TorusGeometry(r, 0.02, 6, 64), cream, [-0.32, 0.07, 1.23]).rotation.x = Math.PI / 2
  plant(-3.16, 0, 0.48, 1.73)
  drum(walnut, [-2.42, 0.48, 1.98], 0.38, 0.93, 0.55)
  drum(oak, [-2.42, 0.96, 1.98], 0.96, 0.12)
  drum('#467783', [-2.42, 1.07, 1.98], 0.78, 0.12, 0.71)
  shape(sphere, '#84ad6e', [-2.42, 1.14, 1.98], [0.66, 0.22, 0.58])
  const buds = Array.from({ length: 12 }, (_, i) =>
    shape(
      sphere,
      i % 2 ? gold : textile,
      [-2.42 + Math.cos(i * 2.4) * 0.44, 1.32, 1.98 + Math.sin(i * 2.4) * 0.4],
      [0.085, 0.095, 0.085]
    )
  )
  const tree = shape(sphere, '#438669', [-2.42, 1.62, 1.98], [0.24, 0.34, 0.24])
  const trunk = drum(walnut, [-2.42, 1.46, 1.98], 0.065, 0.39)
  const sun = new T.DirectionalLight('#ffe5bd', 2)
  sun.position.set(3, 8, 4)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 })
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.025
  scene.add(sun, new T.HemisphereLight('#fff1e6', '#e0bbdf', 1.7))
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  function pin(...p: Point) {
    const v = new T.Vector3(...p).project(camera)
    return { left: `${50 + v.x * 50}%`, top: `${50 - v.y * 50}%` }
  }
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const half = Math.max(4.13, (5.23 * h) / w)
    camera.top = half
    camera.bottom = -half
    camera.left = (-half * w) / h
    camera.right = -camera.left
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    renderer.render(scene, camera)
    locate({
      desk: pin(-1.79, 2.45, -2.15),
      journal: pin(0.19, 1.72, -1.26),
      island: pin(-2.42, 2.1, 1.98),
      lamp: pin(-3.22, 2.95, -1.65),
    })
  }
  const observer = new ResizeObserver(draw)
  observer.observe(canvas)
  return {
    update(decor: Decor, count: number) {
      textile.color.set(fabrics[decor.fabric].color)
      light.visible = decor.lamp
      glow.emissiveIntensity = decor.lamp ? 1.2 : 0
      sun.intensity = decor.lamp ? 2 : 0.65
      whale.visible = decor.whale
      buds.forEach((b, i) => (b.visible = i < count))
      tree.visible = trunk.visible = count > 0
      tree.scale.y = 0.26 + Math.min(0.4, count * 0.035)
      draw()
    },
    dispose() {
      observer.disconnect()
      const geometries = new Set<T.BufferGeometry>(),
        finishes = new Set<T.Material>()
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          geometries.add(obj.geometry)
          for (const mat of [obj.material].flat()) finishes.add(mat)
        }
      })
      geometries.forEach((g) => g.dispose())
      finishes.forEach((m) => m.dispose())
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
