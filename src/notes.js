// Field notes: true things about jumping spiders. Most are earned by doing the thing they explain. The ones
// marked `quiet` turn up by themselves, in a calm moment. Every figure comes from the source named with it.
//
// `shot` is where the camera goes in the notebook, in body millimetres from the
// spider: [angle from its face in radians, height, distance, look at z, look at y]. Some pages show their fact
// happening: see STORIES in show.js. `now` is only said there, not on the card during a round.
export const NOTES = [
  {id: 'eight', figure: '8 只眼睛', title: '眼观六路', how: '站着不动，让它看着你。', shot: [.12, 3, 27, 7, 1],
    text: '两只大眼睛看得清细节，另外六只盯着一切动静。合起来几乎能看遍四周，所以很难从背后偷袭它。',
    source: '来源：维基百科「跳蛛：视觉」'},
  {id: 'window', figure: '藏起来的管子', title: '它在脑袋里面转眼睛', how: '用它的眼睛看一看。', shot: [.62, 13, 25, 5, 1],
    text: '大眼睛本身从不转动。每只眼睛后面吊着一根长管子，六块肌肉在头里面摆动它。刚孵化的小蜘蛛，隔着皮肤就能看见。',
    source: '来源：Land 1969；Roessler 等 2022'},
  {id: 'ruler', figure: '4 层', title: '模糊就是一把尺子', how: '在半空中抓住一只苍蝇。', shot: [.5, 4, 24, 7, 1],
    text: '每只大眼睛有四层感光细胞。绿光在一层上清晰、在下一层上模糊。模糊到什么程度，就告诉它该跳多远。',
    source: '来源：Nagata 等 2012，《科学》'},
  {id: 'pump', figure: '没有肌肉', title: '靠充液伸直的腿', how: '完成你的第一次扑跳。', shot: [.95, 11, 38, 2, -1],
    text: '每条腿上有两个关节没有肌肉来伸直。蜘蛛改用把液体泵进去的办法，腿就像派对吹卷一样展开。压力一放，它就折回去。', now: '仔细看。',
    source: '来源：Parry 和 Brown 1959，《实验生物学杂志》'},
  {id: 'push', figure: '21 毫秒', title: '比眨眼还快', how: '扑跳 5 厘米或更远。', shot: [1.75, 5, 42, -3, -1],
    text: '后腿为一次 6 厘米的跳跃弹直，只需要这么久。这一蹬的力量几乎是重力的 5 倍。', now: '再看一次，放慢很多。',
    source: '来源：Nabawy 等 2018，《科学报告》'},
  {id: 'wave', figure: '停！', title: '前腿举起来', how: '站着不动，直到它挥腿。', shot: [.3, 4, 38, 6, 2],
    text: '两只这样的蜘蛛相遇时，会举起前腿挥动。就像一块停车牌：够近了，别再过来。这一只正在向你挥手。',
    source: '来源：维基百科「加州跳蛛」'},
  {id: 'line', figure: '1 根丝', title: '安全绳', how: '从桌子上掉下去。', shot: [2.75, 9, 38, -8, 0],
    text: '丝不会拉着它走。跳之前它先把丝粘好，以防扑空。然后它就吊在那里，转过身爬回来，一边爬一边把丝收起来。',
    source: '来源：Hill 2006，《跳蛛的目标跳跃》'},
  {id: 'brake', figure: '45 毫秒', title: '用丝刹车', how: '从高处向下扑跳。', shot: [2.4, 14, 42, -4, 0],
    text: '长跳快结束时，它用自己的丝刹车，最快只要 45 毫秒。这样身体会被荡平，八条腿全部伸出来抓猎物。',
    source: '来源：Hill 2006，《跳蛛的目标跳跃》'},
  {id: 'grip', figure: '173 倍', title: '抓得牢的脚', how: '倒着走一走。', shot: [.8, 1, 30, 4, -4],
    text: '脚的末端长着毛，分叉成大约 62.4 万个小尖。它的一个小表亲能吊住自己体重 173 倍的东西。不用胶，也不用吸盘。',
    source: '来源：Kesel 等 2004，《智能材料与结构》'},
  {id: 'curl', figure: '没了压力', title: '死蜘蛛为什么蜷起来', how: '被苍蝇拍拍中。', shot: [.95, 11, 38, 2, -1],
    text: '肌肉把腿拉进来，血压把腿推出去。死后只剩下「拉」。工程师甚至把一只死蜘蛛做成了夹子，吹一口气就能张开。',
    source: '来源：Yap 等 2022，《先进科学》'},
  {id: 'hear', figure: '3 米', title: '用毛听声音', how: '躲开苍蝇拍。', shot: [.9, 5, 30, 6, 0],
    text: '它没有耳朵。腿上的毛能感觉到声音震动空气，远在大约 3 米外也行。一声低沉的嗡鸣就能让它当场僵住。',
    source: '来源：Shamble 等 2016，《当代生物学》'},
  {id: 'sleep', figure: '做梦？', title: '夜里抽动', how: '坚持到闹钟响。', shot: [.8, 12, 36, 2, -1],
    text: '夜里休息时，小跳蛛会收起腿。大约每 17 分钟，它的眼睛开始闪动、腿开始抽动，很像我们做梦的样子。它们到底做不做梦，还没人知道。',
    source: '来源：Roessler 等 2022，《美国国家科学院院刊》'},
  {id: 'fly', figure: '14 毫秒', title: '苍蝇为什么跑得掉', how: '把一只苍蝇吓跑。', shot: [.25, 3, 30, 8, 0],
    text: '家蝇和它的亲戚们在 14 毫秒内就能离地。冲过去追是没用的。慢慢靠近，然后跳。',
    source: '来源：Yarger 等 2021，《英国皇家学会会报 B》'},
  {id: 'nest', figure: '丝做的床', title: '自己做的睡袋', how: '躲到东西底下避开苍蝇拍。', shot: [2.4, 12, 36, -5, 0],
    text: '躲起来正是真蜘蛛的做法。皇家跳蛛夜里会给自己织一个丝巢睡觉，常常藏在棕榈叶里。',
    source: '来源：维基百科「皇家跳蛛」'},
  {id: 'hang', figure: '整整一夜', title: '睡在一根丝上', how: '第二次从桌子上掉下去。', shot: [1.9, 8, 40, -3, 0],
    text: '有些跳蛛整夜吊在一根丝上睡在半空中。像蚂蚁那样在地上走的猎手，可能永远找不到它们。',
    source: '来源：Roessler 等 2021，《动物学前沿》'},
  {id: 'high', figure: '6,700 米', title: '珠峰上的蜘蛛', how: '爬到某个高东西的顶上。', shot: [-1.1, 1, 36, 2, 1],
    text: '1924 年，登山者在珠穆朗玛峰 6,700 米处发现了小小的跳蛛。它们得到的名字 omnisuperstes，意思是「站在一切之上」。',
    source: '来源：维基百科「Euophrys omnisuperstes」'},
  {id: 'many', figure: '八分之一', title: '一个庞大的家族', how: '在一轮里抓 8 只苍蝇。', shot: [-.5, 6, 32, 4, 0],
    text: '随便挑世界上任何一种蜘蛛，八次里有一次是跳蛛。它们大约有 7,000 种。',
    source: '来源：维基百科「跳蛛」'},
  {id: 'blue', figure: '蓝色的血', title: '用铜，不用铁', how: '第二次被苍蝇拍拍中。', shot: [1.3, 14, 34, -4, 0],
    text: '你的血用铁来运送氧气，所以是红色的。蜘蛛的血改用铜，充满氧气时就会变蓝。',
    source: '来源：维基百科「血蓝蛋白」'},
  {id: 'plan', quiet: true, figure: '15 种', title: '它会规划路线', how: '继续玩，这一条会自己出现。', shot: [.4, 3, 26, 7, 1],
    text: '站在塔顶，蜘蛛看得见一顿饭却够不着。它们必须爬下去、看不见它，再在两条路里选对一条。受测的 15 种全都做到了。',
    source: '来源：Cross 和 Jackson 2016，《实验行为分析杂志》'},
  {id: 'milk', quiet: true, figure: '4 倍', title: '蜘蛛奶', how: '继续玩，这一条会自己出现。', shot: [1.7, 6, 36, -4, -1],
    text: '一种长得像蚂蚁的跳蛛会用奶喂宝宝。它的蛋白质大约是牛奶的 4 倍，宝宝们要喝上好几周。',
    source: '来源：Chen 等 2018，《科学》'},
  {id: 'baby', quiet: true, figure: '8,000 个细胞', title: '生来就有成年眼睛', how: '继续玩，这一条会自己出现。', shot: [-.15, 2, 22, 8, 1],
    text: '小跳蛛一生下来，就带着它这辈子全部的感光细胞，大约 8,000 个。它们又小又挤，跟着它一起长大。',
    source: '来源：Gote 等 2019，《视觉研究》'},
  {id: 'moves', quiet: true, figure: '只有圆点', title: '它知道什么活着', how: '继续玩，这一条会自己出现。', shot: [.3, 4, 26, 7, 1],
    text: '只给它们看移动的圆点，跳蛛也能分辨活物的步态和随机运动。然后它们会转过身，仔细看那个奇怪的东西。',
    source: '来源：De Agro 等 2021，《PLOS 生物学》'},
  {id: 'greens', quiet: true, figure: '十口里有九口', title: '吃素的那一只', how: '继续玩，这一条会自己出现。', shot: [-.9, 5, 32, 4, 0],
    text: 'Bagheera kiplingi 住在金合欢树上，主要吃叶尖。在墨西哥，叶尖约占它食物的 90%。蚂蚁守着这些叶子，所以它得躲着走。',
    source: '来源：Meehan 等 2009，《当代生物学》'},
  {id: 'space', quiet: true, figure: '100 天', title: '太空里的蜘蛛', how: '继续玩，这一条会自己出现。', shot: [2.8, 7, 42, -2, 0], pose: 'ready',
    text: '跳蛛奈费尔提提 2012 年在太空待了 100 天。一跳就下不来，没法这样抓苍蝇，于是她改变了捕猎方式，还是抓到了。',
    source: '来源：科罗拉多大学博尔德分校，2012'}
]
// One line per jump, on the panel with the numbers: what is happening right then.
export const JUMPS = [
  '只有后面两对腿在蹬。', // Nabawy et al. 2018
  '一根丝已经粘在你身后了。', // Hill 2006
  '苍蝇看起来有多模糊，就告诉你它有多远。', // Nagata et al. 2012
  '在空中你向后仰，肚子朝向目标。', // Hill 2006
  '快到终点时，你用自己的丝刹车。', // Hill 2006
  '八条腿全部伸出来抓。', // Hill 2006
  '压进腿里的液体帮助把腿伸直。', // Parry and Brown 1959
  '脚一离开地面，就只有重力说了算。', // Nabawy et al. 2018
  '跳得越远，起跳角度越陡。' // Nabawy et al. 2018
]
const KEY = 'spider-notes'
let have = null
// What a page of the notebook says. The card during a round has only `text`.
export const told = n => n.now ? n.text + ' ' + n.now : n.text
export const found = () => { if (!have) try { have = new Set((JSON.parse(localStorage.getItem(KEY)) || []).filter(id => NOTES.some(n => n.id === id))) } catch { have = new Set() } return have }
export function find(id) {
  if (found().has(id)) return null
  have.add(id); try { localStorage.setItem(KEY, JSON.stringify([...have])) } catch {}
  return NOTES.find(n => n.id === id)
}
