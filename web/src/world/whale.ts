import * as THREE from 'three'

type Mode = 'idle' | 'travel' | 'think' | 'happy'
type Point = [number, number, number]

export function createWhale(): { group: THREE.Group; animate: (seconds: number, mode: Mode) => void } {
  const group = new THREE.Group()
  function pivot(parent: THREE.Group, x = 0, y = 0, z = 0) {
    const node = new THREE.Group()
    node.position.set(x, y, z)
    parent.add(node)
    return node
  }

  // Model nose-first along local +Z. Only the caller owns the outer transform.
  const swim = pivot(group)
  const body = pivot(swim)
  const paint = (color: number, roughness = 0.65) => new THREE.MeshStandardMaterial({ color, roughness })
  const teal = paint(0x139da9)
  const mint = paint(0x86ead6)
  const ink = paint(0x102e48, 0.24)
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const pink = paint(0xff9b92)
  const coral = paint(0xff5948)
  const gold = paint(0xffcc55)
  const sphere = new THREE.SphereGeometry(1, 24, 16)

  function mesh(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point) {
    const part = new THREE.Mesh(geometry, material)
    part.position.set(...at)
    part.castShadow = true
    parent.add(part)
    return part
  }
  function oval(parent: THREE.Group, material: THREE.Material, at: Point, size: Point) {
    const part = mesh(parent, sphere, material, at)
    part.scale.set(...size)
    return part
  }
  function stroke(parent: THREE.Group, material: THREE.Material, radius: number, points: Point[]) {
    const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    return mesh(parent, new THREE.TubeGeometry(path, 24, radius, 8), material, [0, 0, 0])
  }

  // A single continuous skin: broad forehead, tapering rump and an upswept cream bib.
  const skin = new THREE.SphereGeometry(1, 96, 72)
  const positions = skin.getAttribute('position')
  const colors = []
  const belly = new THREE.Color(0xfff4d9)
  const back = new THREE.Color(0x087fa7)
  const water = new THREE.Color(0x31c9bc)
  const shade = new THREE.Color()
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const y = positions.getY(i)
    const u = positions.getZ(i)
    positions.setXYZ(i, x * 0.68 * (1 + 0.33 * u), y * 0.61 * (1 + 0.29 * u) + 0.1 * Math.min(0, u) ** 2, 0.18 + u)
    const edge = y + 0.34 - 0.19 * u ** 4
    shade.copy(water).lerp(back, THREE.MathUtils.smoothstep(y, -0.25, 0.92))
    shade.lerp(belly, 1 - THREE.MathUtils.smoothstep(edge, -0.022, 0.022))
    colors.push(shade.r, shade.g, shade.b)
  }
  skin.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  skin.computeVertexNormals()
  mesh(body, skin, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48 }), [0, 0, 0])

  const eyes: THREE.Group[] = []
  const fins: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const eye = pivot(body, side * 0.41, 0.047, 1.058)
    eye.rotation.y = side * 0.59
    eyes.push(eye)
    oval(eye, ink, [0, 0, 0], [0.093, 0.116, 0.052])
    oval(eye, glint, [-0.025, 0.045, 0.043], [0.03, 0.031, 0.014])
    oval(eye, glint, [0.032, -0.03, 0.047], [0.013, 0.013, 0.008])
    const blush = oval(body, pink, [side * 0.526, -0.085, 0.957], [0.105, 0.046, 0.026])
    blush.rotation.y = side * 0.83
    blush.rotation.x = 0.16

    const fin = pivot(body, side * 0.625, -0.145, 0.31)
    fins.push(fin)
    const paddle = oval(fin, teal, [side * 0.178, 0, -0.18], [0.166, 0.079, 0.366])
    paddle.rotation.y = -side * 0.78
    for (let j = 0; j < 3; j++) {
      const r = 0.037 - j * 0.006
      oval(fin, mint, [side * (0.18 + j * 0.056), 0.074 - j * 0.003, -0.17 - j * 0.054], [r, 0.009, r])
    }
  }
  stroke(body, ink, 0.014, [
    [-0.122, -0.096, 1.167],
    [0, -0.149, 1.164],
    [0.122, -0.096, 1.167],
  ])

  const tail = pivot(body, 0, 0.081, -0.635)
  oval(tail, teal, [0, 0.045, -0.125], [0.199, 0.153, 0.29]).rotation.x = 0.33
  const flukes = pivot(tail, 0, 0.105, -0.308)
  for (const side of [-1, 1]) {
    const lobe = sphere.clone()
    const p = lobe.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const t = (p.getX(i) + 1) / 2
      p.setXYZ(i, side * (0.57 * t - 0.043), p.getY(i) * 0.078, side * p.getZ(i) * 0.166 - 0.26 * t ** 2)
    }
    lobe.computeVertexNormals()
    mesh(flukes, lobe, teal, [0, 0, 0])
  }

  // The scarf follows the elliptical cross-section rather than cutting through the belly.
  const band = mesh(body, new THREE.TorusGeometry(0.634, 0.074, 16, 80), coral, [0, 0, 0.015])
  band.scale.set(1, 0.9, 1.42)
  oval(body, coral, [0.655, 0.12, 0.02], [0.123, 0.132, 0.127])
  const ribbons = pivot(body, 0.662, 0.126, -0.035)
  for (const side of [-1, 1]) {
    const end = pivot(ribbons)
    end.rotation.x = 0.16 + side * 0.24
    end.rotation.y = -0.28
    const length = 0.29 + side * 0.045
    oval(end, coral, [0, 0, -length], [0.049, 0.093, length + 0.044])
    oval(end, pink, [0, 0, -length * 1.75], [0.042, 0.08, 0.025])
  }

  const island = pivot(body, 0, 0.615, 0.438)
  const grass = paint(0x91d954)
  const foliage = paint(0x29b66f)
  const bark = paint(0x995339)
  oval(island, paint(0xffd498), [0, 0, 0], [0.324, 0.088, 0.283])
  oval(island, grass, [0, 0.042, 0], [0.298, 0.078, 0.253])
  const tree = pivot(island, -0.04, 0.089, -0.028)
  stroke(tree, bark, 0.035, [
    [0, 0, 0],
    [0.026, 0.125, 0],
    [-0.015, 0.25, 0.016],
  ])
  stroke(tree, bark, 0.021, [
    [0.02, 0.102, 0],
    [0.095, 0.16, 0],
    [0.127, 0.22, 0],
  ])
  oval(tree, foliage, [-0.082, 0.268, -0.032], [0.154, 0.148, 0.156])
  oval(tree, foliage, [0.113, 0.254, 0], [0.135, 0.13, 0.131])
  oval(tree, paint(0x58cc63), [0, 0.356, 0.046], [0.166, 0.183, 0.159])
  oval(tree, gold, [0.106, 0.344, 0.166], [0.034, 0.037, 0.034])
  oval(tree, gold, [0.209, 0.262, 0.08], [0.026, 0.029, 0.026])
  oval(island, foliage, [0.165, 0.119, 0.006], [0.041, 0.089, 0.033]).rotation.z = -0.61
  oval(island, grass, [0.144, 0.12, 0.077], [0.044, 0.078, 0.039]).rotation.x = 0.75
  oval(island, gold, [-0.115, 0.096, 0.154], [0.051, 0.044, 0.047])

  function animate(seconds: number, mode: Mode) {
    const happy = mode === 'happy'
    const travel = mode === 'travel'
    const think = mode === 'think'
    const beat = seconds * (travel ? 5.8 : happy ? 7.4 : think ? 1.45 : 2.3)
    const stroke = Math.sin(beat)
    const breath = Math.sin(seconds * 1.95)
    swim.position.y = happy ? 0.105 * stroke : 0.041 * breath
    swim.rotation.set(
      -0.04 + 0.042 * stroke - (think ? 0.17 : 0),
      -0.84 + 0.046 * Math.sin(beat * 0.5),
      think ? 0.17 : 0.045 * stroke
    )
    body.scale.y = 1 + 0.019 * breath
    tail.rotation.x = 0.33 + (travel || happy ? 0.42 : 0.2) * stroke
    flukes.rotation.set(0.19 + 0.31 * Math.sin(beat - 0.7), 0, -0.55 + 0.1 * stroke)
    ribbons.rotation.x = 0.13 * Math.sin(beat - 0.9)
    tree.rotation.z = 0.079 * Math.sin(beat - 0.5)
    const blink = Math.max(0, Math.cos(seconds * 1.71 + 2) * 90 - 89)
    eyes.forEach((eye) => {
      eye.scale.y = (happy ? 0.68 : 1) * (1 - 0.93 * blink)
    })
    fins.forEach((fin, i) => {
      fin.rotation.z = (i ? 1 : -1) * (-0.56 + (happy ? 0.85 : travel ? 0.47 : 0.19) * Math.sin(beat + 0.65))
    })
  }
  animate(0, 'idle')
  return { group, animate }
}
