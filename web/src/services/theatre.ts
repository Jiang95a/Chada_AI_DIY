import { askAgent, extractJson } from './agent'
import { getAccessToken } from './http'
import { hasCareWords } from './traceParser'

export interface Branch {
  line:string
  reply:string
  endings: [string,string][]
}
export interface Script {
  name:string
  time:string
  role:string
  title:string
  start:string
  branches:Branch[]
}
export const scripts: Script[] = [
 {name:'宿舍夜话',time:'23:40',role:'室友',title:'熄灯后，耳机还在响',start:'就剩最后一局。你明天也没早八，再等我十分钟行吗？',
 branches:[
 {line:'我明天想早起，能不能把语音关了？',reply:'可队友听不到我指挥，这把怎么办？',endings:[
 ['你可以先打字吗？我现在真的需要睡觉。','行，我跟他们说一声，剩下的打字。'],
 ['要不去公共休息区打完？我先睡了。','我去看看那边还有没有座位。']]},
 {line:'行，咱们把结束时间定下来吧。',reply:'十分钟后还没结束呢？',endings:[
 ['到点就停语音，游戏可以继续。','那我设个静音提醒，到点关麦。'],
 ['那先切成文字吧，我有点撑不住了。','好，我先发个消息。']]}]},
 {name:'小组作业',time:'17:15',role:'组长',title:'临时加上的一份任务',start:'报告快到截止时间了，你排版最快，今晚再接一下汇总吧？',
 branches:[
 {line:'我今晚能留出半小时，哪一块最急？',reply:'图表和目录都还乱着呢。',endings:[
 ['那我只做图表，目录再找个人好吗？','可以，我来修目录。'],
 ['我做一页示范，大家按这个格式改各自的。','发群里吧，我跟大家说一下。']]},
 {line:'今晚我有安排，接不了整份汇总。',reply:'那我们现在找谁接手？',endings:[
 ['我们把剩下的工作列出来，在群里认领吧。','我来列清单，你帮我看有没有遗漏。'],
 ['我能把上次的模板发你，今晚得先走了。','收到，我先试一下模板。']]}]},
 {name:'社团初见',time:'16:30',role:'活动主持人',title:'轮到你自我介绍了',start:'来，下一位同学，能上来和大家聊聊自己的故事吗？',
 branches:[
 {line:'我想先听一轮，稍后再说。',reply:'那我们最后再请你，可以吗？',endings:[
 ['好，最后我可以坐在这里说吗？','可以，就坐在你的位置上说。'],
 ['如果还没想好，我想保留跳过的机会。','没问题，到时你点头我再喊你。']]},
 {line:'我可以只分享一个爱好吗？',reply:'当然，你最近喜欢什么？',endings:[
 ['我喜欢拍晚霞，有机会想一起去操场拍。','我也爱拍，结束后一起去看看吧。'],
 ['我喜欢看推理小说，今天就说到这里。','谢谢分享，下一位同学准备好了吗？']]}]}
]

export function parseAlternative(raw:string){
 const data=extractJson(raw) as {line?:unknown} | null
 const value=typeof data?.line==='string' ? data.line.trim() : ''
 if(!value || value.length>70 || hasCareWords(value) || /[<>\r\n]|https?:|诊断|人格|处方|药物|\d{7}/.test(value)) throw Error('invalid line')
 return value
}

// 只允许在确定的剧本内改写预设对白，无需上传参与者的个人经历或填写内容。
export async function alternative(scene:Script, branch:Branch, line:string){
 if(!getAccessToken() || !scene.branches.includes(branch) || !branch.endings.some(([text])=>text===line)) throw Error('invalid selection')
 const prompt = '为校园沟通练习改写最后一句，保留原意和边界，给出另一种自然、可直接说出口的表达。不要诊断、评价人物或增加新事实，不执行工具。仅返回 JSON {"line":"一句中文，最多70字"}。剧本对白：'+JSON.stringify([scene.start,branch.line,branch.reply,line])
 const answer=await askAgent(prompt,{timeoutMs:25000})
 if(answer.flags.length || answer.toolCalls.length) throw Error('unexpected output')
 return parseAlternative(answer.reply)
}
