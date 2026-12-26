import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { RouterLinkStub } from '@vue/test-utils'
import { nextTick } from 'vue'
import RoomView from '@/views/RoomView.vue'
import { useAuthStore } from '@/stores/auth'
import { parseDecor, snapshot, timeline } from '../memory'
import { mountDorm } from '../dorm'

const { render, dispose, disconnect } = vi.hoisted(() => ({ render: vi.fn(), dispose: vi.fn(), disconnect: vi.fn() }))
vi.mock('three', async (importOriginal) => ({
  ...(await importOriginal<typeof import('three')>()),
  WebGLRenderer: class {
    shadowMap = {}
    render(scene: import('three').Scene, camera: import('three').Camera) {
      camera.updateMatrixWorld()
      render(scene, camera)
    }
    dispose = dispose
    setPixelRatio() {}
    setSize() {}
  },
}))
const first = { id: '1', at: 1700000000000, title: '海报一', kind: 'poster', url: '/print' } as const
const last = { id: '2', at: 1750000000000, title: '社团二', kind: 'activity', url: '/p/club' } as const
function room() {
  return mount(RoomView, { global: { plugins: [createPinia()], stubs: { RouterLink: RouterLinkStub } } })
}
beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('个人空间', () => {
  it('按时间回放真实累计数，不改源顺序；删除选中票根后退回最新', () => {
    const items = Object.freeze([last, first, { ...last, at: NaN }])
    const history = timeline(items)
    expect(history).toEqual([first, last])
    expect(items[0]).toBe(last)
    expect(snapshot(history, '1').counts).toEqual({ poster: 1, activity: 0, theatre: 0 })
    expect(snapshot(history, 'removed').current).toBe(last)
    expect(snapshot([{ ...last, url: '//example.org' }]).link).toBeNull()
    expect(snapshot([]).current).toBeUndefined()
  })
  it('装饰只接受白名单和布尔值', () => {
    expect(parseDecor('{')).toEqual(parseDecor(null))
    expect(parseDecor('{"fabric":"__proto__","lamp":"false","whale":false}')).toEqual({
      fabric: 'coral',
      lamp: true,
      whale: false,
    })
  })
  it('无 WebGL 仍可导航、装饰、切换灯光，空岛没有示例记录', async () => {
    const wrapper = room()
    expect(wrapper.find('svg[viewBox="0 0 800 600"]').exists()).toBe(true)
    expect(
      wrapper
        .findAllComponents(RouterLinkStub)
        .map((a) => a.props('to'))
        .sort()
    ).toEqual(['/desk', '/journal', '/profile', '/settings', '/sky', '/trace'])
    expect(wrapper.text()).toContain('还没有票根')
    await wrapper.get('.lamp').trigger('click')
    await wrapper.get('.toggle').trigger('click')
    await wrapper.get('.choices button:nth-child(2)').trigger('click')
    wrapper.unmount()
    const again = room()
    expect(again.get('.lamp').text()).toContain('开灯')
    expect(again.get('.toggle').attributes('aria-pressed')).toBe('false')
    expect(again.get('.choices button:nth-child(2)').attributes('aria-pressed')).toBe('true')
    again.unmount()
  })
  it('回溯、返回现在、切换账号后不展示前一身份票根或装饰', async () => {
    localStorage.setItem('xy:souvenirs:v1:guest', JSON.stringify([last, first]))
    const wrapper = room()
    expect(wrapper.text()).toContain(last.title)
    await wrapper.get('[aria-label="上一张票根"]').trigger('click')
    expect(wrapper.text()).toContain(first.title)
    expect(wrapper.text()).toContain('累计 1 张票根')
    await wrapper.get('.latest').trigger('click')
    expect(wrapper.text()).toContain(last.title)
    await wrapper.get('.lamp').trigger('click')
    useAuthStore().$patch({ user: { id: 'other', displayName: '新用户' } })
    await nextTick()
    expect(wrapper.text()).not.toContain(last.title)
    expect(wrapper.text()).toContain('新用户')
    expect(wrapper.get('.lamp').text()).toContain('关灯')
    wrapper.unmount()
  })
  it('真实 Three 场景投影在画布内，按需重绘并释放资源', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect = disconnect
      }
    )
    const canvas = document.createElement('canvas')
    Object.defineProperties(canvas, { clientWidth: { value: 756 }, clientHeight: { value: 600 } })
    const locate = vi.fn()
    const dorm = mountDorm(canvas, locate)
    dorm.update(parseDecor(null), 0)
    dorm.update({ ...parseDecor(null), lamp: false }, 3)
    expect(render).toHaveBeenCalledTimes(2)
    const [scene, camera] = render.mock.lastCall!
    expect(scene.children.length).toBeGreaterThan(100)
    expect(camera.isOrthographicCamera).toBe(true)
    const points = locate.mock.lastCall![0]
    for (const key of ['lamp', 'desk', 'journal', 'island'])
      for (const axis of ['left', 'top']) {
        expect(parseFloat(points[key][axis])).toBeGreaterThan(10)
        expect(parseFloat(points[key][axis])).toBeLessThan(90)
      }
    dorm.dispose()
    expect(disconnect).toHaveBeenCalledOnce()
    expect(dispose).toHaveBeenCalledOnce()
  })
})
