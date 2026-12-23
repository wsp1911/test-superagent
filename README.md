# test-superagent

一个用于测试的简单仓库。

## 贪吃蛇游戏

用浏览器打开 [`snake/index.html`](snake/index.html) 即可游玩，无需安装或构建。

- 方向键 / WASD：移动
- 空格：暂停 / 继续
- R：重新开始

运行逻辑测试：

```bash
node --test snake/snake.test.mjs
```

## 五子棋

用浏览器打开 [`gomoku/index.html`](gomoku/index.html) 即可游玩，无需安装或构建。

- 点击棋盘交叉点：落子（黑棋先行，黑白交替）
- 五子连珠（横、竖、斜均可）即获胜，棋盘填满则为平局
- U：悔棋
- R：重新开始

运行逻辑测试：

```bash
node --test gomoku/gomoku.test.mjs
```
