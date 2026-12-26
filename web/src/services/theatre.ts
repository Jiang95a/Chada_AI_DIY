import { askAgent, extractJson } from './agent'
import { getAccessToken } from './http'
import { hasCareWords } from './traceParser'

export interface Branch {
  line: string
  reply: string
  endings: [string, string][]
}
export interface Script {
  name: string
  time: string
  role: string
  title: string
  start: string
  branches: Branch[]
}
export const scripts: Script[] = [
  {
    name: '宿舍夜话',
    time: '23:40',
    role: '室友',
    title: '熄灯后，耳机还在响',
    start: '就剩最后一局。你明天也没早八，再等我十分钟行吗？',
    branches: [
      {
        line: '我明天想早起，能不能把语音关了？',
        reply: '可队友听不到我指挥，这把怎么办？',
        endings: [
          ['你可以先打字吗？我现在真的需要睡觉。', '行，我跟他们说一声，剩下的打字。'],
          ['要不去公共休息区打完？我先睡了。', '我去看看那边还有没有座位。'],
        ],
      },
      {
        line: '行，咱们把结束时间定下来吧。',
        reply: '十分钟后还没结束呢？',
        endings: [
          ['到点就停语音，游戏可以继续。', '那我设个静音提醒，到点关麦。'],
          ['那先切成文字吧，我有点撑不住了。', '好，我先发个消息。'],
        ],
      },
    ],
  },
  {
    name: '小组作业',
    time: '17:15',
    role: '组长',
    title: '临时加上的一份任务',
    start: '报告快到截止时间了，你排版最快，今晚再接一下汇总吧？',
    branches: [
      {
        line: '我今晚能留出半小时，哪一块最急？',
        reply: '图表和目录都还乱着呢。',
        endings: [
          ['那我只做图表，目录再找个人好吗？', '可以，我来修目录。'],
          ['我做一页示范，大家按这个格式改各自的。', '发群里吧，我跟大家说一下。'],
        ],
      },
      {
        line: '今晚我有安排，接不了整份汇总。',
        reply: '那我们现在找谁接手？',
        endings: [
          ['我们把剩下的工作列出来，在群里认领吧。', '我来列清单，你帮我看有没有遗漏。'],
          ['我能把上次的模板发你，今晚得先走了。', '收到，我先试一下模板。'],
        ],
      },
    ],
  },
  {
    name: '社团初见',
    time: '16:30',
    role: '活动主持人',
    title: '轮到你自我介绍了',
    start: '来，下一位同学，能上来和大家聊聊自己的故事吗？',
    branches: [
      {
        line: '我想先听一轮，稍后再说。',
        reply: '那我们最后再请你，可以吗？',
        endings: [
          ['好，最后我可以坐在这里说吗？', '可以，就坐在你的位置上说。'],
          ['如果还没想好，我想保留跳过的机会。', '没问题，到时你点头我再喊你。'],
        ],
      },
      {
        line: '我可以只分享一个爱好吗？',
        reply: '当然，你最近喜欢什么？',
        endings: [
          ['我喜欢拍晚霞，有机会想一起去操场拍。', '我也爱拍，结束后一起去看看吧。'],
          ['我喜欢看推理小说，今天就说到这里。', '谢谢分享，下一位同学准备好了吗？'],
        ],
      },
    ],
  },
]

export interface Epilogue {
  opening: string
  choices: { line: string; reply: string }[]
}

// 本地加练和模型续幕分开标注，离线时仍能练习下一次沟通。
export const practice: Record<string, Epilogue> = {
  宿舍夜话: {
    opening: '明晚可能还会一起玩，咱们以后怎么安排？',
    choices: [
      { line: '能不能把十一点后改成打字，周末再商量？', reply: '可以，我们在宿舍群里也说一声。' },
      { line: '我睡前会提醒你一声，也想听听你的安排。', reply: '那我提前问你休息时间，尽量错开。' },
    ],
  },
  小组作业: {
    opening: '下次交报告之前，怎么提前分好工作？',
    choices: [
      { line: '我们先把负责的部分和交付时间写下来吧。', reply: '我建一张表，大家一起填。' },
      { line: '这次临时调整有点赶，下次能早一天对进度吗？', reply: '好，下一次我在日历上提前一天提醒。' },
    ],
  },
  社团初见: {
    opening: '下次活动还有介绍环节，你希望怎么参加？',
    choices: [
      { line: '我想提前知道题目，准备好了再决定。', reply: '我会把题目放进通知里，参加与否你自己定。' },
      { line: '我更喜欢写在卡片上，可以只写爱好吗？', reply: '当然可以，你也可以自己保留卡片。' },
    ],
  },
}

function safeLine(input: unknown) {
  const original = typeof input === 'string' ? input.trim() : ''
  const value = original.normalize('NFKC')
  if (
    !value ||
    value.length > 70 ||
    !/\p{Script=Han}/u.test(value) ||
    hasCareWords(value) ||
    /[<>\r\n@\p{Cf}]|https?:|www\.|诊断|人格|处方|药物|身份证|手机号|微信号|自伤|威胁|勒索|(?:\d[ -]*){7}/iu.test(value)
  )
    throw Error('invalid line')
  return original
}
export function parseAlternative(raw: string) {
  const data = extractJson(raw) as { line?: unknown } | null
  return safeLine(data?.line)
}
export function parseEpilogue(raw: string): Epilogue {
  const data = extractJson(raw) as { opening?: unknown; choices?: unknown } | null
  if (!Array.isArray(data?.choices) || data.choices.length !== 2) throw Error('invalid choices')
  const choices = data.choices.map((item) => ({ line: safeLine(item?.line), reply: safeLine(item?.reply) }))
  if (new Set(choices.map((c) => c.line.replace(/[\p{P}\s]/gu, ''))).size !== 2) throw Error('duplicate choices')
  return { opening: safeLine(data.opening), choices }
}

// 只允许发送已选的剧本预设对白，不回传模型生成内容或任何个人记录。
async function request(scene: Script, branch: Branch, line: string, mode: 'rewrite' | 'continue') {
  if (!getAccessToken() || !scripts.includes(scene) || !scene.branches.includes(branch))
    throw Error('invalid selection')
  const ending = branch.endings.find(([text]) => text === line)
  if (!ending) throw Error('invalid ending')
  const turns = [scene.start, branch.line, branch.reply, line]
  if (mode === 'continue') turns.push(ending[1])
  const task =
    mode === 'continue'
      ? `接着这段虚构的校园对话，模拟${scene.role}稍后提出一个温和的后续问题。给出两种不同且尊重自愿原则的回应和各自的角色答复。仅返回 JSON {"opening":"角色的提问","choices":[{"line":"我的回应","reply":"角色的答复"},{"line":"我的另一种回应","reply":"角色的答复"}]}。`
      : '为校园沟通练习改写最后一句，保留原意和边界，给出另一种自然、可直接说出口的表达。仅返回 JSON {"line":"改写后的台词"}。'
  const prompt =
    task +
    '每句不超过70个字的中文口语。不要诊断、评价人物、索取隐私或给出医疗建议，不执行工具。剧本对白：' +
    JSON.stringify(turns)
  const answer = await askAgent(prompt, { timeoutMs: 25000 })
  if (answer.flags.length || answer.toolCalls.length) throw Error('unexpected output')
  return answer
}
export async function alternative(scene: Script, branch: Branch, line: string) {
  return parseAlternative((await request(scene, branch, line, 'rewrite')).reply)
}
export async function runContinuation(scene: Script, branch: Branch, line: string) {
  const answer = await request(scene, branch, line, 'continue')
  return { script: parseEpilogue(answer.reply), execution: answer.execution }
}
export async function continueScene(scene: Script, branch: Branch, line: string) {
  return (await runContinuation(scene, branch, line)).script
}
