import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { places } from './places'

// Bake the unmoving architecture into a vertex-coloured mesh per island.
function island(index: number) {
  const shapes: T.BufferGeometry[] = []
  const add = (raw: T.BufferGeometry, c: string, x: number, y: number, z: number, tilt = 0, spin = 0) => {
    const geo = raw.index ? raw.toNonIndexed() : raw
    if (geo !== raw) raw.dispose()
    geo.deleteAttribute('uv')
    geo.rotateZ(tilt)
    geo.rotateY(spin)
    geo.translate(x, y, z)
    geo.computeVertexNormals()
    const size = geo.getAttribute('position').count,
      colors = new Float32Array(size * 3),
      color = new T.Color(c)
    for (let i = 0; i < size; i++) color.toArray(colors, i * 3)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    shapes.push(geo)
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, r = 0, s = 0) =>
    add(new T.BoxGeometry(w, h, d), c, x, y, z, r, s)
  const drum = (x: number, y: number, z: number, top: number, bottom: number, h: number, c: string, n = 10) =>
    add(new T.CylinderGeometry(top, bottom, h, n), c, x, y, z)
  const cream = '#fff0c3',
    roof = places[index]!.color,
    blue = '#2b3c60',
    glass = '#ffd974',
    wood = '#a65a44'
  drum(0, -0.18, 0, 2.09, 2, 0.38, '#69baa0', 13)
  drum(0, -0.67, 0, 2, 1.45, 0.65, '#775873', 13)
  drum(0, -1.27, 0, 1.46, 0.45, 0.62, '#494666', 13)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      r = 1.2 + (i % 3) * 0.26
    drum(Math.sin(a) * r, -0.72, Math.cos(a) * r, 0.36, 0.06, 0.95 + (i % 4) * 0.2, i % 2 ? '#63526b' : '#9b6a75', 5)
  }
  for (let i = 0; i < 6; i++) {
    const x = (i % 2 ? 1 : -1) * (1.23 + 0.26 * Math.sin(i)),
      z = -0.9 + Math.floor(i / 2) * 0.74,
      h = 0.65 + ((i * 13 + index) % 5) * 0.12
    drum(x, 0.27, z, 0.055, 0.09, 0.54, wood, 6)
    drum(x, h * 0.58, z, 0.035, 0.32, h, '#166960', 7)
    drum(x, h * 0.85, z, 0, 0.24, h * 0.77, '#40a58b', 7)
  }
  for (let i = 0; i < 5; i++) box(0, 0.028, 1 + i * 0.29, 0.66, 0.06, 0.225, cream)
  box(0, 0.12, 0, 2.18, 0.24, 1.68, blue)
  box(0, 0.73, 0, 1.98, 1.1, 1.52, cream)
  for (const x of [-0.68, 0, 0.68]) {
    box(x, 0.74, 0.78, 0.44, 0.8, 0.09, blue)
    box(x, 0.76, 0.84, 0.33, 0.63, 0.05, glass)
    box(x, 0.76, 0.875, 0.042, 0.63, 0.04, wood)
  }
  box(0, 1.3, 0, 2.26, 0.16, 1.84, roof)
  if (index === 2) {
    add(new T.SphereGeometry(0.86, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), blue, 0, 1.38, 0)
    add(new T.CylinderGeometry(0.16, 0.19, 1.44, 12), cream, 0.57, 2.15, 0.15, -0.93)
    add(new T.CylinderGeometry(0.23, 0.23, 0.22, 12), roof, 1.12, 2.57, 0.15, -0.93)
  } else if (index === 1) {
    box(0, 1.93, 0, 2.07, 1.36, 0.23, blue)
    box(0, 1.93, 0.13, 1.85, 1.1, 0.05, cream)
    add(new T.CircleGeometry(0.4, 24), roof, 0, 1.93, 0.17)
    add(new T.CircleGeometry(0.24, 3), blue, 0.04, 1.93, 0.19)
  } else if (index === 6) {
    box(0, 1.85, 0, 1.53, 0.9, 1.18, blue)
    box(0, 1.85, 0.61, 1.38, 0.73, 0.06, '#18334a')
    for (const x of [-0.34, 0.34]) box(x, 1.87, 0.67, 0.14, 0.32, 0.08, '#8cfde6')
    drum(0, 2.53, 0, 0.04, 0.055, 0.46, cream)
    add(new T.IcosahedronGeometry(0.14), roof, 0, 2.79, 0)
  } else if (index === 5) {
    for (let j = -2; j < 3; j++) drum(j * 0.44, 0.76, 1, 0.09, 0.12, 1.16, cream, 8)
    box(0, 1.4, 0.99, 2.35, 0.16, 0.36, roof)
    drum(0, 1.8, 0, 0.1, 1.34, 0.91, blue, 4)
  } else if (index === 4) {
    drum(0, 1.83, 0, 0.63, 0.46, 0.88, roof, 16)
    drum(0, 2.28, 0, 0.56, 0.56, 0.025, '#67382c', 16)
    add(new T.TorusGeometry(0.29, 0.085, 6, 16), roof, 0.6, 1.93, 0)
  } else {
    for (const side of [-1, 1]) box(side * 0.53, 1.72, 0, 1.38, 0.15, 1.94, roof, -side * 0.56)
    if (index === 0) {
      for (let j = 0; j < 3; j++)
        box(0.46 + j * 0.18, 2.04, -0.24, 0.14, 1.18, 0.14, [blue, glass, roof][j]!, 0.1 - j * 0.22)
    } else {
      box(0, 2.32, 0, 0.76, 0.8, 0.75, cream)
      drum(0, 3, 0, 0, 0.74, 0.7, roof, 4)
      add(new T.CircleGeometry(0.28, 16), blue, 0, 2.31, 0.39)
      box(0, 2.4, 0.41, 0.035, 0.2, 0.04, cream)
      box(0.065, 2.31, 0.41, 0.16, 0.035, 0.04, cream)
    }
  }
  for (let i = 0; i < 7; i++) box(-1.21 + 0.4 * i, 0.37, 1.25, 0.055, 0.75, 0.055, wood)
  box(0, 0.64, 1.25, 2.52, 0.06, 0.07, cream)
  const geometry = mergeGeometries(shapes)!
  shapes.forEach((g) => g.dispose())
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 })
  )
  mesh.rotation.y = -0.28 + (index % 3) * 0.25
  mesh.userData.island = index
  return mesh
}
export function campus() {
  const group = new T.Group(),
    islands = places.map((_, i) => island(i))
  const cable = new T.LineBasicMaterial({ color: '#263751' })
  const path = new T.CurvePath<T.Vector3>()
  islands.forEach((mesh, i) => {
    const back = i < 3
    mesh.position.set(back ? (i - 1) * 6 : (i - 4.5) * 5.7, back ? 1.1 : -0.4, back ? -4 : 3.4)
    group.add(mesh)
  })
  // 岛台半径 2.09，车厢半对角约 0.72。转向段从外侧绕过两端的岛台。
  const stops = islands.map((m) => m.position.clone().add(new T.Vector3(0, 0.45, 3.1)))
  const bend = (index: number, x: number) => stops[index]!.clone().setX(x)
  const track = [
    stops[0]!,
    stops[1]!,
    stops[2]!,
    bend(2, 11.65),
    bend(6, 11.65),
    stops[6]!,
    stops[5]!,
    stops[4]!,
    stops[3]!,
    bend(3, -11.65),
    bend(0, -11.65),
  ]
  for (let i = 0; i < track.length; i++) {
    const a = track[i]!,
      b = track[(i + 1) % track.length]!
    const curve = new T.QuadraticBezierCurve3(
      a,
      a
        .clone()
        .lerp(b, 0.5)
        .add(new T.Vector3(0, -0.9, 0)),
      b
    )
    path.add(curve)
    group.add(new T.Line(new T.BufferGeometry().setFromPoints(curve.getPoints(24)), cable))
  }
  const cabin = new T.Group()
  cabin.name = 'campus-cabin'
  group.add(cabin)
  for (const [y, w, h, c] of [
    [-0.18, 0.09, 0.4, 0x1d2440],
    [-0.73, 1, 0.85, 0xff7447],
    [-0.65, 1.03, 0.4, 0x233550],
    [-0.35, 1.12, 0.1, 0xffe8ac],
  ] as const) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, w * 0.8), new T.MeshStandardMaterial({ color: c }))
    m.position.y = y
    cabin.add(m)
  }
  // 前后窗立柱、轮架和暖色车灯随车厢整体运动。
  const trim = new T.MeshStandardMaterial({ color: 0xffdf99, emissive: 0x573013 })
  const frame = new T.MeshStandardMaterial({ color: 0x253959 })
  const brace = new T.Mesh(new T.BoxGeometry(0.3, 0.06, 0.12), frame)
  brace.position.set(0, -0.04, 0)
  cabin.add(brace)
  for (const side of [-1, 1]) {
    const roller = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.16, 12), frame)
    roller.rotation.x = Math.PI / 2
    roller.position.set(side * 0.12, 0.04, 0)
    cabin.add(roller)
    for (const x of [-0.44, 0, 0.44]) {
      const post = new T.Mesh(new T.BoxGeometry(0.05, 0.44, 0.05), trim)
      post.position.set(x, -0.65, side * 0.413)
      cabin.add(post)
      if (x !== 0) {
        const lamp = new T.Mesh(new T.SphereGeometry(0.055, 8, 6), trim)
        lamp.position.set(x, -1, side * 0.4)
        cabin.add(lamp)
      }
    }
  }
  const clouds = Array.from({ length: 8 }, (_, i) => {
    const cloud = new T.Group()
    group.add(cloud)
    for (let j = 0; j < 4; j++) {
      const puff = new T.Mesh(
        new T.IcosahedronGeometry(0.5 + (j % 2) * 0.35, 1),
        new T.MeshLambertMaterial({ color: 0xffefde, flatShading: true })
      )
      puff.position.set(j * 0.68, (j % 2) * 0.2, 0)
      puff.scale.set(1.6, 0.63, 1)
      cloud.add(puff)
    }
    cloud.position.set(((i * 17) % 28) - 14, -2.85 - (i % 3), i % 2 ? 6 : -8)
    return cloud
  })
  return {
    group,
    islands,
    cable,
    animate(t: number) {
      cabin.position.copy(path.getPointAt((0.16 + t / 55) % 1))
      cabin.rotation.z = Math.sin(t * 2) * 0.05
      clouds.forEach((c, i) => {
        c.position.x = ((i * 17 + t * 0.29) % 28) - 14
      })
    },
  }
}
