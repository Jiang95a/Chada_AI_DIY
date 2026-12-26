import * as T from 'three'
import { campus } from './archipelago'
import { createWhale } from './whale'
import { createRoom } from './rooms'
import type { Light } from './places'

export function mountWorld(
  canvas: HTMLCanvasElement,
  project: (coords: number[][]) => void,
  choose: (i: number) => void
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  const scene = new T.Scene(),
    map = campus(),
    friend = createWhale()
  const camera = new T.OrthographicCamera(-12, 12, 8, -8, 0.1, 150)
  const key = new T.DirectionalLight(),
    sky = new T.HemisphereLight(),
    rim = new T.DirectionalLight(0xffc295, 1.2)
  key.position.set(4, 10, 6)
  rim.position.set(-5, 6, -7)
  scene.add(map.group, friend.group, sky, key, rim)
  let room: ReturnType<typeof createRoom> | undefined
  let dest = -1,
    clock = 0,
    progress = 1,
    last = 0,
    frame = 0,
    freeze = false,
    disposed = false,
    angle = 0,
    dx = 0,
    dy = 0,
    think = false
  const focus = new T.Vector3(),
    start = new T.Vector3(),
    end = new T.Vector3(),
    cast = new T.Raycaster()
  let startZoom = 1,
    zoom = 1
  function release(root: T.Object3D) {
    const materials = new Set<T.Material>(),
      geos = new Set<T.BufferGeometry>()
    root.traverse((m) => {
      if (m instanceof T.Mesh || m instanceof T.Line || m instanceof T.Points) {
        geos.add(m.geometry)
        for (const mat of [m.material].flat()) materials.add(mat)
      }
    })
    materials.forEach((m) => m.dispose())
    geos.forEach((g) => g.dispose())
    scene.remove(root)
  }
  function setLight(mode: Light) {
    const night = mode === '星夜',
      sunset = mode === '黄昏'
    sky.color.set(night ? 0xaccfff : 0xfff8ee)
    sky.groundColor.set(night ? 0x835080 : 0xb1b5d1)
    sky.intensity = night ? 1.48 : 1.86
    key.color.set(sunset ? 0xffc49e : night ? 0xabcfff : 0xfff4de)
    key.intensity = night ? 1.33 : 2.05
    rim.color.set(night ? 0x99caff : 0xffb076)
    map.cable.color.set(night ? 0xa2aecb : 0x263751)
    draw()
  }
  function visit(i: number) {
    if (i === dest) return
    if (room) {
      release(room.group)
      room = undefined
    }
    start.copy(focus)
    startZoom = zoom
    dest = i
    progress = 0
    angle = 0
    dx = dy = 0
    if (i >= 0) end.copy(map.islands[i]!.position).add(new T.Vector3(0, 1, 0))
    else end.set(0, 0, 0)
    if (freeze) progress = 1
    draw()
  }
  function draw() {
    if (disposed || !canvas.clientHeight || !canvas.clientWidth) return
    const ratio = canvas.clientWidth / canvas.clientHeight
    const ease = progress * progress * (3 - 2 * progress)
    focus.lerpVectors(start, end, ease)
    zoom = T.MathUtils.lerp(startZoom, dest < 0 ? 1 : 2.25, ease)
    if (progress >= 1 && dest >= 0 && !room) {
      room = createRoom(dest)
      scene.add(room.group)
    }
    map.group.visible = !room
    const half = room ? Math.max(4.05, 4.98 / ratio) : Math.max(7.25, 12.4 / ratio) / zoom
    camera.left = -half * ratio
    camera.right = -camera.left
    camera.top = half
    camera.bottom = -half
    const target = room ? new T.Vector3(0, 1.34, 0) : focus.clone()
    const offset = room ? new T.Vector3(5, 5, 9) : new T.Vector3(0, 16, 24)
    offset.applyAxisAngle(new T.Vector3(0, 1, 0), angle + dx)
    offset.y += dy
    camera.position.copy(target).add(offset)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if (!room) map.animate(clock)
    if (room) {
      // 室内引导员停在镜头左侧，转动房间时也不会穿过墙壁。
      friend.group.position
        .set(-Math.min(4.55, half * ratio - 1), 0.75, 4.7)
        .applyQuaternion(camera.quaternion)
        .add(target)
    } else {
      friend.group.position.set(-9.4 / zoom, 3.3 / zoom, 0.7 / zoom).add(target)
    }
    friend.group.position.y += Math.sin(clock * 1.6) * 0.16
    friend.group.scale.setScalar(room ? 0.55 : 1.25 / zoom)
    friend.animate(clock, think ? 'think' : progress < 1 ? 'travel' : room ? 'happy' : 'idle')
    renderer.render(scene, camera)
    const pts = room ? room.anchors : map.islands.map((m) => m.position.clone().add(new T.Vector3(0, 3.35, 0)))
    project(
      progress < 1
        ? []
        : pts.map((a) => {
            const p = a.clone().project(camera)
            return [+(50 + p.x * 50).toFixed(2), +(50 - p.y * 50).toFixed(2)]
          })
    )
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w && h) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6, 1900 / w))
      renderer.setSize(w, h, false)
      draw()
    }
  }
  function loop(now: number) {
    frame = 0
    if (disposed || freeze || document.hidden) return
    if (now - last >= 33) {
      const dt = Math.min(0.08, (now - last) / 1000)
      last = now
      clock += dt
      progress = Math.min(1, progress + dt * 1.25)
      draw()
    }
    frame = requestAnimationFrame(loop)
  }
  function resume() {
    cancelAnimationFrame(frame)
    last = performance.now()
    if (!freeze && !document.hidden) frame = requestAnimationFrame(loop)
  }
  function pointer(e: PointerEvent) {
    if (freeze || e.pointerType !== 'mouse') return
    const r = canvas.getBoundingClientRect()
    dx = ((e.clientX - r.left) / r.width - 0.5) * 0.12
    dy = ((e.clientY - r.top) / r.height - 0.5) * 0.65
  }
  function click(e: MouseEvent) {
    if (room || progress < 1) return
    const r = canvas.getBoundingClientRect()
    cast.setFromCamera(
      new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
      camera
    )
    const hit = cast.intersectObjects(map.islands, false)[0]
    if (hit) choose(hit.object.userData.island)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  document.addEventListener('visibilitychange', resume)
  canvas.addEventListener('pointermove', pointer)
  canvas.addEventListener('click', click)
  resize()
  resume()
  return {
    visit,
    setLight,
    turn(n: number) {
      angle = T.MathUtils.clamp(angle + n, -0.42, 0.42)
      draw()
    },
    thinking(v: boolean) {
      think = v
      draw()
    },
    pause(v: boolean) {
      freeze = v
      if (v) {
        progress = 1
        dx = dy = 0
        draw()
      }
      resume()
    },
    dispose() {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', resume)
      canvas.removeEventListener('pointermove', pointer)
      canvas.removeEventListener('click', click)
      release(map.group)
      release(friend.group)
      if (room) release(room.group)
      renderer.dispose()
    },
  }
}
