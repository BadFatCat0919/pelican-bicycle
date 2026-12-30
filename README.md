# 鹈鹕骑自行车大战 · Pelican Bicycle

让模型画出骑车的鹈鹕，你来掌握车把。和朋友的历史轨迹从 **0 米、同一秒** 出发，看看谁能骑得更远。

[**直接开骑**](https://badfatcat0919.github.io/pelican-bicycle/)　·　[试车棚](https://badfatcat0919.github.io/pelican-bicycle/garage.html)　·　[第 01 期赛帖](https://github.com/BadFatCat0919/pelican-bicycle/issues/1)　·　[整车绘图提示词](docs/pelican-prompt.txt)

[![南风栈桥，戴蓝帽的鹈鹕骑着红色公路车](preview.jpg)](https://badfatcat0919.github.io/pelican-bicycle/)

## 三条车道，一条起跑线

你独占中道。历史骑手自动排到上下两道，一道可以容纳很多辆车。所有人都有相同的起点、障碍和计时。开局有两名演示对手，也可直接载入[公开三人赛](https://badfatcat0919.github.io/pelican-bicycle/#race=8212684967)。

点「开始竞速」，倒数时按住 **→**。看到木箱，提前按住 **空格**，在绿色标线中间松开。手机可以同时按蹬车和蓄力。

| 动作 | 地面 | 空中 |
| --- | --- | --- |
| → 或 D | 蹬车加速 | 车头向下 |
| ← 或 A | 刹车 | 车头向上 |
| 空格 | 按住蓄力，松开起跳 | 再按住一次，短暂兜风减速 |
| R | 从起点重新发车 | 重开时保留车和对手 |
| P 或 Esc | 暂停或继续 | 对手同步暂停 |
| G | 显示或隐藏其他车 | 不影响成绩 |

木箱、浮标和断桥要跳，晾渔网要从下面穿。贴地骑过绿色箭头可以加速。空中记得松开方向键，调平落地有奖励。撞上障碍、掉进海里或主动收车才结算。

内置的青柠邮差和飞鱼队长由[示例程序](tools/riders.cjs)录制。所有车辆在同一张无限地图上同时发车，按各自的按键前进，不会互相碰撞。超过对手的纪录旗后，路还在继续。**最远距离决定名次，距离相同则用时短的领先。**

[![三车同场，玩家独占中道，三道木箱与起点对齐](race.jpg)](https://badfatcat0919.github.io/pelican-bicycle/#race=8212684967)

## 用自己的模型造车

1. 复制[提示词](docs/pelican-prompt.txt)给能输出 SVG 源码的模型。加一句创意，例如「戴着潜水镜、骑着一辆卖冰棍的货车」。
2. 让它画出整只鹈鹕和整辆车。把 SVG 拖进[试车棚](https://badfatcat0919.github.io/pelican-bicycle/garage.html)，或粘贴源码。
3. 看车检、雷达图和抽签概率。点「揭晓本期手感」，再点「骑它上赛道」。

| [浪花号](docs/examples/tide.svg) | [青柠邮差](docs/examples/parcel.svg) | [飞鱼队长](docs/examples/ace.svg) |
| :---: | :---: | :---: |
| <img width="218" alt="红围巾公路车" src="docs/examples/tide.svg"> | <img width="218" alt="鱼筐货车" src="docs/examples/parcel.svg"> | <img width="218" alt="蓝色竞赛车" src="docs/examples/ace.svg"> |

轮径、踏板位置、握把和喉囊会改变起步、极速、弹跳、滞空与稳定。画得扎实，抽到好车的机会就高。每期同一幅画只抽一次，五项都达到 85 分才能称为「五边形战士」。这是公开可复算的游戏抽签。

画歪也有玩法。椭圆轮在平路上颠个不停，抓住弹起的那一拍能跳得更高。鸟嘴朝后就成了空中急刹。座垫装到车把上，急刹时可得当心嘴先着地。

## 朋友不在线，也能同场

- **私下比赛**　结算后点「分享成绩」，可以只下载自己的轨迹，或下载包含同场对手的 `.pelican` 比赛包。朋友拖进首页即可。转发前请确认对手允许分享。
- **公开参赛**　在分享窗口确认作品可以公开，复制生成的赛帖内容，粘贴到[第 01 期赛帖](https://github.com/BadFatCat0919/pelican-bicycle/issues/1)并发表评论。游戏不会代发评论。
- **选人开赛**　打开[GitHub 赛场](https://badfatcat0919.github.io/pelican-bicycle/#board)点「整组参赛」，或在「导入轨迹」中粘贴评论链接。游戏会逐层读回这场比赛的历史骑手并去重。「并入」可合并两组对手。单独的回放码只载入本人。
- **离线带走整场**　点公开记录旁的「下载」，就能离线载入同场骑手。比赛包会保留他们的公开评论编号。你再发帖时仍可以带上这组公开对手，未公开的骑手只留在本地比赛包中。
- **和自己较量**　在「我的成绩」选择曾经的自己。最佳和最近 6 局保存在本机。也可点对手借骑同一辆车。

例如甲公开了一局，乙载入甲，骑完再发帖。丙从乙的评论进入时，就会和甲、乙一起出发。丁再打开丙的记录，就有四个人。这个过程可以继续，之前亲自骑的玩家都会出现在新玩家的上下两道。每次开赛仍然从 0 米开始。

比赛人数没有写死的上限。车群密集时会合并邻近的名字和图案，所有骑手独立重演、计算名次，结算可翻页查看。实际规模取决于设备、浏览器存储、GitHub 访问频率以及此前的评论是否仍可用。

## 本地运行与开发

解压 [源码包](https://github.com/BadFatCat0919/pelican-bicycle/archive/refs/heads/main.zip) 后可直接打开 `docs/index.html`。推荐用本地 HTTP 服务让试车棚和赛道共享存档。游戏运行时不依赖模型接口、框架或专用后端。

```sh
node tools/serve.cjs
# http://127.0.0.1:8080/
node --test
node tools/catalog.cjs --check
node tools/riders.cjs --check
```

开发和测试使用 Node.js 24。修改样车或提示词后运行 `node tools/catalog.cjs` 更新离线资源。修改规则时需要考虑旧回放兼容性。可选的 `node tools/browser-check.cjs` 需要本机可用的 Playwright 和 Chromium。

- [车检与回放协议](PROTOCOL.md) · [竞速引擎](docs/engine.js) · [车检代码](docs/inspection.js) · [轨迹读写](docs/records.js)
- GitHub Pages 直接发布 `main` 分支的 `/docs` 目录。Fork 后如要开自己的比赛，请同时更换 `docs/records.js` 的仓库、站点、期次赛帖，以及页面中的链接。
- 轨迹重演能发现输入、障碍与成绩不一致，无法判定是否真人操作。匿名读取公开评论可能受网络或访问频率限制，受限时可玩内置演示，也可导入本地比赛包。单局骑行不限时，可保存及分享的记录限 30 分钟且不超过 3 万次按键变化。

## 开源与作品

项目代码及随仓库提供的原创样车采用 [MIT 许可](LICENSE)。玩家作品权利归原作者所有，投稿不会自动纳入项目的 MIT 许可。只分享有权公开和转发的作品。无需提供 GitHub Token、密码或模型密钥。

**English** · Draw a pelican and its entire bicycle as a layered SVG, then ride it yourself. Ride the middle lane. Recorded riders share the two outer lanes. The entire field starts at zero on the same endless course and clock. Keep riding past their markers. [Play](https://badfatcat0919.github.io/pelican-bicycle/) or [see the replay format](PROTOCOL.md).
