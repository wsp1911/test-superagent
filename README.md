# test-superagent

一个用于测试的简单仓库。

## 五子棋

用浏览器打开 [`gomoku/index.html`](gomoku/index.html) 即可游玩，无需安装或构建。

- 点击交叉点落子：黑棋先行，双方轮流落子
- 横、竖或斜向连成五颗（或以上）同色棋子即获胜
- 方向键移动、回车落子
- U：悔棋
- R：重新开始

运行逻辑测试：

```bash
node --test gomoku/gomoku.test.mjs
```

## 贪吃蛇游戏

用浏览器打开 [`snake/index.html`](snake/index.html) 即可游玩，无需安装或构建。

- 方向键 / WASD：移动
- 空格：暂停 / 继续
- R：重新开始

运行逻辑测试：

```bash
node --test snake/snake.test.mjs
```
