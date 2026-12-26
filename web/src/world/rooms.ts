import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Finish = 'paint' | 'light' | 'glass'
const ink = 0x142338,
  blue = 0x284766,
  slate = 0x527693,
  cream = 0xffebc7
const oak = 0xc47c4f,
  sand = 0xf8b87a,
  orange = 0xf16c39,
  gold = 0xffc65a
const mint = 0x68c7b7,
  teal = 0x26797c,
  coral = 0xce5145,
  sky = 0x91dcff
const pi = Math.PI
const sides = [-1, 1]
const vector = (p: Point) => new THREE.Vector3(...p)

export function createRoom(index: number): { group: THREE.Group; anchors: THREE.Vector3[] } {
  const group = new THREE.Group()
  const anchors: THREE.Vector3[] = []
  const batches: Record<Finish, THREE.BufferGeometry[]> = { paint: [], light: [], glass: [] }
  const cube = new THREE.BoxGeometry()
  const ball = new THREE.SphereGeometry(1, 10, 7)
  const drum = new THREE.CylinderGeometry(1, 1, 1, 16)
  const cone = new THREE.CylinderGeometry(0.66, 1, 1, 16)
  const up = new THREE.Vector3(0, 1, 0)

  // Bake local transforms and linear vertex colours, keeping the whole diorama to 2–3 draws.
  function part(
    shape: THREE.BufferGeometry,
    p: Point,
    size: Point,
    tint: number,
    rotation: Point | THREE.Quaternion = [0, 0, 0],
    finish: Finish = 'paint'
  ) {
    const q =
      rotation instanceof THREE.Quaternion
        ? rotation
        : new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation))
    const g = shape.clone().applyMatrix4(new THREE.Matrix4().compose(vector(p), q, vector(size)))
    const color = new THREE.Color(tint)
    const rgb = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    batches[finish].push(g)
  }
  function box(p: Point, size: Point, color: number, rot?: Point, finish?: Finish) {
    part(cube, p, size, color, rot, finish)
  }
  function glow(p: Point, size: Point, color = gold) {
    box(p, size, color, undefined, 'light')
  }
  function orb(p: Point, r: number, color: number, finish?: Finish) {
    part(ball, p, [r, r, r], color, undefined, finish)
  }
  function cyl(p: Point, r: number, h: number, color: number, rot?: Point, finish?: Finish) {
    part(drum, p, [r, h, r], color, rot, finish)
  }
  function rod(a: Point, b: Point, r: number, color: number, finish?: Finish) {
    const v = vector(b).sub(vector(a))
    const mid = vector(a).lerp(vector(b), 0.5)
    part(
      drum,
      mid.toArray(),
      [r, v.length(), r],
      color,
      new THREE.Quaternion().setFromUnitVectors(up, v.normalize()),
      finish
    )
  }
  function ring(p: Point, r: number, thickness: number, color: number, rot: Point = [0, 0, 0], finish?: Finish) {
    const hoop = new THREE.TorusGeometry(r, thickness, 6, 36)
    part(hoop, p, [1, 1, 1], color, rot, finish)
    hoop.dispose()
  }
  function table(x: number, z: number, w: number, d: number, h: number) {
    for (const i of sides)
      for (const j of sides) {
        box([x + i * (w / 2 - 0.11), h / 2, z + j * (d / 2 - 0.1)], [0.09, h, 0.09], ink)
      }
    box([x, h - 0.115, z], [w - 0.1, 0.12, d - 0.1], blue)
    box([x, h - 0.055, z], [w, 0.11, d], sand)
  }
  function plant(x: number, y: number, z: number, scale = 1) {
    const s = scale
    part(cone, [x, y + 0.17 * s, z], [0.21 * s, 0.34 * s, 0.21 * s], cream, [pi, 0, 0])
    cyl([x, y + 0.32 * s, z], 0.22 * s, 0.07 * s, orange)
    cyl([x, y + 0.36 * s, z], 0.19 * s, 0.02 * s, ink)
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4
      part(
        ball,
        [x + 0.15 * s * Math.cos(a), y + s * (0.61 + (i % 3) * 0.07), z + 0.15 * s * Math.sin(a)],
        [0.095 * s, 0.34 * s, 0.075 * s],
        i % 2 ? mint : teal,
        [0, -a, -0.73 + (i % 3) * 0.19]
      )
    }
  }
  function desk(x: number, z: number, ai = false) {
    table(x, z, 2.42, 1.12, 0.95)
    box([x, 1, z - 0.15], [0.66, 0.08, 0.36], ink)
    box([x, 1.21, z - 0.23], [0.15, 0.49, 0.12], slate)
    box([x, 1.67, z - 0.21], [1.67, 0.99, 0.14], ink)
    glow([x, 1.69, z - 0.133], [1.54, 0.82, 0.015], 0x214769)
    glow([x, 2.03, z - 0.12], [1.52, 0.08, 0.01], teal)
    for (let i = 0; i < 6; i++) {
      const w = 0.28 + ((i * 7) % 5) * 0.09
      glow([x - 0.65 + w / 2, 1.9 - i * 0.1, z - 0.115], [w, 0.039, 0.012], i % 2 ? mint : cream)
    }
    if (ai) {
      for (let i = 0; i < 5; i++) {
        const a = i * pi * 0.4
        const node: Point = [x + 0.38 + 0.27 * Math.cos(a), 1.63 + 0.25 * Math.sin(a), z - 0.1]
        rod([x + 0.38, 1.63, z - 0.1], node, 0.012, sky, 'light')
        orb(node, 0.046, gold, 'light')
      }
      orb([x + 0.38, 1.63, z - 0.1], 0.09, mint, 'light')
    } else {
      for (const s of sides) box([x + 0.43 + s * 0.135, 1.64, z - 0.1], [0.25, 0.39, 0.025], cream, [0, s * 0.21, 0])
    }
    box([x, 1, z + 0.27], [1.08, 0.07, 0.35], blue)
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 10; j++)
        box([x - 0.45 + j * 0.1, 1.043, z + 0.16 + i * 0.1], [0.08, 0.02, 0.075], i === 2 && j === 9 ? orange : cream)
    part(ball, [x + 0.77, 1, z + 0.28], [0.1, 0.07, 0.15], cream)
    plant(x - 0.97, 0.95, z + 0.05, 0.66)
    cyl([x - 0.3, 0.31, z + 0.91], 0.065, 0.56, ink)
    cyl([x - 0.3, 0.06, z + 0.91], 0.31, 0.1, blue)
    cyl([x - 0.3, 0.61, z + 0.91], 0.36, 0.15, orange)
    anchors.push(vector([x, 1.8, z - 0.04]))
  }

  // Inset plank floor, cut edges, panelled walls and a warm six-pane window.
  const dark = index === 1 || index === 2
  const wall = [0x38617a, 0x252d49, 0x1b3151, 0x285259, 0x476878, 0x456283, 0x234963][index] ?? blue
  box([0, -0.17, 0], [5.994, 0.28, 4.594], ink)
  box([0, -0.23, 2.298], [6, 0.045, 0.004], oak)
  box([2.998, -0.23, 0], [0.004, 0.045, 4.59], oak)
  for (let i = 0; i < 12; i++) {
    const z = -2.3 + ((i + 0.5) * 4.6) / 12
    const cut = (((i * 5) % 7) - 3) * 0.6
    for (const [a, b] of [
      [-3, cut],
      [cut, 3],
    ] as const) {
      box(
        [(a + b) / 2, -0.03, z],
        [b - a - 0.012, 0.06, 4.6 / 12 - 0.013],
        dark ? (i % 2 ? blue : 0x304961) : i % 3 ? oak : 0xd68e5f
      )
    }
  }
  box([0, 1.75, -2.23], [6, 3.5, 0.14], wall)
  box([-2.93, 1.75, 0.07], [0.14, 3.5, 4.46], blue)
  for (const [y, h, c] of [
    [0.13, 0.26, ink],
    [0.8, 0.08, sand],
    [3.43, 0.14, ink],
  ] as const) {
    box([0, y, -2.145], [6, h, 0.1], c)
    box([-2.84, y, 0.07], [0.1, h, 4.46], c)
  }
  for (let i = 0; i < 14; i++) box([-2.74 + i * 0.43, 0.5, -2.145], [0.04, 0.52, 0.05], slate)
  for (let i = 0; i < 10; i++) box([-2.84, 0.5, -1.9 + i * 0.43], [0.05, 0.52, 0.04], slate)
  box([2.93, 1.75, -2.16], [0.14, 3.5, 0.23], ink)
  box([-2.88, 1.75, 2.22], [0.24, 3.5, 0.16], ink)
  glow([0, 3.31, -2.14], [5.7, 0.036, 0.04], sand)
  box([-2.79, 2.13, 0.27], [0.15, 2, 2.56], ink)
  for (let i = 0; i < 3; i++)
    for (const s of sides) {
      glow([-2.704, 2.13 + s * 0.45, 0.27 + (i - 1) * 0.79], [0.035, 0.83, 0.72], s > 0 ? 0xffe5ad : 0xffb46c)
    }
  box([-2.68, 1.1, 0.27], [0.49, 0.12, 2.76], sand)
  box([-2.68, 3.16, 0.27], [0.28, 0.12, 2.73], oak)
  for (const s of sides)
    for (let i = 0; i < 3; i++) {
      cyl([-2.62, 2.17, 0.27 + s * (1.08 + i * 0.11)], 0.089, 1.94, i % 2 ? oak : orange)
    }
  plant(-2.65, 1.16, 0.98, 0.68)
  plant(-2.18, 0, 1.62, 1.16)
  for (const x of [-1.92, 1.94]) {
    rod([x, 3.39, -2.13], [x, 3.39, -1.49], 0.035, ink)
    cyl([x, 3.18, -1.49], 0.024, 0.44, ink)
    part(cone, [x, 2.95, -1.49], [0.24, 0.22, 0.24], orange)
    cyl([x, 2.834, -1.49], 0.212, 0.022, cream, undefined, 'light')
  }
  if (index !== 1) {
    box([0.14, 0.016, 0.41], [4.1, 0.03, 2.69], dark ? slate : sand)
    box([0.14, 0.035, 0.41], [3.98, 0.013, 2.57], index === 4 ? coral : blue)
    for (const s of sides) {
      box([0.14, 0.044, 0.41 + s * 1.19], [3.81, 0.008, 0.03], sand)
      box([0.14 + s * 1.89, 0.044, 0.41], [0.03, 0.008, 2.4], sand)
    }
  }

  switch (index) {
    case 0: {
      // Roll-fed press, colour cartridges and a freshly printed sheet.
      table(-1, 0.13, 2.36, 1.42, 0.77)
      box([-1, 1.02, 0.03], [2, 0.49, 1.06], cream)
      box([-1, 1.4, -0.18], [2.04, 0.43, 0.75], teal)
      box([-1, 1.24, 0.45], [1.65, 0.26, 0.18], ink)
      rod([-1.81, 1.25, 0.57], [-0.19, 1.25, 0.57], 0.085, slate)
      box([-1, 1.12, 0.81], [1.3, 0.026, 0.75], cream, [0.22, 0, 0])
      for (let i = 0; i < 4; i++) {
        const c = [mint, coral, gold, blue][i]!
        box([-1.42 + i * 0.28, 1.13, 0.86], [0.23, 0.025, 0.42], c, [0.22, 0, 0])
        box([-1.78 + i * 0.19, 1.48, 0.209], [0.145, 0.16, 0.03], c)
      }
      glow([-0.38, 1.47, 0.21], [0.43, 0.15, 0.035], sky)
      rod([-1.86, 1.75, -0.41], [-0.14, 1.75, -0.41], 0.175, cream)
      for (const s of sides) cyl([-1 + s * 0.88, 1.75, -0.41], 0.19, 0.09, ink, [0, 0, pi / 2])
      // Easel with a geometric sunset print.
      for (const s of sides) rod([1.4 + s * 0.81, 0.04, 0.13], [1.4 + s * 0.13, 2.68, -0.28], 0.066, sand)
      rod([1.4, 2.68, -0.28], [1.4, 0.02, -1.1], 0.07, oak)
      box([1.4, 1.7, -0.11], [1.65, 1.83, 0.13], oak)
      box([1.4, 1.7, -0.03], [1.51, 1.7, 0.05], cream)
      cyl([1.65, 2.05, 0.01], 0.31, 0.025, orange, [pi / 2, 0, 0])
      for (const s of sides)
        box([1.4 + s * 0.27, 1.45, 0.038 + s * 0.016], [0.65, 0.65, 0.03], s === 1 ? teal : blue, [0, 0, pi / 4])
      box([1.4, 1.11, 0.075], [1.46, 0.37, 0.03], mint)
      box([1.4, 0.79, 0.04], [1.9, 0.1, 0.3], sand)
      for (let i = 0; i < 5; i++)
        box([-0.99 + i * 0.42, 2.45, -2.08], [0.37, 0.57, 0.05], [cream, mint, orange, gold, sky][i]!, [
          0,
          0,
          0.08 * ((i % 3) - 1),
        ])
      anchors.push(vector([-1, 1.65, 0.36]), vector([1.4, 2, 0.1]))
      break
    }
    case 1: {
      box([0, 1.98, -2.02], [4.48, 2.4, 0.19], ink)
      glow([0, 1.98, -1.91], [4.22, 2.13, 0.04], 0xffe6bc)
      cyl([0, 1.98, -1.87], 0.53, 0.055, orange, [pi / 2, 0, 0])
      const play = new THREE.CylinderGeometry(1, 1, 1, 3).rotateY(pi / 2)
      part(play, [0.05, 1.98, -1.83], [0.32, 0.045, 0.32], cream, [pi / 2, 0, 0])
      play.dispose()
      for (const s of sides)
        for (let i = 0; i < 4; i++) cyl([s * (2.25 + i * 0.16), 1.75, -1.91], 0.12, 3.22, i % 2 ? coral : 0x983b3a)
      for (let row = 0; row < 2; row++) {
        const y = row * 0.25,
          z = 0.01 + row * 1.31
        if (row) box([0, 0.125, z], [4.94, 0.25, 1.4], blue)
        for (const x of [-1.8, -0.68, 0.68, 1.8]) {
          box([x, y + 0.24, z], [0.83, 0.46, 0.73], ink)
          box([x, y + 0.5, z], [0.88, 0.21, 0.82], orange)
          box([x, y + 0.79, z + 0.36], [0.9, 0.98, 0.23], coral, [-0.12, 0, 0])
          box([x, y + 1.15, z + 0.42], [0.83, 0.22, 0.25], orange, [-0.12, 0, 0])
          for (const s of sides) box([x + s * 0.46, y + 0.59, z], [0.115, 0.22, 0.76], blue)
          glow([x, y + 0.93, z + 0.51], [0.21, 0.065, 0.018], sand)
        }
      }
      for (const s of sides)
        for (let i = 0; i < 5; i++) glow([s * 2.62, 0.025, -0.56 + i * 0.57], [0.15, 0.035, 0.29], gold)
      anchors.push(vector([0, 2, -1.78]), vector([0.68, 1.48, 1.67]))
      break
    }
    case 2: {
      // Brass refractor with tripod, finder scope and lens hood.
      const pivot: Point = [-0.8, 1.53, 0.46]
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * pi) / 3
        const foot: Point = [-0.8 + 0.94 * Math.cos(a), 0.08, 0.46 + 0.94 * Math.sin(a)]
        rod(foot, pivot, 0.055, sand)
        orb(foot, 0.085, ink)
      }
      orb(pivot, 0.22, slate)
      const axis = (t: number): Point => [-0.8 - 0.8 * t, 1.78 + 0.57 * t, 0.46 + 0.33 * t]
      rod(axis(-0.95), axis(0.92), 0.146, gold)
      rod(axis(-0.57), axis(0.7), 0.226, cream)
      rod(axis(0.64), axis(1.01), 0.28, blue)
      rod(axis(0.99), axis(1.09), 0.286, gold)
      rod(axis(1.09), axis(1.106), 0.234, sky, 'light')
      rod(axis(-0.8), axis(-1.07), 0.102, ink)
      rod(axis(-0.12), axis(0.07), 0.244, teal)
      rod([-0.76, 2.07, 0.43], [-0.34, 1.77, 0.26], 0.059, blue)
      box([0.85, 1.94, -2.035], [3.38, 2.51, 0.15], sand)
      box([0.85, 1.94, -1.94], [3.24, 2.39, 0.05], ink)
      for (const r of [0.45, 0.8, 1.08]) ring([0.85, 1.94, -1.9], r, 0.012, slate)
      for (let i = 0; i < 48; i++)
        orb([-0.62 + ((i * 37) % 89) / 30, 0.91 + ((i * 53) % 83) / 40, -1.88], i % 4 ? 0.018 : 0.034, cream, 'light')
      const stars: Point[] = [
        [-0.35, 2.51, -1.84],
        [0.18, 2.39, -1.84],
        [0.54, 1.99, -1.84],
        [1.1, 1.94, -1.84],
        [1.37, 1.39, -1.84],
        [1.92, 1.57, -1.84],
        [2.02, 2.17, -1.84],
      ]
      stars.forEach((p, i) => {
        orb(p, 0.067, gold, 'light')
        if (i) rod(stars[i - 1]!, p, 0.017, sky, 'light')
      })
      rod(stars[3]!, stars[6]!, 0.017, sky, 'light')
      cyl([1.66, 0.44, 0.67], 0.38, 0.81, blue)
      cyl([1.66, 0.86, 0.67], 0.43, 0.07, gold)
      orb([1.66, 1.27, 0.67], 0.38, orange)
      ring([1.66, 1.27, 0.67], 0.57, 0.046, cream, [1.22, 0.2, 0.34])
      anchors.push(vector([-0.92, 2.1, 0.62]), vector([1.1, 2.23, -1.81]))
      break
    }
    case 3: {
      box([-0.93, 1.58, -1.86], [3.29, 3.13, 0.19], ink)
      for (let i = 0; i < 4; i++) box([-2.54 + i * 1.08, 1.58, -1.69], [0.085, 3.16, 0.58], oak)
      for (let row = 0; row <= 5; row++) {
        const y = 0.14 + row * 0.59
        box([-0.92, y, -1.65], [3.4, 0.084, 0.66], sand)
        if (row === 5) break
        for (let bay = 0; bay < 3; bay++)
          for (let j = 0; j < 7; j++) {
            const n = row * 21 + bay * 7 + j,
              h = 0.29 + ((n * 13) % 9) * 0.025
            const x = -2.41 + bay * 1.08 + j * 0.135
            box(
              [x, y + 0.045 + h / 2, -1.57],
              [0.119, h, 0.37],
              [teal, cream, orange, blue, gold, coral, mint, slate][(n * 3) % 8]!
            )
            box([x, y + 0.12, -1.378], [0.105, 0.025, 0.016], sand)
          }
      }
      desk(1.35, 0.22)
      table(-1.1, 0.71, 1.12, 0.84, 0.54)
      for (let i = 0; i < 3; i++)
        box([-1.1, 0.59 + i * 0.1, 0.7], [0.67, 0.096, 0.48], [coral, cream, teal][i]!, [0, 0.24 * i, 0])
      plant(1.89, 0, -1.56, 1.52)
      anchors.unshift(vector([-1.34, 2.05, -1.29]))
      break
    }
    case 4: {
      box([-1, 0.59, 0.48], [2.97, 1.18, 1.23], teal)
      for (let i = 0; i < 14; i++) box([-2.36 + i * 0.21, 0.58, 1.11], [0.115, 1.08, 0.05], blue)
      box([-1, 1.2, 0.48], [3.16, 0.16, 1.42], sand)
      box([-1, 0.13, 1.15], [3, 0.08, 0.04], gold)
      cyl([-0.68, 1.32, 0.59], 0.56, 0.074, cream)
      part(cone, [-0.68, 1.62, 0.59], [0.394, 0.55, 0.394], orange, [pi, 0, 0])
      ring([-0.27, 1.65, 0.59], 0.177, 0.06, orange)
      ring([-0.68, 1.9, 0.59], 0.374, 0.036, cream, [pi / 2, 0, 0])
      cyl([-0.68, 1.902, 0.59], 0.34, 0.015, 0x78442d)
      for (let i = 0; i < 3; i++) part(ball, [-0.68, 1.917, 0.48 + i * 0.1], [0.14 - i * 0.025, 0.01, 0.049], cream)
      for (const s of sides) {
        const x = -0.68 + s * 0.094
        rod([x, 2.02, 0.59], [x + 0.052, 2.16, 0.59], 0.017, cream, 'light')
        rod([x + 0.052, 2.16, 0.59], [x, 2.27, 0.59], 0.016, cream, 'light')
      }
      plant(-2.02, 1.28, 0.28, 0.86)
      box([1.26, 1.96, -2], [2.75, 2.04, 0.18], ink)
      box([1.26, 1.96, -1.89], [2.54, 1.83, 0.06], oak)
      for (let i = 0; i < 9; i++) {
        const x = 0.47 + (i % 3) * 0.79,
          y = 2.51 - Math.floor(i / 3) * 0.56
        box([x, y, -1.84], [0.57, 0.415, 0.028], [cream, gold, mint, sand][i % 4]!, [0, 0, 0.13 * ((i % 4) - 1.5)])
        orb([x, y + 0.15, -1.802], 0.046, coral)
        for (let j = 0; j < 2; j++) box([x, y - 0.1 * j, -1.817], [0.31 - j * 0.09, 0.023, 0.013], blue)
      }
      for (const z of [0.11, 1.41]) {
        for (const s of sides) rod([1.62 + s * 0.27, 0.04, z], [1.62 + s * 0.16, 0.74, z], 0.05, sand)
        cyl([1.62, 0.75, z], 0.38, 0.13, orange)
      }
      for (const y of [1.3, 2.08]) {
        box([-1.45, y, -1.93], [2.04, 0.09, 0.44], sand)
        for (let j = 0; j < 4; j++) {
          cyl([-2.16 + j * 0.45, y + 0.25, -1.92], 0.15, 0.41, j % 2 ? cream : teal)
          cyl([-2.16 + j * 0.45, y + 0.47, -1.92], 0.16, 0.06, orange)
        }
      }
      anchors.push(vector([-0.68, 1.96, 0.61]), vector([1.35, 2.2, -1.79]))
      break
    }
    case 5: {
      box([-1, 0.46, 0.36], [1.72, 0.89, 1.48], blue)
      box([-1, 0.91, 0.36], [1.81, 0.12, 1.57], sand)
      box([-1, 0.55, 1.112], [0.72, 0.23, 0.032], gold)
      box([-1, 1.72, 0.36], [1.63, 1.5, 1.4], sky, undefined, 'glass')
      for (const i of sides)
        for (const j of sides) box([-1 + i * 0.81, 1.72, 0.36 + j * 0.695], [0.035, 1.53, 0.035], cream)
      box([-1, 2.49, 0.36], [1.7, 0.07, 1.47], blue)
      glow([-1, 2.442, 0.36], [1.51, 0.025, 1.3], cream)
      cyl([-1, 1.04, 0.36], 0.43, 0.14, ink)
      part(ball, [-1, 1.53, 0.36], [0.37, 0.49, 0.37], teal)
      cyl([-1, 1.98, 0.36], 0.17, 0.38, teal)
      for (const [y, r] of [
        [1.16, 0.24],
        [1.55, 0.38],
        [1.68, 0.36],
        [2.15, 0.23],
      ] as const)
        cyl([-1, y, 0.36], r, 0.066, gold)
      for (const s of sides) ring([-1 + s * 0.29, 1.82, 0.36], 0.165, 0.046, gold)
      for (let i = 0; i < 6; i++) {
        const x = -0.34 + (i % 3) * 1.1,
          y = 2.58 - Math.floor(i / 3) * 1.22
        box([x, y, -2.045], [0.98, 1.1, 0.12], i % 2 ? ink : sand)
        box([x, y, -1.969], [0.89, 1.01, 0.037], cream)
        box([x, y + 0.045, -1.936], [0.77, 0.77, 0.032], [slate, orange, teal][i % 3]!)
        cyl([x + (i % 2 ? 0.14 : -0.14), y + 0.19, -1.905], 0.14, 0.038, gold, [pi / 2, 0, 0])
        box([x, y - 0.16, -1.87], [0.77, 0.35, 0.034], i % 2 ? mint : blue)
        box([x, y - 0.427, -1.932], [0.29, 0.025, 0.014], ink)
      }
      table(1.48, 1.13, 1.99, 0.7, 0.57)
      anchors.push(vector([-1, 1.93, 0.59]), vector([1.23, 2.16, -1.8]))
      break
    }
    default: {
      desk(-1.23, 0.2, true)
      // Robot arm: paired bearings, articulated links, illuminated gripper.
      cyl([1.36, 0.34, 0.28], 0.73, 0.63, blue)
      cyl([1.36, 0.68, 0.28], 0.78, 0.1, slate)
      cyl([1.36, 0.78, 0.28], 0.53, 0.15, gold)
      const joints: Point[] = [
        [1.36, 0.98, 0.28],
        [1.96, 1.96, 0.28],
        [0.96, 2.42, 0.28],
        [0.55, 1.99, 0.28],
      ]
      joints.forEach(([x, y, z], i) => {
        if (i) rod(joints[i - 1]!, [x, y, z], i === 3 ? 0.108 : 0.166, orange)
        const r = i === 3 ? 0.15 : 0.245
        cyl([x, y, z], r, 0.44, ink, [pi / 2, 0, 0])
        cyl([x, y, z + 0.233], r * 0.72, 0.055, cream, [pi / 2, 0, 0])
        cyl([x, y, z + 0.266], r * 0.4, 0.021, mint, [pi / 2, 0, 0], 'light')
      })
      for (const s of sides) {
        rod([0.55, 1.94, 0.28], [0.55 + s * 0.21, 1.78, 0.28], 0.052, slate)
        rod([0.55 + s * 0.21, 1.78, 0.28], [0.55 + s * 0.14, 1.57, 0.28], 0.045, cream)
      }
      orb([0.55, 1.63, 0.28], 0.127, sky, 'light')
      for (let i = 0; i < 3; i++) {
        const x = -1.68 + i * 1.68
        box([x, 1.88, -2], [1.46, 1.98, 0.16], ink)
        for (let j = 0; j < 6; j++) {
          const y = 1.12 + j * 0.305
          box([x, y, -1.895], [1.32, 0.245, 0.07], blue)
          for (let k = 0; k < 3; k++)
            glow([x - 0.52 + k * 0.14, y, -1.849], [0.07, 0.07, 0.03], (k + i + j) % 3 ? mint : orange)
          box([x + 0.27, y, -1.848], [0.54, 0.048, 0.034], slate)
        }
      }
      anchors.push(vector([1.58, 2.28, 0.54]))
    }
  }

  for (const finish of ['paint', 'light', 'glass'] as const) {
    const pieces = batches[finish]
    if (!pieces.length) continue
    const geometry = mergeGeometries(pieces)
    const material =
      finish === 'paint'
        ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, flatShading: true })
        : new THREE.MeshBasicMaterial({
            vertexColors: true,
            toneMapped: false,
            transparent: finish === 'glass',
            opacity: finish === 'glass' ? 0.14 : 1,
            depthWrite: finish !== 'glass',
          })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = `room-${index}-${finish}`
    mesh.castShadow = mesh.receiveShadow = finish === 'paint'
    group.add(mesh)
    pieces.forEach((g) => g.dispose())
  }
  for (const shape of [cube, ball, drum, cone]) shape.dispose()
  return { group, anchors }
}
