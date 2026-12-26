import type { Doc, DocMeta, Page, Theme } from '@/types/editor'
import { createBlock, DEFAULT_THEME, THEME_PRESETS } from '@/data/blockCatalog'
import { placeholder } from '@/data/placeholderImages'
import { linkPages, makePage } from '@/utils/doc'
import { uid, slugify } from '@/utils/misc'

export interface TemplateBuild {
  title: string
  theme: Theme
  meta: DocMeta
  pages: Page[]
}

export type CreationDomain = 'club' | 'creative' | 'career' | 'support'

export interface TemplateDef {
  domain: CreationDomain
  id: string
  name: string
  scene: string
  tagline: string
  icon: string
  gradient: [string, string]
  build: () => TemplateBuild
}

const block = createBlock

/**
 * 模板里的日期一律按「今天 + N 天」算。
 * 写死 2026-10-26 这种日期，过两个月演示就成了「报名已截止」，很致命。
 */
function dateOffset(offsetDays: number, hour = 19, minute = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  date.setHours(hour, minute, 0, 0)
  const pad = (value: number) => String(value).padStart(2, '0')
  const month = date.getMonth() + 1
  const day = date.getDate()
  const weekday = '日一二三四五六'.charAt(date.getDay())
  const clock = `${pad(hour)}:${pad(minute)}`
  return {
    clock,
    label: `${month}月${day}日 ${clock}`,
    labelWithWeek: `${month}月${day}日 周${weekday} ${clock}`,
    iso: `${date.getFullYear()}-${pad(month)}-${pad(day)} ${clock}`,
    withYear: `${date.getFullYear()}年${month}月${day}日 ${clock}`,
  }
}

function themeOf(presetId: string, patch: Partial<Theme> = {}): Theme {
  const preset = THEME_PRESETS.find((item) => item.id === presetId)
  return { ...DEFAULT_THEME, ...(preset?.theme ?? {}), ...patch }
}

function meta(patch: Partial<DocMeta> = {}): DocMeta {
  return {
    org: '',
    startAt: '',
    place: '',
    deadline: '',
    capacity: 0,
    contact: '',
    ...patch,
  }
}

// 新模板不预填时间、组织者或名额，避免把示例当成真实安排发布。
interface CampusScene {
  id: string
  domain: CreationDomain
  name: string
  scene: string
  icon: string
  intro: string
  detail: string
  instructions: string
  action: string
  question: string
  choices: string[]
  confirmation: string
  contact?: boolean
}

const campusScenes: CampusScene[] = [
  {
    id: 'club',
    domain: 'club',
    name: '社团招新',
    scene: '社团 / 成员招募',
    icon: 'users',
    intro: '从一次体验开始，找到愿意一起做事的伙伴。',
    detail: '社团介绍',
    instructions:
      '策划组一起想点子、排流程；内容组记录活动、制作推文；现场组负责布置和接待。初次参加可以先来旁听，再决定方向。',
    action: '报名加入',
    question: '想先了解哪个方向？',
    choices: ['活动策划', '内容创作', '现场执行', '先来体验'],
    confirmation: '报名已收到，请留意社团的后续通知。',
    contact: true,
  },
  {
    id: 'screening',
    domain: 'creative',
    name: '校园短片放映夜',
    scene: '展映 / 观众预约',
    icon: 'image',
    intro: '从校园里的小事出发，看一场同学们拍的短片。',
    detail: '片单与映后交流',
    instructions:
      '开场先听主创介绍拍摄缘起，再按片单依次放映。映后留下来聊聊印象最深的镜头，也可以只观影。请勿现场录屏。',
    action: '预约观影',
    question: '想参加哪一段？',
    choices: ['仅观影', '观影与映后讨论'],
    confirmation: '预约已收到。请在开场前入座，并把手机调至静音。',
  },
  {
    id: 'career',
    domain: 'career',
    name: '职业体验日',
    scene: '生涯 / 分场报名',
    icon: 'rocket',
    intro: '跟校友聊聊一份工作的日常，把下一步变得具体。',
    detail: '分场安排',
    instructions:
      '先听校友分享实习与求职经历，再选择一个分场。简历场带一份去掉个人信息的简历，模拟面试场准备一分钟自我介绍。',
    action: '预约分场',
    question: '想参加哪个分场？',
    choices: ['实习方向探索', '简历工作坊', '模拟面试'],
    confirmation: '分场意向已收到，请按所选方向准备材料。',
    contact: true,
  },
  {
    id: 'support',
    domain: 'support',
    name: '同伴支持活动',
    scene: '支持 / 自愿参与',
    icon: 'spark',
    intro: '留一点时间，和同伴一起歇一歇。可以只听，不必讲自己的故事。',
    detail: '参与与隐私说明',
    instructions:
      '先熟悉场地，再自由选择交流或安静休息。请尊重彼此的边界，不录音、不转述。可以随时离开。本活动不提供诊断或治疗。',
    action: '匿名报名',
    question: '更喜欢怎样参与？',
    choices: ['安静旁听', '参加交流', '到场再决定'],
    confirmation: '已收到你的参与意向。现场可以自由选择参与方式。',
  },
  {
    id: 'showcase',
    domain: 'creative',
    name: '校园作品征集',
    scene: '创作 / 作品投稿',
    icon: 'image',
    intro: '用文字、照片或影像，留下属于你的校园片段。',
    detail: '投稿说明',
    instructions:
      '请提交原创作品的可访问链接，附上作品标题。作品涉及他人肖像时，请先获得授权。投稿不等于同意公开展出，展出前另行确认。',
    action: '提交作品',
    question: '作品类型',
    choices: ['摄影', '短片', '插画与设计', '文字'],
    confirmation: '作品信息已收到，请保持链接有效。',
    contact: true,
  },
  {
    id: 'ballot',
    domain: 'creative',
    name: '作品人气票选',
    scene: '展览 / 观众投票',
    icon: 'check-circle',
    intro: '逛完展览，投给最打动你的那件作品。',
    detail: '投票说明',
    instructions: '按展板上的作品编号选择一件作品。提交前请核对编号，投票结果由主办方汇总后公布。',
    action: '参与投票',
    question: '你最喜欢哪一件作品？',
    choices: ['作品 01', '作品 02', '作品 03'],
    confirmation: '投票已收到，谢谢你支持校园创作。',
  },
  {
    id: 'question-box',
    domain: 'support',
    name: '匿名心事提问箱',
    scene: '支持 / 匿名提问',
    icon: 'spark',
    intro: '留下一个希望在分享会上讨论的问题，不必署名。请勿提交真实姓名、联系方式或其他可识别个人的信息。',
    detail: '提问与隐私说明',
    instructions:
      '问题供主办方整理分享会话题，请勿包含自己或他人的身份信息。提问箱不提供即时回复或紧急援助，有紧急危险请立即联系当地急救服务。',
    action: '匿名提问',
    question: '希望讨论哪个话题？',
    choices: ['校园生活', '学习压力', '人际相处', '其他'],
    confirmation: '问题已收到，谢谢你为分享会提供话题。',
  },
  {
    id: 'event',
    domain: 'club',
    name: '校园活动报名',
    scene: '校园 / 活动报名',
    icon: 'calendar',
    intro: '看看活动安排，选一种适合自己的参与方式。',
    detail: '参与说明',
    instructions: '报名时请选择参与方式。到场后请向工作人员出示确认页，志愿者请先到服务台了解分工。',
    action: '立即报名',
    question: '你希望如何参加？',
    choices: ['现场参与', '志愿服务'],
    confirmation: '报名已收到，请保留本页以便到场确认。',
  },
]

function campusTemplate(scene: CampusScene): TemplateDef {
  const { id, domain, name, icon, detail, action } = scene
  const gradient: [string, string] = ['#172c48', '#ec8069']
  return {
    id,
    domain,
    name,
    scene: scene.scene,
    icon,
    gradient,
    tagline: `${detail} · ${action} · 提交确认`,
    build() {
      const nav = (title: string, showBack = true) => block('nav', { title, showBack })
      const go = (text: string, targetRole: 'content' | 'form' | 'home') =>
        block('button', { text, action: { type: 'page', pageId: '', url: '', targetRole } })
      const home = makePage('首页', 'home', [
        nav(name, false),
        block('banner', {
          title: name,
          subtitle: scene.intro,
          image: placeholder(domain === 'support' ? 'dawn' : 'dusk'),
        }),
        block('infoCard', {
          title: '活动安排',
          items: ['时间', '地点', '主办', '名额'].map((label, i) => ({
            id: uid('it'),
            label,
            icon: ['time', 'place', 'org', 'people'][i],
            value: '待补充',
          })),
        }),
        go(detail, 'content'),
        go(action, 'form'),
      ])
      const about = makePage(detail, 'content', [
        nav(detail),
        block('heading', { text: detail }),
        block('text', { text: scene.instructions }),
        go(action, 'form'),
      ])
      const field = (label: string, placeholder: string, required = false) => ({
        id: uid('f'),
        label,
        type: 'text',
        placeholder,
        required,
        options: [],
      })
      const fields = [field('昵称', '选填')]
      if (id === 'question-box')
        fields.splice(0, 1, { ...field('想问的问题', '请勿包含身份信息', true), type: 'textarea' })
      if (id === 'showcase')
        fields.push(field('作品标题', '给作品起个名字', true), field('作品链接', '请先检查访问权限', true))
      if (scene.contact) fields.push(field('联系方式', '用于接收活动通知', true))
      const form = makePage(action, 'form', [
        nav(action),
        block('text', {
          text:
            id === 'question-box'
              ? scene.instructions
              : scene.contact
                ? '填写的信息供活动组织者联系和安排活动使用。'
                : '无需实名，信息供组织者统计参与情况。请勿填写隐私信息。',
        }),
        block('radio', { question: scene.question, options: [...scene.choices], required: true }),
        block('form', { title: action, fields, buttonText: '确认提交', successHint: '提交前请核对所选内容' }),
      ])
      const success = makePage('提交确认', 'success', [
        nav('提交确认', false),
        block('heading', { text: '提交成功', sub: scene.confirmation }),
        go('返回首页', 'home'),
      ])
      const pages = [home, about, form, success]
      linkPages(pages)
      return {
        title: name,
        theme: { ...DEFAULT_THEME, primary: gradient[0], accent: gradient[1], bg: '#faf6ed', text: '#182940' },
        meta: meta(),
        pages,
      }
    },
  }
}

// 已有支持类模板保留原 ID，供历史项目继续引用。
function buildWellbeingRecruit(): TemplateBuild {
  const talk = dateOffset(4, 19, 0)
  const deadline = dateOffset(3, 22, 0)

  const home = makePage('首页', 'home', [
    block('nav', { title: '心屿心理协会', right: '2026 秋招', showBack: false }),
    block('banner', {
      title: '和愿意倾听的人，一起做点温暖的事',
      subtitle: '心屿心理协会 · 2026 秋季招新',
      image: placeholder('forest'),
      height: 252,
    }),
    block('infoCard', {
      title: '招新安排',
      items: [
        { id: uid('it'), icon: 'time', label: '交流时间', value: talk.label },
        { id: uid('it'), icon: 'place', label: '地点', value: '心理健康中心团体室' },
        { id: uid('it'), icon: 'people', label: '人数', value: '40 人以内' },
      ],
    }),
    block('text', {
      text: '我们组织心理游园会、自我关怀打卡和朋辈分享。\n不需要心理学专业背景，只要愿意认真倾听、尊重边界。',
    }),
    block('button', {
      text: '报名认识我们',
      variant: 'primary',
      full: true,
      action: { type: 'page', pageId: '', url: '', targetRole: 'form' },
    }),
  ])

  const about = makePage('关于心屿', 'content', [
    block('nav', { title: '关于心屿', right: '', showBack: true }),
    block('heading', {
      text: '让心理关怀发生在日常里',
      sub: '学生心理社团 · 关注参与、表达与连接',
      size: 'lg',
    }),
    block('text', {
      text: '我们不做心理诊断，也不要求分享不想说的故事。\n心屿希望用活动、内容和轻量陪伴，让同学更容易找到适合自己的参与方式。',
    }),
    block('divider', { label: '你可以参与' }),
    block('text', {
      text: '活动策划 · 视觉与内容 · 朋辈陪伴 · 日常运营\n每个方向都有学长学姐带着一起做。',
    }),
  ])

  const form = makePage('报名表单', 'form', [
    block('nav', { title: '报名认识我们', right: '', showBack: true }),
    block('text', {
      text: '只收集活动联系需要的信息。报名信息仅由本次招新负责人查看。',
    }),
    block('radio', {
      question: '你比较想参与哪个方向？',
      options: ['活动策划', '内容创作', '朋辈陪伴', '视觉设计', '还想再了解'],
      required: true,
      hint: '没有经验也完全可以',
    }),
    block('form', {
      title: '基础信息',
      buttonText: '提交报名',
      successHint: '我们会在活动前联系你',
      fields: [
        { id: uid('f'), label: '昵称', type: 'text', required: true, placeholder: '怎么称呼你', options: [] },
        { id: uid('f'), label: '学院/班级', type: 'text', required: false, placeholder: '选填', options: [] },
        { id: uid('f'), label: '联系方式', type: 'text', required: true, placeholder: '手机或微信号', options: [] },
      ],
    }),
    block('checkbox', {
      question: '你更关注哪些活动？',
      options: ['心晴游园会', '自我关怀打卡', '心理知识分享', '匿名表达'],
      required: false,
      max: 2,
    }),
  ])

  const success = makePage('报名成功', 'success', [
    block('nav', { title: '报名收到', right: '', showBack: false }),
    block('heading', { text: '谢谢你愿意靠近一点', sub: '报名信息已经收到', size: 'xl' }),
    block('text', {
      text: `交流时间：${talk.label}\n地点：心理健康中心团体室\n\n如果当天无法参加，也可以回复消息告诉我们。`,
    }),
    block('button', {
      text: '返回首页',
      variant: 'outline',
      full: true,
      action: { type: 'page', pageId: '', url: '', targetRole: 'home' },
    }),
  ])

  const pages = [home, about, form, success]
  linkPages(pages)
  return {
    title: '心屿心理协会 · 2026 秋季招新',
    theme: themeOf('forest', { primary: '#356b50', accent: '#c79078', bg: '#f6f8f3', radius: 18 }),
    meta: meta({
      org: '心屿心理协会',
      startAt: talk.withYear,
      place: '心理健康中心团体室',
      deadline: deadline.iso,
      capacity: 40,
      contact: '心屿招新群',
    }),
    pages,
  }
}

function buildWellbeingEvent(): TemplateBuild {
  const event = dateOffset(6, 18, 30)
  const deadline = dateOffset(5, 20, 0)
  const home = makePage('首页', 'home', [
    block('nav', { title: '考试周心晴游园会', right: '', showBack: false }),
    block('banner', {
      title: '给忙碌的心，留一小块空地',
      subtitle: '考试周心晴游园会 · 五个轻量互动摊位',
      image: placeholder('dawn'),
      height: 248,
    }),
    block('infoCard', {
      title: '活动信息',
      items: [
        { id: uid('it'), icon: 'time', label: '时间', value: event.labelWithWeek },
        { id: uid('it'), icon: 'place', label: '地点', value: '心理健康中心前广场' },
        { id: uid('it'), icon: 'people', label: '参与', value: '可匿名报名' },
      ],
    }),
    block('text', {
      text: '不需要分享不想说的故事。可以一个人来，也可以和朋友一起。\n完成任意三个摊位，就可以领取一张心晴纪念卡。',
    }),
    block('button', {
      text: '匿名报名',
      variant: 'primary',
      full: true,
      action: { type: 'page', pageId: '', url: '', targetRole: 'form' },
    }),
  ])
  const detail = makePage('活动说明', 'content', [
    block('nav', { title: '游园会怎么玩', right: '', showBack: true }),
    block('heading', { text: '五个不赶时间的小摊位', size: 'lg' }),
    block('text', {
      text: '呼吸练习 · 情绪颜色 · 温柔便利贴 · 压力球 DIY · 给自己写一句话\n每个摊位都可以只体验，不留下任何文字。',
    }),
    block('divider', { label: '安心说明' }),
    block('text', {
      text: '活动不是心理治疗，也不会进行任何心理测评。\n如果当天状态不适合参与，可以随时离开或联系现场工作人员。',
    }),
  ])
  const form = makePage('匿名报名', 'form', [
    block('nav', { title: '匿名报名', right: '', showBack: true }),
    block('form', {
      title: '参与信息',
      buttonText: '提交报名',
      successHint: '凭提交成功页面入场即可',
      fields: [
        { id: uid('f'), label: '昵称', type: 'text', required: false, placeholder: '可以只写一个称呼', options: [] },
        {
          id: uid('f'),
          label: '预计到场时间',
          type: 'select',
          required: true,
          placeholder: '请选择',
          options: ['18:30 - 19:00', '19:00 - 19:30', '19:30 - 20:00'],
        },
      ],
    }),
    block('checkbox', {
      question: '你希望提前知道什么？',
      options: ['是否有安静休息区', '是否必须参与互动', '是否可以提前离场'],
      required: false,
      max: 3,
    }),
  ])
  const success = makePage('报名成功', 'success', [
    block('nav', { title: '报名成功', right: '', showBack: false }),
    block('heading', { text: '当天，慢一点来', sub: '不需要准备什么，也不需要表现得很积极', size: 'xl' }),
    block('text', { text: `${event.labelWithWeek}\n心理健康中心前广场\n\n现场设有安静休息区，可以随时离场。` }),
  ])
  const pages = [home, detail, form, success]
  linkPages(pages)
  return {
    title: '考试周心晴游园会',
    theme: themeOf('forest', { primary: '#3f7257', accent: '#d29a84', bg: '#f7f8f2', radius: 20 }),
    meta: meta({
      org: '心屿心理协会',
      startAt: event.withYear,
      place: '心理健康中心前广场',
      deadline: deadline.iso,
      capacity: 120,
      contact: '现场工作人员',
    }),
    pages,
  }
}

function buildWellbeingQuiz(): TemplateBuild {
  const home = makePage('首页', 'home', [
    block('nav', { title: '心理健康知识问答', right: '', showBack: false }),
    block('banner', {
      title: '认识情绪，不是给情绪打分',
      subtitle: '五分钟心理知识小问答',
      image: placeholder('ocean'),
      height: 230,
    }),
    block('text', {
      text: '用几道轻松的问题了解常见心理知识。\n这不是心理测评，也不会生成诊断或风险结论。',
    }),
    block('button', {
      text: '开始答题',
      variant: 'primary',
      full: true,
      action: { type: 'page', pageId: '', url: '', targetRole: 'form' },
    }),
  ])
  const quiz = makePage('知识问答', 'form', [
    block('nav', { title: '知识小问答', right: '', showBack: true }),
    block('radio', {
      question: '感到压力时，下面哪种做法更合适？',
      options: ['先离开高压环境，做几次缓慢呼吸', '强迫自己立刻恢复', '把所有感受都藏起来'],
      required: true,
      hint: '选择你认为最合适的一项',
    }),
    block('radio', {
      question: '朋友向你倾诉时，最重要的是？',
      options: ['认真听，并确认对方需要建议还是陪伴', '马上替他做决定', '告诉他不要想太多'],
      required: true,
    }),
    block('form', {
      title: '完成问答',
      buttonText: '查看结果',
      successHint: '结果仅用于知识科普',
      fields: [{ id: uid('f'), label: '昵称', type: 'text', required: false, placeholder: '选填', options: [] }],
    }),
  ])
  const success = makePage('完成问答', 'success', [
    block('nav', { title: '问答完成', right: '', showBack: false }),
    block('heading', { text: '谢谢你的认真参与', sub: '心理知识帮助我们更好地理解和陪伴', size: 'xl' }),
    block('text', {
      text: '这只是知识问答，不是心理测量。\n如果你最近持续感到困扰，可以联系学校心理健康中心或信任的老师。',
    }),
  ])
  const pages = [home, quiz, success]
  linkPages(pages)
  return {
    title: '心理健康知识小问答',
    theme: themeOf('ocean', { primary: '#527d7a', accent: '#c89b75', bg: '#f4f8f7', radius: 18 }),
    meta: meta({ org: '心晴志愿队', place: '线上参与', contact: '心理健康中心' }),
    pages,
  }
}

function buildWellbeingCheckin(): TemplateBuild {
  const start = dateOffset(2, 8, 0)
  const home = makePage('首页', 'home', [
    block('nav', { title: '21 天自我关怀', right: '', showBack: false }),
    block('banner', {
      title: '每天照顾自己一点点',
      subtitle: '21 天自我关怀练习',
      image: placeholder('dawn'),
      height: 236,
    }),
    block('text', {
      text: '每天收到一个很小的练习：喝水、散步、放空五分钟、给自己一句肯定。\n中断也没有关系，不需要补签。',
    }),
    block('button', {
      text: '开始参与',
      variant: 'primary',
      full: true,
      action: { type: 'page', pageId: '', url: '', targetRole: 'form' },
    }),
  ])
  const checkin = makePage('今日练习', 'form', [
    block('nav', { title: '今日练习', right: '第 1 天', showBack: true }),
    block('heading', { text: '今天，给自己五分钟', size: 'md' }),
    block('radio', {
      question: '今天完成了哪种照顾？',
      options: ['慢慢喝一杯水', '短暂离开屏幕', '散步几分钟', '今天先休息'],
      required: true,
      hint: '没有哪一种更正确',
    }),
    block('form', {
      title: '留一句话给自己',
      buttonText: '完成今日练习',
      successHint: '提交内容供活动组织者查看，请勿填写隐私信息',
      fields: [
        { id: uid('f'), label: '昵称', type: 'text', required: false, placeholder: '可不填写', options: [] },
        {
          id: uid('f'),
          label: '今天的一句话',
          type: 'textarea',
          required: false,
          placeholder: '不想写也可以留空',
          options: [],
        },
      ],
    }),
  ])
  const success = makePage('练习完成', 'success', [
    block('nav', { title: '今天到这里', right: '', showBack: false }),
    block('heading', { text: '已经做得足够好了', sub: '自我关怀不是打卡任务，也不需要连续完美', size: 'xl' }),
    block('text', { text: '下次想起来的时候再回来。\n断签不会清零，也不会影响任何评价。' }),
  ])
  const pages = [home, checkin, success]
  linkPages(pages)
  return {
    title: '21 天自我关怀练习',
    theme: themeOf('forest', { primary: '#55775b', accent: '#c59677', bg: '#f7f8f2', radius: 20 }),
    meta: meta({ org: '心晴志愿队', startAt: start.withYear, place: '线上参与', contact: '心晴志愿队' }),
    pages,
  }
}

export const TEMPLATES: TemplateDef[] = [
  ...campusScenes.map(campusTemplate),
  {
    id: 'recruit',
    domain: 'support',
    name: '心理社团招新',
    scene: '心理社团 / 成员招募',
    tagline: '社团介绍 + 参与方向 + 报名表',
    icon: 'users',
    gradient: ['#4f735f', '#a9c3b2'],
    build: buildWellbeingRecruit,
  },
  {
    id: 'signup',
    domain: 'support',
    name: '心晴活动',
    scene: '游园会 / 团辅 / 分享会',
    tagline: '活动说明 + 安心提示 + 匿名报名',
    icon: 'calendar',
    gradient: ['#9a705a', '#d8b19e'],
    build: buildWellbeingEvent,
  },
  {
    id: 'vote',
    domain: 'support',
    name: '心理知识问答',
    scene: '科普 / 知识互动',
    tagline: '知识问答 + 科普反馈',
    icon: 'check-circle',
    gradient: ['#527d78', '#aec5bf'],
    build: buildWellbeingQuiz,
  },
  {
    id: 'checkin',
    domain: 'support',
    name: '自我关怀打卡',
    scene: '日常练习 / 轻量陪伴',
    tagline: '每日练习 + 无压力记录',
    icon: 'clock',
    gradient: ['#6c8c72', '#c5cdae'],
    build: buildWellbeingCheckin,
  },
]

export function templateById(id: string): TemplateDef | undefined {
  return TEMPLATES.find((item) => item.id === id)
}

/* ------------------------------- Doc 工厂 ------------------------------- */

export function newDocFromBuild(build: TemplateBuild, existing?: Doc): Doc {
  const now = Date.now()
  return {
    id: existing?.id ?? uid('doc'),
    title: build.title,
    slug: existing?.slug ?? slugify(build.title),
    theme: build.theme,
    pages: build.pages,
    meta: build.meta,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    published: existing?.published ?? null,
  }
}

/** 首次打开时的演示文档：直接能看到成品的四页活动站 */
export function createDemoDoc(): Doc {
  return createDocFromTemplate('club')
}

export function createBlankDoc(): Doc {
  const pages = [makePage('首页', 'home', [block('nav', { title: '活动标题', right: '', showBack: false })])]
  return newDocFromBuild({
    title: '未命名活动',
    theme: { ...DEFAULT_THEME },
    meta: meta(),
    pages,
  })
}

export function createDocFromTemplate(id: string, existing?: Doc): Doc {
  const template = templateById(id)
  if (!template) return createBlankDoc()
  return newDocFromBuild(template.build(), existing)
}

/** 给「海报解析」演示步骤用：从字段生成一个可用的三页方案 */
export function buildQuickDoc(input: {
  title: string
  org: string
  startAt: string
  place: string
  deadline: string
  capacity: number
  contact: string
}): TemplateBuild {
  const home = makePage('首页', 'home', [
    block('nav', { title: input.title || '活动报名', right: '', showBack: false }),
    block('banner', {
      title: input.title || '活动名称',
      subtitle: input.org ? `${input.org} 主办` : '欢迎参加',
      image: placeholder('dusk'),
      height: 240,
    }),
    block('infoCard', {
      title: '活动信息',
      items: [
        { id: uid('it'), icon: 'time', label: '时间', value: input.startAt || '待补充' },
        { id: uid('it'), icon: 'place', label: '地点', value: input.place || '待补充' },
        { id: uid('it'), icon: 'org', label: '主办', value: input.org || '待补充' },
      ],
    }),
    block('text', {
      text: '这里放活动介绍。先讲清楚：谁办的、干什么的、为什么值得来。',
    }),
    block('button', {
      text: '立即报名',
      variant: 'primary',
      full: true,
      action: { type: 'page', pageId: '', url: '', targetRole: 'form' },
    }),
  ])

  const form = makePage('报名表单', 'form', [
    block('nav', { title: '报名信息', right: '', showBack: true }),
    block('form', {
      title: '填写信息',
      buttonText: '提交报名',
      successHint: '提交后我们会尽快联系你',
      fields: [
        {
          id: uid('f'),
          label: '姓名',
          type: 'text',
          required: true,
          placeholder: '请输入姓名',
          options: [],
        },
        {
          id: uid('f'),
          label: '手机号',
          type: 'tel',
          required: true,
          placeholder: '11 位手机号',
          options: [],
        },
        {
          id: uid('f'),
          label: '备注',
          type: 'textarea',
          required: false,
          placeholder: '有什么想说的',
          options: [],
        },
      ],
    }),
  ])

  const success = makePage('报名成功', 'success', [
    block('nav', { title: '报名成功', right: '', showBack: false }),
    block('heading', { text: '报名成功', sub: '我们会尽快联系你', size: 'xl' }),
    block('text', {
      text: `${input.startAt || '时间待定'} · ${input.place || '地点待定'}`,
    }),
    block('qrcode', { url: '', label: '扫码查看活动详情', size: 132 }),
  ])

  const pages = [home, form, success]
  linkPages(pages)
  return {
    title: input.title || '未命名活动',
    theme: themeOf('indigo', { radius: 16 }),
    meta: meta({
      org: input.org,
      startAt: input.startAt,
      place: input.place,
      deadline: input.deadline,
      capacity: input.capacity,
      contact: input.contact,
    }),
    pages,
  }
}

/** 供「随机配色」用 */
export function randomTheme(current: Theme): Theme {
  const preset = THEME_PRESETS[Math.floor(Math.random() * THEME_PRESETS.length)] as (typeof THEME_PRESETS)[number]
  return { ...current, ...preset.theme }
}
